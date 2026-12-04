package com.example.data.repository

import android.content.Context
import android.util.Log
import com.example.data.cloud.CloudSyncRepository
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.local.PersonalNoteEntity
import com.example.data.remote.CanvasApiService
import com.example.data.remote.CanvasAssignmentDto
import com.example.data.remote.CanvasCourseDto
import com.example.data.remote.CanvasDateParser
import com.example.data.remote.CanvasEnrollmentGradesDto
import com.example.data.remote.CanvasPlannerItemDto
import com.example.data.remote.CanvasTodoItemDto
import com.example.data.remote.CanvasUpcomingEventDto
import com.example.data.remote.CanvasUserEnrollmentDto
import com.example.data.remote.FlexiblePlannerSubmissionAdapter
import com.example.data.remote.IcsFeedParser
import com.example.data.security.AccountMetadata
import com.example.data.security.ConnectionMode
import com.example.data.security.SecureCredentialsStore
import com.example.data.security.UrlSecurityValidator
import com.example.reminders.ClassReminderScheduler
import com.google.firebase.firestore.FirebaseFirestoreException
import com.squareup.moshi.JsonDataException
import com.squareup.moshi.JsonEncodingException
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.IOException
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.random.Random

private const val TAG = "CanvasRepository"

data class SyncSummary(
    val courseCount: Int,
    val itemCount: Int
)

sealed interface CloudSyncStatus {
    data object Syncing : CloudSyncStatus
    data class Synced(val lastSyncedMillis: Long) : CloudSyncStatus
    data class Error(val message: String) : CloudSyncStatus
}

