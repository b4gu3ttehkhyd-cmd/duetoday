package com.example.data.remote

import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class AssistantConnectorStatusResponse(
    val hasKey: Boolean,
    val keyPrefix: String,
    val createdAtMillis: Long,
    val lastUsedAtMillis: Long,
    val endpointUrl: String
)

data class AssistantConnectorCreateResponse(
    val hasKey: Boolean,
    val apiKey: String,
    val keyPrefix: String,
    val createdAtMillis: Long,
    val endpointUrl: String
)

/**
 * Strictly HTTPS, no-redirect client for DueToday's private read-only Assistant connector
 * key management endpoints on the Cloudflare Worker.
 *
 * Security invariants:
 * - Authenticates strictly with the signed-in student's Firebase Auth Bearer ID token.
 * - Never persists or logs plaintext API keys.
 * - Never sends or accesses Canvas Access Tokens.
 */
object AssistantConnectorApi {
    private const val WORKER_BASE_URL = "https://duetoday-canvas-proxy.jeffreythepie.workers.dev"
    const val KEY_ENDPOINT_URL = "$WORKER_BASE_URL/assistant/key"
    const val DEFAULT_SUMMARY_ENDPOINT = "$WORKER_BASE_URL/v1/assistant/summary"
    private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

    private val httpClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .writeTimeout(12, TimeUnit.SECONDS)
            .followRedirects(false)
            .followSslRedirects(false)
            .build()
    }

    suspend fun fetchStatus(): AssistantConnectorStatusResponse = withContext(Dispatchers.IO) {
        val json = executeWithAuthRetry(method = "GET")
        AssistantConnectorStatusResponse(
            hasKey = json.optBoolean("hasKey", false),
            keyPrefix = json.optString("keyPrefix", ""),
            createdAtMillis = json.optLong("createdAtMillis", 0L),
            lastUsedAtMillis = json.optLong("lastUsedAtMillis", 0L),
            endpointUrl = json.optString("endpoint", DEFAULT_SUMMARY_ENDPOINT)
                .ifBlank { DEFAULT_SUMMARY_ENDPOINT }
        )
    }

    suspend fun createOrRotateKey(): AssistantConnectorCreateResponse = withContext(Dispatchers.IO) {
        val json = executeWithAuthRetry(method = "POST")
        val apiKey = json.optString("apiKey", "").trim()
        if (apiKey.isBlank()) {
            throw IOException("Assistant connector returned an empty key.")
        }
        AssistantConnectorCreateResponse(
            hasKey = json.optBoolean("hasKey", true),
            apiKey = apiKey,
            keyPrefix = json.optString("keyPrefix", ""),
            createdAtMillis = json.optLong("createdAtMillis", System.currentTimeMillis()),
            endpointUrl = json.optString("endpoint", DEFAULT_SUMMARY_ENDPOINT)
                .ifBlank { DEFAULT_SUMMARY_ENDPOINT }
        )
    }

    suspend fun revokeKey(): AssistantConnectorStatusResponse = withContext(Dispatchers.IO) {
        val json = executeWithAuthRetry(method = "DELETE")
        AssistantConnectorStatusResponse(
            hasKey = json.optBoolean("hasKey", false),
            keyPrefix = "",
            createdAtMillis = 0L,
            lastUsedAtMillis = 0L,
            endpointUrl = json.optString("endpoint", DEFAULT_SUMMARY_ENDPOINT)
                .ifBlank { DEFAULT_SUMMARY_ENDPOINT }
        )
    }

    private suspend fun getFirebaseIdToken(forceRefresh: Boolean): String {
        val user = Firebase.auth.currentUser
            ?: throw IOException("Sign in with your DueToday account first.")
        val result = withTimeout(8_000L) {
            user.getIdToken(forceRefresh).await()
        }
        return result?.token?.trim().orEmpty().ifBlank {
            throw IOException("Could not verify your Firebase sign-in session. Please try again.")
        }
    }

    private suspend fun executeWithAuthRetry(method: String): JSONObject {
        val firstToken = getFirebaseIdToken(forceRefresh = false)
        val firstAttempt = executeRequest(method = method, idToken = firstToken)
        if (firstAttempt.first != 401) {
            return parseOrThrow(firstAttempt.first, firstAttempt.second)
        }
        val refreshedToken = getFirebaseIdToken(forceRefresh = true)
        val retryAttempt = executeRequest(method = method, idToken = refreshedToken)
        return parseOrThrow(retryAttempt.first, retryAttempt.second)
    }

    private fun executeRequest(method: String, idToken: String): Pair<Int, String> {
        val builder = Request.Builder()
            .url(KEY_ENDPOINT_URL)
            .header("Authorization", "Bearer $idToken")
            .header("Accept", "application/json")
            .header("Cache-Control", "no-store")

        when (method) {
            "GET" -> builder.get()
            "POST" -> builder.post("{}".toRequestBody(JSON_MEDIA_TYPE))
            "DELETE" -> builder.delete()
            else -> throw IllegalArgumentException("Unsupported method: $method")
        }

        httpClient.newCall(builder.build()).execute().use { response ->
            val bodyText = response.body?.string().orEmpty()
            return response.code to bodyText
        }
    }

    private fun parseOrThrow(code: Int, bodyText: String): JSONObject {
        val json = runCatching {
            if (bodyText.isNotBlank()) JSONObject(bodyText) else JSONObject()
        }.getOrDefault(JSONObject())

        if (code in 200..299) {
            return json
        }
        if (code == 404 || code == 405) {
            throw IOException("Assistant connector endpoint is not deployed on the Cloudflare Worker yet.")
        }
        val errMsg = json.optString("error", "").trim()
        throw IOException(errMsg.ifBlank { "Assistant connector request failed (HTTP $code)." })
    }
}
