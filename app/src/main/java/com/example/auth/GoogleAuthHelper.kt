package com.example.auth

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import java.security.MessageDigest
import java.text.Normalizer
import java.util.Locale
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.example.ai.resetAppCheckForAuthTransition
import com.example.ai.warmUpAppCheckIfSignedIn
import com.google.android.gms.tasks.Task
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.AuthResult
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import com.google.firebase.auth.userProfileChangeRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

private const val TAG = "Auth"
private const val AUTO_SIGN_IN_TIMEOUT_MS = 3_000L
private const val CREDENTIAL_PICKER_TIMEOUT_MS = 35_000L
private const val AUTH_FIRST_ATTEMPT_TIMEOUT_MS = 8_000L
private const val AUTH_RETRY_ATTEMPT_TIMEOUT_MS = 10_000L
private const val AUTH_NETWORK_TIMEOUT_MS = 15_000L
private const val SIGN_OUT_CLEANUP_TIMEOUT_MS = 4_000L
private const val SIGN_OUT_CLEAR_TIMEOUT_MS = 2_500L
private const val MAX_EMAIL_LENGTH = 254
private const val MAX_EMAIL_LOCAL_LENGTH = 64
private const val MIN_PASSWORD_LENGTH = 6
private const val MAX_PASSWORD_LENGTH = 1_024
private const val MAX_DISPLAY_NAME_LENGTH = 80
private val INVISIBLE_OR_BIDI_REGEX = Regex("[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u206F\\uFEFF]")
private val ASCII_EMAIL_REGEX = Regex("^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\\.[a-z0-9-]+)+$")

internal fun canonicalizeAuthEmail(rawEmail: String): Result<String> {
    val normalized = Normalizer.normalize(rawEmail, Normalizer.Form.NFKC)
        .replace(INVISIBLE_OR_BIDI_REGEX, "")
        .trim()
        .lowercase(Locale.US)
    if (normalized.isEmpty()) {
        return Result.failure(IllegalArgumentException("Please enter a valid Gmail or email address."))
    }
    if (normalized.length > MAX_EMAIL_LENGTH) {
        return Result.failure(IllegalArgumentException("Email address is too long (max $MAX_EMAIL_LENGTH characters)."))
    }
    if (normalized.any { it.code > 0x7F }) {
        return Result.failure(IllegalArgumentException("Use standard ASCII letters and numbers in your email address."))
    }
    val atIdx = normalized.indexOf('@')
    if (atIdx <= 0 || atIdx != normalized.lastIndexOf('@') || atIdx > MAX_EMAIL_LOCAL_LENGTH) {
        return Result.failure(IllegalArgumentException("Please enter a valid Gmail or email address."))
    }
    if (!ASCII_EMAIL_REGEX.matches(normalized)) {
        return Result.failure(IllegalArgumentException("Please enter a valid Gmail or email address."))
    }
    return Result.success(normalized)
}

internal fun validateAuthPassword(password: String): Result<String> {
    if (password.length < MIN_PASSWORD_LENGTH) {
        return Result.failure(IllegalArgumentException("Password must be at least $MIN_PASSWORD_LENGTH characters."))
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
        return Result.failure(IllegalArgumentException("Password is too long (max $MAX_PASSWORD_LENGTH characters)."))
    }
    return Result.success(password)
}

internal fun sanitizeAuthDisplayName(rawName: String): String {
    return Normalizer.normalize(rawName, Normalizer.Form.NFKC)
        .replace(INVISIBLE_OR_BIDI_REGEX, "")
        .replace(Regex("\\s+"), " ")
        .trim()
        .take(MAX_DISPLAY_NAME_LENGTH)
}

private val signOutInFlight = AtomicBoolean(false)

@Volatile
private var activeSignOutBarrier: CompletableDeferred<Unit>? = null

fun FirebaseAuth.authStateFlow(): Flow<FirebaseUser?> = callbackFlow {
    val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
        trySend(firebaseAuth.currentUser)
    }
    addAuthStateListener(listener)
    awaitClose { removeAuthStateListener(listener) }
}

