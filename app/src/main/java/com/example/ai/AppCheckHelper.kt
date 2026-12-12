package com.example.ai

import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.BuildConfig
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.TaskCompletionSource
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.AppCheckProvider
import com.google.firebase.appcheck.AppCheckProviderFactory
import com.google.firebase.appcheck.AppCheckToken
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "AppCheckInit"

private const val DEBUG_TOKEN_EXTRA = "FIREBASE_APPCHECK_DEBUG_TOKEN"
private const val DEBUG_STORE_PREFIX = "com.google.firebase.appcheck.debug.store."
private const val DEBUG_SECRET_KEY = "com.google.firebase.appcheck.debug.DEBUG_SECRET"
private const val DEBUG_TOKEN_FROM_INTENT_KEY = "com.example.ai.DEBUG_TOKEN_FROM_INTENT"
private const val DUETODAY_PROD_PROJECT_ID = "gen-lang-client-0478206806"
private const val WORKER_APP_CHECK_ENDPOINT =
    "https://duetoday-canvas-proxy.jeffreythepie.workers.dev/appcheck-token"

private val providerInstalled = AtomicBoolean(false)

@Volatile
var activeAppCheckProviderSummary: String = "uninitialized"
    private set

@Volatile
private var firstAppCheckFailureDetail: String? = null

@Volatile
private var lastAppCheckErrorDetail: String? = null

@Volatile
private var appCheckWarmupStarted: Boolean = false

@Volatile
private var activeWorkerProvider: WorkerAppCheckProvider? = null

private class WorkerAppCheckToken(
    private val tokenValue: String,
    private val expirationTimeMillis: Long
) : AppCheckToken() {
    override fun getToken(): String = tokenValue
    override fun getExpireTimeMillis(): Long = expirationTimeMillis
}

