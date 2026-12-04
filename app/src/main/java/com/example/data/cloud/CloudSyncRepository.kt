package com.example.data.cloud

import android.content.Context
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.data.security.AccountMetadata
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import java.io.IOException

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
        const val CLOUD_READ_TIMEOUT_MS = 12_000L
        const val CLOUD_WRITE_TIMEOUT_MS = 12_000L
        const val CLOUD_BATCH_TIMEOUT_MS = 15_000L
    }

    private fun cloudTimeoutException(cause: TimeoutCancellationException): IOException =
        IOException("Cloud sync timed out — saved on this device.", cause)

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
            val summary = withTimeout(CLOUD_READ_TIMEOUT_MS) {
                coroutineScope {
                    val profileDef = async { userDocRef(uid).get().await() }
                    val coursesDef = async { coursesCollection(uid).get().await() }
                    val classesDef = async { classesCollection(uid).get().await() }
                    val notesDef = async { notesCollection(uid).get().await() }
                    val itemsDef = async { academicItemsCollection(uid).get().await() }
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, path)
            Result.failure(e)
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
            val snap = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get().await() }
            val cleanName = displayName.trim().take(120)
            val cleanEmail = email.trim().take(200)
            val cleanHost = metadata.schoolHost.trim().take(200).takeIf { it.isNotEmpty() }

            if (!snap.exists()) {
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
        }
    }

    // --- Class Sessions Sync ---

    suspend fun upsertClassSession(userId: String, entity: ClassSessionEntity): Result<Unit> {
        val docId = CloudDocIds.classSessionDocId(entity.id)
        val path = "users/$userId/class_sessions/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = classesCollection(uid).document(docId)
            val exists = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get().await().exists() }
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            val existingDocs = withTimeout(CLOUD_READ_TIMEOUT_MS) { collection.get().await().documents }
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

            if (replaceExisting) {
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
                ensureBatchCapacity()
                if (docId in existingIds) {
                    currentBatch.update(ref, CloudPayloadMappers.classSessionUpdateMap(entity))
                } else {
                    currentBatch.set(ref, CloudPayloadMappers.classSessionCreateMap(uid, entity))
                }
                opsInBatch++
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                pendingBatches.forEach { it.commit().await() }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    // --- Personal Notes Sync ---

    suspend fun upsertPersonalNote(userId: String, entity: PersonalNoteEntity): Result<Unit> {
        val docId = CloudDocIds.personalNoteDocId(entity.id)
        val path = "users/$userId/personal_notes/$docId"
        return try {
            val uid = requireUserId(userId)
            val ref = notesCollection(uid).document(docId)
            val exists = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get().await().exists() }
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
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
            val existingDocs = withTimeout(CLOUD_READ_TIMEOUT_MS) { collection.get().await().documents }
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

            if (pruneRemoved) {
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
                ensureBatchCapacity()
                if (docId in existingIds) {
                    currentBatch.update(ref, CloudPayloadMappers.academicItemUpdateMap(entity))
                } else {
                    currentBatch.set(ref, CloudPayloadMappers.academicItemCreateMap(uid, entity))
                }
                opsInBatch++
            }

            if (opsInBatch > 0) {
                pendingBatches.add(currentBatch)
            }
            withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                pendingBatches.forEach { it.commit().await() }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            val exists = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get().await().exists() }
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, path)
            Result.failure(e)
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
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
            val existingDocs = withTimeout(CLOUD_READ_TIMEOUT_MS) { collection.get().await().documents }
            val existingIds = existingDocs.map { it.id }.toSet()
            val bounded = courses.take(60)
            val incomingIds = bounded.map { CloudDocIds.courseDocId(it.id) }.toSet()

            val batch = db.batch()
            var ops = 0

            if (pruneRemoved) {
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
                } else {
                    batch.set(ref, CloudPayloadMappers.courseCreateMap(uid, entity))
                }
                ops++
            }

            if (ops > 0) {
                withTimeout(CLOUD_BATCH_TIMEOUT_MS) {
                    batch.commit().await()
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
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
            val exists = withTimeout(CLOUD_READ_TIMEOUT_MS) { ref.get().await().exists() }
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, path)
            Result.failure(e)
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
            Result.failure(cloudTimeoutException(e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, path)
            Result.failure(e)
        }
    }

    private fun unwrapFirestoreException(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
}