private suspend fun awaitSignOutSettled(maxWaitMs: Long = 2_500L) {
    val barrier = activeSignOutBarrier ?: return
    if (!barrier.isCompleted) {
        withTimeoutOrNull(maxWaitMs) {
            barrier.await()
        }
    }
}

/**
 * Awaits a Firebase Auth sign-in [Task] while also observing [FirebaseAuth.AuthStateListener].
 * If the Auth session becomes populated while the task callback lags, resumes immediately.
 */
private suspend fun awaitAuthTaskOrCurrentUser(
    auth: FirebaseAuth,
    startTask: () -> Task<AuthResult>
): FirebaseUser? = suspendCancellableCoroutine { cont ->
    val completed = AtomicBoolean(false)
    val authListener = FirebaseAuth.AuthStateListener { firebaseAuth ->
        val user = firebaseAuth.currentUser
        if (user != null && completed.compareAndSet(false, true)) {
            cont.resume(user)
        }
    }
    auth.addAuthStateListener(authListener)
    cont.invokeOnCancellation {
        completed.set(true)
        auth.removeAuthStateListener(authListener)
    }

    try {
        startTask().addOnCompleteListener { task ->
            auth.removeAuthStateListener(authListener)
            if (!completed.compareAndSet(false, true)) return@addOnCompleteListener
            if (task.isSuccessful) {
                cont.resume(task.result?.user ?: auth.currentUser)
            } else {
                val liveUser = auth.currentUser
                if (liveUser != null) {
                    cont.resume(liveUser)
                } else {
                    cont.resumeWithException(
                        task.exception ?: IllegalStateException("Firebase sign-in failed.")
                    )
                }
            }
        }
    } catch (e: Exception) {
        auth.removeAuthStateListener(authListener)
        if (completed.compareAndSet(false, true)) {
            cont.resumeWithException(e)
        }
    }
}

/**
 * Executes a Firebase Auth sign-in task (Google or Email/Password) with a snappy timeout and one
 * automatic retry so a stale post-sign-out keep-alive connection never leaves the UI stuck on
 * "Signing in…".
 */
private suspend fun executeFirebaseSignInWithRetry(
    operationLabel: String,
    startTask: () -> Task<AuthResult>
): FirebaseUser? {
    awaitSignOutSettled()
    val auth = Firebase.auth
    return try {
        withTimeout(AUTH_FIRST_ATTEMPT_TIMEOUT_MS) {
            awaitAuthTaskOrCurrentUser(auth, startTask)
        }
    } catch (_: TimeoutCancellationException) {
        auth.currentUser?.let { return it }
        Log.w(TAG, "First Firebase $operationLabel timed out after ${AUTH_FIRST_ATTEMPT_TIMEOUT_MS}ms; retrying once.")
        delay(250L)
        auth.currentUser?.let { return it }
        try {
            withTimeout(AUTH_RETRY_ATTEMPT_TIMEOUT_MS) {
                awaitAuthTaskOrCurrentUser(auth, startTask)
            }
        } catch (retryTimeout: TimeoutCancellationException) {
            auth.currentUser?.let { return it }
            throw retryTimeout
        }
    }
}

/**
 * Signs into Firebase Auth with a Google ID token, automatically retrying once if the first
 * attempt hits a stale keep-alive TCP socket timeout inside a long-lived process.
 */
private suspend fun signInFirebaseWithGoogleIdToken(idToken: String) {
    val credential = GoogleAuthProvider.getCredential(idToken, null)
    executeFirebaseSignInWithRetry("signInWithCredential") {
        Firebase.auth.signInWithCredential(credential)
    }
    warmUpAppCheckIfSignedIn()
}

/**
 * Silent Google auto sign-in for returning users using a single GetGoogleIdOption per request.
 * Returns the launched [Job] so interactive sign-in can cancel it immediately without overlapping
 * Credential Manager requests on the same Activity.
 */