private class WorkerAppCheckProvider(
    private val firebaseApp: FirebaseApp,
    private val endpointUrl: String
) : AppCheckProvider {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .writeTimeout(10, TimeUnit.SECONDS)
        .build()

    @Volatile
    private var cachedToken: WorkerAppCheckToken? = null

    @Volatile
    private var cachedUid: String? = null

    fun clearCache() {
        cachedToken = null
        cachedUid = null
    }

    override fun getToken(): Task<AppCheckToken> {
        val currentUser = FirebaseAuth.getInstance(firebaseApp).currentUser
        val currentUid = currentUser?.uid
        if (currentUser == null || currentUid.isNullOrBlank()) {
            clearCache()
            val tcs = TaskCompletionSource<AppCheckToken>()
            tcs.setException(
                IllegalStateException(
                    "Sign in with Google first so DueToday can verify your session for Gemini AI."
                )
            )
            return tcs.task
        }

        val existing = cachedToken
        if (existing != null &&
            cachedUid == currentUid &&
            System.currentTimeMillis() + 60_000L < existing.expireTimeMillis
        ) {
            val tcs = TaskCompletionSource<AppCheckToken>()
            tcs.setResult(existing)
            return tcs.task
        }

        val tcs = TaskCompletionSource<AppCheckToken>()
        scope.launch {
            try {
                val user = FirebaseAuth.getInstance(firebaseApp).currentUser
                    ?: throw IllegalStateException(
                        "Sign in with Google first so DueToday can verify your session for Gemini AI."
                    )

                val appId = firebaseApp.options.applicationId
                if (appId.isBlank()) {
                    throw IllegalStateException("Firebase applicationId is missing.")
                }

                var response = requestTokenFromWorker(user, appId, forceRefreshIdToken = false)
                if (response.httpCode == 401) {
                    response = requestTokenFromWorker(user, appId, forceRefreshIdToken = true)
                }

                if (!response.isSuccessful) {
                    val detail = response.errorMessage.ifBlank { "HTTP ${response.httpCode}" }
                    val friendly = if (response.httpCode == 404 || response.httpCode == 405) {
                        "Cloudflare Worker /appcheck-token is not deployed yet ($detail). Redeploy worker.js."
                    } else {
                        "Worker App Check HTTP ${response.httpCode}: $detail"
                    }
                    throw IllegalStateException(friendly)
                }

                val tokenValue = response.token
                if (tokenValue.isBlank()) {
                    throw IllegalStateException("Cloudflare Worker returned an empty App Check token.")
                }
                val expMs = response.expireTimeMillis.takeIf { it > System.currentTimeMillis() }
                    ?: (System.currentTimeMillis() + 55L * 60L * 1000L)

                val minted = WorkerAppCheckToken(tokenValue, expMs)
                if (FirebaseAuth.getInstance(firebaseApp).currentUser?.uid == user.uid) {
                    cachedUid = user.uid
                    cachedToken = minted
                }
                firstAppCheckFailureDetail = null
                lastAppCheckErrorDetail = null
                tcs.setResult(minted)
            } catch (e: Exception) {
                val detail = formatAppCheckThrowable(e)
                lastAppCheckErrorDetail = detail
                if (firstAppCheckFailureDetail == null) {
                    firstAppCheckFailureDetail = detail
                }
                Log.e(TAG, "WorkerAppCheckProvider token fetch failed: $detail", e)
                tcs.setException(e)
            }
        }
        return tcs.task
    }

    private data class WorkerTokenResponse(
        val isSuccessful: Boolean,
        val httpCode: Int,
        val token: String = "",
        val expireTimeMillis: Long = 0L,
        val errorMessage: String = ""
    )

    private suspend fun requestTokenFromWorker(
        user: com.google.firebase.auth.FirebaseUser,
        appId: String,
        forceRefreshIdToken: Boolean
    ): WorkerTokenResponse {
        val idToken = withTimeout(8_000L) {
            user.getIdToken(forceRefreshIdToken).await().token.orEmpty()
        }
        if (idToken.isBlank()) {
            throw IllegalStateException("Could not obtain Firebase Auth ID token.")
        }

        val payload = JSONObject().put("appId", appId).toString()
        val request = Request.Builder()
            .url(endpointUrl)
            .header("Authorization", "Bearer $idToken")
            .header("Accept", "application/json")
            .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
            .build()

        httpClient.newCall(request).execute().use { res ->
            val rawBody = res.body?.string().orEmpty()
            val json = runCatching { JSONObject(rawBody) }.getOrNull()
            if (!res.isSuccessful) {
                val errMsg = json?.optString("error").orEmpty().ifBlank { rawBody.take(180) }
                return WorkerTokenResponse(
                    isSuccessful = false,
                    httpCode = res.code,
                    errorMessage = errMsg
                )
            }
            val token = json?.optString("token").orEmpty().trim()
            val expMs = json?.optLong("expireTimeMillis", 0L) ?: 0L
            return WorkerTokenResponse(
                isSuccessful = true,
                httpCode = res.code,
                token = token,
                expireTimeMillis = expMs
            )
        }
    }
}

private class WorkerAppCheckProviderFactory(
    private val endpointUrl: String
) : AppCheckProviderFactory {
    override fun create(firebaseApp: FirebaseApp): AppCheckProvider {
        return WorkerAppCheckProvider(firebaseApp, endpointUrl).also {
            activeWorkerProvider = it
        }
    }
}

/**
 * Clears cached in-memory App Check state across sign-out, account switch, or post-update refresh
 * so stale tokens from a previous session are never reused.
 */
fun resetAppCheckForAuthTransition() {
    activeWorkerProvider?.clearCache()
    appCheckWarmupStarted = false
    firstAppCheckFailureDetail = null
    lastAppCheckErrorDetail = null
}

/**
 * Warms up App Check in the background once a user is signed in.
 */
fun warmUpAppCheckIfSignedIn() {
    if (!providerInstalled.get()) return
    val hasUser = try {
        FirebaseAuth.getInstance().currentUser != null
    } catch (_: Exception) {
        false
    }
    if (hasUser) {
        warmUpAppCheckOnce()
    }
}

private fun formatAppCheckThrowable(e: Throwable): String {
    val primary = e.localizedMessage?.takeIf { it.isNotBlank() } ?: e.javaClass.simpleName
    val cause = e.cause?.localizedMessage?.takeIf { it.isNotBlank() && !primary.contains(it, ignoreCase = true) }
    return if (cause != null) "$primary (cause: $cause)" else primary
}

private fun isThrottleError(detail: String?): Boolean {
    return detail?.contains("too many attempts", ignoreCase = true) == true
}

