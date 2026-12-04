package com.example.ai

import android.content.Context
import android.content.Intent
import android.util.Log
import com.example.BuildConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.recaptcha.RecaptchaAppCheckProviderFactory

private const val TAG = "AppCheckInit"

private const val DEBUG_TOKEN_EXTRA = "FIREBASE_APPCHECK_DEBUG_TOKEN"
private const val DEBUG_STORE_PREFIX = "com.google.firebase.appcheck.debug.store."
private const val DEBUG_SECRET_KEY = "com.google.firebase.appcheck.debug.DEBUG_SECRET"
private const val DEBUG_TOKEN_FROM_INTENT_KEY = "com.example.ai.DEBUG_TOKEN_FROM_INTENT"
private const val RECAPTCHA_SITE_KEY_RES = "recaptcha_site_key"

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
        if (BuildConfig.DEBUG && !debugToken.isNullOrEmpty()) {
            // Synchronous commit() is required before DebugAppCheckProviderFactory reads it.
            debugPrefs.edit()
                .putString(DEBUG_SECRET_KEY, debugToken)
                .putBoolean(DEBUG_TOKEN_FROM_INTENT_KEY, true)
                .commit()
            Log.d(TAG, "App Check debug secret configured successfully.")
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
            if (resId != 0) context.getString(resId).trim() else ""
        }

        if (hasConfiguredDebugSecret) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
            Log.d(TAG, "DebugAppCheckProviderFactory installed.")
        } else if (recaptchaSiteKey.isNotEmpty()) {
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                RecaptchaAppCheckProviderFactory.getInstance(recaptchaSiteKey)
            )
            Log.d(TAG, "RecaptchaAppCheckProviderFactory installed.")
        } else if (BuildConfig.DEBUG) {
            Log.w(TAG, "No debug token or recaptcha_site_key found; falling back to DebugAppCheckProviderFactory.")
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(
                DebugAppCheckProviderFactory.getInstance()
            )
        } else {
            Log.e(TAG, "recaptcha_site_key string resource not found or blank.")
        }
    } catch (e: Throwable) {
        Log.e(TAG, "Failed to initialize Firebase App Check", e)
    }

    return true
}