fun attemptAutoSignIn(
    context: Context,
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit,
    onUnauthenticated: () -> Unit,
    scope: CoroutineScope
): Job? {
    if (signOutInFlight.get() || FirebaseApp.getApps(context).isEmpty()) {
        onUnauthenticated()
        return null
    }
    if (Firebase.auth.currentUser != null) {
        onAuthSuccess()
        return null
    }
    val clientId = getDefaultWebClientId(context)
    if (clientId == null) {
        onUnauthenticated()
        return null
    }
    val activity = context.findActivity()
    if (activity == null) {
        onUnauthenticated()
        return null
    }
    val googleIdOption = GetGoogleIdOption.Builder()
        .setFilterByAuthorizedAccounts(true)
        .setServerClientId(clientId)
        .setAutoSelectEnabled(true)
        .build()
    val request = GetCredentialRequest.Builder()
        .addCredentialOption(googleIdOption)
        .build()

    return scope.launch {
        var settled = false
        try {
            val activeCredentialManager = CredentialManager.create(activity)
            val cred = withTimeout(AUTO_SIGN_IN_TIMEOUT_MS) {
                activeCredentialManager.getCredential(activity, request).credential
            }
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                signInFirebaseWithGoogleIdToken(token)
                settled = true
                onAuthSuccess()
            } else {
                settled = true
                onUnauthenticated()
            }
        } catch (_: TimeoutCancellationException) {
            settled = true
            onUnauthenticated()
        } catch (e: CancellationException) {
            throw e
        } catch (_: NoCredentialException) {
            settled = true
            onUnauthenticated()
        } catch (_: Exception) {
            settled = true
            onUnauthenticated()
        } finally {
            if (!settled) {
                onUnauthenticated()
            }
        }
    }
}

/**
 * Interactive Google Sign-In using a single GetSignInWithGoogleOption per request (API 36 safe).
 */
fun onGoogleSignInClicked(
    context: Context,
    credentialManager: CredentialManager,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit,
    scope: CoroutineScope,
    onAuthCancelled: () -> Unit = {}
): Job? {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onAuthError("Firebase configuration missing: add app/google-services.json before building.")
        return null
    }
    val clientId = getDefaultWebClientId(context)
    if (clientId == null) {
        onAuthError("Google Sign-In configuration missing: add app/google-services.json before building")
        return null
    }
    val activity = context.findActivity()
    if (activity == null) {
        onAuthError("Unable to open Google Sign-In right now. Please try again.")
        return null
    }

    val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
    val request = GetCredentialRequest.Builder()
        .addCredentialOption(signInOption)
        .build()

    return scope.launch {
        val startMs = System.currentTimeMillis()
        var settled = false
        try {
            awaitSignOutSettled()
            // Create an Activity-scoped CredentialManager instance so no stale post-sign-out
            // binder state from a previous session can stall the Google account picker.
            val activeCredentialManager = CredentialManager.create(activity)
            val cred = withTimeout(CREDENTIAL_PICKER_TIMEOUT_MS) {
                activeCredentialManager.getCredential(activity, request).credential
            }
            if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                signInFirebaseWithGoogleIdToken(token)
                settled = true
                onAuthSuccess()
            } else {
                settled = true
                onAuthError("Unexpected credential type returned by Google Sign-In.")
            }
        } catch (_: TimeoutCancellationException) {
            if (Firebase.auth.currentUser != null) {
                settled = true
                onAuthSuccess()
            } else {
                settled = true
                onAuthError("Google sign-in timed out. Tap Continue with Google to retry, or use Gmail & Password.")
            }
        } catch (e: NoCredentialException) {
            Log.w(TAG, "No Google credential available: ${e.message}", e)
            settled = true
            onAuthError(buildOAuthConfigDiagnostic(context, e.message, "No Google account available"))
        } catch (e: GetCredentialCancellationException) {
            val elapsedMs = System.currentTimeMillis() - startMs
            val msg = e.message.orEmpty()
            Log.w(TAG, "Google Sign-In flow cancelled/rejected after ${elapsedMs}ms: $msg", e)
            settled = true
            if (isDeveloperConfigError(msg) || elapsedMs < 600L) {
                onAuthError(buildOAuthConfigDiagnostic(context, msg, "signing certificate mismatch"))
            } else {
                onAuthCancelled()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val msg = e.localizedMessage ?: e.message.orEmpty()
            Log.e(TAG, "Google Sign-In failed: $msg", e)
            settled = true
            if (isDeveloperConfigError(msg)) {
                onAuthError(buildOAuthConfigDiagnostic(context, msg, "OAuth SHA-1 mismatch"))
            } else {
                onAuthError(msg.ifBlank { "Sign in with Google failed. Please try again." })
            }
        } finally {
            if (!settled) {
                onAuthCancelled()
            }
        }
    }
}

