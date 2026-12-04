package com.example.data.cloud

import android.content.Context
import android.util.Log
import com.example.R
import com.example.data.local.AcademicItemEntity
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
import kotlinx.coroutines.CancellationException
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
import kotlinx.coroutines.withTimeout
import java.io.IOException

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

/**
 * Real-time cross-device Firestore synchronization repository.
 * Always connects to the provisioned named Firestore database (`R.string.firestore_database_id`),
 * scopes all reads and writes to `/users/{uid}`, and returns `Result<T>` on all mutations.
 */
class CloudSyncRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        db = FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private companion object {
        const val NETWORK_ENABLE_TIMEOUT_MS = 4_000L
        const val CLOUD_READ_TIMEOUT_MS = 10_000L
        const val CLOUD_WRITE_TIMEOUT_MS = 10_000L
        const val CLOUD_BATCH_TIMEOUT_MS = 14_000L
    }

    private data class ExistingCollectionDocs(
        val docs: List<DocumentSnapshot>,
        val fromServer: Boolean
    )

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
    private fun canvasIntegrationDocRef(userId: String) =
        userDocRef(userId).collection("integrations").document("canvas")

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
            Result.failure(friendlyCloudError(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path)
            Result.failure(friendlyCloudError(e))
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

    private fun unwrapFirestoreException(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
}
