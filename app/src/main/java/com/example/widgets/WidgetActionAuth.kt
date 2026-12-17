package com.example.widgets

import android.content.Context
import com.example.data.security.SecureCredentialsStore
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.auth
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Cryptographic ownership & per-record action authorization for DueToday home screen widgets.
 *
 * Every interactive widget button and scrollable ListView fill-in intent is signed with an
 * app-private HMAC-SHA256 token bound to (ownerUid, appWidgetId, widgetKind, action, targetId).
 * The secret is rotated on sign-out and account switch so stale launcher PendingIntents or
 * mutable ListView fill-in templates from a prior session can never mutate or publish data.
 */
object WidgetActionAuth {

    private const val PREFS_NAME = "duetoday_widget_action_auth"
    private const val KEY_HMAC_SECRET = "hmac_secret_hex"
    private const val HMAC_ALGORITHM = "HmacSHA256"

    private val secureRandom = SecureRandom()

    /**
     * Returns the signed-in Firebase UID only if Firebase is initialized, a user is signed in,
     * AND local on-device Room/credentials data is owned by that exact same UID.
     * Fails closed (returns null) when signed out or during an unisolated account switch.
     */
    fun resolveVerifiedOwnerUid(context: Context): String? {
        val appContext = context.applicationContext
        val firebaseUid = runCatching {
            if (FirebaseApp.getApps(appContext).isEmpty()) return null
            Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() }
        }.getOrNull() ?: return null

        val localOwnerUid = runCatching {
            SecureCredentialsStore(appContext).getDataOwnerUid()?.takeIf { it.isNotBlank() }
        }.getOrNull() ?: return null

        return if (firebaseUid == localOwnerUid) firebaseUid else null
    }

    /**
     * Rotates the app-private HMAC secret so all previously issued widget PendingIntents and
     * ListView fill-in tokens become permanently invalid after sign-out or account switch.
     */
    fun rotateSecret(context: Context) {
        val bytes = ByteArray(32)
        secureRandom.nextBytes(bytes)
        val hex = bytes.toHexString()
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_HMAC_SECRET, hex)
            .apply()
    }

    fun signAction(
        context: Context,
        ownerUid: String,
        appWidgetId: Int,
        kindId: String,
        action: String,
        targetId: String = ""
    ): String {
        val secret = getOrCreateSecretBytes(context)
        return computeHmac(secret, ownerUid, appWidgetId, kindId, action, targetId)
    }

    fun verifyAction(
        context: Context,
        ownerUid: String,
        appWidgetId: Int,
        kindId: String,
        action: String,
        targetId: String = "",
        providedToken: String?
    ): Boolean {
        val cleanProvided = providedToken?.trim().orEmpty()
        if (cleanProvided.length != 64 || ownerUid.isBlank()) return false
        val secret = getOrCreateSecretBytes(context)
        val expected = computeHmac(secret, ownerUid, appWidgetId, kindId, action, targetId)
        return MessageDigest.isEqual(
            expected.toByteArray(Charsets.UTF_8),
            cleanProvided.toByteArray(Charsets.UTF_8)
        )
    }

    internal fun computeHmac(
        secretBytes: ByteArray,
        ownerUid: String,
        appWidgetId: Int,
        kindId: String,
        action: String,
        targetId: String
    ): String {
        val payload = "v1|$ownerUid|$appWidgetId|$kindId|$action|$targetId"
        val mac = Mac.getInstance(HMAC_ALGORITHM)
        mac.init(SecretKeySpec(secretBytes, HMAC_ALGORITHM))
        return mac.doFinal(payload.toByteArray(Charsets.UTF_8)).toHexString()
    }

    private fun getOrCreateSecretBytes(context: Context): ByteArray {
        val prefs = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existingHex = prefs.getString(KEY_HMAC_SECRET, null)
        if (!existingHex.isNullOrBlank() && existingHex.length == 64) {
            runCatching { return existingHex.hexToByteArray() }
        }
        val fresh = ByteArray(32)
        secureRandom.nextBytes(fresh)
        prefs.edit().putString(KEY_HMAC_SECRET, fresh.toHexString()).apply()
        return fresh
    }

    private fun ByteArray.toHexString(): String = joinToString("") { "%02x".format(it) }

    private fun String.hexToByteArray(): ByteArray {
        require(length % 2 == 0)
        return ByteArray(length / 2) { idx ->
            substring(idx * 2, idx * 2 + 2).toInt(16).toByte()
        }
    }
}