private fun isDeveloperConfigError(message: String): Boolean =
    message.contains("28444", ignoreCase = true) ||
        message.contains("developer console", ignoreCase = true) ||
        message.contains("SHA", ignoreCase = true) ||
        message.contains("reauth", ignoreCase = true) ||
        message.contains("blocked", ignoreCase = true)

private fun buildOAuthConfigDiagnostic(
    context: Context,
    rawMessage: String?,
    fallbackReason: String
): String {
    val sha1 = getApkSigningSha1(context) ?: "unknown"
    val projectId = try {
        FirebaseApp.getInstance().options.projectId.orEmpty().ifBlank { "unknown" }
    } catch (_: Exception) {
        "unknown"
    }
    val reason = rawMessage?.takeIf { it.isNotBlank() } ?: fallbackReason
    return "$reason. Add this APK's SHA-1 ($sha1) to Firebase Console -> $projectId -> " +
        "Project settings -> ${context.packageName} -> Add fingerprint."
}

@Suppress("DEPRECATION")
private fun getApkSigningSha1(context: Context): String? = try {
    val pm = context.packageManager
    val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val pkg = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
        val info = pkg.signingInfo
        if (info?.hasMultipleSigners() == true) info.apkContentsSigners else info?.signingCertificateHistory
    } else {
        pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES).signatures
    }
    val certBytes = signatures?.firstOrNull()?.toByteArray() ?: return null
    val digest = MessageDigest.getInstance("SHA-1").digest(certBytes)
    digest.joinToString(":") { "%02X".format(it) }
} catch (e: Exception) {
    Log.w(TAG, "Could not inspect APK signing certificate: ${e.message}")
    null
}

/**
 * Safe sign-out flow: tears down active resources, clears App Check and Credential Manager state
 * inside NonCancellable, marks sign-out state BEFORE calling Firebase.auth.signOut() so AuthScreen
 * never races with silent auto sign-in, and signals completion via a barrier for subsequent sign-in.
 */