class CanvasRepository(
    context: Context,
    private val database: DueTodayDatabase,
    private val credentialsStore: SecureCredentialsStore,
    private val cloudSync: CloudSyncRepository? = null,
    private val signedInUserId: String? = null,
    private val signedInDisplayName: String = "",
    private val signedInEmail: String = ""
) {
    private val appContext = context.applicationContext
    private val canvasDao = database.canvasDao()
    private val classScheduleDao = database.classScheduleDao()
    private val personalNoteDao = database.personalNoteDao()

    val accountMetadata: StateFlow<AccountMetadata> = credentialsStore.metadata
    val courses: Flow<List<CourseEntity>> = canvasDao.observeCourses()
    val academicItems: Flow<List<AcademicItemEntity>> = canvasDao.observeItems()
    val classSessions: Flow<List<ClassSessionEntity>> = classScheduleDao.observeAllSessions()
    val personalNotes: Flow<List<PersonalNoteEntity>> = personalNoteDao.observeAllNotes()

    private val _cloudSyncStatus = MutableStateFlow<CloudSyncStatus>(CloudSyncStatus.Syncing)
    val cloudSyncStatus: StateFlow<CloudSyncStatus> = _cloudSyncStatus.asStateFlow()

    private var cloudSyncJob: Job? = null

    private val moshi: Moshi = Moshi.Builder()
        .add(FlexiblePlannerSubmissionAdapter())
        .addLast(KotlinJsonAdapterFactory())
        .build()

    // --- Cross-Device Firestore Sync Lifecycle ---

    fun startCloudSync(scope: CoroutineScope) {
        val syncRepo = cloudSync ?: return
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return
        cloudSyncJob?.cancel()

        cloudSyncJob = scope.launch(SupervisorJob() + Dispatchers.IO) {
            _cloudSyncStatus.value = CloudSyncStatus.Syncing

            // If a different Google account signed in on this device, clear previous user's local cache first
            val previousUid = credentialsStore.getLastSignedInUid()
            if (!previousUid.isNullOrBlank() && previousUid != uid) {
                canvasDao.clearAll()
                classScheduleDao.deleteAllSessions()
                personalNoteDao.deleteAllNotes()
                credentialsStore.clearConnection()
                credentialsStore.clearWorkspaceSync()
                rescheduleRemindersInternal()
            }
            credentialsStore.setLastSignedInUid(uid)

            // Bootstrap: if cloud has no data yet, migrate any existing on-device schedule/notes/Canvas cache up to cloud
            val inventoryResult = syncRepo.getCloudInventorySummary(uid)
            inventoryResult.fold(
                onSuccess = { summary ->
                    if (!summary.hasProfile) {
                        syncRepo.upsertUserProfile(
                            userId = uid,
                            displayName = effectiveDisplayName(),
                            email = signedInEmail,
                            metadata = credentialsStore.metadata.value
                        )
                    }
                    if (!summary.hasAnyCloudData) {
                        try {
                            withTimeout(20_000L) {
                                seedCloudFromLocalDevice(syncRepo, uid)
                            }
                        } catch (e: TimeoutCancellationException) {
                            Log.w(TAG, "Initial cloud seed timed out: ${e.message}")
                        }
                    }
                    _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                },
                onFailure = { err ->
                    Log.w(TAG, "Initial cloud inventory check failed: ${err.message}")
                    _cloudSyncStatus.value = CloudSyncStatus.Error("Offline — changes will sync when reconnected")
                }
            )

            // Start real-time Firestore snapshot listeners for all user collections
            launch {
                try {
                    syncRepo.observeUserProfile(uid).collect { profile ->
                        if (profile != null) {
                            credentialsStore.applyCloudPreferences(
                                showCompletedInToday = profile.showCompletedInToday,
                                classRemindersEnabled = profile.classRemindersEnabled,
                                morningSummaryEnabled = profile.morningSummaryEnabled,
                                morningSummaryHour = profile.morningSummaryHour.toInt(),
                                morningSummaryMinute = profile.morningSummaryMinute.toInt(),
                                assignmentRemindersEnabled = profile.assignmentRemindersEnabled,
                                assignmentReminderLeadHours = profile.assignmentReminderLeadHours.toInt()
                            )
                            rescheduleRemindersInternal()
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        firestoreErr.localizedMessage ?: "Cloud profile sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Cloud profile sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observeCourses(uid).collect { snapshot ->
                        val incoming = snapshot.items.map { it.toEntity() }.sortedBy { it.name.lowercase() }
                        val current = canvasDao.getAllCoursesOnce().sortedBy { it.name.lowercase() }
                        if (snapshot.isFromCache && incoming.isEmpty() && current.isNotEmpty()) {
                            Log.d(TAG, "Ignoring empty offline cache courses snapshot; keeping ${current.size} local courses")
                            return@collect
                        }
                        if (incoming != current) {
                            canvasDao.replaceCourses(incoming)
                        }
                        if (!snapshot.isFromCache) {
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        firestoreErr.localizedMessage ?: "Cloud courses sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Cloud courses sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observeClassSessions(uid).collect { snapshot ->
                        val incoming = snapshot.items.map { it.toEntity() }.sortedBy { it.id }
                        val current = classScheduleDao.getAllSessionsOnce().sortedBy { it.id }
                        if (snapshot.isFromCache && incoming.isEmpty() && current.isNotEmpty()) {
                            Log.d(TAG, "Ignoring empty offline cache schedule snapshot; keeping ${current.size} local sessions")
                            return@collect
                        }
                        if (incoming != current) {
                            classScheduleDao.replaceAllSessions(incoming)
                            rescheduleRemindersInternal()
                        }
                        if (!snapshot.isFromCache) {
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        firestoreErr.localizedMessage ?: "Cloud schedule sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Cloud schedule sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observePersonalNotes(uid).collect { snapshot ->
                        val incoming = snapshot.items.map { it.toEntity() }.sortedBy { it.id }
                        val current = personalNoteDao.getAllNotesOnce().sortedBy { it.id }
                        if (snapshot.isFromCache && incoming.isEmpty() && current.isNotEmpty()) {
                            Log.d(TAG, "Ignoring empty offline cache notes snapshot; keeping ${current.size} local notes")
                            return@collect
                        }
                        if (incoming != current) {
                            personalNoteDao.replaceAllNotes(incoming)
                            rescheduleRemindersInternal()
                        }
                        if (!snapshot.isFromCache) {
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        firestoreErr.localizedMessage ?: "Cloud notes sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Cloud notes sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observeAcademicItems(uid).collect { snapshot ->
                        val incoming = snapshot.items.map { it.toEntity() }.sortedBy { it.id }
                        val current = canvasDao.getAllItemsOnce().sortedBy { it.id }
                        if (snapshot.isFromCache && incoming.isEmpty() && current.isNotEmpty()) {
                            Log.d(TAG, "Ignoring empty offline cache items snapshot; keeping ${current.size} local items")
                            return@collect
                        }
                        if (incoming != current) {
                            canvasDao.replaceItems(incoming)
                            rescheduleRemindersInternal()
                        }
                        if (!snapshot.isFromCache) {
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        firestoreErr.localizedMessage ?: "Cloud deadlines sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Cloud deadlines sync paused"
                    )
                }
            }

            launch {
                try {
                    var handledInitialIntegration = false
                    syncRepo.observeCanvasIntegration(uid).collect { cloudCanvas ->
                        if (cloudCanvas != null) {
                            handledInitialIntegration = true
                            val localMeta = credentialsStore.metadata.value
                            if (!localMeta.isConnected) {
                                if (cloudCanvas.mode == "CANVAS_API" &&
                                    cloudCanvas.schoolHost.isNotBlank() &&
                                    cloudCanvas.accessToken.isNotBlank()
                                ) {
                                    val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(cloudCanvas.schoolHost)
                                        .getOrNull()
                                    if (baseUrl != null) {
                                        credentialsStore.saveApiConnection(
                                            baseUrl = baseUrl,
                                            schoolHost = UrlSecurityValidator.extractHostDisplay(baseUrl),
                                            accessToken = cloudCanvas.accessToken,
                                            studentName = cloudCanvas.studentName,
                                            syncTimeMillis = cloudCanvas.lastSyncMillis
                                        )
                                    }
                                } else if (cloudCanvas.mode == "ICS_FEED" && cloudCanvas.icsFeedUrl.isNotBlank()) {
                                    val validIcs = UrlSecurityValidator.normalizeAndValidateIcsUrl(cloudCanvas.icsFeedUrl)
                                        .getOrNull()
                                    if (validIcs != null) {
                                        credentialsStore.saveIcsConnection(
                                            icsUrl = validIcs,
                                            schoolHost = UrlSecurityValidator.extractHostDisplay(validIcs),
                                            syncTimeMillis = cloudCanvas.lastSyncMillis
                                        )
                                    }
                                }
                            }
                        } else if (!handledInitialIntegration) {
                            handledInitialIntegration = true
                            pushLocalCanvasIntegrationToCloud(syncRepo, uid)
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                } catch (e: Exception) {
                    Log.w(TAG, "Canvas integration observer skipped: ${e.message}")
                }
            }
        }
    }

    fun stopCloudSync() {
        cloudSyncJob?.cancel()
        cloudSyncJob = null
    }

    suspend fun pushAllLocalToCloud(): Result<Unit> = withContext(Dispatchers.IO) {
        val syncRepo = cloudSync ?: return@withContext Result.success(Unit)
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return@withContext Result.success(Unit)
        _cloudSyncStatus.value = CloudSyncStatus.Syncing
        val result: Result<Unit> = try {
            withTimeout(25_000L) {
                syncRepo.upsertUserProfile(
                    userId = uid,
                    displayName = effectiveDisplayName(),
                    email = signedInEmail,
                    metadata = credentialsStore.metadata.value
                ).getOrThrow()
                val localCourses = canvasDao.getAllCoursesOnce()
                if (localCourses.isNotEmpty()) {
                    syncRepo.syncCoursesBatch(uid, localCourses, pruneRemoved = false).getOrThrow()
                }
                val localItems = canvasDao.getAllItemsOnce()
                if (localItems.isNotEmpty()) {
                    syncRepo.syncAcademicItemsBatch(uid, localItems, pruneRemoved = false).getOrThrow()
                }
                val localSessions = classScheduleDao.getAllSessionsOnce()
                if (localSessions.isNotEmpty()) {
                    syncRepo.syncClassSessionsBatch(uid, localSessions, replaceExisting = false).getOrThrow()
                }
                val localNotes = personalNoteDao.getAllNotesOnce()
                localNotes.forEach { note ->
                    syncRepo.upsertPersonalNote(uid, note).getOrThrow()
                }
                pushLocalCanvasIntegrationToCloud(syncRepo, uid)
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            Result.failure(IOException("Cloud sync timed out — changes saved on this device.", e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
        result.fold(
            onSuccess = { _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis()) },
            onFailure = { err ->
                _cloudSyncStatus.value = CloudSyncStatus.Error(err.localizedMessage ?: "Cloud sync failed")
            }
        )
        result
    }

    private suspend fun seedCloudFromLocalDevice(syncRepo: CloudSyncRepository, uid: String) {
        val localCourses = canvasDao.getAllCoursesOnce()
        val localItems = canvasDao.getAllItemsOnce()
        val localSessions = classScheduleDao.getAllSessionsOnce()
        val localNotes = personalNoteDao.getAllNotesOnce()

        if (localCourses.isNotEmpty()) {
            syncRepo.syncCoursesBatch(uid, localCourses, pruneRemoved = false)
        }
        if (localItems.isNotEmpty()) {
            syncRepo.syncAcademicItemsBatch(uid, localItems, pruneRemoved = false)
        }
        if (localSessions.isNotEmpty()) {
            syncRepo.syncClassSessionsBatch(uid, localSessions, replaceExisting = false)
        }
        localNotes.forEach { note ->
            syncRepo.upsertPersonalNote(uid, note)
        }
        pushLocalCanvasIntegrationToCloud(syncRepo, uid)
    }

    private suspend fun pushLocalCanvasIntegrationToCloud(syncRepo: CloudSyncRepository, uid: String) {
        val meta = credentialsStore.metadata.value
        val secret = credentialsStore.readSecret().orEmpty().trim()
        if (!meta.isConnected || secret.isEmpty()) return
        when (meta.mode) {
            ConnectionMode.CANVAS_API -> syncRepo.upsertCanvasIntegration(
                userId = uid,
                mode = "CANVAS_API",
                schoolHost = meta.schoolHost,
                accessToken = secret,
                icsFeedUrl = "",
                studentName = meta.studentName,
                lastSyncMillis = meta.lastSyncEpochMillis
            )
            ConnectionMode.ICS_FEED -> syncRepo.upsertCanvasIntegration(
                userId = uid,
                mode = "ICS_FEED",
                schoolHost = meta.schoolHost,
                accessToken = "",
                icsFeedUrl = secret,
                studentName = meta.studentName,
                lastSyncMillis = meta.lastSyncEpochMillis
            )
            ConnectionMode.NONE -> Unit
        }
    }

    private suspend fun pushProfileToCloud() {
        val syncRepo = cloudSync ?: return
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return
        val res = syncRepo.upsertUserProfile(
            userId = uid,
            displayName = effectiveDisplayName(),
            email = signedInEmail,
            metadata = credentialsStore.metadata.value
        )
        updateSyncStatusFromResult(res)
    }

    private fun updateSyncStatusFromResult(result: Result<Unit>) {
        result.fold(
            onSuccess = { _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis()) },
            onFailure = { err ->
                _cloudSyncStatus.value = CloudSyncStatus.Error(
                    err.localizedMessage ?: "Cloud sync pending"
                )
            }
        )
    }

    private fun effectiveDisplayName(): String {
        return credentialsStore.metadata.value.studentName.ifBlank { signedInDisplayName }.trim()
    }

    private fun generateCrossDeviceLocalId(): Long {
        return Random.nextInt(100_000, 1_999_999_999).toLong()
    }

    private fun unwrapFirestoreException(error: Throwable): FirebaseFirestoreException? =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()

    // --- Canvas Connections ---

    suspend fun connectWithAccessToken(rawDomain: String, rawToken: String): Result<SyncSummary> {
        val token = rawToken.trim()
        if (token.isEmpty()) {
            return Result.failure(IllegalArgumentException("Paste your Canvas Personal Access Token."))
        }
        val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(rawDomain)
            .getOrElse { return Result.failure(it) }

        return fetchAndCacheCanvasApi(baseUrl = baseUrl, accessToken = token, persistCredentials = true)
    }

    suspend fun connectWithIcsFeed(rawIcsUrl: String): Result<SyncSummary> {
        val validUrl = UrlSecurityValidator.normalizeAndValidateIcsUrl(rawIcsUrl)
            .getOrElse { return Result.failure(it) }

        return fetchAndCacheIcsFeed(icsUrl = validUrl, persistCredentials = true)
    }

    suspend fun syncNow(): Result<SyncSummary> {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()
        return when (meta.mode) {
            ConnectionMode.CANVAS_API -> {
                if (meta.baseUrl.isBlank() || secret.isNullOrBlank()) {
                    Result.failure(IllegalStateException("Canvas credentials are missing. Re-link your account."))
                } else {
                    fetchAndCacheCanvasApi(baseUrl = meta.baseUrl, accessToken = secret, persistCredentials = false)
                }
            }
            ConnectionMode.ICS_FEED -> {
                if (secret.isNullOrBlank()) {
                    Result.failure(IllegalStateException("Canvas calendar link is missing. Re-link your account."))
                } else {
                    fetchAndCacheIcsFeed(icsUrl = secret, persistCredentials = false)
                }
            }
            ConnectionMode.NONE -> {
                Result.failure(IllegalStateException("No school Canvas account is linked yet."))
            }
        }
    }

    suspend fun toggleLocalCompleted(itemId: String, completed: Boolean) = withContext(Dispatchers.IO) {
        canvasDao.setLocalCompleted(itemId, completed)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            val entity = canvasDao.getItemById(itemId)
            if (entity != null) {
                updateSyncStatusFromResult(syncRepo.updateAcademicItemCompleted(uid, entity, completed))
            }
        }
    }

    suspend fun setItemCompletionStatus(
        itemId: String,
        localCompleted: Boolean,
        canvasSubmitted: Boolean,
        canvasGraded: Boolean
    ) = withContext(Dispatchers.IO) {
        canvasDao.setCompletionStatus(itemId, localCompleted, canvasSubmitted, canvasGraded)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            val entity = canvasDao.getItemById(itemId)
            if (entity != null) {
                updateSyncStatusFromResult(
                    syncRepo.updateAcademicItemStatus(
                        userId = uid,
                        entity = entity,
                        localCompleted = localCompleted,
                        canvasSubmitted = canvasSubmitted,
                        canvasGraded = canvasGraded
                    )
                )
            }
        }
    }

    suspend fun setShowCompletedInToday(show: Boolean) = withContext(Dispatchers.IO) {
        credentialsStore.setShowCompletedInToday(show)
        pushProfileToCloud()
    }

    fun skipOnboardingForNow() {
        credentialsStore.setOnboardingSkipped(true)
    }

    suspend fun disconnectCanvas() = withContext(Dispatchers.IO) {
        credentialsStore.clearConnection()
        canvasDao.clearAll()
        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            syncRepo.clearCourses(uid)
            syncRepo.clearAcademicItems(uid)
            syncRepo.deleteCanvasIntegration(uid)
            pushProfileToCloud()
        }
    }

    // --- Class Schedule & Reminders ---

    suspend fun saveClassSessions(
        editingSessionId: Long?,
        className: String,
        courseCode: String,
        location: String,
        instructor: String,
        daysOfWeek: Set<Int>,
        startMinuteOfDay: Int,
        endMinuteOfDay: Int,
        colorIndex: Int,
        reminderEnabled: Boolean,
        reminderMinutesBefore: Int
    ) = withContext(Dispatchers.IO) {
        val cleanName = className.trim()
        if (cleanName.isEmpty() || daysOfWeek.isEmpty()) return@withContext

        val savedEntities = mutableListOf<ClassSessionEntity>()
        if (editingSessionId != null) {
            val primaryDay = daysOfWeek.first()
            val updated = ClassSessionEntity(
                id = editingSessionId,
                className = cleanName,
                courseCode = courseCode.trim(),
                location = location.trim(),
                instructor = instructor.trim(),
                dayOfWeek = primaryDay,
                startMinuteOfDay = startMinuteOfDay,
                endMinuteOfDay = endMinuteOfDay,
                colorIndex = colorIndex,
                reminderEnabled = reminderEnabled,
                reminderMinutesBefore = reminderMinutesBefore
            )
            classScheduleDao.upsertSession(updated)
            savedEntities.add(updated)

            val extraDays = daysOfWeek.drop(1)
            if (extraDays.isNotEmpty()) {
                val extraEntities = extraDays.map { day ->
                    ClassSessionEntity(
                        id = generateCrossDeviceLocalId(),
                        className = cleanName,
                        courseCode = courseCode.trim(),
                        location = location.trim(),
                        instructor = instructor.trim(),
                        dayOfWeek = day,
                        startMinuteOfDay = startMinuteOfDay,
                        endMinuteOfDay = endMinuteOfDay,
                        colorIndex = colorIndex,
                        reminderEnabled = reminderEnabled,
                        reminderMinutesBefore = reminderMinutesBefore
                    )
                }
                classScheduleDao.insertSessions(extraEntities)
                savedEntities.addAll(extraEntities)
            }
        } else {
            val entities = daysOfWeek.sorted().map { day ->
                ClassSessionEntity(
                    id = generateCrossDeviceLocalId(),
                    className = cleanName,
                    courseCode = courseCode.trim(),
                    location = location.trim(),
                    instructor = instructor.trim(),
                    dayOfWeek = day,
                    startMinuteOfDay = startMinuteOfDay,
                    endMinuteOfDay = endMinuteOfDay,
                    colorIndex = colorIndex,
                    reminderEnabled = reminderEnabled,
                    reminderMinutesBefore = reminderMinutesBefore
                )
            }
            classScheduleDao.insertSessions(entities)
            savedEntities.addAll(entities)
        }

        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null && savedEntities.isNotEmpty()) {
            val res = if (savedEntities.size == 1) {
                syncRepo.upsertClassSession(uid, savedEntities.first())
            } else {
                syncRepo.syncClassSessionsBatch(uid, savedEntities, replaceExisting = false)
            }
            updateSyncStatusFromResult(res)
        }
    }

    suspend fun deleteClassSession(sessionId: Long) = withContext(Dispatchers.IO) {
        ClassReminderScheduler.cancelSessionReminder(appContext, sessionId)
        classScheduleDao.deleteById(sessionId)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(syncRepo.deleteClassSession(uid, sessionId))
        }
    }

    suspend fun importClassSessions(
        sessions: List<ClassSessionEntity>,
        replaceExisting: Boolean
    ): Int = withContext(Dispatchers.IO) {
        if (sessions.isEmpty()) return@withContext 0

        val assignedSessions = sessions.map { entity ->
            if (entity.id == 0L) entity.copy(id = generateCrossDeviceLocalId()) else entity
        }

        if (replaceExisting) {
            val existing = classScheduleDao.getAllSessionsOnce()
            existing.forEach { old ->
                ClassReminderScheduler.cancelSessionReminder(appContext, old.id)
            }
            classScheduleDao.replaceAllSessions(assignedSessions)
        } else {
            classScheduleDao.insertSessions(assignedSessions)
        }

        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(
                syncRepo.syncClassSessionsBatch(uid, assignedSessions, replaceExisting = replaceExisting)
            )
        }

        assignedSessions.size
    }

    suspend fun setClassRemindersEnabled(enabled: Boolean) = withContext(Dispatchers.IO) {
        credentialsStore.setClassRemindersEnabled(enabled)
        rescheduleRemindersInternal()
        pushProfileToCloud()
    }

    suspend fun setMorningSummary(enabled: Boolean, hour: Int, minute: Int) = withContext(Dispatchers.IO) {
        credentialsStore.setMorningSummarySettings(enabled, hour, minute)
        rescheduleRemindersInternal()
        pushProfileToCloud()
    }

    suspend fun setAssignmentReminderSettings(enabled: Boolean, leadHours: Int) = withContext(Dispatchers.IO) {
        credentialsStore.setAssignmentReminderSettings(enabled, leadHours)
        rescheduleRemindersInternal()
        pushProfileToCloud()
    }

    // --- Personal Notes & Custom Reminders ---

    suspend fun savePersonalNote(
        editingId: Long?,
        title: String,
        body: String,
        remindAtMillis: Long?,
        isPinned: Boolean,
        colorIndex: Int
    ) = withContext(Dispatchers.IO) {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return@withContext
        val now = System.currentTimeMillis()
        val existing = editingId?.let { personalNoteDao.getNoteById(it) }
        val targetId = editingId ?: generateCrossDeviceLocalId()
        val entity = PersonalNoteEntity(
            id = targetId,
            title = cleanTitle,
            body = body.trim(),
            remindAtMillis = remindAtMillis,
            isCompleted = existing?.isCompleted ?: false,
            isPinned = isPinned,
            colorIndex = colorIndex,
            createdAtMillis = existing?.createdAtMillis ?: now,
            updatedAtMillis = now
        )
        personalNoteDao.upsertNote(entity)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(syncRepo.upsertPersonalNote(uid, entity))
        }
    }

    suspend fun toggleNoteCompleted(note: PersonalNoteEntity) {
        setNoteCompleted(note.id, !note.isCompleted)
    }

    suspend fun setNoteCompleted(noteId: Long, completed: Boolean) = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        personalNoteDao.setCompleted(noteId, completed, now)
        if (completed) {
            ClassReminderScheduler.cancelNoteReminder(appContext, noteId)
        }
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            val updated = personalNoteDao.getNoteById(noteId)
            if (updated != null) {
                updateSyncStatusFromResult(syncRepo.upsertPersonalNote(uid, updated))
            }
        }
    }

    suspend fun toggleNotePinned(note: PersonalNoteEntity) = withContext(Dispatchers.IO) {
        val nextPinned = !note.isPinned
        val now = System.currentTimeMillis()
        personalNoteDao.setPinned(note.id, nextPinned, now)

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            val updated = note.copy(isPinned = nextPinned, updatedAtMillis = now)
            updateSyncStatusFromResult(syncRepo.upsertPersonalNote(uid, updated))
        }
    }

    suspend fun deletePersonalNote(noteId: Long) = withContext(Dispatchers.IO) {
        ClassReminderScheduler.cancelNoteReminder(appContext, noteId)
        personalNoteDao.deleteById(noteId)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(syncRepo.deletePersonalNote(uid, noteId))
        }
    }

    suspend fun sendTestTodayClassesReminder(): Boolean = withContext(Dispatchers.IO) {
        val todayIso = com.example.ui.util.DueDateFormatter.currentIsoDayOfWeek()
        val todaySessions = classScheduleDao.getSessionsForDayOnce(todayIso)
        ClassReminderScheduler.postTodayClassesSummaryNotification(appContext, todaySessions)
    }

    suspend fun rescheduleRemindersInternal() = withContext(Dispatchers.IO) {
        val allSessions = classScheduleDao.getAllSessionsOnce()
        val allItems = canvasDao.getAllItemsOnce()
        val allNotes = personalNoteDao.getAllNotesOnce()
        ClassReminderScheduler.rescheduleAll(
            context = appContext,
            sessions = allSessions,
            metadata = credentialsStore.metadata.value,
            items = allItems,
            notes = allNotes
        )
    }

    // --- Real Canvas LMS REST API Sync (including Live Course Grades) ---

    private suspend fun fetchAndCacheCanvasApi(
        baseUrl: String,
        accessToken: String,
        persistCredentials: Boolean
    ): Result<SyncSummary> = withContext(Dispatchers.IO) {
        try {
            val api = createCanvasApiService(baseUrl, accessToken)
            val now = System.currentTimeMillis()
            val preservedLocalDone = canvasDao.getLocallyCompletedIds().toSet()

            // Verify credentials via /api/v1/users/self first
            val user = api.getCurrentUser()
            val studentName = (user.shortName?.takeIf { it.isNotBlank() } ?: user.name.orEmpty()).trim()

            // Fetch courses (with total_scores + current_grading_period_scores), enrollments fallback,
            // planner items, todo queue, missing submissions, and upcoming events in parallel
            val parallel = coroutineScope {
                val coursesDef = async { runCatchingNonCancellation { api.getActiveCourses() } }
                val enrollmentsDef = async { runCatchingNonCancellation { api.getStudentEnrollments() } }
                val plannerDef = async {
                    val startIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(-14, now)
                    val endIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(60, now)
                    runCatchingNonCancellation { api.getPlannerItems(startIso, endIso) }
                }
                val todoDef = async { runCatchingNonCancellation { api.getTodoItems() } }
                val missingDef = async { runCatchingNonCancellation { api.getMissingSubmissions() } }
                val upcomingDef = async { runCatchingNonCancellation { api.getUpcomingEvents() } }
                CanvasParallelFetch(
                    courses = coursesDef.await(),
                    enrollments = enrollmentsDef.await(),
                    planner = plannerDef.await(),
                    todo = todoDef.await(),
                    missing = missingDef.await(),
                    upcoming = upcomingDef.await()
                )
            }

            val rawCourses = parallel.courses.getOrDefault(emptyList())
            val rawEnrollments = parallel.enrollments.getOrDefault(emptyList())
            val rawPlanner = parallel.planner.getOrDefault(emptyList())
            val rawTodo = parallel.todo.getOrDefault(emptyList())
            val rawMissing = parallel.missing.getOrDefault(emptyList())
            val rawUpcoming = parallel.upcoming.getOrDefault(emptyList())

            if (parallel.courses.isFailure && parallel.enrollments.isFailure && rawPlanner.isEmpty() && rawTodo.isEmpty() && rawMissing.isEmpty() && rawUpcoming.isEmpty()) {
                val firstErr = parallel.courses.exceptionOrNull()
                    ?: parallel.enrollments.exceptionOrNull()
                    ?: IOException("Unable to reach Canvas right now.")
                throw firstErr
            }

            // Build fallback grade map from /api/v1/users/self/enrollments
            val enrollmentGradesByCourseId = HashMap<Long, CanvasEnrollmentGradesDto>()
            rawEnrollments
                .filter { it.courseId != null && it.grades != null }
                .forEach { enrollment ->
                    val cid = enrollment.courseId ?: return@forEach
                    val grades = enrollment.grades ?: return@forEach
                    val isStudent = enrollment.type.equals("StudentEnrollment", ignoreCase = true) ||
                        enrollment.type.equals("student", ignoreCase = true)
                    if (isStudent || !enrollmentGradesByCourseId.containsKey(cid)) {
                        enrollmentGradesByCourseId[cid] = grades
                    }
                }

            val activeCourses = rawCourses
                .filter { it.accessRestrictedByDate != true && !it.name.isNullOrBlank() }
                .mapIndexed { idx, dto ->
                    val name = dto.name?.trim().orEmpty()
                    val code = dto.courseCode?.trim()?.ifBlank { name } ?: name
                    val (score, grade) = extractCourseGrade(dto, enrollmentGradesByCourseId[dto.id])
                    CourseEntity(
                        id = dto.id.toString(),
                        name = name,
                        courseCode = code,
                        colorIndex = stableColorIndex(dto.id.toString(), idx),
                        currentScore = score,
                        currentGrade = grade
                    )
                }

            val courseMap = activeCourses.associateBy { it.id }.toMutableMap()
            val mergedItems = LinkedHashMap<String, AcademicItemEntity>()

            fun resolveCourse(courseId: Long?, fallbackName: String?): CourseEntity {
                val idKey = courseId?.toString()
                if (idKey != null && courseMap.containsKey(idKey)) {
                    return courseMap.getValue(idKey)
                }
                val displayName = fallbackName?.trim()?.ifBlank { "Canvas" } ?: "Canvas"
                val synthId = idKey ?: "ctx_${abs(displayName.hashCode())}"
                val fallbackGrades = courseId?.let { enrollmentGradesByCourseId[it] }
                val score = (fallbackGrades?.currentScore ?: fallbackGrades?.finalScore)
                    ?.takeIf { !it.isNaN() && !it.isInfinite() && it in 0.0..200.0 }
                val grade = (fallbackGrades?.currentGrade ?: fallbackGrades?.finalGrade)
                    ?.trim()?.takeIf { it.isNotEmpty() }
                return courseMap.getOrPut(synthId) {
                    CourseEntity(
                        id = synthId,
                        name = displayName,
                        courseCode = displayName,
                        colorIndex = stableColorIndex(synthId, courseMap.size),
                        currentScore = score,
                        currentGrade = grade
                    )
                }
            }

            fun resolveAbsoluteUrl(rawUrl: String?): String? {
                if (rawUrl.isNullOrBlank()) return null
                val full = if (rawUrl.startsWith("/")) {
                    baseUrl.trimEnd('/') + rawUrl
                } else {
                    rawUrl
                }
                return full.takeIf { UrlSecurityValidator.isSafeExternalWebUrl(it) }
            }

            // 1. Planner items (richest source of student due dates + submission states)
            for (item in rawPlanner) {
                val plannable = item.plannable ?: continue
                val title = plannable.title?.trim().orEmpty()
                if (title.isEmpty()) continue
                val rawType = item.plannableType.orEmpty().lowercase()
                if (rawType == "announcement") continue

                val itemType = when {
                    rawType.contains("quiz") -> "QUIZ"
                    rawType.contains("discussion") -> "DISCUSSION"
                    rawType.contains("calendar_event") -> "EVENT"
                    rawType.contains("planner_note") -> "TODO"
                    else -> "ASSIGNMENT"
                }

                val stableKey = when (itemType) {
                    "ASSIGNMENT", "QUIZ", "DISCUSSION" -> "asgn_${item.plannableId ?: plannable.id ?: title.hashCode()}"
                    else -> "plan_${item.plannableId ?: plannable.id ?: title.hashCode()}"
                }

                val course = resolveCourse(item.courseId, item.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(
                    plannable.dueAt ?: plannable.todoDate ?: item.plannableDate
                )

                val sub = item.submissions
                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = itemType,
                    dueAtMillis = dueMillis,
                    isAllDay = plannable.allDay == true,
                    pointsPossible = plannable.pointsPossible,
                    descriptionPlain = UrlSecurityValidator.stripHtmlToPlainText(plannable.details),
                    htmlUrl = resolveAbsoluteUrl(item.htmlUrl),
                    canvasSubmitted = sub?.submitted == true || sub?.excused == true,
                    canvasGraded = sub?.graded == true,
                    canvasMissing = sub?.missing == true,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 2. Missing submissions
            for (asgn in rawMissing) {
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val course = resolveCourse(asgn.courseId, null)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = false,
                    canvasGraded = false,
                    canvasMissing = true,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 3. Canvas To-Do items
            for (todo in rawTodo) {
                val asgn = todo.assignment ?: continue
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val course = resolveCourse(todo.courseId ?: asgn.courseId, todo.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl ?: todo.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = existing?.canvasSubmitted ?: false,
                    canvasGraded = existing?.canvasGraded ?: false,
                    canvasMissing = existing?.canvasMissing ?: false,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 4. Upcoming events
            for (event in rawUpcoming) {
                val asgn = event.assignment
                val title = (asgn?.name ?: event.title)?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = if (asgn != null) "asgn_${asgn.id}" else "evt_${event.id ?: title.hashCode()}"
                val course = resolveCourse(asgn?.courseId, event.contextName)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn?.dueAt ?: event.startAt ?: event.endAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn?.description ?: event.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = when {
                        asgn?.isQuizAssignment == true -> "QUIZ"
                        asgn != null -> "ASSIGNMENT"
                        else -> "EVENT"
                    },
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = event.allDay == true,
                    pointsPossible = asgn?.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn?.htmlUrl ?: event.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = existing?.canvasSubmitted ?: false,
                    canvasGraded = existing?.canvasGraded ?: false,
                    canvasMissing = existing?.canvasMissing ?: false,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            // 5. Enrich upcoming course assignments (up to 10 active courses concurrently)
            val perCourseResults = coroutineScope {
                activeCourses.take(10).map { course ->
                    async {
                        val courseIdLong = course.id.toLongOrNull()
                            ?: return@async Result.success(emptyList<Pair<CourseEntity, CanvasAssignmentDto>>())
                        runCatchingNonCancellation { api.getCourseAssignments(courseIdLong) }
                            .map { list -> list.map { course to it } }
                    }
                }.awaitAll()
            }
            val perCourseSuccessCount = perCourseResults.count { it.isSuccess }
            val perCourseAssignments = perCourseResults.flatMap { it.getOrDefault(emptyList()) }

            for ((course, asgn) in perCourseAssignments) {
                if (asgn.published == false) continue
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                val stableKey = "asgn_${asgn.id}"
                val existing = mergedItems[stableKey]
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val sub = asgn.submission
                val submitted = sub?.workflowState in setOf("submitted", "graded", "pending_review") ||
                    sub?.submittedAt != null ||
                    sub?.excused == true
                val graded = sub?.workflowState == "graded" || sub?.gradedAt != null
                val missing = sub?.missing == true
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = if (asgn.isQuizAssignment == true) "QUIZ" else "ASSIGNMENT",
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = false,
                    pointsPossible = asgn.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(asgn.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = submitted || (existing?.canvasSubmitted == true),
                    canvasGraded = graded || (existing?.canvasGraded == true),
                    canvasMissing = missing || (existing?.canvasMissing == true),
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now
                )
            }

            val anyItemEndpointSucceeded = parallel.planner.isSuccess ||
                parallel.todo.isSuccess ||
                parallel.missing.isSuccess ||
                parallel.upcoming.isSuccess ||
                perCourseSuccessCount > 0

            if (activeCourses.isNotEmpty() && !anyItemEndpointSucceeded) {
                return@withContext Result.failure(
                    IOException("Couldn't refresh assignments from Canvas right now. Keeping your saved deadlines.")
                )
            }

            val finalCourses = courseMap.values.sortedBy { it.name.lowercase() }
            val finalItems = mergedItems.values.toList()
            val canReplaceCourses = parallel.courses.isSuccess && finalCourses.isNotEmpty()

            if (canReplaceCourses && anyItemEndpointSucceeded) {
                canvasDao.replaceCache(finalCourses, finalItems)
            } else if (canReplaceCourses) {
                canvasDao.replaceCourses(finalCourses)
            } else if (anyItemEndpointSucceeded) {
                canvasDao.replaceItems(finalItems)
            }
            rescheduleRemindersInternal()

            val schoolHost = UrlSecurityValidator.extractHostDisplay(baseUrl)
            if (persistCredentials) {
                credentialsStore.saveApiConnection(
                    baseUrl = baseUrl,
                    schoolHost = schoolHost,
                    accessToken = accessToken,
                    studentName = studentName,
                    syncTimeMillis = now
                )
            } else {
                credentialsStore.updateLastSync(now, studentName)
            }

            // Mirror updated Canvas courses (with grades) and deadlines to Firestore with a bounded timeout
            val syncRepo = cloudSync
            val uid = signedInUserId?.takeIf { it.isNotBlank() }
            if (syncRepo != null && uid != null) {
                try {
                    withTimeout(20_000L) {
                        val cRes = syncRepo.syncCoursesBatch(
                            uid,
                            finalCourses,
                            pruneRemoved = canReplaceCourses
                        )
                        val iRes = if (anyItemEndpointSucceeded) {
                            syncRepo.syncAcademicItemsBatch(
                                uid,
                                finalItems,
                                pruneRemoved = finalItems.isNotEmpty()
                            )
                        } else {
                            Result.success(Unit)
                        }
                        syncRepo.upsertCanvasIntegration(
                            userId = uid,
                            mode = "CANVAS_API",
                            schoolHost = schoolHost,
                            accessToken = accessToken,
                            icsFeedUrl = "",
                            studentName = studentName,
                            lastSyncMillis = now
                        )
                        pushProfileToCloud()
                        if (cRes.isFailure) updateSyncStatusFromResult(cRes)
                        else if (iRes.isFailure) updateSyncStatusFromResult(iRes)
                        else _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                    }
                } catch (e: TimeoutCancellationException) {
                    Log.w(TAG, "Cloud mirror after Canvas sync timed out", e)
                    _cloudSyncStatus.value = CloudSyncStatus.Error("Saved on device — cloud sync paused")
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    Log.w(TAG, "Cloud mirror after Canvas sync failed", e)
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Saved on device — cloud sync paused"
                    )
                }
            }

            val storedCourseCount = if (canReplaceCourses) finalCourses.size else canvasDao.getAllCoursesOnce().size
            val storedItemCount = if (anyItemEndpointSucceeded) finalItems.size else canvasDao.getAllItemsOnce().size
            Result.success(SyncSummary(courseCount = storedCourseCount, itemCount = storedItemCount))
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = when (e.code()) {
                401 -> "Canvas rejected that Access Token (401). Double-check the token or generate a new one in Canvas Settings."
                403 -> "Access denied (403). Your school may restrict API access — try linking with the Calendar Feed (.ics) tab instead."
                404 -> if (suggestion != null) {
                    "Canvas wasn't found at that URL (404). Did you mean $suggestion?"
                } else {
                    "Canvas API wasn't found at that URL (404). Verify your school's Canvas domain (e.g., school.instructure.com)."
                }
                else -> "Canvas returned HTTP ${e.code()}. Please try again in a moment."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: JsonEncodingException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = if (suggestion != null) {
                "That address returned a webpage instead of Canvas. Check the spelling — did you mean $suggestion?"
            } else {
                "That URL didn't return a Canvas API response (got a webpage instead of JSON). Double-check your school's Canvas domain or try the Calendar Link tab."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: JsonDataException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = if (suggestion != null) {
                "Unexpected response from that URL. Check the spelling — did you mean $suggestion?"
            } else {
                "Canvas returned an unexpected response format. Double-check your school's Canvas URL or try the Calendar Link tab."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: UnknownHostException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = if (suggestion != null) {
                "Couldn't reach that domain. Check the spelling — did you mean $suggestion?"
            } else {
                "Couldn't reach that school Canvas domain. Check your spelling and internet connection."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: Exception) {
            Result.failure(IOException(e.message ?: "Unable to sync with Canvas right now.", e))
        }
    }

    private fun extractCourseGrade(
        dto: CanvasCourseDto,
        fallbackGrades: CanvasEnrollmentGradesDto?
    ): Pair<Double?, String?> {
        val studentEnrollment = dto.enrollments
            ?.firstOrNull {
                it.type.equals("student", ignoreCase = true) ||
                    it.role.equals("StudentEnrollment", ignoreCase = true)
            }
            ?: dto.enrollments?.firstOrNull()

        val rawScore = studentEnrollment?.currentPeriodScore
            ?: studentEnrollment?.computedCurrentScore
            ?: fallbackGrades?.currentScore
            ?: studentEnrollment?.computedFinalScore
            ?: fallbackGrades?.finalScore

        val score = rawScore?.takeIf { !it.isNaN() && !it.isInfinite() && it in 0.0..200.0 }

        val grade = (studentEnrollment?.currentPeriodGrade
            ?: studentEnrollment?.computedCurrentGrade
            ?: fallbackGrades?.currentGrade
            ?: studentEnrollment?.computedFinalGrade
            ?: fallbackGrades?.finalGrade)
            ?.trim()
            ?.takeIf { it.isNotEmpty() }

        return score to grade
    }

    // --- Real Canvas Calendar Feed (.ics) Sync ---

    private suspend fun fetchAndCacheIcsFeed(
        icsUrl: String,
        persistCredentials: Boolean
    ): Result<SyncSummary> = withContext(Dispatchers.IO) {
        try {
            val client = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(false)
                .build()

            val request = Request.Builder()
                .url(icsUrl)
                .header("Accept", "text/calendar, text/plain;q=0.9")
                .build()

            val bodyText = client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    val msg = when (response.code) {
                        401, 403 -> "Calendar feed access denied (${response.code}). Copy a fresh Calendar Feed link from Canvas."
                        404 -> "Calendar feed not found (404). Check that you copied the full .ics link."
                        else -> "Server returned HTTP ${response.code} for the calendar feed."
                    }
                    throw IOException(msg)
                }
                val body = response.body ?: throw IOException("Calendar feed response was empty.")
                val bytes = body.source().use { source ->
                    source.request(5L * 1024L * 1024L)
                    val buffer = source.buffer
                    val readLen = minOf(buffer.size, 5L * 1024L * 1024L)
                    buffer.readByteArray(readLen)
                }
                String(bytes, Charsets.UTF_8)
            }

            if (!bodyText.contains("BEGIN:VCALENDAR", ignoreCase = true)) {
                throw IOException("That link didn't return a valid Canvas .ics calendar feed. Make sure you copied the Calendar Feed URL from Canvas Calendar.")
            }

            val now = System.currentTimeMillis()
            val preservedLocalDone = canvasDao.getLocallyCompletedIds().toSet()
            val parsedEvents = IcsFeedParser.parse(bodyText)

            val cutoffMillis = now - TimeUnit.DAYS.toMillis(14)
            val relevantEvents = parsedEvents.filter { it.dueAtMillis == null || it.dueAtMillis >= cutoffMillis }

            val coursesByName = LinkedHashMap<String, CourseEntity>()
            val items = relevantEvents.map { ev ->
                val course = coursesByName.getOrPut(ev.courseName) {
                    val cid = "ics_course_${abs(ev.courseName.hashCode())}"
                    CourseEntity(
                        id = cid,
                        name = ev.courseName,
                        courseCode = ev.courseName,
                        colorIndex = stableColorIndex(cid, coursesByName.size)
                    )
                }
                AcademicItemEntity(
                    id = ev.uid,
                    courseId = course.id,
                    courseName = course.name,
                    courseColorIndex = course.colorIndex,
                    title = ev.title,
                    itemType = ev.itemType,
                    dueAtMillis = ev.dueAtMillis,
                    isAllDay = ev.isAllDay,
                    pointsPossible = null,
                    descriptionPlain = ev.descriptionPlain,
                    htmlUrl = ev.htmlUrl,
                    canvasSubmitted = false,
                    canvasGraded = false,
                    canvasMissing = false,
                    localCompleted = preservedLocalDone.contains(ev.uid),
                    syncedAtMillis = now
                )
            }

            val finalCourses = coursesByName.values.sortedBy { it.name.lowercase() }
            canvasDao.replaceCache(finalCourses, items)
            rescheduleRemindersInternal()

            val schoolHost = UrlSecurityValidator.extractHostDisplay(icsUrl)
            if (persistCredentials) {
                credentialsStore.saveIcsConnection(
                    icsUrl = icsUrl,
                    schoolHost = schoolHost,
                    syncTimeMillis = now
                )
            } else {
                credentialsStore.updateLastSync(now)
            }

            // Mirror ICS feed courses & items to Firestore with a bounded timeout
            val syncRepo = cloudSync
            val uid = signedInUserId?.takeIf { it.isNotBlank() }
            if (syncRepo != null && uid != null) {
                try {
                    withTimeout(20_000L) {
                        val cRes = syncRepo.syncCoursesBatch(uid, finalCourses, pruneRemoved = finalCourses.isNotEmpty())
                        val iRes = syncRepo.syncAcademicItemsBatch(uid, items, pruneRemoved = items.isNotEmpty())
                        syncRepo.upsertCanvasIntegration(
                            userId = uid,
                            mode = "ICS_FEED",
                            schoolHost = schoolHost,
                            accessToken = "",
                            icsFeedUrl = icsUrl,
                            studentName = "",
                            lastSyncMillis = now
                        )
                        pushProfileToCloud()
                        if (cRes.isFailure) updateSyncStatusFromResult(cRes)
                        else if (iRes.isFailure) updateSyncStatusFromResult(iRes)
                        else _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                    }
                } catch (e: TimeoutCancellationException) {
                    Log.w(TAG, "Cloud mirror after ICS sync timed out", e)
                    _cloudSyncStatus.value = CloudSyncStatus.Error("Saved on device — cloud sync paused")
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    Log.w(TAG, "Cloud mirror after ICS sync failed", e)
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        e.localizedMessage ?: "Saved on device — cloud sync paused"
                    )
                }
            }

            Result.success(SyncSummary(courseCount = finalCourses.size, itemCount = items.size))
        } catch (e: CancellationException) {
            throw e
        } catch (e: UnknownHostException) {
            Result.failure(IOException("Couldn't reach the Canvas calendar server. Check your internet connection.", e))
        } catch (e: Exception) {
            Result.failure(IOException(e.message ?: "Unable to fetch Canvas calendar feed.", e))
        }
    }

    private inline fun <T> runCatchingNonCancellation(block: () -> T): Result<T> =
        try {
            Result.success(block())
        } catch (e: CancellationException) {
            throw e
        } catch (t: Throwable) {
            Result.failure(t)
        }

    private fun createCanvasApiService(baseUrl: String, accessToken: String): CanvasApiService {
        val okHttp = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .addInterceptor { chain ->
                val request = chain.request().newBuilder()
                    .header("Authorization", "Bearer $accessToken")
                    .header("Accept", "application/json")
                    .build()
                chain.proceed(request)
            }
            .build()

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(okHttp)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(CanvasApiService::class.java)
    }

    private fun stableColorIndex(id: String, fallbackIndex: Int): Int {
        return abs(id.hashCode() + fallbackIndex) % 8
    }

    private data class CanvasParallelFetch(
        val courses: Result<List<CanvasCourseDto>>,
        val enrollments: Result<List<CanvasUserEnrollmentDto>>,
        val planner: Result<List<CanvasPlannerItemDto>>,
        val todo: Result<List<CanvasTodoItemDto>>,
        val missing: Result<List<CanvasAssignmentDto>>,
        val upcoming: Result<List<CanvasUpcomingEventDto>>
    )
}
