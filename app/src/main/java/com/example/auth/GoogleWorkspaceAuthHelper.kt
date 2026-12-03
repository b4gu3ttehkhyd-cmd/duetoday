package com.example.auth

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await

private const val TAG = "WorkspaceAuth"

object GoogleWorkspaceAuthHelper {

    const val SCOPE_CALENDAR = "https://www.googleapis.com/auth/calendar"
    const val SCOPE_TASKS = "https://www.googleapis.com/auth/tasks"

    private val requestedScopes = listOf(
        Scope(SCOPE_CALENDAR),
        Scope(SCOPE_TASKS)
    )

    private fun buildRequest(): AuthorizationRequest {
        return AuthorizationRequest.builder()
            .setRequestedScopes(requestedScopes)
            .build()
    }

    /**
     * Silently retrieves an OAuth access token if the user has already granted Calendar & Tasks
     * permissions. Returns null if interactive consent is required.
     */
    suspend fun getAccessTokenSilently(context: Context): String? {
        return try {
            val result = Identity.getAuthorizationClient(context)
                .authorize(buildRequest())
                .await()
            if (result.hasResolution()) {
                null
            } else {
                result.accessToken?.takeIf { it.isNotBlank() }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Silent workspace authorization check failed: ${e.message}")
            null
        }
    }

    /**
     * Requests Google Calendar & Google Tasks authorization interactively if needed, or returns
     * the access token immediately if already authorized.
     */
    fun authorizeOrLaunchConsent(
        context: Context,
        consentLauncher: ActivityResultLauncher<IntentSenderRequest>,
        onAccessTokenReady: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        val activity = context.findActivity()
        if (activity == null) {
            onError("Unable to open Google permission dialog right now.")
            return
        }
        Identity.getAuthorizationClient(activity)
            .authorize(buildRequest())
            .addOnSuccessListener { result ->
                val pendingIntent = result.pendingIntent
                if (result.hasResolution() && pendingIntent != null) {
                    try {
                        consentLauncher.launch(
                            IntentSenderRequest.Builder(pendingIntent.intentSender).build()
                        )
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to launch Google Workspace consent UI", e)
                        onError(e.localizedMessage ?: "Couldn't open Google permission screen.")
                    }
                } else {
                    val token = result.accessToken
                    if (!token.isNullOrBlank()) {
                        onAccessTokenReady(token)
                    } else {
                        onError("Google authorization did not return an access token.")
                    }
                }
            }
            .addOnFailureListener { e ->
                Log.e(TAG, "Workspace authorization failed", e)
                onError(e.localizedMessage ?: "Google Calendar & Tasks authorization failed.")
            }
    }

    fun extractTokenFromConsentResult(context: Context, data: Intent?): String? {
        if (data == null) return null
        return try {
            val authResult = Identity.getAuthorizationClient(context)
                .getAuthorizationResultFromIntent(data)
            authResult.accessToken?.takeIf { it.isNotBlank() }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse authorization consent result", e)
            null
        }
    }

    private tailrec fun Context.findActivity(): Activity? = when (this) {
        is Activity -> this
        is ContextWrapper -> baseContext.findActivity()
        else -> null
    }
}