fun signOutGoogle(
    credentialManager: CredentialManager,
    scope: CoroutineScope,
    onSignOutStarted: () -> Unit = {},
    onBeforeSignOut: suspend () -> Unit = {},
    onSignOutComplete: () -> Unit = {}
) {
    if (!signOutInFlight.compareAndSet(false, true)) return
    val barrier = CompletableDeferred<Unit>()
    activeSignOutBarrier = barrier
    onSignOutStarted()

    scope.launch {
        withContext(NonCancellable) {
            try {
                try {
                    withTimeoutOrNull(SIGN_OUT_CLEANUP_TIMEOUT_MS) {
                        onBeforeSignOut()
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Pre-sign-out cleanup warning: ${e.message}")
                }
                resetAppCheckForAuthTransition()
                try {
                    withTimeoutOrNull(SIGN_OUT_CLEAR_TIMEOUT_MS) {
                        credentialManager.clearCredentialState(ClearCredentialStateRequest())
                    }
                } catch (e: Exception) {
                    Log.w(TAG, "Failed to clear credential state: ${e.message}")
                }
            } finally {
                runCatching { Firebase.auth.signOut() }
                barrier.complete(Unit)
                signOutInFlight.set(false)
                onSignOutComplete()
            }
        }
    }
}

/**
 * Signs in with an email (e.g. Gmail) and password credential so students on school networks
 * blocking Google OAuth can still access their synced DueToday account.
 */
fun signInWithEmailCredential(
    context: Context,
    email: String,
    password: String,
    scope: CoroutineScope,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit
): Job? {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onAuthError("Firebase configuration missing: add app/google-services.json before building.")
        return null
    }
    val cleanEmail = canonicalizeAuthEmail(email).getOrElse {
        onAuthError(it.message ?: "Please enter a valid Gmail or email address.")
        return null
    }
    val validPassword = validateAuthPassword(password).getOrElse {
        onAuthError(it.message ?: "Password must be at least 6 characters.")
        return null
    }

    return scope.launch {
        var settled = false
        try {
            executeFirebaseSignInWithRetry("signInWithEmailAndPassword") {
                Firebase.auth.signInWithEmailAndPassword(cleanEmail, validPassword)
            }
            warmUpAppCheckIfSignedIn()
            settled = true
            onAuthSuccess()
        } catch (_: TimeoutCancellationException) {
            if (Firebase.auth.currentUser != null) {
                settled = true
                onAuthSuccess()
            } else {
                settled = true
                onAuthError("Sign-in timed out. Check your internet connection and tap Sign In again.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Email credential sign-in failed: ${e.message}", e)
            settled = true
            onAuthError(friendlyEmailAuthError(e))
        } finally {
            if (!settled) {
                onAuthError("Sign-in was cancelled. Tap Sign In to try again.")
            }
        }
    }
}

/**
 * Creates a new Firebase Auth account with email (Gmail) and password.
 */
fun createAccountWithEmail(
    context: Context,
    email: String,
    password: String,
    displayName: String,
    scope: CoroutineScope,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit
): Job? {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onAuthError("Firebase configuration missing: add app/google-services.json before building.")
        return null
    }
    val cleanEmail = canonicalizeAuthEmail(email).getOrElse {
        onAuthError(it.message ?: "Please enter a valid Gmail or email address.")
        return null
    }
    val validPassword = validateAuthPassword(password).getOrElse {
        onAuthError(it.message ?: "Password must be at least 6 characters.")
        return null
    }
    val cleanName = sanitizeAuthDisplayName(displayName)

    return scope.launch {
        var settled = false
        try {
            val user = executeFirebaseSignInWithRetry("createUserWithEmailAndPassword") {
                Firebase.auth.createUserWithEmailAndPassword(cleanEmail, validPassword)
            } ?: Firebase.auth.currentUser
            if (cleanName.isNotEmpty() && user != null) {
                runCatching {
                    withTimeout(6_000L) {
                        user.updateProfile(userProfileChangeRequest { this.displayName = cleanName }).await()
                    }
                }
            }
            warmUpAppCheckIfSignedIn()
            settled = true
            onAuthSuccess()
        } catch (_: TimeoutCancellationException) {
            if (Firebase.auth.currentUser != null) {
                settled = true
                onAuthSuccess()
            } else {
                settled = true
                onAuthError("Account creation timed out. Check your internet connection and try again.")
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Email account creation failed: ${e.message}", e)
            settled = true
            onAuthError(friendlyEmailAuthError(e))
        } finally {
            if (!settled) {
                onAuthError("Account creation was cancelled. Please try again.")
            }
        }
    }
}

/**
 * Sends a Firebase password reset / setup link to the user's email address.
 * For existing Google Sign-In users, completing this link adds a password to the exact same UID.
 */
fun sendPasswordSetupEmail(
    context: Context,
    email: String,
    scope: CoroutineScope,
    onSuccess: () -> Unit,
    onError: (String) -> Unit
) {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onError("Firebase configuration missing: add app/google-services.json before building.")
        return
    }
    val cleanEmail = canonicalizeAuthEmail(email).getOrElse {
        onError("Enter a valid Gmail or email address first so we know where to send the link.")
        return
    }

    scope.launch {
        var settled = false
        try {
            withTimeout(AUTH_NETWORK_TIMEOUT_MS) {
                Firebase.auth.sendPasswordResetEmail(cleanEmail).await()
            }
            settled = true
            onSuccess()
        } catch (_: TimeoutCancellationException) {
            settled = true
            onError("Request timed out. Check your internet connection and try again.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Password setup email failed: ${e.message}", e)
            settled = true
            onError(friendlyEmailAuthError(e))
        } finally {
            if (!settled) {
                onError("Request was interrupted. Please try again.")
            }
        }
    }
}

private const val EMAIL_LINK_PREFS = "duetoday_email_link_auth"
private const val KEY_PENDING_EMAIL_LINK_ADDR = "pending_email_link_addr"