private fun warmUpAppCheckOnce() {
    if (appCheckWarmupStarted) return
    appCheckWarmupStarted = true
    try {
        FirebaseAppCheck.getInstance()
            .getAppCheckToken(false)
            .addOnSuccessListener { result ->
                if (result.token.isNotBlank()) {
                    firstAppCheckFailureDetail = null
                    lastAppCheckErrorDetail = null
                    Log.d(TAG, "Initial App Check token warm-up succeeded ($activeAppCheckProviderSummary).")
                } else {
                    val msg = "initial warm-up returned empty token"
                    if (firstAppCheckFailureDetail == null) firstAppCheckFailureDetail = msg
                    lastAppCheckErrorDetail = msg
                    Log.w(TAG, "Initial App Check warm-up returned empty token ($activeAppCheckProviderSummary).")
                }
            }
            .addOnFailureListener { err ->
                val detail = formatAppCheckThrowable(err)
                if (firstAppCheckFailureDetail == null || (isThrottleError(firstAppCheckFailureDetail) && !isThrottleError(detail))) {
                    firstAppCheckFailureDetail = detail
                }
                lastAppCheckErrorDetail = detail
                Log.e(TAG, "Initial App Check token warm-up failed ($activeAppCheckProviderSummary): $detail", err)
            }
    } catch (e: Throwable) {
        val detail = formatAppCheckThrowable(e)
        if (firstAppCheckFailureDetail == null) firstAppCheckFailureDetail = detail
        lastAppCheckErrorDetail = detail
        Log.e(TAG, "Failed to start initial App Check token warm-up", e)
    }
}

/**
 * Ensures FirebaseApp and Firebase App Check are initialized safely.
 * Returns true if the default FirebaseApp is ready for use, or false if the APK was built
 * without a valid google-services.json configuration.
 */
fun configureAppCheck(context: Context, intent: Intent?): Boolean {
    val app = try {
        val existing = FirebaseApp.getApps(context)
        if (existing.isNotEmpty()) {
            FirebaseApp.getInstance()
        } else {
            FirebaseApp.initializeApp(context)
        }
    } catch (e: Throwable) {
        Log.e(TAG, "Failed to initialize default FirebaseApp", e)
        null
    }

    if (app == null) {
        Log.e(
            TAG,
            "FirebaseApp is not initialized. Verify app/google-services.json was present at build time."
        )
        return false
    }

    try {
        val persistenceKey = app.persistenceKey
        val debugPrefs = context.getSharedPreferences(
            "$DEBUG_STORE_PREFIX$persistenceKey",
            Context.MODE_PRIVATE
        )
        val debugToken = intent?.getStringExtra(DEBUG_TOKEN_EXTRA)
        val hasFreshDebugIntent = BuildConfig.DEBUG && !debugToken.isNullOrEmpty()
        if (hasFreshDebugIntent) {
            // Synchronous commit() is required before DebugAppCheckProviderFactory reads it.
            debugPrefs.edit()
                .putString(DEBUG_SECRET_KEY, debugToken)
                .putBoolean(DEBUG_TOKEN_FROM_INTENT_KEY, true)
                .commit()
            Log.d(TAG, "App Check debug secret configured successfully.")
        }

        // Avoid re-installing the App Check provider on rotation/Activity recreation, which wipes cached tokens.
        if (providerInstalled.get() && !hasFreshDebugIntent) {
            return true
        }

        val hasConfiguredDebugSecret = BuildConfig.DEBUG && (
            !debugToken.isNullOrEmpty() || (
                debugPrefs.getBoolean(DEBUG_TOKEN_FROM_INTENT_KEY, false) &&
                    !debugPrefs.getString(DEBUG_SECRET_KEY, null).isNullOrEmpty()
                )
            )

        val projectTag = app.options.projectId.orEmpty().ifBlank { "unknown" }
        val appIdSuffix = app.options.applicationId.takeLast(10).ifBlank { "none" }
        val appMeta = "proj=$projectTag, app=…$appIdSuffix"

        if (hasConfiguredDebugSecret) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "Debug($appMeta)"
            Log.d(TAG, "DebugAppCheckProviderFactory installed ($appMeta).")
            warmUpAppCheckOnce()
        } else if (projectTag == DUETODAY_PROD_PROJECT_ID) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                WorkerAppCheckProviderFactory(WORKER_APP_CHECK_ENDPOINT)
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "WorkerCustom($appMeta)"
            Log.d(TAG, "WorkerAppCheckProviderFactory installed ($appMeta).")
            if (FirebaseAuth.getInstance(app).currentUser != null) {
                warmUpAppCheckOnce()
            }
        } else {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                PlayIntegrityAppCheckProviderFactory.getInstance()
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "PlayIntegrity($appMeta)"
            Log.d(TAG, "PlayIntegrityAppCheckProviderFactory installed ($appMeta).")
            warmUpAppCheckOnce()
        }
    } catch (e: Throwable) {
        activeAppCheckProviderSummary = "init_error:${e.javaClass.simpleName}"
        Log.e(TAG, "Failed to initialize Firebase App Check", e)
    }

    return true
}

