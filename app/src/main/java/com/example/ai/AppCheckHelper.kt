package com.example.ai

import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.BuildConfig
import com.example.R
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.recaptcha.RecaptchaAppCheckProviderFactory
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import java.util.concurrent.atomic.AtomicBoolean

private const val TAG = "AppCheckInit"

private const val DEBUG_TOKEN_EXTRA = "FIREBASE_APPCHECK_DEBUG_TOKEN"
private const val DEBUG_STORE_PREFIX = "com.google.firebase.appcheck.debug.store."
private const val DEBUG_SECRET_KEY = "com.google.firebase.appcheck.debug.DEBUG_SECRET"
private const val DEBUG_TOKEN_FROM_INTENT_KEY = "com.example.ai.DEBUG_TOKEN_FROM_INTENT"
private const val RECAPTCHA_SITE_KEY_RES = "recaptcha_site_key"

private val providerInstalled = AtomicBoolean(false)

@Volatile
var activeAppCheckProviderSummary: String = "uninitialized"
    private set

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

        val recaptchaSiteKey = run {
            val resId = context.resources.getIdentifier(
                RECAPTCHA_SITE_KEY_RES,
                "string",
                context.packageName
            )
            val fromIdentifier = if (resId != 0) context.getString(resId).trim() else ""
            fromIdentifier.ifEmpty {
                runCatching { context.getString(R.string.recaptcha_site_key).trim() }.getOrDefault("")
            }
        }

        if (hasConfiguredDebugSecret) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "Debug"
            Log.d(TAG, "DebugAppCheckProviderFactory installed.")
        } else if (recaptchaSiteKey.isNotEmpty()) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                RecaptchaAppCheckProviderFactory.getInstance(recaptchaSiteKey)
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "reCAPTCHA(${recaptchaSiteKey.take(10)}…)"
            Log.d(TAG, "RecaptchaAppCheckProviderFactory installed.")
        } else if (BuildConfig.DEBUG) {
            Log.w(TAG, "No debug token or recaptcha_site_key found; falling back to DebugAppCheckProviderFactory.")
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
            providerInstalled.set(true)
            activeAppCheckProviderSummary = "DebugFallback"
        } else {
            activeAppCheckProviderSummary = "missing_recaptcha_site_key"
            Log.e(TAG, "recaptcha_site_key string resource not found or blank.")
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
 * Forces a fresh App Check token fetch to recover from stale/pre-enforcement tokens
 * and returns a clear diagnostic message if client attestation fails.
 */
suspend fun refreshAppCheckTokenForAi(timeoutMs: Long = 10_000L): AppCheckRefreshResult {
    return try {
        val result = withTimeout(timeoutMs) {
            FirebaseAppCheck.getInstance().getAppCheckToken(true).await()
        }
        val token = result.token
        if (token.isNotBlank()) {
            AppCheckRefreshResult(
                tokenObtained = true,
                diagnostic = "provider=$activeAppCheckProviderSummary"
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
            diagnostic = "provider=$activeAppCheckProviderSummary timed out after ${timeoutMs / 1000}s"
        )
    } catch (e: Exception) {
        val detail = e.localizedMessage ?: e.javaClass.simpleName
        Log.e(TAG, "App Check token refresh failed ($activeAppCheckProviderSummary)", e)
        AppCheckRefreshResult(
            tokenObtained = false,
            diagnostic = "provider=$activeAppCheckProviderSummary: $detail"
        )
    }
}