/**
 * Sends a passwordless one-time sign-in link to the student's email via Firebase Auth.
 */
fun sendOneTimeSignInLinkEmail(
    context: Context,
    email: String,
    scope: CoroutineScope,
    onSuccess: () -> Unit,
    onError: (String) -> Unit
) {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onError("Firebase configuration missing: add app/google-services.json before building.")
        return
    }
    val cleanEmail = canonicalizeAuthEmail(email).getOrElse {
        onError("Enter a valid Gmail or school email address first.")
        return
    }
    scope.launch {
        var settled = false
        try {
            val settings = com.google.firebase.auth.ActionCodeSettings.newBuilder()
                .setUrl("https://duetodays.com/?emailSignIn=1")
                .setHandleCodeInApp(true)
                .setAndroidPackageName(context.packageName, false, null)
                .build()
            withTimeout(AUTH_NETWORK_TIMEOUT_MS) {
                Firebase.auth.sendSignInLinkToEmail(cleanEmail, settings).await()
            }
            context.applicationContext
                .getSharedPreferences(EMAIL_LINK_PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_PENDING_EMAIL_LINK_ADDR, cleanEmail)
                .apply()
            settled = true
            onSuccess()
        } catch (_: TimeoutCancellationException) {
            settled = true
            onError("Request timed out. Check your internet connection and try again.")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "One-time sign-in link failed: ${e.message}", e)
            settled = true
            onError(friendlyEmailAuthError(e))
        } finally {
            if (!settled) {
                onError("Request was interrupted. Please try again.")
            }
        }
    }
}

fun getPendingSignInLinkEmail(context: Context): String? =
    context.applicationContext
        .getSharedPreferences(EMAIL_LINK_PREFS, Context.MODE_PRIVATE)
        .getString(KEY_PENDING_EMAIL_LINK_ADDR, null)
        ?.trim()
        ?.takeIf { it.isNotEmpty() }

fun clearPendingSignInLinkEmail(context: Context) {
    context.applicationContext
        .getSharedPreferences(EMAIL_LINK_PREFS, Context.MODE_PRIVATE)
        .edit()
        .remove(KEY_PENDING_EMAIL_LINK_ADDR)
        .apply()
}

fun completeOneTimeEmailLinkSignIn(
    context: Context,
    email: String,
    emailLink: String,
    scope: CoroutineScope,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit
): Job? {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onAuthError("Firebase configuration missing.")
        return null
    }
    val cleanEmail = canonicalizeAuthEmail(email).getOrElse {
        onAuthError(it.message ?: "Please enter the email address where you received the link.")
        return null
    }
    if (!Firebase.auth.isSignInWithEmailLink(emailLink)) {
        onAuthError("That sign-in link is invalid or expired. Request a new one-time link.")
        return null
    }
    return scope.launch {
        var settled = false
        try {
            executeFirebaseSignInWithRetry("signInWithEmailLink") {
                Firebase.auth.signInWithEmailLink(cleanEmail, emailLink)
            }
            clearPendingSignInLinkEmail(context)
            warmUpAppCheckIfSignedIn()
            settled = true
            onAuthSuccess()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Completing email link sign-in failed: ${e.message}", e)
            settled = true
            onAuthError(friendlyEmailAuthError(e))
        } finally {
            if (!settled) {
                onAuthError("Sign-in link verification was interrupted. Please try again.")
            }
        }
    }
}

fun currentUserHasPasswordLogin(): Boolean {
    val user = try {
        Firebase.auth.currentUser
    } catch (_: Exception) {
        null
    } ?: return false
    return user.providerData.any { it.providerId == EmailAuthProvider.PROVIDER_ID }
}

/**
 * Links an email/password credential onto the currently signed-in account so school login
 * preserves the exact same UID and synced Firestore workspace.
 */
