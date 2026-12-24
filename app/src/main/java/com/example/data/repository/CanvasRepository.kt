package com.example.data.repository

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.util.Log
import androidx.compose.runtime.Immutable
import com.example.ai.SavedGeminiChat
import com.example.data.cloud.AdminAiRequestItem
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiPlanTier
import com.example.data.cloud.CloudAiPaymentRequest
import com.example.data.cloud.CloudAiSubscription
import com.example.data.cloud.CloudSyncRepository
import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.TOPUP_REQUESTS_AMOUNT
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.local.PersonalNoteEntity
import com.example.data.local.SubmissionCommentCodec
import com.example.data.remote.CanvasApiService
import com.example.data.remote.CanvasAssignmentContentParser
import com.example.data.remote.CanvasAssignmentDto
import com.example.data.remote.CanvasAssignmentSubmissionDto
import com.example.data.remote.CanvasCourseDto
import com.example.data.remote.CanvasDateParser
import com.example.data.remote.CanvasEnrollmentGradesDto
import com.example.data.remote.CanvasFileDto
import com.example.data.remote.CanvasFileItem
import com.example.data.remote.CanvasPageDto
import com.example.data.remote.CanvasPlannerItemDto
import com.example.data.remote.CanvasUserDto
import com.example.data.remote.ExternalLinkCard
import com.example.data.remote.FlexiblePlannerSubmissionAdapter
import com.example.data.focus.FocusTimerStore
import com.example.data.security.AccountMetadata
import com.example.data.security.ConnectionMode
import com.example.data.security.SecureCredentialsStore
import com.example.data.security.UrlSecurityValidator
import com.example.reminders.ClassReminderScheduler
import com.example.widgets.DueTodayWidgetUpdater
import com.example.widgets.WidgetActionAuth
import com.example.widgets.WidgetConfigStore
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestoreException
import com.squareup.moshi.JsonDataException
import com.squareup.moshi.JsonEncodingException
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import java.util.Locale
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.CacheControl
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.File
import java.io.IOException
import java.net.UnknownHostException
import java.util.Calendar
import java.util.concurrent.TimeUnit
import kotlin.math.abs
import kotlin.random.Random

private const val TAG = "CanvasRepository"
private const val MAX_CANVAS_FILE_DOWNLOAD_BYTES = 60L * 1024L * 1024L

data class SyncSummary(
    val courseCount: Int,
    val itemCount: Int
)

@Immutable
data class AssignmentRichContent(
    val itemId: String,
    val descriptionPlain: String = "",
    val links: List<ExternalLinkCard> = emptyList(),
    val files: List<CanvasFileItem> = emptyList(),
    val fetchError: String = ""
)

@Immutable
data class CoursePageSummary(
    val slug: String,
    val title: String,
    val updatedAtMillis: Long? = null,
    val frontPage: Boolean = false,
    val htmlUrl: String = ""
)

@Immutable
data class CoursePagesResult(
    val pages: List<CoursePageSummary> = emptyList(),
    val disabled: Boolean = false,
    val error: String = ""
)

@Immutable
data class CoursePageDetail(
    val slug: String,
    val title: String,
    val updatedAtMillis: Long? = null,
    val bodyPlain: String = "",
    val links: List<ExternalLinkCard> = emptyList(),
    val files: List<CanvasFileItem> = emptyList(),
    val htmlUrl: String = "",
    val error: String = ""
)

@Immutable
data class CourseFilesResult(
    val files: List<CanvasFileItem> = emptyList(),
    val disabled: Boolean = false,
    val error: String = ""
)

@Immutable
data class DownloadedCanvasFile(
    val localFile: File,
    val contentType: String,
    val displayName: String,
    val filename: String
)

