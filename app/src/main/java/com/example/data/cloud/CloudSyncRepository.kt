package com.example.data.cloud

import android.content.Context
import android.util.Log
import com.example.R
import com.example.ai.SavedGeminiChat
import com.example.ai.resetAppCheckForAuthTransition
import com.example.ai.warmUpAppCheckIfSignedIn
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.data.security.AccountMetadata
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.snapshots
import com.google.firebase.appcheck.FirebaseAppCheck
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

private const val TAG = "CloudSyncRepository"

data class CloudListSnapshot<T>(
    val items: List<T>,
    val isFromCache: Boolean
)

data class CloudInventorySummary(
    val hasProfile: Boolean,
    val courseCount: Int,
    val classCount: Int,
    val noteCount: Int,
    val academicItemCount: Int
) {
    val hasAnyCloudData: Boolean
        get() = courseCount > 0 || classCount > 0 || noteCount > 0 || academicItemCount > 0
}

class AdminEmailUnverifiedException(message: String) : IOException(message)

/**
 * Real-time cross-device Firestore synchronization repository.
 * Always connects to the provisioned named Firestore database (`R.string.firestore_database_id`),
 * scopes all reads and writes to `/users/{uid}`, and returns `Result<T>` on all mutations.
 */
class CloudSyncRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
    private val databaseId: String = "(default)"
) {
    constructor(context: Context) : this(
        db = FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        ),
        databaseId = context.applicationContext.getString(R.string.firestore_database_id)
    )

    private companion object {
        const val NETWORK_ENABLE_TIMEOUT_MS = 4_000L
        const val CLOUD_READ_TIMEOUT_MS = 10_000L
        const val CLOUD_WRITE_TIMEOUT_MS = 10_000L
        const val CLOUD_BATCH_TIMEOUT_MS = 14_000L
        val diagnosticHttpClient: OkHttpClient by lazy {
            OkHttpClient.Builder()
                .connectTimeout(5, TimeUnit.SECONDS)
                .readTimeout(6, TimeUnit.SECONDS)
                .writeTimeout(5, TimeUnit.SECONDS)
                .build()
        }
    }

    private data class ExistingCollectionDocs(
        val docs: List<DocumentSnapshot>,
        val fromServer: Boolean
    )

    @Volatile
    private var adminSessionRefreshedUid: String? = null

    /**
     * Nudges the Firestore client to reconnect if it previously backed off into an offline state.
     */
    suspend fun ensureNetworkEnabled() {
        try {
            withTimeout(NETWORK_ENABLE_TIMEOUT_MS) {
                db.enableNetwork().await()
            }
        } catch (e: TimeoutCancellationException) {
            Log.d(TAG, "enableNetwork timed out; continuing with current Firestore state")
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.d(TAG, "enableNetwork ignored error: ${e.message}")
        }
    }

    /**
     * Reloads the Firebase Auth user, forces a fresh ID token, clears stale App Check cache,
     * and cycles Firestore's network stream so post-APK-update or stale gRPC auth credentials
     * recover automatically without requiring the user to sign out and sign back in.
     */
    suspend fun refreshAuthAndReconnectNetwork(forceRefreshToken: Boolean = true) {
        val user = auth.currentUser
        if (user != null) {
            runCatching {
                withTimeout(6_000L) { user.reload().await() }
            }.onFailure { err ->
                if (err is CancellationException && err !is TimeoutCancellationException) throw err
                Log.w(TAG, "Auth reload during session recovery failed: ${err.message}")
            }
            runCatching {
                withTimeout(6_000L) { user.getIdToken(forceRefreshToken).await() }
            }.onFailure { err ->
                if (err is CancellationException && err !is TimeoutCancellationException) throw err
                Log.w(TAG, "ID token refresh during session recovery failed: ${err.message}")
            }
        }
        resetAppCheckForAuthTransition()
        warmUpAppCheckIfSignedIn()
        runCatching {
            withTimeout(2_000L) { db.disableNetwork().await() }
        }
        ensureNetworkEnabled()
    }

    fun isOfflineLikeError(error: Throwable): Boolean {
        val fsErr = unwrapFirestoreException(error)
        if (fsErr != null) {
            when (fsErr.code) {
                FirebaseFirestoreException.Code.UNAVAILABLE,
                FirebaseFirestoreException.Code.DEADLINE_EXCEEDED -> return true
                else -> Unit
            }
        }
        val msg = (fsErr?.message ?: error.message).orEmpty().lowercase()
        return msg.contains("client is offline") ||
            msg.contains("failed to get document") ||
            msg.contains("timed out") ||
            msg.contains("unavailable") ||
            msg.contains("unable to resolve host")
    }

    fun friendlyCloudError(error: Throwable): IOException {
        if (error is TimeoutCancellationException) {
            return IOException("Cloud sync timed out — saved on this device.", error)
        }
        val fsErr = unwrapFirestoreException(error)
        if (fsErr != null) {
            val raw = fsErr.message.orEmpty()
            return when (fsErr.code) {
                FirebaseFirestoreException.Code.UNAVAILABLE,
                FirebaseFirestoreException.Code.DEADLINE_EXCEEDED ->
                    IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry.", fsErr)
                FirebaseFirestoreException.Code.PERMISSION_DENIED ->
                    IOException("Cloud access denied — try signing out and signing back in.", fsErr)
                FirebaseFirestoreException.Code.NOT_FOUND ->
                    if (raw.contains("database", ignoreCase = true)) {
                        IOException("Cloud database not found for this Firebase project — check Firebase setup.", fsErr)
                    } else {
                        IOException("Cloud record not found — retrying on next sync.", fsErr)
                    }
                else ->
                    IOException(
                        if (isOfflineLikeError(fsErr)) {
                            "Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."
                        } else {
                            raw.ifBlank { "Cloud sync failed — saved on this device." }
                        },
                        fsErr
                    )
            }
        }
        if (isOfflineLikeError(error)) {
            return IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry.", error)
        }
        return IOException(error.localizedMessage ?: "Cloud sync failed — saved on this device.", error)
    }

    private data class RestProbeResult(
        val httpCode: Int,
        val errorStatus: String,
        val errorMessage: String
    )

    private suspend fun probeFirestoreRest(
        projectId: String,
        targetDbId: String,
        userId: String,
        idToken: String
    ): RestProbeResult = withContext(Dispatchers.IO) {
        val encDb = URLEncoder.encode(targetDbId, "UTF-8")
        val encUid = URLEncoder.encode(userId, "UTF-8")
        val url = "https://firestore.googleapis.com/v1/projects/$projectId/databases/$encDb/documents/users/$encUid"
        val req = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer $idToken")
            .get()
            .build()
        diagnosticHttpClient.newCall(req).execute().use { resp ->
            val body = resp.body?.string().orEmpty()
            var status = ""
            var msg = ""
            if (body.isNotBlank()) {
                try {
                    val errObj = JSONObject(body).optJSONObject("error")
                    if (errObj != null) {
                        status = errObj.optString("status", "")
                        msg = errObj.optString("message", "")
                    }
                } catch (_: Exception) {
                    msg = body.take(140)
                }
            }
            RestProbeResult(resp.code, status, msg)
        }
    }

    /**
     * When the Firestore gRPC SDK reports a generic "client is offline" / UNAVAILABLE error,
     * probes the Google Cloud Firestore REST endpoint directly so the user sees the real cause
     * (missing database, disabled API, App Check rejection, rules error, quota, or blocked gRPC).
     */
    suspend fun diagnoseOfflineFailure(userId: String, originalError: Throwable): IOException {
        if (originalError !is TimeoutCancellationException && !isOfflineLikeError(originalError)) {
            return friendlyCloudError(originalError)
        }
        val projectId = db.app.options.projectId.orEmpty().trim()
        val dbId = databaseId.trim().ifBlank { "(default)" }
        if (projectId.isBlank()) {
            return IOException("Firebase project ID is missing in google-services.json.", originalError)
        }

        val idToken = try {
            withTimeout(4_000L) {
                auth.currentUser?.getIdToken(false)?.await()?.token
            }
        } catch (e: CancellationException) {
            if (e is TimeoutCancellationException) null else throw e
        } catch (e: Exception) {
            Log.w(TAG, "ID token lookup during diagnosis failed: ${e.message}")
            null
        }
        if (idToken.isNullOrBlank()) {
            return IOException(
                "Sign-in token unavailable for $projectId — tap Sign Out and sign in again.",
                originalError
            )
        }

        val fsErr = unwrapFirestoreException(originalError)
        val rawFsSummary = if (fsErr != null) {
            "${fsErr.code.name}: ${fsErr.message?.take(70).orEmpty()}"
        } else {
            originalError.javaClass.simpleName
        }

        return try {
            val probe = withTimeout(7_000L) {
                probeFirestoreRest(projectId, dbId, userId, idToken)
            }
            val msgLower = probe.errorMessage.lowercase()
            val shortMsg = probe.errorMessage.take(120).ifBlank { "HTTP ${probe.httpCode}" }
            when {
                probe.httpCode == 404 && (msgLower.contains("database") && msgLower.contains("does not exist")) -> {
                    val defaultExists = if (dbId != "(default)") {
                        try {
                            val defProbe = withTimeout(5_000L) {
                                probeFirestoreRest(projectId, "(default)", userId, idToken)
                            }
                            defProbe.httpCode == 200 ||
                                (defProbe.httpCode == 404 && !defProbe.errorMessage.lowercase().contains("database"))
                        } catch (_: Exception) {
                            false
                        }
                    } else {
                        false
                    }
                    if (defaultExists) {
                        IOException(
                            "Firestore DB '$dbId' not found in '$projectId' ('(default)' exists). Check FIRESTORE_DATABASE_ID in build config.",
                            originalError
                        )
                    } else {
                        IOException(
                            "Firestore DB '$dbId' does not exist in '$projectId'. Create Firestore Database in Firebase Console.",
                            originalError
                        )
                    }
                }

                probe.httpCode == 403 && (msgLower.contains("api has not been used") || msgLower.contains("disabled")) ->
                    IOException(
                        "Cloud Firestore API is disabled in '$projectId'. Enable Firestore in Firebase Console.",
                        originalError
                    )

                (probe.httpCode == 401 || probe.httpCode == 403) &&
                    (msgLower.contains("app check") || msgLower.contains("attestation")) ->
                    IOException(
                        "Firebase App Check rejected this build on '$projectId' ($dbId).",
                        originalError
                    )

                probe.httpCode == 403 ->
                    IOException(
                        "Firestore rules blocked access on '$projectId' ($dbId): $shortMsg",
                        originalError
                    )

                probe.httpCode == 401 ->
                    IOException(
                        "Firebase auth rejected on '$projectId' ($dbId): $shortMsg. Try signing out and back in.",
                        originalError
                    )

                probe.httpCode == 429 || probe.errorStatus.equals("RESOURCE_EXHAUSTED", ignoreCase = true) ->
                    IOException(
                        "Firestore daily quota exceeded on '$projectId'.",
                        originalError
                    )

                probe.httpCode == 200 || probe.httpCode == 404 -> {
                    val appCheckNote = try {
                        withTimeout(2_500L) {
                            FirebaseAppCheck.getInstance().getAppCheckToken(false).await()
                        }
                        ""
                    } catch (e: CancellationException) {
                        if (e is TimeoutCancellationException) " (AppCheck timed out)" else throw e
                    } catch (e: Exception) {
                        val reason = e.message?.take(60).orEmpty()
                        if (reason.isNotBlank()) " (AppCheck: $reason)" else ""
                    }
                    IOException(
                        "Firestore HTTPS works ($projectId / $dbId), but live sync failed ($rawFsSummary)$appCheckNote. Check VPN/Wi-Fi firewall.",
                        originalError
                    )
                }

                else ->
                    IOException(
                        "Firestore HTTP ${probe.httpCode} on '$projectId' ($dbId): $shortMsg",
                        originalError
                    )
            }
        } catch (e: CancellationException) {
            if (e is TimeoutCancellationException) {
                IOException(
                    "Timed out reaching firestore.googleapis.com ($projectId / $dbId). Check Wi-Fi, VPN, or Private DNS.",
                    originalError
                )
            } else {
                throw e
            }
        } catch (e: IOException) {
            IOException(
                "Cannot reach firestore.googleapis.com (${e.javaClass.simpleName}: ${e.message?.take(70).orEmpty()}). Check Wi-Fi, VPN, or Private DNS.",
                originalError
            )
        } catch (e: Exception) {
            Log.w(TAG, "Diagnostic probe failed: ${e.message}")
            friendlyCloudError(originalError)
        }
    }

    private suspend fun <T> withServerReadRetry(
        timeoutMs: Long = CLOUD_READ_TIMEOUT_MS,
        block: suspend () -> T
    ): T {
        var lastError: Throwable? = null
        repeat(2) { attempt ->
            try {
                return withTimeout(timeoutMs) { block() }
            } catch (e: CancellationException) {
                if (e is TimeoutCancellationException) {
                    lastError = e
                    if (attempt == 0) {
                        ensureNetworkEnabled()
                        delay(500L)
                    } else {
                        throw e
                    }
                } else {
                    throw e
                }
            } catch (e: Exception) {
                lastError = e
                if (attempt == 0 && isOfflineLikeError(e)) {
                    ensureNetworkEnabled()
                    delay(650L)
                } else {
                    throw e
                }
            }
        }
        throw lastError ?: IOException("Cloud unreachable right now.")
    }

    /**
     * Checks local Firestore cache first (0ms, never fails offline) before hitting the server.
     * Retries once after nudging network if Firestore is still completing cold-start gRPC handshake.
     */
    private suspend fun docExistsResilient(ref: DocumentReference): Boolean {
        val cachedExists = try {
            ref.get(Source.CACHE).await().exists()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            false
        }
        if (cachedExists) return true
        return withServerReadRetry {
            ref.get(Source.SERVER).await().exists()
        }
    }

    /**
     * Fetches existing docs in a collection from the server (with cold-start handshake retry),
     * gracefully falling back to local cache when temporarily offline so already-synced docs
     * can still queue updates locally without pruning.
     */
    private suspend fun getExistingCollectionDocsResilient(
        collection: CollectionReference
    ): ExistingCollectionDocs {
        return try {
            val serverSnap = withServerReadRetry {
                collection.get(Source.SERVER).await()
            }
            ExistingCollectionDocs(docs = serverSnap.documents, fromServer = true)
        } catch (e: TimeoutCancellationException) {
            val cached = runCatchingCacheGet(collection)
            if (cached != null) {
                ExistingCollectionDocs(docs = cached, fromServer = false)
            } else {
                throw e
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isOfflineLikeError(e)) throw e
            val cached = runCatchingCacheGet(collection)
            if (cached != null) {
                ExistingCollectionDocs(docs = cached, fromServer = false)
            } else {
                throw e
            }
        }
    }

    private suspend fun runCatchingCacheGet(collection: CollectionReference): List<DocumentSnapshot>? {
        return try {
            val snap = collection.get(Source.CACHE).await()
            snap.documents.takeIf { it.isNotEmpty() }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        }
    }

    private fun requireUserId(expectedUserId: String? = null): String {
        val uid = auth.currentUser?.uid
        check(!uid.isNullOrBlank()) { "User must be signed in with Google before accessing Firestore." }
        if (expectedUserId != null) {
            check(uid == expectedUserId) { "Signed-in user changed; refusing cross-user Firestore operation." }
        }
        return uid
    }

    private fun userDocRef(userId: String) = db.collection("users").document(userId)
    private fun coursesCollection(userId: String) = userDocRef(userId).collection("courses")
    private fun classesCollection(userId: String) = userDocRef(userId).collection("class_sessions")
    private fun notesCollection(userId: String) = userDocRef(userId).collection("personal_notes")
    private fun academicItemsCollection(userId: String) = userDocRef(userId).collection("academic_items")
    private fun announcementsCollection(userId: String) = userDocRef(userId).collection("announcements")
    private fun geminiChatsCollection(userId: String) = userDocRef(userId).collection("gemini_chats")
    private fun canvasIntegrationDocRef(userId: String) =
        userDocRef(userId).collection("integrations").document("canvas")
    private fun aiSubscriptionDocRef(userId: String) =
        userDocRef(userId).collection("ai_access").document("subscription")
    private fun aiPaymentRequestsCollection() =
        db.collection("ai_payment_requests")
    private fun aiPaymentRequestDocRef(userId: String) =
        aiPaymentRequestsCollection().document(userId)
    private fun userPresenceCollection() =
        db.collection("user_presence")
    private fun userPresenceDocRef(userId: String) =
        userPresenceCollection().document(userId)

    @Volatile
    private var presenceDocExistsUid: String? = null

    // --- Real-Time Snapshot Streams ---

    fun observeUserProfile(userId: String): Flow<CloudUserProfile?> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid"
        emitAll(
            userDocRef(uid)
                .snapshots()
                .map { snapshot ->
                    if (!snapshot.exists()) {
                        null
                    } else {
                        snapshot.toObject(
                            CloudUserProfile::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    fun observeClassSessions(userId: String): Flow<CloudListSnapshot<CloudClassSession>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/class_sessions"
        emitAll(
            classesCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudClassSession::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAiSubscription(userId: String): Flow<CloudAiSubscription?> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/ai_access/subscription"
        emitAll(
            aiSubscriptionDocRef(uid)
                .snapshots()
                .map { snapshot ->
                    if (!snapshot.exists()) {
                        null
                    } else {
                        snapshot.toObject(
                            CloudAiSubscription::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    emit(null)
                }
        )
    }

    fun observeAiPaymentRequest(userId: String): Flow<CloudAiPaymentRequest?> = flow {
        val uid = requireUserId(userId)
        val path = "ai_payment_requests/$uid"
        emitAll(
            aiPaymentRequestDocRef(uid)
                .snapshots()
                .map { snapshot ->
                    if (!snapshot.exists()) {
                        null
                    } else {
                        snapshot.toObject(
                            CloudAiPaymentRequest::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    emit(null)
                }
        )
    }

    fun observePersonalNotes(userId: String): Flow<CloudListSnapshot<CloudPersonalNote>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/personal_notes"
        emitAll(
            notesCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudPersonalNote::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAcademicItems(userId: String): Flow<CloudListSnapshot<CloudAcademicItem>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/academic_items"
        emitAll(
            academicItemsCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudAcademicItem::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeCourses(userId: String): Flow<CloudListSnapshot<CloudCourse>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/courses"
        emitAll(
            coursesCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudCourse::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeCanvasIntegration(userId: String): Flow<CloudCanvasIntegration?> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/integrations/canvas"
        emitAll(
            canvasIntegrationDocRef(uid)
                .snapshots()
                .map { snapshot ->
                    if (!snapshot.exists()) {
                        null
                    } else {
                        snapshot.toObject(
                            CloudCanvasIntegration::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    }
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    emit(null)
                }
        )
    }

    fun observeGeminiChats(userId: String): Flow<CloudListSnapshot<CloudGeminiChat>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/gemini_chats"
        emitAll(
            geminiChatsCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudGeminiChat::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAnnouncements(userId: String): Flow<CloudListSnapshot<CloudAnnouncement>> = flow {
        val uid = requireUserId(userId)
        val path = "users/$uid/announcements"
        emitAll(
            announcementsCollection(uid)
                .snapshots(MetadataChanges.INCLUDE)
                .map { snapshot ->
                    CloudListSnapshot(
                        items = snapshot.toObjects(
                            CloudAnnouncement::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        ),
                        isFromCache = snapshot.metadata.isFromCache
                    )
                }
                .catch { error ->
                    val firestoreError = unwrapFirestoreException(error)
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    // --- Cloud Bootstrap / Inventory Check ---

    suspend fun getCloudInventorySummary(userId: String): Result<CloudInventorySummary> {
        val path = "users/$userId"
        return try {
            val uid = requireUserId(userId)
            ensureNetworkEnabled()
            val summary = withServerReadRetry(timeoutMs = CLOUD_READ_TIMEOUT_MS) {
                coroutineScope {
                    val profileDef = async { userDocRef(uid).get(Source.SERVER).await() }
                    val coursesDef = async { coursesCollection(uid).get(Source.SERVER).await() }
                    val classesDef = async { classesCollection(uid).get(Source.SERVER).await() }
                    val notesDef = async { notesCollection(uid).get(Source.SERVER).await() }
                    val itemsDef = async { academicItemsCollection(uid).get(Source.SERVER).await() }
                    CloudInventorySummary(
                        hasProfile = profileDef.await().exists(),
                        courseCount = coursesDef.await().size(),
                        classCount = classesDef.await().size(),
                        noteCount = notesDef.await().size(),
                        academicItemCount = itemsDef.await().size()
                    )
                }
            }
            Result.success(summary)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.GET, path)
            Result.failure(diagnoseOfflineFailure(userId, e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path)
            Result.failure(diagnoseOfflineFailure(userId, e))
        }
    }

    // --- Profile & Preferences Sync ---

    suspend fun upsertUserProfile(
        userId: String,
        displayName: String,
        email: String,
        metadata: AccountMetadata
    ): Result<Unit> {
        val path = "users/$userId"
        return try {
            val uid = requireUserId(userId)
            val ref = userDocRef(uid)
            val exists = docExistsResilient(ref)
            val cleanName = displayName.trim().take(120)
            val cleanEmail = email.trim().take(200)
            val cleanHost = metadata.schoolHost.trim().take(200).takeIf { it.isNotEmpty() }

            if (!exists) {
                val createPayload = mutableMapOf<String, Any?>(
                    "userId" to uid,
                    "displayName" to cleanName,
                    "email" to cleanEmail,
                    "showCompletedInToday" to metadata.showCompletedInToday,
                    "classRemindersEnabled" to metadata.classRemindersEnabled,
                    "morningSummaryEnabled" to metadata.morningSummaryEnabled,
                    "morningSummaryHour" to metadata.morningSummaryHour.coerceIn(0, 23).toLong(),
                    "morningSummaryMinute" to metadata.morningSummaryMinute.coerceIn(0, 59).toLong(),
                    "assignmentRemindersEnabled" to metadata.assignmentRemindersEnabled,
                    "assignmentReminderLeadHours" to metadata.assignmentReminderLeadHours.coerceIn(1, 48).toLong(),
                    "canvasSchoolHost" to cleanHost,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                ).filterValues { it != null }
                @Suppress("UNCHECKED_CAST")
                withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                    ref.set(createPayload as Map<String, Any>).await()
                }
            } else {
                val updatePayload = mapOf<String, Any>(
                    "displayName" to cleanName,
                    "email" to cleanEmail,
                    "showCompletedInToday" to metadata.showCompletedInToday,
                    "classRemindersEnabled" to metadata.classRemindersEnabled,
                    "morningSummaryEnabled" to metadata.morningSummaryEnabled,
                    "morningSummaryHour" to metadata.morningSummaryHour.coerceIn(0, 23).toLong(),
                    "morningSummaryMinute" to metadata.morningSummaryMinute.coerceIn(0, 59).toLong(),
                    "assignmentRemindersEnabled" to metadata.assignmentRemindersEnabled,
                    "assignmentReminderLeadHours" to metadata.assignmentReminderLeadHours.coerceIn(1, 48).toLong(),
                    "canvasSchoolHost" to (cleanHost ?: FieldValue.delete()),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                    ref.update(updatePayload).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Class Sessions Sync ---

    suspend fun upsertClassSession(userId: String, entity: ClassSessionEntity): Result<Unit> {
        val docId = CloudDocIds.classSessionDocId(entity.id)
        val path = "users/$userId/class_sessions/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = classesCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(CloudPayloadMappers.classSessionUpdateMap(entity)).await()
                } else {
                    ref.set(CloudPayloadMappers.classSessionCreateMap(uid, entity)).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun syncClassSessionsBatch(
        userId: String,
        sessions: List<ClassSessionEntity>,
        replaceExisting: Boolean
    ): Result<Unit> {
        val path = "users/$userId/class_sessions"
        return try {
            val uid = requireUserId(userId)
            val collection = classesCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingDocs = existing.docs
            val existingIds = existingDocs.map { it.id }.toSet()
            val incomingIds = sessions.map { CloudDocIds.classSessionDocId(it.id) }.toSet()

            val pendingBatches = mutableListOf<com.google.firebase.firestore.WriteBatch>()
            var currentBatch = db.batch()
            var opsInBatch = 0

            fun ensureBatchCapacity() {
                if (opsInBatch >= 400) {
                    pendingBatches.add(currentBatch)
                    currentBatch = db.batch()
                    opsInBatch = 0
                }
            }

            if (replaceExisting && existing.fromServer) {
                existingDocs.forEach { doc ->
                    if (doc.id !in incomingIds) {
                        ensureBatchCapacity()
                        currentBatch.delete(doc.reference)
                        opsInBatch++
                    }
                }
            }

            sessions.forEach { entity ->
                val docId = CloudDocIds.classSessionDocId(entity.id)
                val ref = collection.document(docId)
                if (docId in existingIds) {
                    ensureBatchCapacity()
                    currentBatch.update(ref, CloudPayloadMappers.classSessionUpdateMap(entity))
                    opsInBatch++
                } else if (existing.fromServer) {
                    ensureBatchCapacity()
                    currentBatch.set(ref, CloudPayloadMappers.classSessionCreateMap(uid, entity))
                    opsInBatch++
                }
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            if (pendingBatches.isNotEmpty()) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    pendingBatches.forEach { it.commit().await() }
                }
            }
            if (!existing.fromServer) {
                Result.failure(IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."))
            } else {
                Result.success(Unit)
            }
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun deleteClassSession(userId: String, localId: Long): Result<Unit> {
        val docId = CloudDocIds.classSessionDocId(localId)
        val path = "users/$userId/class_sessions/$docId"
        return try {
            val uid = requireUserId(userId)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                classesCollection(uid).document(docId).delete().await()
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Personal Notes Sync ---

    suspend fun upsertPersonalNote(userId: String, entity: PersonalNoteEntity): Result<Unit> {
        val docId = CloudDocIds.personalNoteDocId(entity.id)
        val path = "users/$userId/personal_notes/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = notesCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(CloudPayloadMappers.personalNoteUpdateMap(entity)).await()
                } else {
                    ref.set(CloudPayloadMappers.personalNoteCreateMap(uid, entity)).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun syncPersonalNotesBatch(
        userId: String,
        notes: List<PersonalNoteEntity>,
        replaceExisting: Boolean
    ): Result<Unit> {
        val path = "users/$userId/personal_notes"
        return try {
            val uid = requireUserId(userId)
            val collection = notesCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingDocs = existing.docs
            val existingIds = existingDocs.map { it.id }.toSet()
            val incomingIds = notes.map { CloudDocIds.personalNoteDocId(it.id) }.toSet()

            val pendingBatches = mutableListOf<com.google.firebase.firestore.WriteBatch>()
            var currentBatch = db.batch()
            var opsInBatch = 0

            fun ensureBatchCapacity() {
                if (opsInBatch >= 400) {
                    pendingBatches.add(currentBatch)
                    currentBatch = db.batch()
                    opsInBatch = 0
                }
            }

            if (replaceExisting && existing.fromServer) {
                existingDocs.forEach { doc ->
                    if (doc.id !in incomingIds) {
                        ensureBatchCapacity()
                        currentBatch.delete(doc.reference)
                        opsInBatch++
                    }
                }
            }

            notes.forEach { entity ->
                val docId = CloudDocIds.personalNoteDocId(entity.id)
                val ref = collection.document(docId)
                if (docId in existingIds) {
                    ensureBatchCapacity()
                    currentBatch.update(ref, CloudPayloadMappers.personalNoteUpdateMap(entity))
                    opsInBatch++
                } else if (existing.fromServer) {
                    ensureBatchCapacity()
                    currentBatch.set(ref, CloudPayloadMappers.personalNoteCreateMap(uid, entity))
                    opsInBatch++
                }
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            if (pendingBatches.isNotEmpty()) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    pendingBatches.forEach { it.commit().await() }
                }
            }
            if (!existing.fromServer) {
                Result.failure(IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."))
            } else {
                Result.success(Unit)
            }
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun deletePersonalNote(userId: String, localId: Long): Result<Unit> {
        val docId = CloudDocIds.personalNoteDocId(localId)
        val path = "users/$userId/personal_notes/$docId"
        return try {
            val uid = requireUserId(userId)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                notesCollection(uid).document(docId).delete().await()
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Academic Items (Canvas Assignments) Sync ---

    suspend fun syncAcademicItemsBatch(
        userId: String,
        items: List<AcademicItemEntity>,
        pruneRemoved: Boolean
    ): Result<Unit> {
        val path = "users/$userId/academic_items"
        return try {
            val uid = requireUserId(userId)
            val collection = academicItemsCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingDocs = existing.docs
            val existingIds = existingDocs.map { it.id }.toSet()
            // Cap synced items to 200 most relevant to stay fast and respectful of quotas
            val boundedItems = items.take(200)
            val incomingIds = boundedItems.map { CloudDocIds.academicItemDocId(it.id) }.toSet()

            val pendingBatches = mutableListOf<com.google.firebase.firestore.WriteBatch>()
            var currentBatch = db.batch()
            var opsInBatch = 0

            fun ensureBatchCapacity() {
                if (opsInBatch >= 400) {
                    pendingBatches.add(currentBatch)
                    currentBatch = db.batch()
                    opsInBatch = 0
                }
            }

            if (pruneRemoved && existing.fromServer) {
                existingDocs.forEach { doc ->
                    if (doc.id !in incomingIds) {
                        ensureBatchCapacity()
                        currentBatch.delete(doc.reference)
                        opsInBatch++
                    }
                }
            }

            boundedItems.forEach { entity ->
                val docId = CloudDocIds.academicItemDocId(entity.id)
                val ref = collection.document(docId)
                if (docId in existingIds) {
                    ensureBatchCapacity()
                    currentBatch.update(ref, CloudPayloadMappers.academicItemUpdateMap(entity))
                    opsInBatch++
                } else if (existing.fromServer) {
                    ensureBatchCapacity()
                    currentBatch.set(ref, CloudPayloadMappers.academicItemCreateMap(uid, entity))
                    opsInBatch++
                }
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            if (pendingBatches.isNotEmpty()) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    pendingBatches.forEach { it.commit().await() }
                }
            }
            if (!existing.fromServer) {
                Result.failure(IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."))
            } else {
                Result.success(Unit)
            }
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun updateAcademicItemCompleted(
        userId: String,
        entity: AcademicItemEntity,
        localCompleted: Boolean
    ): Result<Unit> = updateAcademicItemStatus(
        userId = userId,
        entity = entity,
        localCompleted = localCompleted,
        canvasSubmitted = entity.canvasSubmitted,
        canvasGraded = entity.canvasGraded
    )

    suspend fun updateAcademicItemStatus(
        userId: String,
        entity: AcademicItemEntity,
        localCompleted: Boolean,
        canvasSubmitted: Boolean,
        canvasGraded: Boolean
    ): Result<Unit> {
        val docId = CloudDocIds.academicItemDocId(entity.id)
        val path = "users/$userId/academic_items/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = academicItemsCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(
                        mapOf(
                            "localCompleted" to localCompleted,
                            "canvasSubmitted" to canvasSubmitted,
                            "canvasGraded" to canvasGraded,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                } else {
                    ref.set(
                        CloudPayloadMappers.academicItemCreateMap(
                            uid,
                            entity.copy(
                                localCompleted = localCompleted,
                                canvasSubmitted = canvasSubmitted,
                                canvasGraded = canvasGraded
                            )
                        )
                    ).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun upsertAcademicItem(
        userId: String,
        entity: AcademicItemEntity
    ): Result<Unit> {
        val docId = CloudDocIds.academicItemDocId(entity.id)
        val path = "users/$userId/academic_items/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = academicItemsCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(CloudPayloadMappers.academicItemUpdateMap(entity)).await()
                } else {
                    ref.set(CloudPayloadMappers.academicItemCreateMap(uid, entity)).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun clearAcademicItems(userId: String): Result<Unit> {
        val path = "users/$userId/academic_items"
        return try {
            val uid = requireUserId(userId)
            val docs = withTimeout(CLOUD_READ_TIMEOUT_MS) { academicItemsCollection(uid).get().await().documents }
            withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                docs.chunked(400).forEach { chunk ->
                    val batch = db.batch()
                    chunk.forEach { batch.delete(it.reference) }
                    batch.commit().await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Courses & Grades Sync ---

    suspend fun syncCoursesBatch(
        userId: String,
        courses: List<CourseEntity>,
        pruneRemoved: Boolean
    ): Result<Unit> {
        val path = "users/$userId/courses"
        return try {
            val uid = requireUserId(userId)
            val collection = coursesCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingDocs = existing.docs
            val existingIds = existingDocs.map { it.id }.toSet()
            val bounded = courses.take(60)
            val incomingIds = bounded.map { CloudDocIds.courseDocId(it.id) }.toSet()

            val batch = db.batch()
            var ops = 0

            if (pruneRemoved && existing.fromServer) {
                existingDocs.forEach { doc ->
                    if (doc.id !in incomingIds) {
                        batch.delete(doc.reference)
                        ops++
                    }
                }
            }

            bounded.forEach { entity ->
                val docId = CloudDocIds.courseDocId(entity.id)
                val ref = collection.document(docId)
                if (docId in existingIds) {
                    batch.update(ref, CloudPayloadMappers.courseUpdateMap(entity))
                    ops++
                } else if (existing.fromServer) {
                    batch.set(ref, CloudPayloadMappers.courseCreateMap(uid, entity))
                    ops++
                }
            }

            if (ops > 0) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    batch.commit().await()
                }
            }
            if (!existing.fromServer) {
                Result.failure(IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."))
            } else {
                Result.success(Unit)
            }
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun clearCourses(userId: String): Result<Unit> {
        val path = "users/$userId/courses"
        return try {
            val uid = requireUserId(userId)
            val docs = withTimeout(CLOUD_READ_TIMEOUT_MS) { coursesCollection(uid).get().await().documents }
            withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                docs.chunked(400).forEach { chunk ->
                    val batch = db.batch()
                    chunk.forEach { batch.delete(it.reference) }
                    batch.commit().await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun upsertCanvasIntegration(
        userId: String,
        mode: String,
        schoolHost: String,
        accessToken: String,
        icsFeedUrl: String,
        studentName: String,
        lastSyncMillis: Long
    ): Result<Unit> {
        val path = "users/$userId/integrations/canvas"
        return try {
            val uid = requireUserId(userId)
            val ref = canvasIntegrationDocRef(uid)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(
                        CloudPayloadMappers.canvasIntegrationUpdateMap(
                            mode = mode,
                            schoolHost = schoolHost,
                            accessToken = accessToken,
                            icsFeedUrl = icsFeedUrl,
                            studentName = studentName,
                            lastSyncMillis = lastSyncMillis
                        )
                    ).await()
                } else {
                    ref.set(
                        CloudPayloadMappers.canvasIntegrationCreateMap(
                            userId = uid,
                            mode = mode,
                            schoolHost = schoolHost,
                            accessToken = accessToken,
                            icsFeedUrl = icsFeedUrl,
                            studentName = studentName,
                            lastSyncMillis = lastSyncMillis
                        )
                    ).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun deleteCanvasIntegration(userId: String): Result<Unit> {
        val path = "users/$userId/integrations/canvas"
        return try {
            val uid = requireUserId(userId)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                canvasIntegrationDocRef(uid).delete().await()
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Saved Gemini Chats Sync ---

    suspend fun upsertGeminiChat(userId: String, chat: SavedGeminiChat): Result<Unit> {
        val docId = chat.chatId.trim()
        if (docId.isEmpty() || docId.length > 128) {
            return Result.failure(IllegalArgumentException("Invalid Gemini chat ID"))
        }
        val path = "users/$userId/gemini_chats/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = geminiChatsCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(CloudPayloadMappers.geminiChatUpdateMap(chat)).await()
                } else {
                    ref.set(CloudPayloadMappers.geminiChatCreateMap(uid, chat)).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun deleteGeminiChat(userId: String, chatId: String): Result<Unit> {
        val docId = chatId.trim()
        if (docId.isEmpty() || docId.length > 128) {
            return Result.failure(IllegalArgumentException("Invalid Gemini chat ID"))
        }
        val path = "users/$userId/gemini_chats/$docId"
        return try {
            val uid = requireUserId(userId)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                geminiChatsCollection(uid).document(docId).delete().await()
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Canvas Announcements Sync ---

    suspend fun syncAnnouncementsBatch(
        userId: String,
        announcements: List<AnnouncementEntity>,
        pruneRemoved: Boolean
    ): Result<Unit> {
        val path = "users/$userId/announcements"
        return try {
            val uid = requireUserId(userId)
            val collection = announcementsCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingDocs = existing.docs
            val existingById = existingDocs.associateBy { it.id }
            val bounded = announcements
                .sortedByDescending { it.postedAtMillis }
                .take(60)
            val incomingIds = bounded.map { CloudDocIds.announcementDocId(it.id) }.toSet()

            val pendingBatches = mutableListOf<com.google.firebase.firestore.WriteBatch>()
            var currentBatch = db.batch()
            var opsInBatch = 0

            fun ensureBatchCapacity() {
                if (opsInBatch >= 400) {
                    pendingBatches.add(currentBatch)
                    currentBatch = db.batch()
                    opsInBatch = 0
                }
            }

            if (pruneRemoved && existing.fromServer) {
                existingDocs.forEach { doc ->
                    if (doc.id !in incomingIds) {
                        ensureBatchCapacity()
                        currentBatch.delete(doc.reference)
                        opsInBatch++
                    }
                }
            }

            bounded.forEach { entity ->
                val docId = CloudDocIds.announcementDocId(entity.id)
                val ref = collection.document(docId)
                val existingSnap = existingById[docId]
                if (existingSnap != null) {
                    // Preserve read=true if another device already marked it read
                    val cloudRead = existingSnap.getBoolean("read") == true
                    val mergedEntity = if (cloudRead && !entity.isRead) entity.copy(isRead = true) else entity
                    ensureBatchCapacity()
                    currentBatch.update(ref, CloudPayloadMappers.announcementUpdateMap(mergedEntity))
                    opsInBatch++
                } else if (existing.fromServer) {
                    ensureBatchCapacity()
                    currentBatch.set(ref, CloudPayloadMappers.announcementCreateMap(uid, entity))
                    opsInBatch++
                }
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            if (pendingBatches.isNotEmpty()) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    pendingBatches.forEach { it.commit().await() }
                }
            }
            if (!existing.fromServer) {
                Result.failure(IOException("Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."))
            } else {
                Result.success(Unit)
            }
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun updateAnnouncementRead(
        userId: String,
        entity: AnnouncementEntity,
        read: Boolean
    ): Result<Unit> {
        val docId = CloudDocIds.announcementDocId(entity.id)
        val path = "users/$userId/announcements/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = announcementsCollection(uid).document(docId)
            val exists = docExistsResilient(ref)
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(
                        mapOf(
                            "read" to read,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                } else {
                    ref.set(
                        CloudPayloadMappers.announcementCreateMap(uid, entity.copy(isRead = read))
                    ).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun markAllAnnouncementsRead(
        userId: String,
        announcements: List<AnnouncementEntity>
    ): Result<Unit> {
        val path = "users/$userId/announcements"
        return try {
            val uid = requireUserId(userId)
            val collection = announcementsCollection(uid)
            val existing = getExistingCollectionDocsResilient(collection)
            val existingIds = existing.docs.map { it.id }.toSet()
            val unread = announcements.filter { !it.isRead }
            if (unread.isEmpty()) return Result.success(Unit)

            val batch = db.batch()
            var ops = 0
            unread.take(200).forEach { entity ->
                val docId = CloudDocIds.announcementDocId(entity.id)
                if (docId in existingIds) {
                    batch.update(
                        collection.document(docId),
                        mapOf(
                            "read" to true,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                    ops++
                }
            }
            if (ops > 0) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    batch.commit().await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun clearAnnouncements(userId: String): Result<Unit> {
        val path = "users/$userId/announcements"
        return try {
            val uid = requireUserId(userId)
            val docs = withTimeout(CLOUD_READ_TIMEOUT_MS) { announcementsCollection(uid).get().await().documents }
            withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                docs.chunked(400).forEach { chunk ->
                    val batch = db.batch()
                    chunk.forEach { batch.delete(it.reference) }
                    batch.commit().await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    // --- Gemini AI AlipayHK Subscription, Quota & Admin Approval ---

    suspend fun getAiSubscriptionOnce(userId: String): CloudAiSubscription? {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            val snap = withServerReadRetry(timeoutMs = 5_000L) {
                aiSubscriptionDocRef(uid).get().await()
            }
            if (!snap.exists()) null else snap.toObject(
                CloudAiSubscription::class.java,
                DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
            )
        } catch (e: CancellationException) {
            if (e is TimeoutCancellationException) null else throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path)
            null
        }
    }

    suspend fun consumeAiRequestQuota(
        userId: String,
        usedModel: AiModelChoice = AiModelChoice.FLASH_38,
        cachedSubscription: CloudAiSubscription? = null
    ): Result<CloudAiSubscription?> {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            if (isAdminAiEmail(auth.currentUser?.email)) {
                return Result.success(cachedSubscription)
            }
            val ref = aiSubscriptionDocRef(uid)
            val latest = try {
                val snap = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get(Source.SERVER).await() }
                if (snap.exists()) {
                    snap.toObject(
                        CloudAiSubscription::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                } else {
                    cachedSubscription
                }
            } catch (e: CancellationException) {
                if (e is TimeoutCancellationException) cachedSubscription else throw e
            } catch (_: Exception) {
                cachedSubscription
            } ?: return Result.success(null)

            val tier = AiPlanTier.fromCloudValue(latest.plan)
            if (tier == AiPlanTier.NONE && !latest.hasExplicitBuckets()) return Result.success(latest)

            if (latest.hasExplicitBuckets()) {
                val (usedField, currentBucketUsed, bucketLimit) = when (usedModel) {
                    AiModelChoice.NEON -> Triple("neonUsed", latest.neonUsed, latest.neonLimit)
                    AiModelChoice.HYDROGEN -> Triple("hydrogenUsed", latest.hydrogenUsed, latest.hydrogenLimit)
                    else -> Triple("flashUsed", latest.flashUsed, latest.flashLimit)
                }
                val safeLimit = bucketLimit.coerceIn(0L, 10000L)
                val nextBucketUsed = currentBucketUsed.coerceAtLeast(0L) + 1L
                val nextTotalUsed = latest.requestsUsed.coerceAtLeast(0L) + 1L
                val bucketSumLimit = (latest.neonLimit.coerceAtLeast(0L) +
                    latest.hydrogenLimit.coerceAtLeast(0L) +
                    latest.flashLimit.coerceAtLeast(0L)).coerceAtMost(10000L)
                val totalLimit = maxOf(latest.monthlyLimit.coerceIn(1L, 10000L), bucketSumLimit.coerceAtLeast(1L))
                if (safeLimit <= 0L || nextBucketUsed > safeLimit || nextTotalUsed > totalLimit) {
                    return Result.failure(IOException("${usedModel.shortLabel} request limit reached."))
                }

                withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                    ref.update(
                        mapOf(
                            usedField to nextBucketUsed,
                            "requestsUsed" to nextTotalUsed,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
                val updated = when (usedModel) {
                    AiModelChoice.NEON -> latest.copy(neonUsed = nextBucketUsed, requestsUsed = nextTotalUsed)
                    AiModelChoice.HYDROGEN -> latest.copy(hydrogenUsed = nextBucketUsed, requestsUsed = nextTotalUsed)
                    else -> latest.copy(flashUsed = nextBucketUsed, requestsUsed = nextTotalUsed)
                }
                return Result.success(updated)
            }

            // Legacy single-pool consumption
            val nowCycle = currentAiCycleKey()
            val limit = latest.monthlyLimit.coerceIn(1L, 10000L)
            val existingCycle = latest.cycleKey
            val (nextUsed, nextCycle) = when {
                existingCycle == nowCycle -> {
                    val incremented = latest.requestsUsed.coerceAtLeast(0L) + 1L
                    if (incremented > limit) {
                        return Result.failure(IOException("Monthly AI request limit reached."))
                    }
                    incremented to nowCycle
                }
                nowCycle > existingCycle -> 1L to nowCycle
                else -> return Result.success(latest)
            }

            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                ref.update(
                    mapOf(
                        "requestsUsed" to nextUsed,
                        "cycleKey" to nextCycle,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(latest.copy(requestsUsed = nextUsed, cycleKey = nextCycle))
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun consumeFreeLiteQuota(
        userId: String,
        email: String = "",
        displayName: String = "",
        cachedSubscription: CloudAiSubscription? = null
    ): Result<CloudAiSubscription?> {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            if (isAdminAiEmail(auth.currentUser?.email)) {
                return Result.success(cachedSubscription)
            }
            val ref = aiSubscriptionDocRef(uid)
            val snap = try {
                withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get(Source.SERVER).await() }
            } catch (e: CancellationException) {
                if (e is TimeoutCancellationException) null else throw e
            } catch (_: Exception) {
                null
            }
            val exists = snap?.exists() == true
            val latest = if (exists) {
                snap?.toObject(
                    CloudAiSubscription::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                ) ?: cachedSubscription
            } else {
                null
            }

            val currentFreeUsed = (latest?.freeLiteUsed ?: 0L).coerceAtLeast(0L)
            val nextFreeUsed = currentFreeUsed + 1L
            if (nextFreeUsed > FREE_LITE_REQUESTS_LIMIT.toLong()) {
                return Result.failure(IOException("You've used all $FREE_LITE_REQUESTS_LIMIT free Gemini 3.5 Lite requests."))
            }

            val cleanEmail = email.trim().ifBlank { auth.currentUser?.email.orEmpty() }.take(200)
            val cleanName = displayName.trim().ifBlank { auth.currentUser?.displayName.orEmpty() }.take(120)
            val cycle = currentAiCycleKey()

            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists && latest != null) {
                    ref.update(
                        mapOf(
                            "freeLiteUsed" to nextFreeUsed,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                } else {
                    ref.set(
                        mapOf(
                            "userId" to uid,
                            "email" to cleanEmail,
                            "displayName" to cleanName,
                            "plan" to "NONE",
                            "monthlyLimit" to 0L,
                            "requestsUsed" to 0L,
                            "cycleKey" to cycle,
                            "expiresAtMillis" to 0L,
                            "approvedBy" to "free-tier",
                            "freeLiteUsed" to 1L,
                            "circleTrialClaimed" to false,
                            "circleTrialUsed" to 0L,
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }

            val updated = if (latest != null) {
                latest.copy(freeLiteUsed = nextFreeUsed)
            } else {
                CloudAiSubscription(
                    id = "subscription",
                    userId = uid,
                    email = cleanEmail,
                    displayName = cleanName,
                    plan = "NONE",
                    monthlyLimit = 0L,
                    requestsUsed = 0L,
                    cycleKey = cycle,
                    expiresAtMillis = 0L,
                    freeLiteUsed = 1L,
                    circleTrialClaimed = false,
                    circleTrialUsed = 0L,
                    approvedBy = "free-tier"
                )
            }
            Result.success(updated)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun claimCircleToSearchTrial(
        userId: String,
        email: String = "",
        displayName: String = "",
        cachedSubscription: CloudAiSubscription? = null
    ): Result<CloudAiSubscription> {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            val ref = aiSubscriptionDocRef(uid)
            val snap = try {
                withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get(Source.SERVER).await() }
            } catch (e: CancellationException) {
                if (e is TimeoutCancellationException) null else throw e
            } catch (_: Exception) {
                null
            }
            val exists = snap?.exists() == true
            val latest = if (exists) {
                snap?.toObject(
                    CloudAiSubscription::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                ) ?: cachedSubscription
            } else {
                null
            }

            if (exists && latest != null) {
                if (latest.circleTrialClaimed) {
                    return Result.success(latest)
                }
                withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                    ref.update(
                        mapOf(
                            "circleTrialClaimed" to true,
                            "circleTrialUsed" to 0L,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
                return Result.success(
                    latest.copy(
                        circleTrialClaimed = true,
                        circleTrialUsed = 0L
                    )
                )
            }

            val cleanEmail = email.trim().ifBlank { auth.currentUser?.email.orEmpty() }.take(200)
            val cleanName = displayName.trim().ifBlank { auth.currentUser?.displayName.orEmpty() }.take(120)
            val cycle = currentAiCycleKey()
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                ref.set(
                    mapOf(
                        "userId" to uid,
                        "email" to cleanEmail,
                        "displayName" to cleanName,
                        "plan" to "NONE",
                        "monthlyLimit" to 0L,
                        "requestsUsed" to 0L,
                        "cycleKey" to cycle,
                        "expiresAtMillis" to 0L,
                        "approvedBy" to "free-tier",
                        "freeLiteUsed" to 0L,
                        "circleTrialClaimed" to true,
                        "circleTrialUsed" to 0L,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(
                CloudAiSubscription(
                    id = "subscription",
                    userId = uid,
                    email = cleanEmail,
                    displayName = cleanName,
                    plan = "NONE",
                    monthlyLimit = 0L,
                    requestsUsed = 0L,
                    cycleKey = cycle,
                    expiresAtMillis = 0L,
                    freeLiteUsed = 0L,
                    circleTrialClaimed = true,
                    circleTrialUsed = 0L,
                    approvedBy = "free-tier"
                )
            )
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun consumeCircleToSearchTrialQuota(
        userId: String,
        cachedSubscription: CloudAiSubscription? = null
    ): Result<CloudAiSubscription?> {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            if (isAdminAiEmail(auth.currentUser?.email)) {
                return Result.success(cachedSubscription)
            }
            val ref = aiSubscriptionDocRef(uid)
            val latest = try {
                val snap = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get(Source.SERVER).await() }
                if (snap.exists()) {
                    snap.toObject(
                        CloudAiSubscription::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                } else {
                    cachedSubscription
                }
            } catch (e: CancellationException) {
                if (e is TimeoutCancellationException) cachedSubscription else throw e
            } catch (_: Exception) {
                cachedSubscription
            } ?: return Result.success(null)

            if (!latest.circleTrialClaimed) {
                return Result.success(latest)
            }
            val currentUsed = latest.circleTrialUsed.coerceIn(0L, FREE_CIRCLE_TRIAL_LIMIT.toLong())
            if (currentUsed >= FREE_CIRCLE_TRIAL_LIMIT.toLong()) {
                return Result.success(latest)
            }
            val nextUsed = (currentUsed + 1L).coerceAtMost(FREE_CIRCLE_TRIAL_LIMIT.toLong())
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                ref.update(
                    mapOf(
                        "circleTrialUsed" to nextUsed,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Result.success(latest.copy(circleTrialUsed = nextUsed))
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun submitAiPaymentRequest(
        userId: String,
        email: String,
        displayName: String,
        requestedOption: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptImageBase64: String = "",
        receiptHash: String = "",
        aiVerified: Boolean = false,
        aiSummary: String = "",
        aiExtractedAmountHkd: Double = 0.0,
        paidWithCash: Boolean = false
    ): Result<Unit> {
        val path = "ai_payment_requests/$userId"
        return try {
            val uid = requireUserId(userId)
            val amountHkd = requestedOption.priceHkd.toLong()
            val cleanEmail = email.trim().take(200)
            val cleanName = displayName.trim().take(120)
            val isCash = paidWithCash || alipayPhone.trim().equals("Cash (in person)", ignoreCase = true)
            val cleanNote = if (isCash) {
                alipayNote.trim()
                    .ifBlank { cleanName.ifBlank { cleanEmail.substringBefore('@') }.ifBlank { "Cash payment" } }
                    .take(160)
            } else {
                alipayNote.trim().take(160)
            }
            val cleanPhone = if (isCash) {
                "Cash (in person)"
            } else {
                normalizeAlipayPhone(alipayPhone)
            }
            val phoneDigits = cleanPhone.count { it.isDigit() }
            if (cleanNote.isEmpty()) {
                return Result.failure(IOException("Please enter your AlipayHK name before requesting access."))
            }
            if (!isCash && phoneDigits < 6) {
                return Result.failure(IOException("Please enter the phone number linked to the AlipayHK account you paid from."))
            }
            val nowMs = System.currentTimeMillis()
            val ref = aiPaymentRequestDocRef(uid)
            val exists = docExistsResilient(ref)

            val effectiveSummary = if (isCash) {
                aiSummary.trim().ifBlank { "Cash payment (in person) — student selected \"I paid with cash\"." }.take(400)
            } else {
                aiSummary.trim().take(400)
            }

            val receiptFields = buildMap<String, Any> {
                if (isCash) {
                    put("receiptImageBase64", "")
                    put("receiptHash", "")
                } else {
                    if (receiptImageBase64.isNotBlank()) put("receiptImageBase64", receiptImageBase64.take(235_000))
                    if (receiptHash.isNotBlank()) put("receiptHash", receiptHash.take(128))
                }
                if (effectiveSummary.isNotBlank()) put("aiSummary", effectiveSummary)
                put("aiVerified", if (isCash) false else aiVerified)
                put("aiExtractedAmountHkd", if (isCash) 0.0 else aiExtractedAmountHkd.coerceIn(0.0, 10000.0))
                put("needsAdminReview", true)
            }

            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (exists) {
                    ref.update(
                        mapOf(
                            "email" to cleanEmail,
                            "displayName" to cleanName,
                            "requestedPlan" to requestedOption.cloudValue,
                            "amountHkd" to amountHkd,
                            "alipayNote" to cleanNote,
                            "alipayPhone" to cleanPhone,
                            "status" to "PENDING",
                            "adminNote" to "",
                            "updatedAtMillis" to nowMs,
                            "updatedAt" to FieldValue.serverTimestamp()
                        ) + receiptFields
                    ).await()
                } else {
                    ref.set(
                        mapOf(
                            "userId" to uid,
                            "email" to cleanEmail,
                            "displayName" to cleanName,
                            "requestedPlan" to requestedOption.cloudValue,
                            "amountHkd" to amountHkd,
                            "alipayNote" to cleanNote,
                            "alipayPhone" to cleanPhone,
                            "status" to "PENDING",
                            "adminNote" to "",
                            "createdAtMillis" to nowMs,
                            "updatedAtMillis" to nowMs,
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        ) + receiptFields
                    ).await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun submitAutoVerifiedAiPayment(
        userId: String,
        email: String,
        displayName: String,
        requestedOption: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptImageBase64: String,
        receiptHash: String,
        aiSummary: String,
        aiExtractedAmountHkd: Double
    ): Result<CloudAiSubscription> {
        val path = "users/$userId/ai_access/subscription"
        return try {
            val uid = requireUserId(userId)
            val cleanEmail = email.trim().take(200)
            val cleanName = displayName.trim().take(120)
            val cleanNote = alipayNote.trim().take(160)
            val cleanPhone = normalizeAlipayPhone(alipayPhone)
            val cleanHash = receiptHash.trim().take(128)
            val cleanPreview = receiptImageBase64.take(235_000)
            val cleanSummary = aiSummary.trim().take(400)
            if (cleanNote.isEmpty()) {
                return Result.failure(IOException("Please enter your AlipayHK name first."))
            }
            if (cleanPhone.count { it.isDigit() } < 6) {
                return Result.failure(IOException("Please enter the phone number linked to the AlipayHK account you paid from."))
            }
            if (cleanPreview.length < 100 || cleanHash.length < 16) {
                return Result.failure(IOException("Please attach your AlipayHK receipt screenshot."))
            }

            val reqRef = aiPaymentRequestDocRef(uid)
            val subRef = aiSubscriptionDocRef(uid)
            val existingReqSnap = withServerReadRetry { reqRef.get(Source.SERVER).await() }
            val existingSubSnap = withServerReadRetry { subRef.get(Source.SERVER).await() }
            val existingReq = if (existingReqSnap.exists()) {
                existingReqSnap.toObject(CloudAiPaymentRequest::class.java)
            } else {
                null
            }
            val existingSub = if (existingSubSnap.exists()) {
                existingSubSnap.toObject(CloudAiSubscription::class.java)
            } else {
                null
            }

            if (existingReq?.receiptHash == cleanHash || existingSub?.lastAutoReceiptHash == cleanHash) {
                return Result.failure(
                    IOException("This AlipayHK receipt was already used to unlock access. Please upload a new payment receipt if you made another purchase.")
                )
            }

            val nowMs = System.currentTimeMillis()
            val cycle = currentAiCycleKey(nowMs)
            val windowExp = nowMs + 30L * 24L * 60L * 60L * 1000L
            var (neon, hydrogen, flash) = extractCurrentBuckets(existingSub, nowMs, cycle)

            when (requestedOption) {
                AiPaymentOption.FLASH_38 -> {
                    flash = addPackToBucket(flash, FLASH_PACK_REQUESTS, windowExp)
                }
                AiPaymentOption.HYDROGEN -> {
                    hydrogen = addPackToBucket(hydrogen, HYDROGEN_PACK_REQUESTS, windowExp)
                }
                AiPaymentOption.NEON -> {
                    neon = addPackToBucket(neon, NEON_PACK_REQUESTS, windowExp)
                }
                AiPaymentOption.BUNDLE_ALL -> {
                    neon = addPackToBucket(neon, BUNDLE_ALL_NEON_REQUESTS, windowExp)
                    hydrogen = addPackToBucket(hydrogen, HYDROGEN_PACK_REQUESTS, windowExp)
                    flash = addPackToBucket(flash, FLASH_PACK_REQUESTS, windowExp)
                }
                AiPaymentOption.TOPUP_100 -> {
                    if (existingSub == null || (hydrogen.limit <= 0L && flash.limit <= 0L)) {
                        return Result.failure(
                            IOException("You need an active Flash 3.8 or Hydrogen 4 pack for the HK$5 +100 top-up.")
                        )
                    }
                    if (hydrogen.limit > 0L) {
                        hydrogen = addPackToBucket(hydrogen, TOPUP_REQUESTS_AMOUNT, windowExp)
                    } else {
                        flash = addPackToBucket(flash, TOPUP_REQUESTS_AMOUNT, windowExp)
                    }
                }
            }

            val totalLimit = (neon.limit + hydrogen.limit + flash.limit).coerceIn(1L, 5000L)
            val totalUsed = (neon.used + hydrogen.used + flash.used).coerceIn(0L, totalLimit)
            val maxExpiry = maxOf(neon.expiresAtMillis, hydrogen.expiresAtMillis, flash.expiresAtMillis)
            val derivedPlan = when {
                neon.limit > 0L && hydrogen.limit > 0L && flash.limit > 0L -> AiPlanTier.BUNDLE_ALL
                neon.limit > 0L -> AiPlanTier.NEON
                hydrogen.limit > 0L -> AiPlanTier.HYDROGEN
                else -> AiPlanTier.FLASH_38
            }

            // Step 1 (awaited first so Firestore rule get(ai_payment_requests/{uid}) sees AUTO_APPROVED):
            val reqBase = mapOf(
                "email" to cleanEmail,
                "displayName" to cleanName,
                "requestedPlan" to requestedOption.cloudValue,
                "amountHkd" to requestedOption.priceHkd.toLong(),
                "alipayNote" to cleanNote,
                "alipayPhone" to cleanPhone,
                "status" to "AUTO_APPROVED",
                "adminNote" to "",
                "receiptImageBase64" to cleanPreview,
                "receiptHash" to cleanHash,
                "aiVerified" to true,
                "aiSummary" to cleanSummary,
                "aiExtractedAmountHkd" to aiExtractedAmountHkd.coerceIn(0.0, 10000.0),
                "needsAdminReview" to true,
                "updatedAtMillis" to nowMs,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (existingReqSnap.exists()) {
                    reqRef.update(reqBase).await()
                } else {
                    reqRef.set(
                        reqBase + mapOf(
                            "userId" to uid,
                            "createdAtMillis" to nowMs,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }

            // Step 2: Grant the bounded subscription pack immediately
            val subCommon = mapOf(
                "email" to cleanEmail,
                "displayName" to cleanName,
                "plan" to derivedPlan.cloudValue,
                "monthlyLimit" to totalLimit,
                "requestsUsed" to totalUsed,
                "cycleKey" to cycle,
                "expiresAtMillis" to maxExpiry,
                "neonLimit" to neon.limit,
                "neonUsed" to neon.used,
                "neonExpiresAtMillis" to neon.expiresAtMillis,
                "hydrogenLimit" to hydrogen.limit,
                "hydrogenUsed" to hydrogen.used,
                "hydrogenExpiresAtMillis" to hydrogen.expiresAtMillis,
                "flashLimit" to flash.limit,
                "flashUsed" to flash.used,
                "flashExpiresAtMillis" to flash.expiresAtMillis,
                "approvedBy" to "auto-gemini",
                "lastAutoReceiptHash" to cleanHash,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (existingSubSnap.exists()) {
                    subRef.update(subCommon).await()
                } else {
                    subRef.set(
                        subCommon + mapOf(
                            "userId" to uid,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }

            Result.success(
                CloudAiSubscription(
                    id = "subscription",
                    userId = uid,
                    email = cleanEmail,
                    displayName = cleanName,
                    plan = derivedPlan.cloudValue,
                    monthlyLimit = totalLimit,
                    requestsUsed = totalUsed,
                    cycleKey = cycle,
                    expiresAtMillis = maxExpiry,
                    neonLimit = neon.limit,
                    neonUsed = neon.used,
                    neonExpiresAtMillis = neon.expiresAtMillis,
                    hydrogenLimit = hydrogen.limit,
                    hydrogenUsed = hydrogen.used,
                    hydrogenExpiresAtMillis = hydrogen.expiresAtMillis,
                    flashLimit = flash.limit,
                    flashUsed = flash.used,
                    flashExpiresAtMillis = flash.expiresAtMillis,
                    freeLiteUsed = existingSub?.freeLiteUsed ?: 0L,
                    circleTrialClaimed = existingSub?.circleTrialClaimed ?: false,
                    circleTrialUsed = existingSub?.circleTrialUsed ?: 0L,
                    approvedBy = "auto-gemini",
                    lastAutoReceiptHash = cleanHash
                )
            )
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun markAiPaymentReviewedAdmin(studentUid: String): Result<Unit> {
        val path = "ai_payment_requests/$studentUid"
        return executeAdminOperation(OperationType.UPDATE, path) { _ ->
            val reqRef = aiPaymentRequestDocRef(studentUid)
            val snap = withServerReadRetry { reqRef.get(Source.SERVER).await() }
            if (!snap.exists()) return@executeAdminOperation Unit
            val nowMs = System.currentTimeMillis()
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                reqRef.update(
                    mapOf(
                        "needsAdminReview" to false,
                        "adminNote" to "Checked & confirmed by admin",
                        "updatedAtMillis" to nowMs,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Unit
        }
    }

    private suspend fun ensureAdminVerified(forceTokenRefresh: Boolean = false): Result<String> {
        requireUserId()
        val user = auth.currentUser
            ?: return Result.failure(IOException("Sign in required."))
        val adminEmail = user.email.orEmpty().trim()
        if (!isAdminAiEmail(adminEmail)) {
            return Result.failure(IOException("Admin account required."))
        }
        val needsFirstProcessRefresh = adminSessionRefreshedUid != user.uid
        if (forceTokenRefresh || needsFirstProcessRefresh || !user.isEmailVerified) {
            runCatching { withTimeout(6_000L) { user.reload().await() } }
            runCatching { withTimeout(6_000L) { user.getIdToken(true).await() } }
            adminSessionRefreshedUid = user.uid
        }
        val refreshed = auth.currentUser
        if (refreshed == null || !refreshed.isEmailVerified) {
            return Result.failure(
                AdminEmailUnverifiedException(
                    "Admin access requires a verified email. Sign in with Google, or tap Send Verification Email below and click the link in your inbox."
                )
            )
        }
        return Result.success(refreshed.email.orEmpty().trim().ifBlank { adminEmail })
    }

    private fun isRecoverableAdminAuthOrNetworkError(error: Throwable): Boolean {
        if (error is TimeoutCancellationException) return true
        val fsErr = unwrapFirestoreException(error)
        return when (fsErr?.code) {
            FirebaseFirestoreException.Code.PERMISSION_DENIED,
            FirebaseFirestoreException.Code.UNAUTHENTICATED,
            FirebaseFirestoreException.Code.UNAVAILABLE,
            FirebaseFirestoreException.Code.DEADLINE_EXCEEDED -> true
            else -> isOfflineLikeError(error)
        }
    }

    /**
     * Runs an admin Firestore operation with automatic stale-token + Firestore network recovery.
     * Prevents post-APK-update stale sessions from forcing the admin to sign out and back in.
     */
    private suspend fun <T> executeAdminOperation(
        operationType: OperationType,
        path: String,
        block: suspend (adminEmail: String) -> T
    ): Result<T> {
        return try {
            val adminEmail = ensureAdminVerified().getOrElse { return Result.failure(it) }
            ensureNetworkEnabled()
            val value = try {
                block(adminEmail)
            } catch (firstErr: Exception) {
                if (firstErr is CancellationException && firstErr !is TimeoutCancellationException) throw firstErr
                if (!isRecoverableAdminAuthOrNetworkError(firstErr)) throw firstErr

                Log.w(TAG, "Admin $operationType on $path hit ${firstErr.message}; refreshing auth token and reconnecting Firestore.")
                refreshAuthAndReconnectNetwork(forceRefreshToken = true)
                val refreshedEmail = ensureAdminVerified(forceTokenRefresh = false)
                    .getOrElse { return Result.failure(it) }
                block(refreshedEmail)
            }
            Result.success(value)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, operationType, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, operationType, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    suspend fun sendAdminVerificationEmail(): Result<Unit> {
        return try {
            val user = auth.currentUser
                ?: return Result.failure(IOException("Sign in required."))
            if (user.isEmailVerified) return Result.success(Unit)
            withTimeout(10_000L) { user.sendEmailVerification().await() }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(IOException(e.localizedMessage ?: "Could not send verification email."))
        }
    }

    suspend fun fetchAllAiPaymentRequestsAdmin(): Result<List<AdminAiRequestItem>> {
        val path = "ai_payment_requests"
        return executeAdminOperation(OperationType.LIST, path) { _ ->
            withTimeout(20_000L) {
                withServerReadRetry(timeoutMs = CLOUD_READ_TIMEOUT_MS) {
                    val snap = aiPaymentRequestsCollection().get(Source.SERVER).await()
                    val requests = snap.toObjects(
                        CloudAiPaymentRequest::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                    coroutineScope {
                        requests.map { req ->
                            async {
                                val studentUid = req.userId.ifBlank { req.id }
                                val sub = runCatching {
                                    val subSnap = aiSubscriptionDocRef(studentUid).get(Source.SERVER).await()
                                    if (subSnap.exists()) {
                                        subSnap.toObject(
                                            CloudAiSubscription::class.java,
                                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                                        )
                                    } else {
                                        null
                                    }
                                }.getOrNull()
                                AdminAiRequestItem(request = req, subscription = sub)
                            }
                        }.map { it.await() }
                    }.sortedWith(
                        compareBy<AdminAiRequestItem> {
                            val st = it.request.status.uppercase()
                            when {
                                st == "PENDING" -> 0
                                st == "AUTO_APPROVED" && it.request.needsAdminReview -> 1
                                st == "AUTO_APPROVED" || st == "APPROVED" -> 2
                                else -> 3
                            }
                        }.thenByDescending { it.request.updatedAtMillis.coerceAtLeast(it.request.createdAtMillis) }
                    )
                }
            }
        }
    }

    private data class BucketTriplet(
        val limit: Long,
        val used: Long,
        val expiresAtMillis: Long
    )

    private fun extractCurrentBuckets(existingSub: CloudAiSubscription?, nowMs: Long, cycle: String): Triple<BucketTriplet, BucketTriplet, BucketTriplet> {
        if (existingSub == null) {
            val empty = BucketTriplet(0L, 0L, 0L)
            return Triple(empty, empty, empty)
        }
        if (existingSub.hasExplicitBuckets()) {
            fun activeOrEmpty(limit: Long, used: Long, exp: Long): BucketTriplet {
                return if (limit > 0L && exp > nowMs) {
                    BucketTriplet(limit.coerceIn(0L, 10000L), used.coerceIn(0L, limit.coerceAtLeast(0L)), exp)
                } else {
                    BucketTriplet(0L, 0L, 0L)
                }
            }
            return Triple(
                activeOrEmpty(existingSub.neonLimit, existingSub.neonUsed, existingSub.neonExpiresAtMillis),
                activeOrEmpty(existingSub.hydrogenLimit, existingSub.hydrogenUsed, existingSub.hydrogenExpiresAtMillis),
                activeOrEmpty(existingSub.flashLimit, existingSub.flashUsed, existingSub.flashExpiresAtMillis)
            )
        }
        // Migrate active legacy single-pool plan into its corresponding bucket so nothing is lost
        val empty = BucketTriplet(0L, 0L, 0L)
        if (existingSub.expiresAtMillis <= nowMs) return Triple(empty, empty, empty)
        val legacyTier = AiPlanTier.fromCloudValue(existingSub.plan)
        val legacyLimit = existingSub.monthlyLimit.coerceIn(0L, 10000L)
        val legacyUsed = if (existingSub.cycleKey == cycle) existingSub.requestsUsed.coerceIn(0L, legacyLimit) else 0L
        val migrated = BucketTriplet(legacyLimit, legacyUsed, existingSub.expiresAtMillis)
        return when (legacyTier) {
            AiPlanTier.NEON -> Triple(migrated, empty, empty)
            AiPlanTier.HYDROGEN -> Triple(empty, migrated, empty)
            AiPlanTier.FLASH_38 -> Triple(empty, empty, migrated)
            else -> Triple(empty, empty, empty)
        }
    }

    private fun addPackToBucket(current: BucketTriplet, addRequests: Int, newWindowExp: Long): BucketTriplet {
        val added = addRequests.coerceAtLeast(1).toLong()
        return if (current.limit > 0L) {
            BucketTriplet(
                limit = (current.limit + added).coerceIn(1L, 10000L),
                used = current.used.coerceIn(0L, (current.limit + added).coerceIn(1L, 10000L)),
                expiresAtMillis = maxOf(current.expiresAtMillis, newWindowExp)
            )
        } else {
            BucketTriplet(
                limit = added.coerceIn(1L, 10000L),
                used = 0L,
                expiresAtMillis = newWindowExp
            )
        }
    }

    suspend fun approveAiAccessAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String,
        plan: AiPlanTier,
        durationDays: Int = 30,
        resetUsage: Boolean = false,
        adminNote: String = ""
    ): Result<Unit> {
        val path = "users/$studentUid/ai_access/subscription"
        return executeAdminOperation(OperationType.WRITE, path) { adminEmail ->
            val safePlan = if (plan == AiPlanTier.NONE) AiPlanTier.HYDROGEN else plan
            val nowMs = System.currentTimeMillis()
            val cycle = currentAiCycleKey(nowMs)
            val subRef = aiSubscriptionDocRef(studentUid)
            val existingSubSnap = withServerReadRetry { subRef.get(Source.SERVER).await() }
            val existingSub = if (existingSubSnap.exists()) {
                existingSubSnap.toObject(CloudAiSubscription::class.java)
            } else {
                null
            }

            val windowExp = nowMs + durationDays.coerceAtLeast(1).toLong() * 24L * 60L * 60L * 1000L
            var (neon, hydrogen, flash) = extractCurrentBuckets(existingSub, nowMs, cycle)

            when (safePlan) {
                AiPlanTier.FLASH_38 -> {
                    flash = addPackToBucket(flash, FLASH_PACK_REQUESTS, windowExp)
                    if (resetUsage) flash = flash.copy(used = 0L)
                }
                AiPlanTier.HYDROGEN -> {
                    hydrogen = addPackToBucket(hydrogen, HYDROGEN_PACK_REQUESTS, windowExp)
                    if (resetUsage) hydrogen = hydrogen.copy(used = 0L)
                }
                AiPlanTier.NEON -> {
                    neon = addPackToBucket(neon, NEON_PACK_REQUESTS, windowExp)
                    if (resetUsage) neon = neon.copy(used = 0L)
                }
                AiPlanTier.BUNDLE_ALL -> {
                    neon = addPackToBucket(neon, BUNDLE_ALL_NEON_REQUESTS, windowExp)
                    hydrogen = addPackToBucket(hydrogen, HYDROGEN_PACK_REQUESTS, windowExp)
                    flash = addPackToBucket(flash, FLASH_PACK_REQUESTS, windowExp)
                    if (resetUsage) {
                        neon = neon.copy(used = 0L)
                        hydrogen = hydrogen.copy(used = 0L)
                        flash = flash.copy(used = 0L)
                    }
                }
                AiPlanTier.NONE -> Unit
            }

            val totalLimit = (neon.limit + hydrogen.limit + flash.limit).coerceIn(0L, 10000L)
            val totalUsed = (neon.used + hydrogen.used + flash.used).coerceIn(0L, totalLimit)
            val maxExpiry = maxOf(neon.expiresAtMillis, hydrogen.expiresAtMillis, flash.expiresAtMillis)
            val derivedPlan = when {
                neon.limit > 0L && hydrogen.limit > 0L && flash.limit > 0L -> AiPlanTier.BUNDLE_ALL
                neon.limit > 0L -> AiPlanTier.NEON
                hydrogen.limit > 0L -> AiPlanTier.HYDROGEN
                else -> AiPlanTier.FLASH_38
            }

            val cleanEmail = studentEmail.trim().ifBlank { existingSub?.email.orEmpty() }.take(200)
            val cleanName = studentDisplayName.trim().ifBlank { existingSub?.displayName.orEmpty() }.take(120)
            val cleanNote = adminNote.trim().ifBlank {
                "Approved ${safePlan.displayName} (HK$${safePlan.priceHkd} · 30 days)"
            }.take(200)

            val commonFields = mapOf(
                "email" to cleanEmail,
                "displayName" to cleanName,
                "plan" to derivedPlan.cloudValue,
                "monthlyLimit" to totalLimit,
                "requestsUsed" to totalUsed,
                "cycleKey" to cycle,
                "expiresAtMillis" to maxExpiry,
                "neonLimit" to neon.limit,
                "neonUsed" to neon.used,
                "neonExpiresAtMillis" to neon.expiresAtMillis,
                "hydrogenLimit" to hydrogen.limit,
                "hydrogenUsed" to hydrogen.used,
                "hydrogenExpiresAtMillis" to hydrogen.expiresAtMillis,
                "flashLimit" to flash.limit,
                "flashUsed" to flash.used,
                "flashExpiresAtMillis" to flash.expiresAtMillis,
                "approvedBy" to adminEmail.take(200),
                "updatedAt" to FieldValue.serverTimestamp()
            )

            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (existingSubSnap.exists()) {
                    subRef.update(commonFields).await()
                } else {
                    subRef.set(
                        commonFields + mapOf(
                            "userId" to studentUid,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }

                val reqRef = aiPaymentRequestDocRef(studentUid)
                if (reqRef.get(Source.SERVER).await().exists()) {
                    reqRef.update(
                        mapOf(
                            "status" to "APPROVED",
                            "requestedPlan" to safePlan.cloudValue,
                            "amountHkd" to safePlan.priceHkd.toLong(),
                            "adminNote" to cleanNote,
                            "needsAdminReview" to false,
                            "updatedAtMillis" to nowMs,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }
            Unit
        }
    }

    suspend fun approveAiTopUpAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String,
        bonusRequests: Int = TOPUP_REQUESTS_AMOUNT,
        durationDays: Int = 30,
        adminNote: String = "Approved +100 requests (HK$5 · resets in 30 days)"
    ): Result<Unit> {
        val path = "users/$studentUid/ai_access/subscription"
        return executeAdminOperation(OperationType.WRITE, path) { adminEmail ->
            val nowMs = System.currentTimeMillis()
            val cycle = currentAiCycleKey(nowMs)
            val subRef = aiSubscriptionDocRef(studentUid)
            val existingSubSnap = withServerReadRetry { subRef.get(Source.SERVER).await() }
            val existingSub = if (existingSubSnap.exists()) {
                existingSubSnap.toObject(CloudAiSubscription::class.java)
            } else {
                null
            }
            val windowExp = nowMs + durationDays.coerceAtLeast(1).toLong() * 24L * 60L * 60L * 1000L
            var (neon, hydrogen, flash) = extractCurrentBuckets(existingSub, nowMs, cycle)

            // HK$5 +100 top-up only applies to Flash 3.8 or Hydrogen (never Neon)
            if (existingSub == null || (hydrogen.limit <= 0L && flash.limit <= 0L)) {
                throw IOException("Student needs an active Flash 3.8 or Hydrogen 4 pack for the HK$5 +100 top-up.")
            }
            if (hydrogen.limit > 0L) {
                hydrogen = addPackToBucket(hydrogen, bonusRequests, windowExp)
            } else {
                flash = addPackToBucket(flash, bonusRequests, windowExp)
            }

            val totalLimit = (neon.limit + hydrogen.limit + flash.limit).coerceIn(1L, 10000L)
            val totalUsed = (neon.used + hydrogen.used + flash.used).coerceIn(0L, totalLimit)
            val maxExpiry = maxOf(neon.expiresAtMillis, hydrogen.expiresAtMillis, flash.expiresAtMillis)
            val derivedPlan = when {
                neon.limit > 0L && hydrogen.limit > 0L && flash.limit > 0L -> AiPlanTier.BUNDLE_ALL
                neon.limit > 0L -> AiPlanTier.NEON
                hydrogen.limit > 0L -> AiPlanTier.HYDROGEN
                else -> AiPlanTier.FLASH_38
            }
            val cleanEmail = studentEmail.trim().ifBlank { existingSub.email }.take(200)
            val cleanName = studentDisplayName.trim().ifBlank { existingSub.displayName }.take(120)

            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                subRef.update(
                    mapOf(
                        "email" to cleanEmail,
                        "displayName" to cleanName,
                        "plan" to derivedPlan.cloudValue,
                        "monthlyLimit" to totalLimit,
                        "requestsUsed" to totalUsed,
                        "cycleKey" to cycle,
                        "expiresAtMillis" to maxExpiry,
                        "neonLimit" to neon.limit,
                        "neonUsed" to neon.used,
                        "neonExpiresAtMillis" to neon.expiresAtMillis,
                        "hydrogenLimit" to hydrogen.limit,
                        "hydrogenUsed" to hydrogen.used,
                        "hydrogenExpiresAtMillis" to hydrogen.expiresAtMillis,
                        "flashLimit" to flash.limit,
                        "flashUsed" to flash.used,
                        "flashExpiresAtMillis" to flash.expiresAtMillis,
                        "approvedBy" to adminEmail.take(200),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()

                val reqRef = aiPaymentRequestDocRef(studentUid)
                if (reqRef.get(Source.SERVER).await().exists()) {
                    reqRef.update(
                        mapOf(
                            "status" to "APPROVED",
                            "requestedPlan" to AiPaymentOption.TOPUP_100.cloudValue,
                            "amountHkd" to AiPaymentOption.TOPUP_100.priceHkd.toLong(),
                            "adminNote" to adminNote.trim().take(200),
                            "needsAdminReview" to false,
                            "updatedAtMillis" to nowMs,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }
            Unit
        }
    }

    suspend fun resetStudentUsageAdmin(studentUid: String): Result<Unit> {
        val path = "users/$studentUid/ai_access/subscription"
        return executeAdminOperation(OperationType.UPDATE, path) { _ ->
            val subRef = aiSubscriptionDocRef(studentUid)
            if (!docExistsResilient(subRef)) {
                throw IOException("Student has no active AI plan yet.")
            }
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                subRef.update(
                    mapOf(
                        "requestsUsed" to 0L,
                        "neonUsed" to 0L,
                        "hydrogenUsed" to 0L,
                        "flashUsed" to 0L,
                        "freeLiteUsed" to 0L,
                        "circleTrialUsed" to 0L,
                        "cycleKey" to currentAiCycleKey(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            Unit
        }
    }

    suspend fun revokeAiAccessAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String,
        adminNote: String = ""
    ): Result<Unit> {
        val path = "users/$studentUid/ai_access/subscription"
        return executeAdminOperation(OperationType.WRITE, path) { adminEmail ->
            val nowMs = System.currentTimeMillis()
            val subRef = aiSubscriptionDocRef(studentUid)
            val subExists = withServerReadRetry { subRef.get(Source.SERVER).await().exists() }
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (subExists) {
                    subRef.update(
                        mapOf(
                            "email" to studentEmail.trim().take(200),
                            "displayName" to studentDisplayName.trim().take(120),
                            "plan" to "NONE",
                            "monthlyLimit" to 0L,
                            "requestsUsed" to 0L,
                            "cycleKey" to currentAiCycleKey(nowMs),
                            "expiresAtMillis" to 0L,
                            "neonLimit" to 0L,
                            "neonUsed" to 0L,
                            "neonExpiresAtMillis" to 0L,
                            "hydrogenLimit" to 0L,
                            "hydrogenUsed" to 0L,
                            "hydrogenExpiresAtMillis" to 0L,
                            "flashLimit" to 0L,
                            "flashUsed" to 0L,
                            "flashExpiresAtMillis" to 0L,
                            "approvedBy" to adminEmail.take(200),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
                val reqRef = aiPaymentRequestDocRef(studentUid)
                if (reqRef.get(Source.SERVER).await().exists()) {
                    reqRef.update(
                        mapOf(
                            "status" to "REJECTED",
                            "adminNote" to adminNote.trim().take(200),
                            "needsAdminReview" to false,
                            "updatedAtMillis" to nowMs,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
            }
            Unit
        }
    }

    suspend fun deleteAiPaymentRequestAdmin(studentUid: String): Result<Unit> {
        val cleanUid = studentUid.trim()
        if (cleanUid.isBlank()) {
            return Result.failure(IOException("Missing student ID."))
        }
        val path = "ai_payment_requests/$cleanUid"
        return executeAdminOperation(OperationType.DELETE, path) { _ ->
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                aiPaymentRequestDocRef(cleanUid).delete().await()
            }
            Unit
        }
    }

    /**
     * Event-driven online/offline presence write.
     * Called strictly on foreground/background/sign-out transitions (no polling/heartbeats).
     */
    suspend fun updateUserPresence(
        userId: String,
        email: String,
        displayName: String,
        online: Boolean,
        platform: String = "ANDROID"
    ): Result<Unit> {
        val uid = try {
            requireUserId(userId)
        } catch (e: Exception) {
            return Result.failure(e)
        }
        val path = "user_presence/$uid"
        val nowMs = System.currentTimeMillis()
        val docRef = userPresenceDocRef(uid)
        val updatePayload = CloudPayloadMappers.userPresenceUpdateMap(
            email = email,
            displayName = displayName,
            online = online,
            platform = platform,
            changedAtMillis = nowMs
        )
        val createPayload = CloudPayloadMappers.userPresenceCreateMap(
            userId = uid,
            email = email,
            displayName = displayName,
            online = online,
            platform = platform,
            changedAtMillis = nowMs
        )
        return try {
            withTimeout(CLOUD_WRITE_TIMEOUT_MS) {
                if (presenceDocExistsUid == uid) {
                    try {
                        docRef.update(updatePayload).await()
                    } catch (e: Exception) {
                        val fsErr = unwrapFirestoreException(e)
                        if (fsErr?.code == FirebaseFirestoreException.Code.NOT_FOUND) {
                            docRef.set(createPayload).await()
                        } else {
                            throw e
                        }
                    }
                } else {
                    val exists = runCatching { docRef.get(Source.SERVER).await().exists() }.getOrDefault(false)
                    if (exists) {
                        docRef.update(updatePayload).await()
                    } else {
                        docRef.set(createPayload).await()
                    }
                    presenceDocExistsUid = uid
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(friendlyCloudError(e))
        }
    }

    /**
     * Admin-only on-demand fetch of all user presence records (no constant live syncing).
     */
    suspend fun fetchAllUserPresenceAdmin(): Result<List<CloudUserPresence>> {
        val path = "user_presence"
        return executeAdminOperation(OperationType.LIST, path) { _ ->
            withTimeout(20_000L) {
                withServerReadRetry(timeoutMs = CLOUD_READ_TIMEOUT_MS) {
                    val snap = userPresenceCollection().get(Source.SERVER).await()
                    snap.toObjects(
                        CloudUserPresence::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedWith(
                        compareByDescending<CloudUserPresence> { it.online }
                            .thenByDescending { it.lastChangedAtMillis }
                    )
                }
            }
        }
    }

    private fun normalizeAlipayPhone(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return ""
        val hasLeadingPlus = trimmed.startsWith("+")
        val digitsOnly = trimmed.filter { it.isDigit() }
        if (digitsOnly.isEmpty()) return trimmed.take(40)
        return (if (hasLeadingPlus) "+$digitsOnly" else digitsOnly).take(40)
    }

    private fun unwrapFirestoreException(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
}