data class AppCheckRefreshResult(
    val tokenObtained: Boolean,
    val diagnostic: String
)

/**
 * Checks or refreshes the Firebase App Check token for AI calls without spamming force-refresh
 * into Firebase SDK's "Too many attempts." backoff, and preserves the original underlying error
 * if backoff is active.
 */
suspend fun refreshAppCheckTokenForAi(timeoutMs: Long = 10_000L): AppCheckRefreshResult {
    if (!providerInstalled.get()) {
        return AppCheckRefreshResult(
            tokenObtained = false,
            diagnostic = "provider=$activeAppCheckProviderSummary (uninitialized)"
        )
    }
    val cachedAttempt = try {
        val result = withTimeout(timeoutMs) {
            FirebaseAppCheck.getInstance().getAppCheckToken(false).await()
        }
        result.token.takeIf { it.isNotBlank() }
    } catch (e: TimeoutCancellationException) {
        val prior = firstAppCheckFailureDetail
        val extra = if (prior != null) " | first_err=$prior" else ""
        return AppCheckRefreshResult(
            tokenObtained = false,
            diagnostic = "provider=$activeAppCheckProviderSummary timed out after ${timeoutMs / 1000}s$extra"
        )
    } catch (e: Exception) {
        val detail = formatAppCheckThrowable(e)
        lastAppCheckErrorDetail = detail
        if (firstAppCheckFailureDetail == null || (isThrottleError(firstAppCheckFailureDetail) && !isThrottleError(detail))) {
            firstAppCheckFailureDetail = detail
        }
        val rootCause = firstAppCheckFailureDetail?.takeIf { !isThrottleError(it) && isThrottleError(detail) }
        val diag = if (rootCause != null) {
            "provider=$activeAppCheckProviderSummary: $rootCause (throttled: $detail)"
        } else {
            "provider=$activeAppCheckProviderSummary: $detail"
        }
        Log.e(TAG, "App Check token check failed ($diag)", e)
        return AppCheckRefreshResult(tokenObtained = false, diagnostic = diag)
    }

    return try {
        val result = withTimeout(timeoutMs) {
            FirebaseAppCheck.getInstance().getAppCheckToken(true).await()
        }
        val token = result.token
        if (token.isNotBlank()) {
            firstAppCheckFailureDetail = null
            lastAppCheckErrorDetail = null
            AppCheckRefreshResult(
                tokenObtained = true,
                diagnostic = "provider=$activeAppCheckProviderSummary (refreshed=${token != cachedAttempt})"
            )
        } else {
            AppCheckRefreshResult(
                tokenObtained = false,
                diagnostic = "provider=$activeAppCheckProviderSummary returned empty token"
            )
        }
    } catch (e: TimeoutCancellationException) {
        AppCheckRefreshResult(
            tokenObtained = false,
            diagnostic = "provider=$activeAppCheckProviderSummary refresh timed out after ${timeoutMs / 1000}s"
        )
    } catch (e: Exception) {
        val detail = formatAppCheckThrowable(e)
        lastAppCheckErrorDetail = detail
        if (firstAppCheckFailureDetail == null || (isThrottleError(firstAppCheckFailureDetail) && !isThrottleError(detail))) {
            firstAppCheckFailureDetail = detail
        }
        val rootCause = firstAppCheckFailureDetail?.takeIf { !isThrottleError(it) && isThrottleError(detail) }
        val diag = if (rootCause != null) {
            "provider=$activeAppCheckProviderSummary: $rootCause (throttled: $detail)"
        } else {
            "provider=$activeAppCheckProviderSummary: $detail"
        }
        Log.e(TAG, "App Check token refresh failed ($diag)", e)
        AppCheckRefreshResult(tokenObtained = false, diagnostic = diag)
    }
}