@Immutable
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
    val announcements: Flow<List<AnnouncementEntity>> = canvasDao.observeAnnouncements()
    val classSessions: Flow<List<ClassSessionEntity>> = classScheduleDao.observeAllSessions()
    val personalNotes: Flow<List<PersonalNoteEntity>> = personalNoteDao.observeAllNotes()

    private val _cloudSyncStatus = MutableStateFlow<CloudSyncStatus>(CloudSyncStatus.Syncing)
    val cloudSyncStatus: StateFlow<CloudSyncStatus> = _cloudSyncStatus.asStateFlow()

    private val _geminiChats = MutableStateFlow<List<SavedGeminiChat>>(emptyList())
    val geminiChats: StateFlow<List<SavedGeminiChat>> = _geminiChats.asStateFlow()

    private val _aiSubscription = MutableStateFlow<CloudAiSubscription?>(null)
    val aiSubscription: StateFlow<CloudAiSubscription?> = _aiSubscription.asStateFlow()

    private val _aiPaymentRequest = MutableStateFlow<CloudAiPaymentRequest?>(null)
    val aiPaymentRequest: StateFlow<CloudAiPaymentRequest?> = _aiPaymentRequest.asStateFlow()

    private var cloudSyncJob: Job? = null
    private var cloudMirrorJob: Job? = null
    private var cloudSyncScopeRef: CoroutineScope? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val cloudMirrorScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val isolationMutex = Mutex()
    @Volatile
    private var accountIsolationCompleted = false

    private val moshi: Moshi = Moshi.Builder()
        .add(FlexiblePlannerSubmissionAdapter())
        .addLast(KotlinJsonAdapterFactory())
        .build()

    /**
     * Guarantees that any on-device Room rows, encrypted Canvas credentials, workspace sync state,
     * and focus timer state belong exclusively to [signedInUserId]. If the device holds data from
     * a different or unowned session, wipes all local state before any sync or UI read proceeds.
     */
    suspend fun ensureLocalAccountIsolation(): Boolean = withContext(Dispatchers.IO) {
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return@withContext false
        isolationMutex.withLock {
            val ownerUid = credentialsStore.getDataOwnerUid()
            val lastUid = credentialsStore.getLastSignedInUid()
            val isOwnedByCurrentUser = ownerUid == uid || (ownerUid.isNullOrBlank() && lastUid == uid)
            if (!isOwnedByCurrentUser) {
                cloudMirrorJob?.cancel()
                cloudMirrorJob = null
                canvasDao.clearAll()
                classScheduleDao.deleteAllSessions()
                personalNoteDao.deleteAllNotes()
                clearCanvasFilesCache()
                _geminiChats.value = emptyList()
                _aiSubscription.value = null
                _aiPaymentRequest.value = null
                credentialsStore.resetForAccountSwitch(newOwnerUid = uid)
                FocusTimerStore(appContext).clearForAccountSwitch()
                WidgetActionAuth.rotateSecret(appContext)
                WidgetConfigStore.clearAccountScopedFilters(appContext)
                rescheduleRemindersInternal()
                runCatching { DueTodayWidgetUpdater.refreshAllNow(appContext) }
                accountIsolationCompleted = true
                return@withContext true
            }
            if (ownerUid != uid) {
                credentialsStore.setDataOwnerUid(uid)
            }
            if (lastUid != uid) {
                credentialsStore.setLastSignedInUid(uid)
            }
            accountIsolationCompleted = true
            false
        }
    }

    suspend fun prepareForSignOutCleanup() = withContext(Dispatchers.IO) {
        withContext(NonCancellable) {
            runCatching {
                kotlinx.coroutines.withTimeoutOrNull(3_000L) {
                    updateUserPresence(online = false)
                }
            }
        }
        stopCloudSync()
        isolationMutex.withLock {
            canvasDao.clearAll()
            classScheduleDao.deleteAllSessions()
            personalNoteDao.deleteAllNotes()
            clearCanvasFilesCache()
            _geminiChats.value = emptyList()
            _aiSubscription.value = null
            _aiPaymentRequest.value = null
            credentialsStore.resetForAccountSwitch(newOwnerUid = null)
            FocusTimerStore(appContext).clearForAccountSwitch()
            WidgetActionAuth.rotateSecret(appContext)
            WidgetConfigStore.clearAccountScopedFilters(appContext)
            rescheduleRemindersInternal()
            runCatching { DueTodayWidgetUpdater.refreshAllNow(appContext) }
            accountIsolationCompleted = false
        }
    }

    // --- Cross-Device Firestore Sync Lifecycle ---

    fun startCloudSync(scope: CoroutineScope) {
        val syncRepo = cloudSync ?: return
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return
        cloudSyncScopeRef = scope
        registerNetworkRecoveryCallback(scope)
        cloudSyncJob?.cancel()

        cloudSyncJob = scope.launch(SupervisorJob() + Dispatchers.IO) {
            _cloudSyncStatus.value = CloudSyncStatus.Syncing

            // Ensure any previous user's local Room/prefs are completely cleared before listeners or seeding run
            ensureLocalAccountIsolation()

            // Start real-time Firestore snapshot listeners FIRST so Firestore warms up its gRPC stream
            // and delivers cached/server updates immediately without waiting for inventory reads.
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
                        syncRepo.friendlyCloudError(firestoreErr).message ?: "Cloud profile sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        syncRepo.friendlyCloudError(e).message ?: "Cloud profile sync paused"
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
                        syncRepo.friendlyCloudError(firestoreErr).message ?: "Cloud courses sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        syncRepo.friendlyCloudError(e).message ?: "Cloud courses sync paused"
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
                        syncRepo.friendlyCloudError(firestoreErr).message ?: "Cloud schedule sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        syncRepo.friendlyCloudError(e).message ?: "Cloud schedule sync paused"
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
                        syncRepo.friendlyCloudError(firestoreErr).message ?: "Cloud notes sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        syncRepo.friendlyCloudError(e).message ?: "Cloud notes sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observeAcademicItems(uid).collect { snapshot ->
                        val current = canvasDao.getAllItemsOnce().sortedBy { it.id }
                        val existingById = current.associateBy { it.id }
                        val incoming = snapshot.items
                            .map { dto ->
                                val entity = dto.toEntity()
                                val prev = existingById[entity.id]
                                if (prev != null) {
                                    entity.copy(
                                        canvasLate = entity.canvasLate || prev.canvasLate,
                                        score = entity.score ?: prev.score,
                                        grade = entity.grade ?: prev.grade,
                                        gradedAtMillis = entity.gradedAtMillis ?: prev.gradedAtMillis,
                                        teacherCommentsJson = entity.teacherCommentsJson.ifBlank { prev.teacherCommentsJson }
                                    )
                                } else {
                                    entity
                                }
                            }
                            .sortedBy { it.id }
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
                        syncRepo.friendlyCloudError(firestoreErr).message ?: "Cloud deadlines sync paused"
                    )
                } catch (e: Exception) {
                    _cloudSyncStatus.value = CloudSyncStatus.Error(
                        syncRepo.friendlyCloudError(e).message ?: "Cloud deadlines sync paused"
                    )
                }
            }

            launch {
                try {
                    syncRepo.observeGeminiChats(uid).collect { snapshot ->
                        val incoming = snapshot.items
                            .map { it.toSavedChat() }
                            .filter { it.chatId.isNotBlank() }
                            .sortedByDescending { it.updatedAtMillis }
                        if (snapshot.isFromCache && incoming.isEmpty() && _geminiChats.value.isNotEmpty()) {
                            return@collect
                        }
                        _geminiChats.value = incoming
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    Log.w(TAG, "Gemini chat sync listener warning: ${firestoreErr.message}")
                } catch (e: Exception) {
                    Log.w(TAG, "Gemini chat sync listener warning: ${e.message}")
                }
            }

            launch {
                try {
                    syncRepo.observeAnnouncements(uid).collect { snapshot ->
                        val incoming = snapshot.items
                            .map { it.toEntity() }
                            .sortedWith(compareByDescending<AnnouncementEntity> { it.postedAtMillis }.thenBy { it.id })
                        val current = canvasDao.getAllAnnouncementsOnce()
                            .sortedWith(compareByDescending<AnnouncementEntity> { it.postedAtMillis }.thenBy { it.id })
                        if (snapshot.isFromCache && incoming.isEmpty() && current.isNotEmpty()) {
                            return@collect
                        }
                        if (incoming != current) {
                            canvasDao.replaceAnnouncements(incoming)
                        }
                        if (!snapshot.isFromCache) {
                            _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                        }
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    Log.w(TAG, "Announcements sync listener warning: ${firestoreErr.message}")
                } catch (e: Exception) {
                    Log.w(TAG, "Announcements sync listener warning: ${e.message}")
                }
            }

            launch {
                try {
                    syncRepo.observeAiSubscription(uid).collect { sub ->
                        _aiSubscription.value = sub
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    Log.w(TAG, "AI subscription sync listener warning: ${firestoreErr.message}")
                } catch (e: Exception) {
                    Log.w(TAG, "AI subscription sync listener warning: ${e.message}")
                }
            }

            launch {
                try {
                    syncRepo.observeAiPaymentRequest(uid).collect { req ->
                        _aiPaymentRequest.value = req
                    }
                } catch (e: CancellationException) {
                    val firestoreErr = unwrapFirestoreException(e)
                    if (firestoreErr == null) throw e
                    Log.w(TAG, "AI payment request listener warning: ${firestoreErr.message}")
                } catch (e: Exception) {
                    Log.w(TAG, "AI payment request listener warning: ${e.message}")
                }
            }

            // Concurrent bootstrap: if cloud has no data yet, seed from on-device cache
            launch {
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
                        if (_cloudSyncStatus.value !is CloudSyncStatus.Synced) {
                            _cloudSyncStatus.value = CloudSyncStatus.Error(
                                err.message ?: "Cloud unreachable right now — saved on device. Tap Sync Cloud to retry."
                            )
                        }
                    }
                )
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

    fun restartCloudSyncIfNeeded(scope: CoroutineScope) {
        if (cloudSyncJob?.isActive != true || _cloudSyncStatus.value is CloudSyncStatus.Error) {
            startCloudSync(scope)
        }
    }

    suspend fun refreshSessionAfterAppUpdate() {
        cloudSync?.refreshAuthAndReconnectNetwork(forceRefreshToken = true)
    }

    fun stopCloudSync() {
        unregisterNetworkRecoveryCallback()
        cloudSyncJob?.cancel()
        cloudSyncJob = null
        cloudMirrorJob?.cancel()
        cloudMirrorJob = null
        cloudSyncScopeRef = null
    }

    fun dispose() {
        stopCloudSync()
        cloudMirrorScope.cancel()
    }

    private fun registerNetworkRecoveryCallback(scope: CoroutineScope) {
        if (networkCallback != null) return
        val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                val syncRepo = cloudSync ?: return
                if (_cloudSyncStatus.value is CloudSyncStatus.Error) {
                    scope.launch(Dispatchers.IO) {
                        syncRepo.ensureNetworkEnabled()
                        if (cloudSyncJob?.isActive != true || _cloudSyncStatus.value is CloudSyncStatus.Error) {
                            startCloudSync(scope)
                        }
                    }
                }
            }

            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
                if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) &&
                    _cloudSyncStatus.value is CloudSyncStatus.Error
                ) {
                    val syncRepo = cloudSync ?: return
                    scope.launch(Dispatchers.IO) {
                        syncRepo.ensureNetworkEnabled()
                        if (_cloudSyncStatus.value is CloudSyncStatus.Error) {
                            startCloudSync(scope)
                        }
                    }
                }
            }
        }
        try {
            cm.registerDefaultNetworkCallback(cb)
            networkCallback = cb
        } catch (e: Exception) {
            Log.d(TAG, "Could not register network recovery callback: ${e.message}")
        }
    }

    private fun unregisterNetworkRecoveryCallback() {
        val cb = networkCallback ?: return
        networkCallback = null
        val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        try {
            cm.unregisterNetworkCallback(cb)
        } catch (_: Exception) {
            // Ignore already unregistered
        }
    }

    suspend fun pushAllLocalToCloud(): Result<Unit> = withContext(Dispatchers.IO) {
        val syncRepo = cloudSync ?: return@withContext Result.success(Unit)
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return@withContext Result.success(Unit)
        // Always complete local account isolation and verify active session ownership before reading or uploading Room data
        ensureLocalAccountIsolation()
        val liveUid = runCatching { Firebase.auth.currentUser?.uid }.getOrNull()
        val localOwnerUid = credentialsStore.getDataOwnerUid()
        if (liveUid != uid || localOwnerUid != uid) {
            return@withContext Result.failure(IOException("Account session changed before cloud sync could run."))
        }
        _cloudSyncStatus.value = CloudSyncStatus.Syncing
        val result: Result<Unit> = try {
            withTimeout(22_000L) {
                syncRepo.ensureNetworkEnabled()
                val localCourses = canvasDao.getAllCoursesOnce()
                val localItems = canvasDao.getAllItemsOnce()
                val localAnnouncements = canvasDao.getAllAnnouncementsOnce()
                val localSessions = classScheduleDao.getAllSessionsOnce()
                val localNotes = personalNoteDao.getAllNotesOnce()

                val results = coroutineScope {
                    val profileDef = async {
                        syncRepo.upsertUserProfile(
                            userId = uid,
                            displayName = effectiveDisplayName(),
                            email = signedInEmail,
                            metadata = credentialsStore.metadata.value
                        )
                    }
                    val coursesDef = async {
                        if (localCourses.isNotEmpty()) {
                            syncRepo.syncCoursesBatch(uid, localCourses, pruneRemoved = false)
                        } else {
                            Result.success(Unit)
                        }
                    }
                    val itemsDef = async {
                        if (localItems.isNotEmpty()) {
                            syncRepo.syncAcademicItemsBatch(uid, localItems, pruneRemoved = false)
                        } else {
                            Result.success(Unit)
                        }
                    }
                    val announcementsDef = async {
                        if (localAnnouncements.isNotEmpty()) {
                            syncRepo.syncAnnouncementsBatch(uid, localAnnouncements, pruneRemoved = false)
                        } else {
                            Result.success(Unit)
                        }
                    }
                    val sessionsDef = async {
                        if (localSessions.isNotEmpty()) {
                            syncRepo.syncClassSessionsBatch(uid, localSessions, replaceExisting = false)
                        } else {
                            Result.success(Unit)
                        }
                    }
                    val notesDef = async {
                        if (localNotes.isNotEmpty()) {
                            syncRepo.syncPersonalNotesBatch(uid, localNotes, replaceExisting = false)
                        } else {
                            Result.success(Unit)
                        }
                    }
                    val integrationDef = async {
                        pushLocalCanvasIntegrationToCloud(syncRepo, uid)
                    }
                    listOf(
                        profileDef.await(),
                        coursesDef.await(),
                        itemsDef.await(),
                        announcementsDef.await(),
                        sessionsDef.await(),
                        notesDef.await(),
                        integrationDef.await()
                    )
                }
                val firstFailure = results.firstOrNull { it.isFailure }?.exceptionOrNull()
                if (firstFailure != null) {
                    throw firstFailure
                }
            }
            Result.success(Unit)
        } catch (e: TimeoutCancellationException) {
            Result.failure(syncRepo.diagnoseOfflineFailure(uid, e))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(syncRepo.diagnoseOfflineFailure(uid, e))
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
        val ownerUid = credentialsStore.getDataOwnerUid() ?: credentialsStore.getLastSignedInUid()
        if (ownerUid != uid) return
        val localCourses = canvasDao.getAllCoursesOnce()
        val localItems = canvasDao.getAllItemsOnce()
        val localAnnouncements = canvasDao.getAllAnnouncementsOnce()
        val localSessions = classScheduleDao.getAllSessionsOnce()
        val localNotes = personalNoteDao.getAllNotesOnce()

        coroutineScope {
            if (localCourses.isNotEmpty()) {
                launch { syncRepo.syncCoursesBatch(uid, localCourses, pruneRemoved = false) }
            }
            if (localItems.isNotEmpty()) {
                launch { syncRepo.syncAcademicItemsBatch(uid, localItems, pruneRemoved = false) }
            }
            if (localAnnouncements.isNotEmpty()) {
                launch { syncRepo.syncAnnouncementsBatch(uid, localAnnouncements, pruneRemoved = false) }
            }
            if (localSessions.isNotEmpty()) {
                launch { syncRepo.syncClassSessionsBatch(uid, localSessions, replaceExisting = false) }
            }
            if (localNotes.isNotEmpty()) {
                launch { syncRepo.syncPersonalNotesBatch(uid, localNotes, replaceExisting = false) }
            }
            launch { pushLocalCanvasIntegrationToCloud(syncRepo, uid) }
        }
    }

    private suspend fun pushLocalCanvasIntegrationToCloud(syncRepo: CloudSyncRepository, uid: String): Result<Unit> {
        val ownerUid = credentialsStore.getDataOwnerUid() ?: credentialsStore.getLastSignedInUid()
        if (ownerUid != uid) return Result.success(Unit)
        val meta = credentialsStore.metadata.value
        val secret = credentialsStore.readSecret().orEmpty().trim()
        if (!meta.isConnected || secret.isEmpty()) return Result.success(Unit)
        return when (meta.mode) {
            ConnectionMode.CANVAS_API -> syncRepo.upsertCanvasIntegration(
                userId = uid,
                mode = "CANVAS_API",
                schoolHost = meta.schoolHost,
                // Keep Canvas access tokens strictly on-device in Android Keystore (never stored in Firestore).
                accessToken = "",
                studentName = meta.studentName,
                lastSyncMillis = meta.lastSyncEpochMillis
            )
            ConnectionMode.NONE -> Result.success(Unit)
        }
    }

    /**
     * Mirrors newly synced Canvas courses, items, integration metadata, and profile to Firestore
     * in the background so the Canvas sync UI finishes immediately after Room is updated.
     */
    private fun launchCloudMirrorAfterCanvasSync(
        mode: String,
        schoolHost: String,
        accessToken: String,
        studentName: String,
        lastSyncMillis: Long,
        courses: List<CourseEntity>,
        items: List<AcademicItemEntity>,
        pruneCourses: Boolean,
        syncItems: Boolean,
        pruneItems: Boolean,
        announcements: List<AnnouncementEntity> = emptyList(),
        syncAnnouncements: Boolean = false,
        pruneAnnouncements: Boolean = false
    ) {
        val syncRepo = cloudSync ?: return
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return
        cloudMirrorJob?.cancel()
        cloudMirrorJob = cloudMirrorScope.launch {
            try {
                withTimeout(18_000L) {
                    syncRepo.ensureNetworkEnabled()
                    val (cRes, iRes, aRes, intRes, profRes) = coroutineScope {
                        val cDef = async {
                            syncRepo.syncCoursesBatch(uid, courses, pruneRemoved = pruneCourses)
                        }
                        val iDef = async {
                            if (syncItems) {
                                syncRepo.syncAcademicItemsBatch(uid, items, pruneRemoved = pruneItems)
                            } else {
                                Result.success(Unit)
                            }
                        }
                        val aDef = async {
                            if (syncAnnouncements) {
                                syncRepo.syncAnnouncementsBatch(uid, announcements, pruneRemoved = pruneAnnouncements)
                            } else {
                                Result.success(Unit)
                            }
                        }
                        val intDef = async {
                            syncRepo.upsertCanvasIntegration(
                                userId = uid,
                                mode = mode,
                                schoolHost = schoolHost,
                                // Never store plaintext Canvas API tokens in Firestore.
                                accessToken = "",
                                studentName = studentName,
                                lastSyncMillis = lastSyncMillis
                            )
                        }
                        val profDef = async {
                            syncRepo.upsertUserProfile(
                                userId = uid,
                                displayName = effectiveDisplayName(),
                                email = signedInEmail,
                                metadata = credentialsStore.metadata.value
                            )
                        }
                        MirrorBatchResult(cDef.await(), iDef.await(), aDef.await(), intDef.await(), profDef.await())
                    }
                    val firstFailure = listOf(cRes, iRes, aRes, intRes, profRes).firstOrNull { it.isFailure }
                    if (firstFailure != null) {
                        updateSyncStatusFromResult(firstFailure)
                    } else {
                        _cloudSyncStatus.value = CloudSyncStatus.Synced(System.currentTimeMillis())
                    }
                }
            } catch (e: TimeoutCancellationException) {
                Log.w(TAG, "Background cloud mirror after Canvas sync timed out", e)
                _cloudSyncStatus.value = CloudSyncStatus.Error("Saved on device — cloud sync paused")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "Background cloud mirror after Canvas sync failed", e)
                _cloudSyncStatus.value = CloudSyncStatus.Error(
                    syncRepo.friendlyCloudError(e).localizedMessage ?: "Saved on device — cloud sync paused"
                )
            }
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

    suspend fun connectWithAccessToken(
        rawDomain: String,
        rawToken: String,
        sessionOnly: Boolean = false
    ): Result<SyncSummary> {
        val token = rawToken.trim()
        if (token.isEmpty()) {
            return Result.failure(IllegalArgumentException("Paste your Canvas Personal Access Token."))
        }
        val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(rawDomain)
            .getOrElse { return Result.failure(it) }

        return fetchAndCacheCanvasApi(
            baseUrl = baseUrl,
            accessToken = token,
            persistCredentials = true,
            sessionOnly = sessionOnly
        )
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
            ConnectionMode.NONE -> {
                Result.failure(IllegalStateException("No school Canvas account is linked yet."))
            }
        }
    }

    fun clearCanvasFilesCache() {
        runCatching {
            File(appContext.cacheDir, "canvas_files").deleteRecursively()
        }
    }

    /**
     * Fetches full Canvas assignment HTML description + attachments, extracts safe link cards
     * and Canvas file references, and prefetches file metadata immediately so one-tap downloads
     * start right away. Device-only token is never sent to Firestore or third-party hosts.
     */
    suspend fun fetchAssignmentRichContent(
        item: AcademicItemEntity
    ): AssignmentRichContent = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        val schoolHost = meta.schoolHost
        val fallbackParsed = CanvasAssignmentContentParser.parse(
            descriptionHtml = null,
            descriptionPlain = item.descriptionPlain,
            schoolHost = schoolHost,
            defaultCourseId = item.courseId
        )
        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank()) {
            return@withContext AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = fallbackParsed.plainText,
                links = fallbackParsed.links,
                files = fallbackParsed.fileRefs
            )
        }
        val secret = credentialsStore.readSecret()?.trim().orEmpty()
        if (secret.isEmpty()) {
            return@withContext AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = fallbackParsed.plainText,
                links = fallbackParsed.links,
                files = fallbackParsed.fileRefs
            )
        }
        val courseIdLong = item.courseId.toLongOrNull()
        val assignmentIdLong = extractCanvasAssignmentId(item.id)
        if (courseIdLong == null || assignmentIdLong == null) {
            return@withContext AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = fallbackParsed.plainText,
                links = fallbackParsed.links,
                files = fallbackParsed.fileRefs
            )
        }

        try {
            val api = createCanvasApiService(meta.baseUrl, secret)
            val detail = withTimeout(10_000L) {
                api.getAssignmentDetail(courseId = courseIdLong, assignmentId = assignmentIdLong)
            }
            val parsed = CanvasAssignmentContentParser.parse(
                descriptionHtml = detail.description,
                descriptionPlain = item.descriptionPlain,
                attachments = detail.attachments.orEmpty(),
                schoolHost = schoolHost,
                defaultCourseId = item.courseId,
                defaultSourceLabel = "From Assignment"
            )
            val enrichedFiles = enrichCanvasFilesMetadata(api, parsed.fileRefs, defaultCourseId = item.courseId, sourceLabel = "From Assignment")
            AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = parsed.plainText.ifBlank { item.descriptionPlain },
                links = parsed.links,
                files = enrichedFiles
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Fetching assignment rich content failed for ${item.id}: ${e.message}")
            AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = fallbackParsed.plainText,
                links = fallbackParsed.links,
                files = fallbackParsed.fileRefs,
                fetchError = e.localizedMessage ?: "Could not load assignment files from Canvas."
            )
        }
    }

    private suspend fun enrichCanvasFilesMetadata(
        api: CanvasApiService,
        refs: List<CanvasFileItem>,
        defaultCourseId: String,
        sourceLabel: String
    ): List<CanvasFileItem> = coroutineScope {
        refs.map { ref ->
            async {
                val fid = ref.fileId.toLongOrNull() ?: return@async ref.copy(fetchable = false, sourceLabel = sourceLabel)
                val cid = ref.courseId.ifBlank { defaultCourseId }.toLongOrNull()
                try {
                    val dto: CanvasFileDto = withTimeout(8_000L) {
                        if (cid != null) api.getCourseFileMetadata(cid, fid) else api.getFileMetadata(fid)
                    }
                    val locked = dto.lockedForUser == true
                    ref.copy(
                        courseId = cid?.toString() ?: ref.courseId,
                        displayName = (dto.displayName ?: dto.filename ?: ref.displayName).trim(),
                        filename = (dto.filename ?: dto.displayName ?: ref.filename.ifBlank { "file-$fid" }).trim(),
                        contentType = (dto.contentType ?: dto.contentTypeAlt ?: dto.mimeClass ?: ref.contentType).trim(),
                        sizeBytes = dto.size ?: ref.sizeBytes,
                        lockedForUser = locked,
                        fetchable = !locked,
                        fetchError = if (locked) "This file is locked in Canvas." else "",
                        sourceLabel = sourceLabel
                    )
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    ref.copy(
                        fetchable = false,
                        fetchError = e.localizedMessage ?: "Could not load file details from Canvas.",
                        sourceLabel = sourceLabel
                    )
                }
            }
        }.awaitAll()
    }

    /**
     * Streams a Canvas file using read-only GET + strict Instructure CDN redirect allowlisting.
     * Strips Authorization & Cookie headers before following signed CDN redirects.
     */
    suspend fun downloadCanvasFile(
        fileItem: CanvasFileItem,
        onProgress: (percent: Int?) -> Unit = {}
    ): Result<DownloadedCanvasFile> = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()?.trim().orEmpty()
        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank() || secret.isEmpty()) {
            return@withContext Result.failure(IllegalStateException("Connect Canvas on this device to download files, or open in Canvas instead."))
        }
        val fid = fileItem.fileId.trim()
        if (fid.toLongOrNull() == null) {
            return@withContext Result.failure(IllegalArgumentException("Invalid Canvas file ID."))
        }
        val baseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(meta.baseUrl)
            .getOrElse { return@withContext Result.failure(it) }
        val canvasHost = UrlSecurityValidator.extractHostDisplay(baseUrl)
        val cid = fileItem.courseId.trim().takeIf { it.toLongOrNull() != null }
        val query = if (fileItem.verifier.isNotBlank()) {
            "?verifier=${android.net.Uri.encode(fileItem.verifier)}&download_frd=1"
        } else {
            "?download_frd=1"
        }
        val downloadUrl = if (cid != null) {
            "${baseUrl}courses/$cid/files/$fid/download$query"
        } else {
            "${baseUrl}files/$fid/download$query"
        }

        val okHttp = sharedOkHttpClient.newBuilder()
            .dns(UrlSecurityValidator.safePublicDns)
            .followRedirects(false)
            .followSslRedirects(false)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .build()

        val initialRequest = Request.Builder()
            .url(downloadUrl)
            .get()
            .cacheControl(CacheControl.FORCE_NETWORK)
            .header("Authorization", "Bearer $secret")
            .header("Accept", "*/*")
            .build()

        try {
            onProgress(0)
            val response = UrlSecurityValidator.executeCanvasFileDownloadWithSafeRedirects(
                client = okHttp,
                initialRequest = initialRequest,
                canvasHost = canvasHost,
                accessToken = secret,
                maxRedirects = 5
            )
            response.use { res ->
                if (!res.isSuccessful) {
                    return@withContext Result.failure(
                        IOException("Could not download file from Canvas (HTTP ${res.code}). Open in Canvas instead.")
                    )
                }
                val body = res.body ?: return@withContext Result.failure(IOException("Empty file response from Canvas."))
                val contentLength = res.header("Content-Length")?.toLongOrNull()
                    ?: fileItem.sizeBytes
                    ?: -1L
                if (contentLength > MAX_CANVAS_FILE_DOWNLOAD_BYTES) {
                    return@withContext Result.failure(IOException("This file is too large to download inside DueToday. Open in Canvas instead."))
                }
                val contentType = res.header("Content-Type")?.substringBefore(';')?.trim()
                    ?.takeIf { it.isNotBlank() && it != "application/octet-stream" }
                    ?: fileItem.contentType.ifBlank { "application/octet-stream" }

                val safeFilename = sanitizeDownloadFilename(
                    fileItem.filename.ifBlank { fileItem.displayName }.ifBlank { "canvas-file-$fid" }
                )
                val cacheDir = File(appContext.cacheDir, "canvas_files").apply { mkdirs() }
                val targetFile = File(cacheDir, "${fid}_$safeFilename")
                val tmpFile = File(cacheDir, "${fid}_$safeFilename.tmp")

                body.byteStream().use { input ->
                    tmpFile.outputStream().use { output ->
                        val buffer = ByteArray(16 * 1024)
                        var totalRead = 0L
                        var lastReportedPct = -1
                        while (true) {
                            val n = input.read(buffer)
                            if (n <= 0) break
                            totalRead += n
                            if (totalRead > MAX_CANVAS_FILE_DOWNLOAD_BYTES) {
                                tmpFile.delete()
                                return@withContext Result.failure(IOException("File exceeded maximum download size. Open in Canvas instead."))
                            }
                            output.write(buffer, 0, n)
                            if (contentLength > 0L) {
                                val pct = ((totalRead * 100L) / contentLength).toInt().coerceIn(0, 99)
                                if (pct != lastReportedPct) {
                                    lastReportedPct = pct
                                    onProgress(pct)
                                }
                            } else if (lastReportedPct == -1) {
                                lastReportedPct = 0
                                onProgress(null)
                            }
                        }
                    }
                }
                if (targetFile.exists()) targetFile.delete()
                if (!tmpFile.renameTo(targetFile)) {
                    tmpFile.copyTo(targetFile, overwrite = true)
                    tmpFile.delete()
                }
                onProgress(100)
                Result.success(
                    DownloadedCanvasFile(
                        localFile = targetFile,
                        contentType = contentType,
                        displayName = fileItem.displayName.ifBlank { safeFilename },
                        filename = safeFilename
                    )
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Canvas file download failed for $fid: ${e.message}")
            Result.failure(e)
        }
    }

    /**
     * Lists published Canvas Pages for a course. Returns disabled=true with empty error when Canvas
     * returns HTTP 404 (meaning the course doesn't have the Pages tab enabled).
     */
    suspend fun fetchCoursePages(courseId: String): CoursePagesResult = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()?.trim().orEmpty()
        val cid = courseId.trim().toLongOrNull()
        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank() || secret.isEmpty() || cid == null) {
            return@withContext CoursePagesResult(
                error = "Connect Canvas on this device to browse course Pages, or open this course in Canvas."
            )
        }
        val schoolHost = UrlSecurityValidator.extractHostDisplay(meta.baseUrl)
        try {
            val api = createCanvasApiService(meta.baseUrl, secret)
            val list: List<CanvasPageDto> = withTimeout(12_000L) { api.getCoursePages(cid) }
            val pages = list
                .filter { it.published != false && (!it.url.isNullOrBlank() || it.pageId != null) }
                .map { dto ->
                    val slug = (dto.url ?: dto.pageId?.toString()).orEmpty().trim()
                    CoursePageSummary(
                        slug = slug,
                        title = (dto.title ?: slug).ifBlank { "Untitled Page" }.take(240),
                        updatedAtMillis = CanvasDateParser.parseIsoToEpochMillis(dto.updatedAt ?: dto.createdAt),
                        frontPage = dto.frontPage == true,
                        htmlUrl = dto.htmlUrl?.takeIf { it.isNotBlank() }
                            ?: "https://$schoolHost/courses/$cid/pages/${android.net.Uri.encode(slug)}"
                    )
                }
            CoursePagesResult(pages = pages, disabled = false, error = "")
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            if (e.code() == 404) {
                CoursePagesResult(pages = emptyList(), disabled = true, error = "")
            } else {
                CoursePagesResult(
                    pages = emptyList(),
                    disabled = false,
                    error = "Could not load course Pages from Canvas (HTTP ${e.code()}). Open in Canvas instead."
                )
            }
        } catch (e: Exception) {
            CoursePagesResult(
                pages = emptyList(),
                disabled = false,
                error = e.localizedMessage ?: "Course Pages are unavailable right now. Open in Canvas instead."
            )
        }
    }

    /**
     * Fetches a single Canvas course Page, sanitizes its content, extracts its link cards,
     * and enriches any Canvas file references inside the page.
     */
    suspend fun fetchCoursePageDetail(courseId: String, pageSlug: String): CoursePageDetail = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()?.trim().orEmpty()
        val cid = courseId.trim().toLongOrNull()
        val cleanSlug = pageSlug.trim()
        val schoolHost = UrlSecurityValidator.extractHostDisplay(meta.baseUrl)
        val fallbackUrl = if (schoolHost.isNotBlank() && cid != null && cleanSlug.isNotBlank()) {
            "https://$schoolHost/courses/$cid/pages/${android.net.Uri.encode(cleanSlug)}"
        } else ""

        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank() || secret.isEmpty() || cid == null || cleanSlug.isEmpty()) {
            return@withContext CoursePageDetail(
                slug = cleanSlug,
                title = cleanSlug.ifBlank { "Course Page" },
                htmlUrl = fallbackUrl,
                error = "Connect Canvas on this device to view this page, or open it in Canvas."
            )
        }
        try {
            val api = createCanvasApiService(meta.baseUrl, secret)
            val dto = withTimeout(12_000L) { api.getCoursePageDetail(cid, cleanSlug) }
            val title = (dto.title ?: cleanSlug).ifBlank { "Course Page" }.take(240)
            val sourceLabel = "From Page: $title"
            val parsed = CanvasAssignmentContentParser.parse(
                descriptionHtml = dto.body,
                schoolHost = schoolHost,
                defaultCourseId = cid.toString(),
                defaultSourceLabel = sourceLabel
            )
            val enrichedFiles = enrichCanvasFilesMetadata(api, parsed.fileRefs, defaultCourseId = cid.toString(), sourceLabel = sourceLabel)
            CoursePageDetail(
                slug = cleanSlug,
                title = title,
                updatedAtMillis = CanvasDateParser.parseIsoToEpochMillis(dto.updatedAt ?: dto.createdAt),
                bodyPlain = parsed.plainText,
                links = parsed.links,
                files = enrichedFiles,
                htmlUrl = dto.htmlUrl?.takeIf { it.isNotBlank() } ?: fallbackUrl,
                error = ""
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            CoursePageDetail(
                slug = cleanSlug,
                title = cleanSlug.ifBlank { "Course Page" },
                htmlUrl = fallbackUrl,
                error = e.localizedMessage ?: "Could not load this Canvas page. Open it in Canvas instead."
            )
        }
    }

    /**
     * Lists files from the Canvas course Files tab. Returns disabled=true with empty error when
     * Canvas returns HTTP 404 (meaning the course doesn't have Files enabled for students).
     */
    suspend fun fetchCourseFiles(courseId: String): CourseFilesResult = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        val secret = credentialsStore.readSecret()?.trim().orEmpty()
        val cid = courseId.trim().toLongOrNull()
        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank() || secret.isEmpty() || cid == null) {
            return@withContext CourseFilesResult(
                error = "Connect Canvas on this device to browse course Files, or open this course in Canvas."
            )
        }
        try {
            val api = createCanvasApiService(meta.baseUrl, secret)
            val list: List<CanvasFileDto> = withTimeout(12_000L) { api.getCourseFiles(cid) }
            val files = list
                .filter { it.hiddenForUser != true }
                .map { f ->
                    val locked = f.lockedForUser == true
                    CanvasFileItem(
                        fileId = f.id.toString(),
                        courseId = cid.toString(),
                        displayName = (f.displayName ?: f.filename ?: "File ${f.id}").trim(),
                        filename = (f.filename ?: f.displayName ?: "file-${f.id}").trim(),
                        contentType = (f.contentType ?: f.contentTypeAlt ?: f.mimeClass ?: "").trim(),
                        sizeBytes = f.size,
                        updatedAtMillis = CanvasDateParser.parseIsoToEpochMillis(f.updatedAt ?: f.modifiedAt ?: f.createdAt),
                        lockedForUser = locked,
                        fetchable = !locked,
                        fetchError = if (locked) "This file is locked in Canvas." else "",
                        sourceLabel = "Course Files"
                    )
                }
            CourseFilesResult(files = files, disabled = false, error = "")
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            if (e.code() == 404) {
                CourseFilesResult(files = emptyList(), disabled = true, error = "")
            } else {
                CourseFilesResult(
                    files = emptyList(),
                    disabled = false,
                    error = "Could not load course Files from Canvas (HTTP ${e.code()}). Open in Canvas instead."
                )
            }
        } catch (e: Exception) {
            CourseFilesResult(
                files = emptyList(),
                disabled = false,
                error = e.localizedMessage ?: "Course Files are unavailable right now. Open in Canvas instead."
            )
        }
    }

    private fun sanitizeDownloadFilename(raw: String): String {
        val cleaned = raw.trim().replace(Regex("[^a-zA-Z0-9._\\- ]"), "_").replace(Regex("\\s+"), "_")
        return cleaned.take(120).ifBlank { "canvas_file" }
    }

    /**
     * Fetches the latest grade, score, and teacher comments for a single Canvas assignment on demand,
     * caches them in Room, and mirrors them to Firestore so Web and Android stay in sync.
     */
    suspend fun refreshAssignmentSubmissionDetails(
        item: AcademicItemEntity
    ): Result<AcademicItemEntity> = withContext(Dispatchers.IO) {
        val meta = accountMetadata.value
        if (meta.mode != ConnectionMode.CANVAS_API || meta.baseUrl.isBlank()) {
            return@withContext Result.success(item)
        }
        val secret = credentialsStore.readSecret()
        if (secret.isNullOrBlank()) {
            return@withContext Result.success(item)
        }
        val courseIdLong = item.courseId.toLongOrNull() ?: return@withContext Result.success(item)
        val assignmentIdLong = extractCanvasAssignmentId(item.id) ?: return@withContext Result.success(item)

        try {
            val api = createCanvasApiService(meta.baseUrl, secret)
            val sub = withTimeout(8_000L) {
                api.getAssignmentSubmission(
                    courseId = courseIdLong,
                    assignmentId = assignmentIdLong
                )
            }
            val now = System.currentTimeMillis()
            val latestLocal = canvasDao.getItemById(item.id) ?: item
            val updated = applySubmissionDetails(latestLocal, sub, now)
            if (updated != latestLocal) {
                canvasDao.upsertItem(updated)
                val syncRepo = cloudSync
                val uid = signedInUserId?.takeIf { it.isNotBlank() }
                if (syncRepo != null && uid != null) {
                    runCatchingNonCancellation {
                        syncRepo.upsertAcademicItem(uid, updated)
                    }
                }
            }
            Result.success(updated)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "On-demand submission refresh failed for ${item.id}: ${e.message}")
            Result.failure(e)
        }
    }

    private fun extractCanvasAssignmentId(itemId: String): Long? {
        val clean = itemId.trim()
        return when {
            clean.startsWith("asgn_", ignoreCase = true) -> clean.substring(5).toLongOrNull()
            clean.startsWith("assign_", ignoreCase = true) -> clean.substring(7).toLongOrNull()
            else -> null
        }
    }

    private fun applySubmissionDetails(
        item: AcademicItemEntity,
        sub: CanvasAssignmentSubmissionDto?,
        now: Long
    ): AcademicItemEntity {
        if (sub == null) return item
        val rawScore = (sub.score ?: sub.enteredScore)
            ?.takeIf { !it.isNaN() && !it.isInfinite() && it in 0.0..100_000.0 }
        val rawGrade = (sub.grade ?: sub.enteredGrade)
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?.take(40)
        val gradedAt = CanvasDateParser.parseIsoToEpochMillis(sub.gradedAt)
        val hasCommentsField = sub.submissionComments != null
        val commentsJson = if (hasCommentsField) {
            SubmissionCommentCodec.encodeFromCanvasDtos(sub.submissionComments)
        } else {
            item.teacherCommentsJson
        }
        val stateStr = sub.workflowState.orEmpty().lowercase()
        val submitted = item.canvasSubmitted ||
            sub.excused == true ||
            sub.submittedAt != null ||
            stateStr in setOf("submitted", "pending_review")
        val graded = item.canvasGraded ||
            stateStr == "graded" ||
            gradedAt != null ||
            rawScore != null ||
            rawGrade != null
        val gradedZeroWhileUnsubmitted = !submitted &&
            graded &&
            rawScore != null &&
            rawScore <= 0.0 &&
            item.dueAtMillis != null &&
            item.dueAtMillis < now
        val missing = !submitted && (
            sub.missing == true ||
                gradedZeroWhileUnsubmitted ||
                (item.canvasMissing && sub.missing != false)
            )
        val late = item.canvasLate || (sub.late == true)

        return item.copy(
            canvasSubmitted = submitted,
            canvasGraded = graded,
            canvasMissing = missing,
            canvasLate = late,
            score = rawScore ?: item.score,
            grade = rawGrade ?: item.grade,
            gradedAtMillis = gradedAt ?: item.gradedAtMillis,
            teacherCommentsJson = commentsJson
        )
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

    suspend fun setCourseHiddenInDueAll(courseId: String, hidden: Boolean) = withContext(Dispatchers.IO) {
        credentialsStore.setCourseHiddenInDueAll(courseId, hidden)
    }

    suspend fun showAllCoursesInDueAll() = withContext(Dispatchers.IO) {
        credentialsStore.setHiddenDueCourseIds(emptySet())
    }

    suspend fun setCourseGradeExcluded(courseId: String, excluded: Boolean) = withContext(Dispatchers.IO) {
        credentialsStore.setCourseGradeExcluded(courseId, excluded)
        syncGradeExclusionsToWidgets(credentialsStore.metadata.value.excludedGradeCourseIds)
    }

    suspend fun setExcludedGradeCourseIds(courseIds: Set<String>) = withContext(Dispatchers.IO) {
        credentialsStore.setExcludedGradeCourseIds(courseIds)
        syncGradeExclusionsToWidgets(credentialsStore.metadata.value.excludedGradeCourseIds)
    }

    suspend fun includeAllCoursesInGrades() = setExcludedGradeCourseIds(emptySet())

    private fun syncGradeExclusionsToWidgets(excludedCourseIds: Set<String>) {
        val placed = DueTodayWidgetUpdater.getPlacedWidgets(appContext)
        WidgetConfigStore.syncExcludedGradeCourseIds(appContext, excludedCourseIds, placed)
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
    }

    fun skipOnboardingForNow() {
        credentialsStore.setOnboardingSkipped(true)
    }

    suspend fun setAnnouncementRead(announcementId: String, read: Boolean) = withContext(Dispatchers.IO) {
        canvasDao.setAnnouncementRead(announcementId, read)
        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            val entity = canvasDao.getAnnouncementById(announcementId)
            if (entity != null) {
                updateSyncStatusFromResult(syncRepo.updateAnnouncementRead(uid, entity, read))
            }
        }
    }

    suspend fun markAllAnnouncementsRead() = withContext(Dispatchers.IO) {
        val allBefore = canvasDao.getAllAnnouncementsOnce()
        canvasDao.markAllAnnouncementsRead()
        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(syncRepo.markAllAnnouncementsRead(uid, allBefore))
        }
    }

    suspend fun disconnectCanvas() = withContext(Dispatchers.IO) {
        credentialsStore.clearConnection()
        canvasDao.clearAll()
        WidgetConfigStore.clearAccountScopedFilters(appContext)
        runCatching { DueTodayWidgetUpdater.refreshAllNow(appContext) }
        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            syncRepo.clearCourses(uid)
            syncRepo.clearAcademicItems(uid)
            syncRepo.clearAnnouncements(uid)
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
        colorIndex: Int,
        reminderRecurrence: String? = null,
        reminderStartMillis: Long? = null,
        reminderEndMillis: Long? = null,
        reminderMinuteOfDay: Int? = null
    ) = withContext(Dispatchers.IO) {
        val cleanTitle = title.trim()
        if (cleanTitle.isEmpty()) return@withContext
        val now = System.currentTimeMillis()
        val existing = editingId?.let { personalNoteDao.getNoteById(it) }
        val targetId = editingId ?: generateCrossDeviceLocalId()

        val normalizedRecurrence = if (remindAtMillis != null || reminderStartMillis != null) {
            com.example.reminders.NoteReminderSchedule.normalizeRecurrenceOrNull(reminderRecurrence)
        } else {
            null
        }
        val normalizedMinute = if (normalizedRecurrence != null) {
            com.example.reminders.NoteReminderSchedule.resolveMinuteOfDay(
                remindAtMillis = remindAtMillis,
                startMillis = reminderStartMillis,
                minuteOfDay = reminderMinuteOfDay
            )
        } else {
            null
        }
        val normalizedStart = if (normalizedRecurrence != null && normalizedMinute != null) {
            com.example.reminders.NoteReminderSchedule.combineDateAndMinute(
                dateMillis = reminderStartMillis ?: remindAtMillis ?: now,
                minuteOfDay = normalizedMinute
            )
        } else {
            null
        }
        val normalizedEnd = if (normalizedRecurrence != null && normalizedStart != null && normalizedMinute != null && reminderEndMillis != null) {
            val endTrigger = com.example.reminders.NoteReminderSchedule.combineDateAndMinute(
                dateMillis = reminderEndMillis,
                minuteOfDay = normalizedMinute
            )
            if (endTrigger >= normalizedStart) endTrigger else normalizedStart
        } else {
            null
        }
        val effectiveRemindAt = if (normalizedRecurrence != null) {
            com.example.reminders.NoteReminderSchedule.computeNextTriggerMillis(
                remindAtMillis = remindAtMillis,
                recurrence = normalizedRecurrence,
                startMillis = normalizedStart,
                endMillis = normalizedEnd,
                minuteOfDay = normalizedMinute,
                nowMillis = now
            ) ?: normalizedStart ?: remindAtMillis
        } else {
            remindAtMillis
        }

        val entity = PersonalNoteEntity(
            id = targetId,
            title = cleanTitle,
            body = body.trim(),
            remindAtMillis = effectiveRemindAt,
            reminderRecurrence = normalizedRecurrence,
            reminderStartMillis = normalizedStart,
            reminderEndMillis = normalizedEnd,
            reminderMinuteOfDay = normalizedMinute,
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

    suspend fun restorePersonalNote(note: PersonalNoteEntity) = withContext(Dispatchers.IO) {
        personalNoteDao.upsertNote(note)
        rescheduleRemindersInternal()

        val syncRepo = cloudSync
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
        if (syncRepo != null && uid != null) {
            updateSyncStatusFromResult(syncRepo.upsertPersonalNote(uid, note))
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
        persistCredentials: Boolean,
        sessionOnly: Boolean = false
    ): Result<SyncSummary> = withContext(Dispatchers.IO) {
        try {
            ensureLocalAccountIsolation()
            val api = createCanvasApiService(baseUrl, accessToken)
            val now = System.currentTimeMillis()
            val startOfTodayMillis = startOfDayMillis(now)
            val existingItemsById = if (persistCredentials) {
                emptyMap()
            } else {
                canvasDao.getAllItemsOnce().associateBy { it.id }
            }
            val preservedLocalDone = existingItemsById.values
                .filter { it.localCompleted }
                .map { it.id }
                .toSet()
            val preservedReadAnnouncements = if (persistCredentials) {
                emptySet()
            } else {
                canvasDao.getReadAnnouncementIds().toSet()
            }
            val existingStudentName = if (persistCredentials) {
                ""
            } else {
                credentialsStore.metadata.value.studentName.trim()
            }
            val needUserFetch = persistCredentials || existingStudentName.isBlank()

            // Wave 1 (single parallel wave): courses + planner + missing (+ users/self only on first connect)
            val wave1 = coroutineScope {
                val userDef = if (needUserFetch) {
                    async { runCatchingNonCancellation { api.getCurrentUser() } }
                } else {
                    null
                }
                val coursesDef = async { runCatchingNonCancellation { api.getActiveCourses() } }
                val plannerDef = async {
                    val startIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(-35, now)
                    val endIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(45, now)
                    runCatchingNonCancellation { api.getPlannerItems(startIso, endIso) }
                }
                val missingDef = async { runCatchingNonCancellation { api.getMissingSubmissions() } }
                CanvasFastWave(
                    user = userDef?.await(),
                    courses = coursesDef.await(),
                    planner = plannerDef.await(),
                    missing = missingDef.await()
                )
            }

            // If initial connect failed auth on /users/self or /courses, surface that HTTP error right away
            if (persistCredentials) {
                wave1.user?.exceptionOrNull()?.let { throw it }
            }
            val authHttpErr = listOfNotNull(
                wave1.user?.exceptionOrNull(),
                wave1.courses.exceptionOrNull(),
                wave1.planner.exceptionOrNull(),
                wave1.missing.exceptionOrNull()
            ).firstOrNull { it is HttpException && (it.code() == 401 || it.code() == 403) }
            if (authHttpErr != null) throw authHttpErr

            val userDto = wave1.user?.getOrNull()
            val studentName = (userDto?.shortName?.takeIf { it.isNotBlank() }
                ?: userDto?.name?.takeIf { it.isNotBlank() }
                ?: existingStudentName).trim()

            val rawCourses = wave1.courses.getOrDefault(emptyList())
            val rawPlanner = wave1.planner.getOrDefault(emptyList())
            val rawMissing = wave1.missing.getOrDefault(emptyList())

            if (wave1.courses.isFailure && wave1.planner.isFailure && wave1.missing.isFailure) {
                val firstErr = wave1.courses.exceptionOrNull()
                    ?: wave1.planner.exceptionOrNull()
                    ?: wave1.missing.exceptionOrNull()
                    ?: IOException("Unable to reach Canvas right now.")
                throw firstErr
            }

            val eligibleCourseDtos = rawCourses.filter {
                it.accessRestrictedByDate != true &&
                    !it.name.isNullOrBlank() &&
                    !it.workflowState.equals("completed", ignoreCase = true)
            }

            // Conditional fallback #1: only call /enrollments if /courses didn't include any grade scores
            val hasAnyInlineGrade = eligibleCourseDtos.any { dto ->
                val (s, g) = extractCourseGrade(dto, null)
                s != null || g != null
            }
            val enrollmentGradesByCourseId = HashMap<Long, CanvasEnrollmentGradesDto>()
            if (eligibleCourseDtos.isNotEmpty() && !hasAnyInlineGrade) {
                val rawEnrollments = runCatchingNonCancellation {
                    withTimeout(8_000L) { api.getStudentEnrollments() }
                }.getOrDefault(emptyList())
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
            }

            val activeCourses = eligibleCourseDtos.mapIndexed { idx, dto ->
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

            val activeCourseIds = activeCourses.map { it.id }.toSet()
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

            val mergedAnnouncements = LinkedHashMap<String, AnnouncementEntity>()
            val contextCodesForAnnouncements = activeCourses
                .mapNotNull { c -> c.id.toLongOrNull()?.let { "course_$it" } }
                .take(25)
            val courseIdsForSubmissions = activeCourses
                .mapNotNull { it.id.toLongOrNull() }
                .take(16)

            // Wave 2 (parallel): announcements + per-course student submissions (grades & teacher comments)
            val (announcementsApiResult, courseSubmissionsMap) = coroutineScope {
                val annDef = async {
                    if (contextCodesForAnnouncements.isNotEmpty()) {
                        val annStartIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(-60, now)
                        val annEndIso = CanvasDateParser.formatIsoDateOnlyOffsetDays(2, now)
                        runCatchingNonCancellation {
                            withTimeout(9_000L) {
                                api.getAnnouncements(
                                    contextCodes = contextCodesForAnnouncements,
                                    startDateIso = annStartIso,
                                    endDateIso = annEndIso,
                                    activeOnly = true,
                                    perPage = 50
                                )
                            }
                        }
                    } else {
                        Result.success(emptyList())
                    }
                }
                val subsDef = async {
                    if (courseIdsForSubmissions.isEmpty()) {
                        emptyMap<Long, CanvasAssignmentSubmissionDto>()
                    } else {
                        try {
                            withTimeout(10_000L) {
                                coroutineScope {
                                    courseIdsForSubmissions.map { cid ->
                                        async {
                                            runCatchingNonCancellation {
                                                api.getCourseSubmissions(courseId = cid)
                                            }.getOrDefault(emptyList())
                                        }
                                    }.awaitAll()
                                }.flatten().mapNotNull { dto ->
                                    val asgnId = dto.assignmentId ?: return@mapNotNull null
                                    asgnId to dto
                                }.toMap()
                            }
                        } catch (e: TimeoutCancellationException) {
                            emptyMap()
                        }
                    }
                }
                annDef.await() to subsDef.await()
            }
            val rawAnnouncementsApi = announcementsApiResult.getOrDefault(emptyList())
            for (dto in rawAnnouncementsApi) {
                val title = dto.title?.trim().orEmpty()
                if (title.isEmpty()) continue
                val parsedCourseId = dto.contextCode
                    ?.removePrefix("course_")
                    ?.toLongOrNull()
                if (parsedCourseId != null && activeCourseIds.isNotEmpty() && !activeCourseIds.contains(parsedCourseId.toString())) {
                    continue
                }
                val course = resolveCourse(parsedCourseId, null)
                val stableKey = "ann_${dto.id}"
                val postedAt = CanvasDateParser.parseIsoToEpochMillis(
                    dto.postedAt ?: dto.createdAt ?: dto.lastReplyAt
                ) ?: now
                val bodyPlain = UrlSecurityValidator.stripHtmlToPlainText(dto.message)
                val author = dto.author?.displayName?.trim()?.takeIf { it.isNotEmpty() }
                    ?: dto.userName?.trim().orEmpty()
                val alreadyRead = preservedReadAnnouncements.contains(stableKey) ||
                    dto.readState.equals("read", ignoreCase = true)

                mergedAnnouncements[stableKey] = AnnouncementEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    messagePlain = bodyPlain,
                    authorName = author,
                    postedAtMillis = postedAt,
                    htmlUrl = resolveAbsoluteUrl(dto.htmlUrl),
                    isRead = alreadyRead,
                    syncedAtMillis = now
                )
            }

            // 1. Planner items (richest unified source of student due dates + submission states + announcement fallback)
            var plannerAnnouncementFound = false
            for (item in rawPlanner) {
                val plannable = item.plannable ?: continue
                val title = plannable.title?.trim().orEmpty()
                if (title.isEmpty()) continue
                val rawType = item.plannableType.orEmpty().lowercase()
                val resolvedCourseId = item.courseId ?: plannable.courseId
                if (resolvedCourseId != null && activeCourseIds.isNotEmpty() && !activeCourseIds.contains(resolvedCourseId.toString())) {
                    continue
                }
                if (rawType.contains("announcement")) {
                    plannerAnnouncementFound = true
                    val annNumId = item.plannableId ?: plannable.id
                    val stableKey = "ann_${annNumId ?: abs(title.hashCode())}"
                    val existingAnn = mergedAnnouncements[stableKey]
                    val course = resolveCourse(resolvedCourseId, item.contextName)
                    val postedAt = CanvasDateParser.parseIsoToEpochMillis(
                        item.plannableDate ?: plannable.createdAt ?: plannable.updatedAt
                    ) ?: existingAnn?.postedAtMillis ?: now
                    val bodyPlain = UrlSecurityValidator.stripHtmlToPlainText(
                        plannable.message ?: plannable.description ?: plannable.details
                    )
                    val dismissed = item.plannerOverride?.dismissed == true || item.plannerOverride?.markedComplete == true
                    val alreadyRead = (existingAnn?.isRead == true) ||
                        preservedReadAnnouncements.contains(stableKey) ||
                        dismissed
                    mergedAnnouncements[stableKey] = AnnouncementEntity(
                        id = stableKey,
                        courseId = course.id,
                        courseName = course.courseCode.ifBlank { course.name },
                        courseColorIndex = course.colorIndex,
                        title = existingAnn?.title?.ifBlank { title } ?: title,
                        messagePlain = existingAnn?.messagePlain?.ifBlank { bodyPlain } ?: bodyPlain,
                        authorName = existingAnn?.authorName.orEmpty(),
                        postedAtMillis = existingAnn?.postedAtMillis ?: postedAt,
                        htmlUrl = existingAnn?.htmlUrl ?: resolveAbsoluteUrl(item.htmlUrl),
                        isRead = alreadyRead,
                        syncedAtMillis = now
                    )
                    continue
                }

                val itemType = when {
                    rawType.contains("quiz") -> "QUIZ"
                    rawType.contains("discussion") -> "DISCUSSION"
                    rawType.contains("calendar_event") -> "EVENT"
                    rawType.contains("planner_note") -> "TODO"
                    else -> "ASSIGNMENT"
                }

                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(
                    item.plannableDate ?: plannable.dueAt ?: plannable.todoDate
                )

                val sub = item.submissions
                val overrideDone = item.plannerOverride?.markedComplete == true ||
                    item.plannerOverride?.dismissed == true
                val submitted = sub?.submitted == true || sub?.excused == true || overrideDone
                val graded = sub?.graded == true
                // Keep missing=true even when graded (e.g., teacher entered a 0 for a missing assignment)
                val missing = !submitted && sub?.missing == true

                // Skip past calendar events (e.g. finished lectures) from the lookback window
                if (itemType == "EVENT" && !missing && dueMillis != null && dueMillis < startOfTodayMillis) {
                    continue
                }

                val stableNumId = if (itemType == "ASSIGNMENT" || itemType == "QUIZ" || itemType == "DISCUSSION") {
                    plannable.assignmentId ?: item.plannableId ?: plannable.id
                } else {
                    item.plannableId ?: plannable.id
                }
                val stableKey = when (itemType) {
                    "ASSIGNMENT", "QUIZ", "DISCUSSION" -> "asgn_${stableNumId ?: title.hashCode()}"
                    else -> "plan_${stableNumId ?: title.hashCode()}"
                }

                val course = resolveCourse(resolvedCourseId, item.contextName)
                val existing = mergedItems[stableKey]
                val mergedSubmitted = submitted || (existing?.canvasSubmitted == true)
                val mergedGraded = graded || (existing?.canvasGraded == true)
                val mergedMissing = !mergedSubmitted && (missing || (existing?.canvasMissing == true))
                val mergedLate = (sub?.late == true) || (existing?.canvasLate == true)
                val desc = UrlSecurityValidator.stripHtmlToPlainText(plannable.description ?: plannable.details)

                mergedItems[stableKey] = AcademicItemEntity(
                    id = stableKey,
                    courseId = course.id,
                    courseName = course.courseCode.ifBlank { course.name },
                    courseColorIndex = course.colorIndex,
                    title = title,
                    itemType = itemType,
                    dueAtMillis = dueMillis ?: existing?.dueAtMillis,
                    isAllDay = plannable.allDay == true,
                    pointsPossible = plannable.pointsPossible ?: existing?.pointsPossible,
                    descriptionPlain = desc.ifBlank { existing?.descriptionPlain.orEmpty() },
                    htmlUrl = resolveAbsoluteUrl(item.htmlUrl) ?: existing?.htmlUrl,
                    canvasSubmitted = mergedSubmitted,
                    canvasGraded = mergedGraded,
                    canvasMissing = mergedMissing,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now,
                    canvasLate = mergedLate
                )
            }

            // 2. Missing submissions
            for (asgn in rawMissing) {
                if (asgn.published == false) continue
                val title = asgn.name?.trim().orEmpty()
                if (title.isEmpty()) continue
                if (asgn.courseId != null && activeCourseIds.isNotEmpty() && !activeCourseIds.contains(asgn.courseId.toString())) {
                    continue
                }
                val stableKey = "asgn_${asgn.id}"
                val course = resolveCourse(asgn.courseId, null)
                val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                val existing = mergedItems[stableKey]
                val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)
                val sub = asgn.submission
                // Do NOT treat workflowState == "graded" as submitted — teachers often grade missing work 0
                val submittedOrExcused = sub?.excused == true ||
                    sub?.submittedAt != null ||
                    sub?.workflowState in setOf("submitted", "pending_review") ||
                    (existing?.canvasSubmitted == true)
                val graded = sub?.workflowState == "graded" || sub?.gradedAt != null || (existing?.canvasGraded == true)
                val isMissing = !submittedOrExcused && (sub?.missing != false)
                val isLate = (sub?.late == true) || (existing?.canvasLate == true)

                val baseEntity = AcademicItemEntity(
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
                    canvasSubmitted = submittedOrExcused,
                    canvasGraded = graded,
                    canvasMissing = isMissing,
                    localCompleted = preservedLocalDone.contains(stableKey),
                    syncedAtMillis = now,
                    canvasLate = isLate,
                    score = existing?.score,
                    grade = existing?.grade,
                    gradedAtMillis = existing?.gradedAtMillis,
                    teacherCommentsJson = existing?.teacherCommentsJson.orEmpty()
                )
                mergedItems[stableKey] = applySubmissionDetails(baseEntity, sub, now)
            }

            // Conditional fallback #2: only hit per-course /assignments if /planner/items failed or returned empty
            var perCourseSuccessCount = 0
            if (activeCourses.isNotEmpty() && (wave1.planner.isFailure || (rawPlanner.isEmpty() && rawMissing.isEmpty()))) {
                val perCourseResults = try {
                    withTimeout(10_000L) {
                        coroutineScope {
                            activeCourses.take(6).map { course ->
                                async {
                                    val courseIdLong = course.id.toLongOrNull()
                                        ?: return@async Result.success(emptyList<Pair<CourseEntity, CanvasAssignmentDto>>())
                                    runCatchingNonCancellation { api.getCourseAssignments(courseIdLong) }
                                        .map { list -> list.map { course to it } }
                                }
                            }.awaitAll()
                        }
                    }
                } catch (e: TimeoutCancellationException) {
                    emptyList()
                }
                perCourseSuccessCount = perCourseResults.count { it.isSuccess }
                val perCourseAssignments = perCourseResults.flatMap { it.getOrDefault(emptyList()) }

                for ((course, asgn) in perCourseAssignments) {
                    if (asgn.published == false) continue
                    val title = asgn.name?.trim().orEmpty()
                    if (title.isEmpty()) continue
                    val stableKey = "asgn_${asgn.id}"
                    val existing = mergedItems[stableKey]
                    val dueMillis = CanvasDateParser.parseIsoToEpochMillis(asgn.dueAt)
                    val sub = asgn.submission
                    val submitted = sub?.workflowState in setOf("submitted", "pending_review") ||
                        sub?.submittedAt != null ||
                        sub?.excused == true ||
                        (existing?.canvasSubmitted == true)
                    val graded = sub?.workflowState == "graded" || sub?.gradedAt != null || (existing?.canvasGraded == true)
                    val gradedZeroWhileUnsubmitted = !submitted &&
                        graded &&
                        sub?.score != null &&
                        sub.score <= 0.0 &&
                        dueMillis != null &&
                        dueMillis < now
                    val missing = !submitted && (
                        sub?.missing == true ||
                            gradedZeroWhileUnsubmitted ||
                            (existing?.canvasMissing == true)
                        )
                    val late = (sub?.late == true) || (existing?.canvasLate == true)
                    val desc = UrlSecurityValidator.stripHtmlToPlainText(asgn.description)

                    val baseEntity = AcademicItemEntity(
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
                        canvasSubmitted = submitted,
                        canvasGraded = graded,
                        canvasMissing = missing,
                        localCompleted = preservedLocalDone.contains(stableKey),
                        syncedAtMillis = now,
                        canvasLate = late,
                        score = existing?.score,
                        grade = existing?.grade,
                        gradedAtMillis = existing?.gradedAtMillis,
                        teacherCommentsJson = existing?.teacherCommentsJson.orEmpty()
                    )
                    mergedItems[stableKey] = applySubmissionDetails(baseEntity, sub, now)
                }
            }

            // Enrich all synced Canvas assignments with grades, scores, and teacher comments
            for ((itemKey, itemEntity) in mergedItems.entries.toList()) {
                val asgnId = extractCanvasAssignmentId(itemKey)
                val freshSub = asgnId?.let { courseSubmissionsMap[it] }
                val enriched = if (freshSub != null) {
                    applySubmissionDetails(itemEntity, freshSub, now)
                } else {
                    val prevCached = existingItemsById[itemKey]
                    if (prevCached != null) {
                        itemEntity.copy(
                            score = itemEntity.score ?: prevCached.score,
                            grade = itemEntity.grade ?: prevCached.grade,
                            gradedAtMillis = itemEntity.gradedAtMillis ?: prevCached.gradedAtMillis,
                            teacherCommentsJson = itemEntity.teacherCommentsJson.ifBlank { prevCached.teacherCommentsJson }
                        )
                    } else {
                        itemEntity
                    }
                }
                mergedItems[itemKey] = enriched
            }

            val anyItemEndpointSucceeded = wave1.planner.isSuccess ||
                wave1.missing.isSuccess ||
                perCourseSuccessCount > 0

            if (activeCourses.isNotEmpty() && !anyItemEndpointSucceeded) {
                return@withContext Result.failure(
                    IOException("Couldn't refresh assignments from Canvas right now. Keeping your saved deadlines.")
                )
            }

            val finalCourses = courseMap.values.sortedBy { it.name.lowercase() }
            val finalItems = mergedItems.values.toList()
            val finalAnnouncements = mergedAnnouncements.values
                .sortedByDescending { it.postedAtMillis }
                .take(60)
            val canReplaceCourses = wave1.courses.isSuccess && (persistCredentials || finalCourses.isNotEmpty())
            val canReplaceAnnouncements = announcementsApiResult.isSuccess || plannerAnnouncementFound

            if (canReplaceCourses && anyItemEndpointSucceeded) {
                canvasDao.replaceCache(finalCourses, finalItems)
            } else if (canReplaceCourses) {
                canvasDao.replaceCourses(finalCourses)
            } else if (anyItemEndpointSucceeded) {
                canvasDao.replaceItems(finalItems)
            }
            if (canReplaceAnnouncements) {
                canvasDao.replaceAnnouncements(finalAnnouncements)
            }
            rescheduleRemindersInternal()

            val schoolHost = UrlSecurityValidator.extractHostDisplay(baseUrl)
            if (persistCredentials) {
                credentialsStore.saveApiConnection(
                    baseUrl = baseUrl,
                    schoolHost = schoolHost,
                    accessToken = accessToken,
                    studentName = studentName,
                    syncTimeMillis = now,
                    sessionOnly = sessionOnly
                )
            } else {
                credentialsStore.updateLastSync(now, studentName)
            }

            // Mirror updated Canvas courses, deadlines, and announcements to Firestore asynchronously
            launchCloudMirrorAfterCanvasSync(
                mode = "CANVAS_API",
                schoolHost = schoolHost,
                accessToken = accessToken,
                studentName = studentName,
                lastSyncMillis = now,
                courses = finalCourses,
                items = finalItems,
                pruneCourses = canReplaceCourses,
                syncItems = anyItemEndpointSucceeded,
                pruneItems = anyItemEndpointSucceeded && (persistCredentials || finalItems.isNotEmpty()),
                announcements = finalAnnouncements,
                syncAnnouncements = canReplaceAnnouncements,
                pruneAnnouncements = announcementsApiResult.isSuccess && (persistCredentials || finalAnnouncements.isNotEmpty())
            )

            val storedCourseCount = if (canReplaceCourses) finalCourses.size else canvasDao.getAllCoursesOnce().size
            val storedItemCount = if (anyItemEndpointSucceeded) finalItems.size else canvasDao.getAllItemsOnce().size
            Result.success(SyncSummary(courseCount = storedCourseCount, itemCount = storedItemCount))
        } catch (e: CancellationException) {
            throw e
        } catch (e: HttpException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = when (e.code()) {
                401 -> "Canvas rejected that Access Token (401). Double-check the token or generate a new one in Canvas Settings."
                403 -> "Access denied (403). Verify your Canvas Access Token permissions in Canvas Settings."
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
                "That URL didn't return a Canvas API response (got a webpage instead of JSON). Double-check your school's Canvas domain."
            }
            Result.failure(IOException(friendly, e))
        } catch (e: JsonDataException) {
            val suggestion = UrlSecurityValidator.suggestCanvasHostCorrection(baseUrl)
            val friendly = if (suggestion != null) {
                "Unexpected response from that URL. Check the spelling — did you mean $suggestion?"
            } else {
                "Canvas returned an unexpected response format. Double-check your school's Canvas URL."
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

    private inline fun <T> runCatchingNonCancellation(block: () -> T): Result<T> =
        try {
            Result.success(block())
        } catch (e: CancellationException) {
            throw e
        } catch (t: Throwable) {
            Result.failure(t)
        }

    private fun createCanvasApiService(baseUrl: String, accessToken: String): CanvasApiService {
        val safeBaseUrl = UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl(baseUrl).getOrElse {
            throw IOException(it.message ?: "Only public HTTPS school Canvas URLs are supported.")
        }
        val okHttp = sharedOkHttpClient.newBuilder()
            .dns(UrlSecurityValidator.safePublicDns)
            .followRedirects(false)
            .followSslRedirects(false)
            .addInterceptor { chain ->
                val incoming = chain.request()
                UrlSecurityValidator.validateSafeHttpsUrl(incoming.url).getOrElse {
                    throw IOException("Blocked Canvas API request to unsafe host: ${it.message}")
                }
                var currentRequest = incoming.newBuilder()
                    .cacheControl(CacheControl.FORCE_NETWORK)
                    .header("Cache-Control", "no-cache, no-store")
                    .header("Authorization", "Bearer $accessToken")
                    .header("Accept", "application/json")
                    .build()
                val initialHost = currentRequest.url.host.lowercase(Locale.US)
                val initialPort = currentRequest.url.port
                for (hop in 0..3) {
                    val response = chain.proceed(currentRequest)
                    if (response.code !in setOf(301, 302, 303, 307, 308)) {
                        return@addInterceptor response
                    }
                    val location = response.header("Location")?.trim().orEmpty()
                    response.close()
                    if (location.isEmpty() || hop == 3) {
                        throw IOException("Canvas API redirected unexpectedly.")
                    }
                    val nextUrl = currentRequest.url.resolve(location)
                        ?: throw IOException("Invalid Canvas API redirect target.")
                    UrlSecurityValidator.validateSafeHttpsUrl(nextUrl).getOrElse {
                        throw IOException("Blocked Canvas API redirect to unsafe host: ${it.message}")
                    }
                    val sameOrigin = nextUrl.host.equals(initialHost, ignoreCase = true) && nextUrl.port == initialPort
                    if (!sameOrigin) {
                        throw IOException("Blocked cross-origin Canvas API redirect to ${nextUrl.host}.")
                    }
                    currentRequest = currentRequest.newBuilder().url(nextUrl).build()
                }
                throw IOException("Too many redirects from Canvas API.")
            }
            .build()

        return Retrofit.Builder()
            .baseUrl(safeBaseUrl)
            .client(okHttp)
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(CanvasApiService::class.java)
    }

    suspend fun saveGeminiChat(chat: SavedGeminiChat): Result<Unit> {
        // Optimistic immediate in-memory update so switching chats feels instant
        _geminiChats.value = (_geminiChats.value.filterNot { it.chatId == chat.chatId } + chat)
            .sortedByDescending { it.updatedAtMillis }
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return Result.success(Unit)
        val syncRepo = cloudSync ?: return Result.success(Unit)
        return syncRepo.upsertGeminiChat(uid, chat)
    }

    suspend fun deleteGeminiChat(chatId: String): Result<Unit> {
        _geminiChats.value = _geminiChats.value.filterNot { it.chatId == chatId }
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return Result.success(Unit)
        val syncRepo = cloudSync ?: return Result.success(Unit)
        return syncRepo.deleteGeminiChat(uid, chatId)
    }

    suspend fun consumeAiRequestQuota(usedModel: AiModelChoice = AiModelChoice.FLASH_38): Result<Unit> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return Result.success(Unit)
        val syncRepo = cloudSync ?: return Result.success(Unit)
        return syncRepo.consumeAiRequestQuota(uid, usedModel, _aiSubscription.value).map { updated ->
            if (updated != null) {
                _aiSubscription.value = updated
            }
        }
    }

    suspend fun consumeFreeLiteQuota(): Result<Unit> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return Result.success(Unit)
        val syncRepo = cloudSync ?: return Result.success(Unit)
        return syncRepo.consumeFreeLiteQuota(
            userId = uid,
            email = signedInEmail,
            displayName = effectiveDisplayName(),
            cachedSubscription = _aiSubscription.value
        ).map { updated ->
            if (updated != null) {
                _aiSubscription.value = updated
            }
        }
    }

    suspend fun claimCircleToSearchTrial(): Result<CloudAiSubscription> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
            ?: return Result.failure(IOException("Please sign in first."))
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.claimCircleToSearchTrial(
            userId = uid,
            email = signedInEmail,
            displayName = effectiveDisplayName(),
            cachedSubscription = _aiSubscription.value
        ).onSuccess { updated ->
            _aiSubscription.value = updated
        }
    }

    suspend fun consumeCircleToSearchTrialQuota(): Result<Unit> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() } ?: return Result.success(Unit)
        val syncRepo = cloudSync ?: return Result.success(Unit)
        return syncRepo.consumeCircleToSearchTrialQuota(uid, _aiSubscription.value).map { updated ->
            if (updated != null) {
                _aiSubscription.value = updated
            }
        }
    }

    suspend fun submitAiPaymentRequest(
        option: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptImageBase64: String = "",
        receiptHash: String = "",
        aiVerified: Boolean = false,
        aiSummary: String = "",
        aiExtractedAmountHkd: Double = 0.0,
        paidWithCash: Boolean = false
    ): Result<Unit> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
            ?: return Result.failure(IOException("Please sign in first."))
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.submitAiPaymentRequest(
            userId = uid,
            email = signedInEmail,
            displayName = effectiveDisplayName(),
            requestedOption = option,
            alipayNote = alipayNote,
            alipayPhone = alipayPhone,
            receiptImageBase64 = receiptImageBase64,
            receiptHash = receiptHash,
            aiVerified = aiVerified,
            aiSummary = aiSummary,
            aiExtractedAmountHkd = aiExtractedAmountHkd,
            paidWithCash = paidWithCash
        )
    }

    suspend fun submitAutoVerifiedAiPayment(
        option: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptImageBase64: String,
        receiptHash: String,
        aiSummary: String,
        aiExtractedAmountHkd: Double
    ): Result<CloudAiSubscription?> {
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
            ?: return Result.failure(IOException("Please sign in first."))
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.submitAutoVerifiedAiPayment(
            userId = uid,
            email = signedInEmail,
            displayName = effectiveDisplayName(),
            requestedOption = option,
            alipayNote = alipayNote,
            alipayPhone = alipayPhone,
            receiptImageBase64 = receiptImageBase64,
            receiptHash = receiptHash,
            aiSummary = aiSummary,
            aiExtractedAmountHkd = aiExtractedAmountHkd
        ).onSuccess { updatedSub ->
            if (updatedSub != null) {
                _aiSubscription.value = updatedSub
            }
        }
    }

    suspend fun markAiPaymentReviewedAdmin(studentUid: String): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.markAiPaymentReviewedAdmin(studentUid)
    }

    suspend fun fetchAllAiPaymentRequestsAdmin(): Result<List<AdminAiRequestItem>> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.fetchAllAiPaymentRequestsAdmin()
    }

    suspend fun approveAiAccessAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String,
        plan: AiPlanTier,
        durationDays: Int = 30,
        resetUsage: Boolean = false
    ): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.approveAiAccessAdmin(
            studentUid = studentUid,
            studentEmail = studentEmail,
            studentDisplayName = studentDisplayName,
            plan = plan,
            durationDays = durationDays,
            resetUsage = resetUsage
        )
    }

    suspend fun approveAiTopUpAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String,
        bonusRequests: Int = TOPUP_REQUESTS_AMOUNT,
        durationDays: Int = 30
    ): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.approveAiTopUpAdmin(
            studentUid = studentUid,
            studentEmail = studentEmail,
            studentDisplayName = studentDisplayName,
            bonusRequests = bonusRequests,
            durationDays = durationDays
        )
    }

    suspend fun resetStudentUsageAdmin(studentUid: String): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.resetStudentUsageAdmin(studentUid)
    }

    suspend fun revokeAiAccessAdmin(
        studentUid: String,
        studentEmail: String,
        studentDisplayName: String
    ): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.revokeAiAccessAdmin(
            studentUid = studentUid,
            studentEmail = studentEmail,
            studentDisplayName = studentDisplayName
        )
    }

    suspend fun deleteAiPaymentRequestAdmin(studentUid: String): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.deleteAiPaymentRequestAdmin(studentUid)
    }

    suspend fun sendAdminVerificationEmail(): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.sendAdminVerificationEmail()
    }

    suspend fun updateUserPresence(online: Boolean): Result<Unit> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        val uid = signedInUserId?.takeIf { it.isNotBlank() }
            ?: return Result.failure(IOException("Sign in required."))
        return syncRepo.updateUserPresence(
            userId = uid,
            email = signedInEmail,
            displayName = signedInDisplayName,
            online = online,
            platform = "ANDROID"
        )
    }

    suspend fun fetchAllUserPresenceAdmin(): Result<List<CloudUserPresence>> {
        val syncRepo = cloudSync
            ?: return Result.failure(IOException("Cloud sync unavailable."))
        return syncRepo.fetchAllUserPresenceAdmin()
    }

    private fun startOfDayMillis(nowMillis: Long): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    private fun stableColorIndex(id: String, fallbackIndex: Int): Int {
        return abs(id.hashCode() + fallbackIndex) % 8
    }

    private data class CanvasFastWave(
        val user: Result<CanvasUserDto>?,
        val courses: Result<List<CanvasCourseDto>>,
        val planner: Result<List<CanvasPlannerItemDto>>,
        val missing: Result<List<CanvasAssignmentDto>>
    )

    private data class MirrorBatchResult(
        val courses: Result<Unit>,
        val items: Result<Unit>,
        val announcements: Result<Unit>,
        val integration: Result<Unit>,
        val profile: Result<Unit>
    )

    companion object {
        private val sharedOkHttpClient: OkHttpClient = OkHttpClient.Builder()
            .connectionPool(ConnectionPool(8, 5, TimeUnit.MINUTES))
            .dispatcher(
                Dispatcher().apply {
                    maxRequests = 32
                    maxRequestsPerHost = 12
                }
            )
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .writeTimeout(12, TimeUnit.SECONDS)
            .callTimeout(18, TimeUnit.SECONDS)
            .build()
    }
}