fun linkPasswordToCurrentAccount(
    context: Context,
    password: String,
    scope: CoroutineScope,
    onSuccess: () -> Unit,
    onError: (String) -> Unit
) {
    if (FirebaseApp.getApps(context).isEmpty()) {
        onError("Firebase configuration missing.")
        return
    }
    val user = Firebase.auth.currentUser
    val email = user?.email?.trim().orEmpty()
    if (user == null || email.isBlank()) {
        onError("Sign in with an email address first.")
        return
    }
    val validPassword = validateAuthPassword(password).getOrElse {
        onError(it.message ?: "Password must be at least 6 characters.")
        return
    }

    scope.launch {
        try {
            val credential = EmailAuthProvider.getCredential(email, validPassword)
            try {
                user.linkWithCredential(credential).await()
            } catch (recentErr: Exception) {
                val isRecentLoginRequired = recentErr is FirebaseAuthRecentLoginRequiredException ||
                    (recentErr as? FirebaseAuthException)?.errorCode
                        .equals("ERROR_REQUIRES_RECENT_LOGIN", ignoreCase = true)
                if (!isRecentLoginRequired) throw recentErr

                val activity = context.findActivity()
                    ?: throw recentErr
                val clientId = getDefaultWebClientId(context)
                    ?: throw recentErr
                val credentialManager = CredentialManager.create(context)
                val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(signInOption)
                    .build()
                val cred = credentialManager.getCredential(activity, request).credential
                if (cred is CustomCredential && cred.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                    user.reauthenticate(GoogleAuthProvider.getCredential(token, null)).await()
                    user.linkWithCredential(credential).await()
                } else {
                    throw recentErr
                }
            }
            onSuccess()
        } catch (e: CancellationException) {
            throw e
        } catch (e: GetCredentialCancellationException) {
            onError("Google verification was cancelled. Tap Save Password again to finish.")
        } catch (e: Exception) {
            Log.e(TAG, "Linking password failed: ${e.message}", e)
            onError(friendlyEmailAuthError(e))
        }
    }
}

private fun friendlyEmailAuthError(error: Exception): String {
    val code = (error as? FirebaseAuthException)?.errorCode.orEmpty().uppercase()
    val projectId = try {
        FirebaseApp.getInstance().options.projectId.orEmpty().ifBlank { "your Firebase project" }
    } catch (_: Exception) {
        "your Firebase project"
    }
    return when (code) {
        "ERROR_OPERATION_NOT_ALLOWED" ->
            "Email/Password sign-in isn't enabled yet. Open Firebase Console -> $projectId -> Authentication -> Sign-in method -> enable Email/Password."
        "ERROR_INVALID_CREDENTIAL", "ERROR_WRONG_PASSWORD", "ERROR_USER_NOT_FOUND" ->
            "Incorrect email or password. If you usually use Sign in with Google and haven't set a password yet, sign in with Google once and open Account -> Set School Login Password."
        "ERROR_EMAIL_ALREADY_IN_USE" ->
            "This Gmail already has an account (from Sign in with Google). Sign in with Google once, then open Account -> Set School Login Password so all your synced data stays together."
        "ERROR_INVALID_EMAIL" ->
            "Please enter a valid email address (for example, yourname@gmail.com)."
        "ERROR_WEAK_PASSWORD" ->
            "Please choose a password with at least 6 characters."
        "ERROR_TOO_MANY_REQUESTS" ->
            "Too many attempts. Please wait a minute and try again."
        "ERROR_PROVIDER_ALREADY_LINKED" ->
            "A password is already set on this account."
        "ERROR_REQUIRES_RECENT_LOGIN" ->
            "For security, please confirm your Google account (or sign out and back in) and tap Save Password again."
        else -> {
            val msg = error.localizedMessage ?: error.message.orEmpty()
            when {
                msg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true) ||
                    msg.contains("OPERATION_NOT_ALLOWED", ignoreCase = true) ->
                    "Email/Password sign-in isn't enabled yet. Open Firebase Console -> $projectId -> Authentication -> Sign-in method -> enable Email/Password."
                msg.contains("network", ignoreCase = true) ->
                    "Network error while reaching Firebase Auth. Check your connection and try again."
                msg.isNotBlank() -> msg
                else -> "Authentication failed. Please try again."
            }
        }
    }
}

@SuppressLint("DiscouragedApi")
private fun getDefaultWebClientId(context: Context): String? {
    val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
    if (resId == 0) return null
    return try {
        context.getString(resId).takeIf { it.isNotBlank() }
    } catch (_: Exception) {
        null
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
