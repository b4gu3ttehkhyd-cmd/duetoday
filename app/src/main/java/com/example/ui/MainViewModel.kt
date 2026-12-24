package com.example.ui

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.util.Log
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.BuildConfig
import com.example.R
import com.example.ai.AlipayReceiptVerifier
import com.example.ai.ChatRole
import com.example.ai.ExtractedClassDraft
import com.example.ai.GeminiAttachment
import com.example.ai.GeminiChatCodec
import com.example.ai.GeminiChatMessage
import com.example.ai.GeminiStudyAssistant
import com.example.ai.MAX_GEMINI_ATTACHMENTS
import com.example.ai.ReceiptVerificationResult
import com.example.ai.SavedGeminiChat
import com.example.ai.ScheduleScreenshotExtractor
import com.example.ai.ScreenAssistService
import com.example.ai.ScreenAssistStateHolder
import com.example.ai.StudyContextBuilder
import com.example.auth.GoogleWorkspaceAuthHelper
import com.example.data.cloud.AdminAiRequestItem
import com.example.data.cloud.AdminEmailUnverifiedException
import com.example.data.cloud.AiAccessStatus
import com.example.data.cloud.AiModelChoice
import com.example.data.cloud.AiPaymentOption
import com.example.data.cloud.AiPlanTier
import com.example.data.cloud.AiSourceMode
import com.example.data.cloud.CloudAiPaymentRequest
import com.example.data.cloud.CloudAiSubscription
import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.TOPUP_REQUESTS_AMOUNT
import com.example.data.cloud.evaluateAiAccess
import com.example.data.cloud.isAdminAiEmail
import com.example.data.cloud.isConfiguredAdminEmailCandidate
import com.example.data.cloud.loadSelectedAiModel
import com.example.data.cloud.loadSelectedAiSourceMode
import com.example.data.cloud.saveSelectedAiModel
import com.example.data.cloud.saveSelectedAiSourceMode
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.data.repository.CanvasRepository
import com.example.data.repository.CloudSyncStatus
import android.media.AudioManager
import android.media.ToneGenerator
import com.example.data.focus.FocusTimerStore
import com.example.data.security.AccountMetadata
import com.example.data.security.SecureCredentialsStore
import com.example.data.update.AppUpdateChecker
import com.example.data.update.AppUpdateInfo
import com.example.data.workspace.GoogleWorkspaceSyncManager
import com.example.data.workspace.WorkspaceAuthExpiredException
import com.example.reminders.ClassReminderScheduler
import com.example.ui.focus.FocusMode
import com.example.ui.focus.FocusTimerUiState
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import com.example.widgets.DueTodayWidgetUpdater
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.util.UUID

private const val TAG = "MainViewModel"

sealed interface ScreenshotImportUiState {
    data object Idle : ScreenshotImportUiState
    data class Scanning(
        val imageCount: Int,
        val previewBitmaps: List<Bitmap>
    ) : ScreenshotImportUiState

    data class Review(
        val sourceHint: String,
        val notes: String,
        val drafts: List<ExtractedClassDraft>,
        val replaceExisting: Boolean,
        val reminderEnabled: Boolean,
        val reminderMinutesBefore: Int,
        val previewBitmaps: List<Bitmap>
    ) : ScreenshotImportUiState

    data class Error(
        val message: String,
        val canRetry: Boolean,
        val previewBitmaps: List<Bitmap>
    ) : ScreenshotImportUiState
}

@Stable
data class GeminiStudyUiState(
    val isOpen: Boolean = false,
    val draftPrompt: String = "",
    val openToTopUp: Boolean = false,
    val paywallPreselectOption: AiPaymentOption? = null,
    val isStreaming: Boolean = false,
    val activeChatId: String? = null,
    val activeChatTitle: String = "",
    val savedChats: List<SavedGeminiChat> = emptyList(),
    val messages: List<GeminiChatMessage> = emptyList(),
    val pendingAttachments: List<GeminiAttachment> = emptyList(),
    val aiSubscription: CloudAiSubscription? = null,
    val aiPaymentRequest: CloudAiPaymentRequest? = null,
    val aiAccessStatus: AiAccessStatus = evaluateAiAccess(email = null, subscription = null),
    val selectedAiModel: AiModelChoice = AiModelChoice.AUTO,
    val selectedSourceMode: AiSourceMode = AiSourceMode.STANDARD,
    val isSubmittingPaymentRequest: Boolean = false,
    val isScanningReceipt: Boolean = false,
    val isClaimingCircleTrial: Boolean = false,
    val receiptScanError: String? = null,
    val receiptScanSummary: String? = null,
    val showAdminAiDialog: Boolean = false,
    val adminAiRequests: List<AdminAiRequestItem> = emptyList(),
    val adminAiLoading: Boolean = false,
    val adminAiBusyUid: String? = null,
    val adminAiError: String? = null,
    val adminNeedsEmailVerification: Boolean = false,
    val adminVerificationEmailSent: Boolean = false,
    val adminSendingVerificationEmail: Boolean = false,
    val adminPresenceUsers: List<CloudUserPresence> = emptyList(),
    val adminPresenceLoading: Boolean = false,
    val adminPresenceError: String? = null
) {
    val pendingAdminRequestsCount: Int
        get() = adminAiRequests.count { it.request.needsAdminAttention() }

    val onlineUsersCount: Int
        get() {
            val nowMs = System.currentTimeMillis()
            return adminPresenceUsers.count { it.isEffectivelyOnline(nowMs) }
        }
}

@Immutable
data class AppUpdateUiState(
    val installedSummary: String = "",
    val isChecking: Boolean = false,
    val availableUpdate: AppUpdateInfo? = null,
    val latestKnownInfo: AppUpdateInfo? = null,
    val isBannerDismissed: Boolean = false,
    val showPromptDialog: Boolean = false,
    val lastCheckedMillis: Long = 0L,
    val errorMessage: String? = null
)

enum class AppTab {
    TODAY,
    CLASSES,
    DUE_DATES,
    FOCUS,
    NOTES,
    ACCOUNT
}

enum class ScheduleStatusFilter {
    PENDING,
    ALL,
    DONE
}

enum class DueAttentionFilter {
    ALL,
    MISSING,
    GRADED_MISSING,
    LATE
}

enum class NotesFilter {
    ACTIVE,
    REMINDERS,
    PINNED,
    DONE
}

@Immutable
data class DueGroup(
    val bucket: DueBucket,
    val items: List<AcademicItemEntity>
)

enum class CourseVisibilityTab {
    DUE_DATES,
    GRADES
}

@Immutable
data class CourseVisibilityOption(
    val courseId: String,
    val name: String,
    val courseCode: String,
    val colorIndex: Int,
    val itemCount: Int,
    val isShownInAll: Boolean,
    val isCountedInGrades: Boolean = true,
    val gradeLabel: String? = null
)

@Immutable
sealed interface WorkspaceSyncStatus {
    data object Disabled : WorkspaceSyncStatus
    data object Syncing : WorkspaceSyncStatus
    data class Synced(
        val lastSyncedMillis: Long,
        val eventsCount: Int,
        val tasksCount: Int
    ) : WorkspaceSyncStatus

    data object NeedsReconnect : WorkspaceSyncStatus
    data class Error(val message: String) : WorkspaceSyncStatus
}

@Immutable
data class CanvasFilePreviewState(
    val downloadedFile: com.example.data.repository.DownloadedCanvasFile,
    val previewKind: com.example.data.remote.CanvasPreviewKind
)

@Immutable
data class AssignmentDetailExtrasUiState(
    val itemId: String = "",
    val isLoadingContent: Boolean = false,
    val richContent: com.example.data.repository.AssignmentRichContent? = null,
    val fileTransfers: Map<String, com.example.ui.components.CanvasFileTransferState> = emptyMap(),
    val activePreview: CanvasFilePreviewState? = null,
    val coursePanel: com.example.ui.components.CourseResourcePanelUiState =
        com.example.ui.components.CourseResourcePanelUiState()
)

private sealed interface PendingUndoAction {
    data class RestoreAcademicItem(
        val itemId: String,
        val localCompleted: Boolean,
        val canvasSubmitted: Boolean,
        val canvasGraded: Boolean
    ) : PendingUndoAction

    data class RestorePersonalNote(
        val noteId: Long,
        val completed: Boolean
    ) : PendingUndoAction

    data class RestoreDeletedNote(
        val note: PersonalNoteEntity
    ) : PendingUndoAction
}

private data class UiControlState(
    val selectedTab: AppTab = AppTab.TODAY,
    val selectedClassDayIso: Int = DueDateFormatter.currentIsoDayOfWeek(),
    val showConnectOverlay: Boolean = false,
    val isSyncing: Boolean = false,
    val connectError: String? = null,
    val snackbarMessage: String? = null,
    val snackbarActionLabel: String? = null,
    val snackbarEventId: Long = 0L,
    val pendingUndoAction: PendingUndoAction? = null,
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val dueAttentionFilter: DueAttentionFilter = DueAttentionFilter.ALL,
    val selectedItemIdForDetail: String? = null,
    val isLoadingSubmissionDetail: Boolean = false,
    val selectedAnnouncementIdForDetail: String? = null,
    val showAllAnnouncementsSheet: Boolean = false,
    val showCourseVisibilitySheet: Boolean = false,
    val courseVisibilityTab: CourseVisibilityTab = CourseVisibilityTab.DUE_DATES,
    val showAddEditClassSheet: Boolean = false,
    val editingClassSession: ClassSessionEntity? = null,
    val notesFilter: NotesFilter = NotesFilter.ACTIVE,
    val selectedNoteIdForDetail: Long? = null,
    val showAddEditNoteSheet: Boolean = false,
    val editingNote: PersonalNoteEntity? = null,
    val workspaceSyncOverride: WorkspaceSyncStatus? = null
)

@Immutable
data class AssistantConnectorUiState(
    val isLoading: Boolean = false,
    val hasLoaded: Boolean = false,
    val isBusy: Boolean = false,
    val hasKey: Boolean = false,
    val keyPrefix: String = "",
    val createdAtMillis: Long = 0L,
    val lastUsedAtMillis: Long = 0L,
    val endpointUrl: String = com.example.data.remote.AssistantConnectorApi.DEFAULT_SUMMARY_ENDPOINT,
    val justCreatedKey: String = "",
    val errorMessage: String? = null
)

@Immutable
data class MainUiState(
    val signedInEmail: String = "",
    val signedInDisplayName: String = "",
    val isSignedInEmailVerified: Boolean = false,
    val cloudSyncStatus: CloudSyncStatus = CloudSyncStatus.Syncing,
    val workspaceSyncStatus: WorkspaceSyncStatus = WorkspaceSyncStatus.Disabled,
    val account: AccountMetadata = AccountMetadata(),
    val courses: List<CourseEntity> = emptyList(),
    val allItems: List<AcademicItemEntity> = emptyList(),
    val announcements: List<AnnouncementEntity> = emptyList(),
    val unreadAnnouncementsCount: Int = 0,
    val allClassSessions: List<ClassSessionEntity> = emptyList(),
    val todayClasses: List<ClassSessionEntity> = emptyList(),
    val selectedDayClasses: List<ClassSessionEntity> = emptyList(),
    val personalNotes: List<PersonalNoteEntity> = emptyList(),
    val filteredNotes: List<PersonalNoteEntity> = emptyList(),
    val todayPreviewNotes: List<PersonalNoteEntity> = emptyList(),
    val activeNotesCount: Int = 0,
    val activeNotesRemindersCount: Int = 0,
    val notesFilter: NotesFilter = NotesFilter.ACTIVE,
    val overdueItems: List<AcademicItemEntity> = emptyList(),
    val dueTodayPendingItems: List<AcademicItemEntity> = emptyList(),
    val dueTodayCompletedItems: List<AcademicItemEntity> = emptyList(),
    val comingUpItems: List<AcademicItemEntity> = emptyList(),
    val thisWeekPendingCount: Int = 0,
    val filteredDueGroups: List<DueGroup> = emptyList(),
    val selectedTab: AppTab = AppTab.TODAY,
    val selectedClassDayIso: Int = DueDateFormatter.currentIsoDayOfWeek(),
    val shouldShowConnectScreen: Boolean = true,
    val canDismissConnectScreen: Boolean = false,
    val isSyncing: Boolean = false,
    val connectError: String? = null,
    val snackbarMessage: String? = null,
    val snackbarActionLabel: String? = null,
    val snackbarEventId: Long = 0L,
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val dueAttentionFilter: DueAttentionFilter = DueAttentionFilter.ALL,
    val dueMissingCount: Int = 0,
    val dueGradedMissingCount: Int = 0,
    val dueLateCount: Int = 0,
    val selectedDetailItem: AcademicItemEntity? = null,
    val isLoadingSubmissionDetail: Boolean = false,
    val selectedDetailAnnouncement: AnnouncementEntity? = null,
    val showAllAnnouncementsSheet: Boolean = false,
    val showCourseVisibilitySheet: Boolean = false,
    val courseVisibilityTab: CourseVisibilityTab = CourseVisibilityTab.DUE_DATES,
    val courseVisibilityOptions: List<CourseVisibilityOption> = emptyList(),
    val hiddenDueCourseIds: Set<String> = emptySet(),
    val excludedGradeCourseIds: Set<String> = emptySet(),
    val showAddEditClassSheet: Boolean = false,
    val editingClassSession: ClassSessionEntity? = null,
    val selectedDetailNote: PersonalNoteEntity? = null,
    val showAddEditNoteSheet: Boolean = false,
    val editingNote: PersonalNoteEntity? = null
)

class MainViewModel(
    private val appContext: Context,
    private val signedInEmail: String,
    private val signedInDisplayName: String,
    private val signedInEmailVerified: Boolean = false,
    private val repository: CanvasRepository,
    private val credentialsStore: SecureCredentialsStore,
    private val workspaceSyncManager: GoogleWorkspaceSyncManager,
    private val scheduleExtractor: ScheduleScreenshotExtractor,
    private val studyAssistant: GeminiStudyAssistant,
    private val appUpdateChecker: AppUpdateChecker = AppUpdateChecker(appContext)
) : ViewModel() {

    private fun currentEmailVerified(): Boolean =
        runCatching { Firebase.auth.currentUser?.isEmailVerified }.getOrNull() ?: signedInEmailVerified

    private fun isVerifiedAdminSession(): Boolean =
        isAdminAiEmail(signedInEmail, isEmailVerified = currentEmailVerified())

    private val accountIsolated = MutableStateFlow(false)
    private val controls = MutableStateFlow(UiControlState())

    private val _screenshotImportState = MutableStateFlow<ScreenshotImportUiState>(ScreenshotImportUiState.Idle)
    val screenshotImportState: StateFlow<ScreenshotImportUiState> = _screenshotImportState.asStateFlow()

    private val _assistantConnectorState = MutableStateFlow(AssistantConnectorUiState())
    val assistantConnectorState: StateFlow<AssistantConnectorUiState> = _assistantConnectorState.asStateFlow()

    private val _geminiState = MutableStateFlow(
        GeminiStudyUiState(
            aiAccessStatus = evaluateAiAccess(
                email = signedInEmail,
                subscription = null,
                isEmailVerified = signedInEmailVerified
            ),
            selectedAiModel = loadSelectedAiModel(appContext).also {
                ScreenAssistStateHolder.setSelectedModel(it)
            },
            selectedSourceMode = loadSelectedAiSourceMode(appContext)
        )
    )
    val geminiState: StateFlow<GeminiStudyUiState> = _geminiState.asStateFlow()

    private val _appUpdateState = MutableStateFlow(
        AppUpdateUiState(installedSummary = appUpdateChecker.installedVersionSummary())
    )
    val appUpdateState: StateFlow<AppUpdateUiState> = _appUpdateState.asStateFlow()

    private val _assignmentExtrasState = MutableStateFlow(AssignmentDetailExtrasUiState())
    val assignmentExtrasState: StateFlow<AssignmentDetailExtrasUiState> = _assignmentExtrasState.asStateFlow()
    private var assignmentRichContentJob: Job? = null
    private var coursePagesJob: Job? = null
    private var coursePageDetailJob: Job? = null
    private var courseFilesJob: Job? = null

    @Volatile
    private var lastPublishedPresenceOnline: Boolean? = null
    private var presenceWriteJob: Job? = null

    private val focusTimerStore = FocusTimerStore(appContext)
    private val _focusState = MutableStateFlow(FocusTimerUiState())
    val focusState: StateFlow<FocusTimerUiState> = _focusState.asStateFlow()

    private val alipayReceiptVerifier = AlipayReceiptVerifier(appContext)
    private var lastAdminAlertedTsMillis: Long = 0L

    private var geminiStreamJob: Job? = null
    private var workspaceAutoSyncJob: Job? = null
    private var focusTickerJob: Job? = null
    private var lastImportUris: List<Uri> = emptyList()
    private var lastAutoSyncAttemptMillis: Long = 0L
    private val inFlightItemToggleIds = mutableSetOf<String>()
    private val inFlightNoteMutationIds = mutableSetOf<Long>()
    private var isSavingClassSession: Boolean = false
    private var isDeletingClassSession: Boolean = false
    private var isSavingPersonalNote: Boolean = false

    val uiState: StateFlow<MainUiState> = combine(
        combine(repository.accountMetadata, repository.cloudSyncStatus, accountIsolated) { acc, syncStatus, isolated ->
            Triple(acc, syncStatus, isolated)
        },
        combine(repository.courses, repository.announcements) { crs, anns -> crs to anns },
        repository.academicItems,
        combine(repository.classSessions, repository.personalNotes) { sessions, notes -> sessions to notes },
        controls
    ) { accountAndCloud, coursesAndAnnouncements, items, sessionsAndNotes, ctrl ->
        val (account, cloudStatus, isIsolated) = accountAndCloud
        if (!isIsolated) {
            return@combine MainUiState(
                signedInEmail = signedInEmail,
                signedInDisplayName = signedInDisplayName,
                isSignedInEmailVerified = currentEmailVerified(),
                cloudSyncStatus = CloudSyncStatus.Syncing
            )
        }
        val (courses, announcements) = coursesAndAnnouncements
        val (classSessions, personalNotes) = sessionsAndNotes
        val now = System.currentTimeMillis()
        val todayIso = DueDateFormatter.currentIsoDayOfWeek(now)

        val todayClasses = classSessions
            .filter { it.dayOfWeek == todayIso }
            .sortedBy { it.startMinuteOfDay }

        val selectedDayClasses = classSessions
            .filter { it.dayOfWeek == ctrl.selectedClassDayIso }
            .sortedBy { it.startMinuteOfDay }

        val activeNotes = personalNotes.filter { !it.isCompleted }
        val activeNotesRemindersCount = activeNotes.count {
            it.remindAtMillis != null || com.example.reminders.NoteReminderSchedule.isDailyRecurring(it)
        }
        val filteredNotes = when (ctrl.notesFilter) {
            NotesFilter.ACTIVE -> activeNotes
            NotesFilter.REMINDERS -> activeNotes.filter {
                it.remindAtMillis != null || com.example.reminders.NoteReminderSchedule.isDailyRecurring(it)
            }
            NotesFilter.PINNED -> activeNotes.filter { it.isPinned }
            NotesFilter.DONE -> personalNotes.filter { it.isCompleted }
        }
        val todayPreviewNotes = activeNotes.take(4)

        val overdue = items.filter { item ->
            !item.isDone && (
                item.canvasMissing ||
                    DueDateFormatter.isItemPastDue(item, now)
                )
        }.sortedBy { it.dueAtMillis ?: Long.MAX_VALUE }

        val overdueIds = overdue.map { it.id }.toSet()

        val dueTodayPending = items.filter { item ->
            !item.isDone &&
                !overdueIds.contains(item.id) &&
                DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, now)
        }.sortedBy { it.dueAtMillis ?: Long.MAX_VALUE }

        val dueTodayCompleted = items.filter { item ->
            item.isDone && DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, now)
        }.sortedBy { it.dueAtMillis ?: Long.MAX_VALUE }

        val comingUp = items.filter { item ->
            !item.isDone && DueDateFormatter.isWithinNextDays(item.dueAtMillis, daysAhead = 3, nowMillis = now)
        }.sortedBy { it.dueAtMillis ?: Long.MAX_VALUE }

        val thisWeekPending = items.count { item ->
            !item.isDone && DueDateFormatter.isWithinThisWeek(item.dueAtMillis, now)
        }

        // Schedule / Due Dates & Grades filtering
        val hiddenCourseIds = account.hiddenDueCourseIds
        val excludedGradeIds = account.excludedGradeCourseIds
        val itemsByCourseId = items.groupBy { it.courseId }
        val knownCourseIds = courses.map { it.id }.toSet()
        val extraCourseOptions = items
            .asSequence()
            .filter { it.courseId.isNotBlank() && !knownCourseIds.contains(it.courseId) }
            .distinctBy { it.courseId }
            .map { item ->
                val count = itemsByCourseId[item.courseId]?.size ?: 0
                CourseVisibilityOption(
                    courseId = item.courseId,
                    name = item.courseName.ifBlank { "Other" },
                    courseCode = "",
                    colorIndex = item.courseColorIndex,
                    itemCount = count,
                    isShownInAll = !hiddenCourseIds.contains(item.courseId),
                    isCountedInGrades = !excludedGradeIds.contains(item.courseId)
                )
            }
            .toList()
        val courseVisibilityOptions = (
            courses.map { course ->
                CourseVisibilityOption(
                    courseId = course.id,
                    name = course.name.ifBlank { course.courseCode.ifBlank { "Course" } },
                    courseCode = course.courseCode,
                    colorIndex = course.colorIndex,
                    itemCount = itemsByCourseId[course.id]?.size ?: 0,
                    isShownInAll = !hiddenCourseIds.contains(course.id),
                    isCountedInGrades = !excludedGradeIds.contains(course.id),
                    gradeLabel = GradeFormatter.formatCourseGrade(course)?.label
                )
            } + extraCourseOptions
            ).sortedBy { it.name.lowercase() }

        val query = ctrl.searchQuery.trim()
        val baseFilteredItems = items.filter { item ->
            val matchesCourse = if (ctrl.selectedCourseId != null) {
                item.courseId == ctrl.selectedCourseId
            } else {
                !hiddenCourseIds.contains(item.courseId)
            }
            val matchesStatus = when (ctrl.statusFilter) {
                ScheduleStatusFilter.PENDING -> !item.isDone
                ScheduleStatusFilter.ALL -> true
                ScheduleStatusFilter.DONE -> item.isDone
            }
            val matchesQuery = query.isEmpty() ||
                item.title.contains(query, ignoreCase = true) ||
                item.courseName.contains(query, ignoreCase = true)
            matchesCourse && matchesStatus && matchesQuery
        }

        val dueMissingCount = baseFilteredItems.count { DueDateFormatter.isItemMissingOnly(it) }
        val dueGradedMissingCount = baseFilteredItems.count { DueDateFormatter.isItemGradedMissing(it) }
        val dueLateCount = baseFilteredItems.count { DueDateFormatter.isItemLate(it, now) }

        val filteredItems = when (ctrl.dueAttentionFilter) {
            DueAttentionFilter.ALL -> baseFilteredItems
            DueAttentionFilter.MISSING -> baseFilteredItems.filter { DueDateFormatter.isItemMissingOnly(it) }
            DueAttentionFilter.GRADED_MISSING -> baseFilteredItems.filter { DueDateFormatter.isItemGradedMissing(it) }
            DueAttentionFilter.LATE -> baseFilteredItems.filter { DueDateFormatter.isItemLate(it, now) }
        }

        val groupedMap = filteredItems.groupBy { item ->
            DueDateFormatter.classifyBucket(
                dueAtMillis = item.dueAtMillis,
                isDone = item.isDone,
                canvasMissing = item.canvasMissing,
                nowMillis = now,
                isAllDay = item.isAllDay,
                itemType = item.itemType
            )
        }

        val bucketOrder = listOf(
            DueBucket.OVERDUE,
            DueBucket.TODAY,
            DueBucket.TOMORROW,
            DueBucket.THIS_WEEK,
            DueBucket.NEXT_WEEK,
            DueBucket.LATER,
            DueBucket.UNDATED
        )

        val dueGroups = bucketOrder.mapNotNull { bucket ->
            val list = groupedMap[bucket].orEmpty()
            if (list.isEmpty()) null else DueGroup(bucket, list)
        }

        val hasEnteredApp = account.isConnected ||
            account.onboardingSkipped ||
            courses.isNotEmpty() ||
            items.isNotEmpty() ||
            classSessions.isNotEmpty() ||
            personalNotes.isNotEmpty()
        val showConnect = !hasEnteredApp || ctrl.showConnectOverlay
        val selectedDetail = ctrl.selectedItemIdForDetail?.let { id -> items.firstOrNull { it.id == id } }
        val selectedAnnouncement = ctrl.selectedAnnouncementIdForDetail?.let { id ->
            announcements.firstOrNull { it.id == id }
        }
        val selectedNote = ctrl.selectedNoteIdForDetail?.let { id ->
            personalNotes.firstOrNull { it.id == id }
        }
        val unreadAnnouncementsCount = announcements.count { !it.isRead }

        val effectiveWorkspaceStatus = ctrl.workspaceSyncOverride ?: if (account.workspaceSyncEnabled) {
            WorkspaceSyncStatus.Synced(
                lastSyncedMillis = account.workspaceLastSyncMillis,
                eventsCount = account.workspaceSyncedEventsCount,
                tasksCount = account.workspaceSyncedTasksCount
            )
        } else {
            WorkspaceSyncStatus.Disabled
        }

        MainUiState(
            signedInEmail = signedInEmail,
            signedInDisplayName = signedInDisplayName,
            isSignedInEmailVerified = currentEmailVerified(),
            cloudSyncStatus = cloudStatus,
            workspaceSyncStatus = effectiveWorkspaceStatus,
            account = account,
            courses = courses,
            allItems = items,
            announcements = announcements,
            unreadAnnouncementsCount = unreadAnnouncementsCount,
            allClassSessions = classSessions,
            todayClasses = todayClasses,
            selectedDayClasses = selectedDayClasses,
            personalNotes = personalNotes,
            filteredNotes = filteredNotes,
            todayPreviewNotes = todayPreviewNotes,
            activeNotesCount = activeNotes.size,
            activeNotesRemindersCount = activeNotesRemindersCount,
            notesFilter = ctrl.notesFilter,
            overdueItems = overdue,
            dueTodayPendingItems = dueTodayPending,
            dueTodayCompletedItems = dueTodayCompleted,
            comingUpItems = comingUp,
            thisWeekPendingCount = thisWeekPending,
            filteredDueGroups = dueGroups,
            selectedTab = ctrl.selectedTab,
            selectedClassDayIso = ctrl.selectedClassDayIso,
            shouldShowConnectScreen = showConnect,
            canDismissConnectScreen = hasEnteredApp,
            isSyncing = ctrl.isSyncing,
            connectError = ctrl.connectError,
            snackbarMessage = ctrl.snackbarMessage,
            snackbarActionLabel = ctrl.snackbarActionLabel,
            snackbarEventId = ctrl.snackbarEventId,
            searchQuery = ctrl.searchQuery,
            selectedCourseId = ctrl.selectedCourseId,
            statusFilter = ctrl.statusFilter,
            dueAttentionFilter = ctrl.dueAttentionFilter,
            dueMissingCount = dueMissingCount,
            dueGradedMissingCount = dueGradedMissingCount,
            dueLateCount = dueLateCount,
            selectedDetailItem = selectedDetail,
            isLoadingSubmissionDetail = ctrl.isLoadingSubmissionDetail,
            selectedDetailAnnouncement = selectedAnnouncement,
            showAllAnnouncementsSheet = ctrl.showAllAnnouncementsSheet,
            showCourseVisibilitySheet = ctrl.showCourseVisibilitySheet,
            courseVisibilityTab = ctrl.courseVisibilityTab,
            courseVisibilityOptions = courseVisibilityOptions,
            hiddenDueCourseIds = hiddenCourseIds,
            excludedGradeCourseIds = excludedGradeIds,
            showAddEditClassSheet = ctrl.showAddEditClassSheet,
            editingClassSession = ctrl.editingClassSession,
            selectedDetailNote = selectedNote,
            showAddEditNoteSheet = ctrl.showAddEditNoteSheet,
            editingNote = ctrl.editingNote
        )
    }.flowOn(Dispatchers.Default).stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = MainUiState(
            signedInEmail = signedInEmail,
            signedInDisplayName = signedInDisplayName,
            isSignedInEmailVerified = signedInEmailVerified
        )
    )

    init {
        checkForAppUpdates(manual = false)
        viewModelScope.launch {
            val buildFingerprint = "${BuildConfig.VERSION_CODE}:${BuildConfig.APP_COMMIT_SHA}"
            if (credentialsStore.consumeAppUpdateDetected(buildFingerprint)) {
                repository.refreshSessionAfterAppUpdate()
            }
            repository.ensureLocalAccountIsolation()
            accountIsolated.value = true
            _focusState.value = focusTimerStore.loadState()
            reconcileFocusTimer()
            repository.startCloudSync(viewModelScope)
            repository.rescheduleRemindersInternal()
            // Auto-sync Canvas only after account isolation confirms credentials belong to this Google user
            if (repository.accountMetadata.value.isConnected) {
                lastAutoSyncAttemptMillis = System.currentTimeMillis()
                syncCanvas(silentOnSuccess = true)
            } else if (credentialsStore.metadata.value.workspaceSyncEnabled) {
                scheduleWorkspaceAutoSync(delayMillis = 1_200L)
            }
            if (isVerifiedAdminSession()) {
                refreshAdminPresence(silent = true)
            }
        }
        viewModelScope.launch {
            repository.geminiChats.collect { chats ->
                _geminiState.update { current ->
                    val matchingActive = current.activeChatId?.let { id ->
                        chats.firstOrNull { it.chatId == id }
                    }
                    current.copy(
                        savedChats = chats,
                        activeChatTitle = matchingActive?.title ?: current.activeChatTitle
                    )
                }
            }
        }
        viewModelScope.launch {
            ScreenAssistStateHolder.state.collect { screenState ->
                if (_geminiState.value.selectedAiModel != screenState.selectedModel) {
                    _geminiState.update { it.copy(selectedAiModel = screenState.selectedModel) }
                }
            }
        }
        viewModelScope.launch {
            repository.aiSubscription.collect { sub ->
                val access = evaluateAiAccess(
                    email = signedInEmail,
                    subscription = sub,
                    isEmailVerified = currentEmailVerified()
                )
                ScreenAssistStateHolder.latestAiSubscription = sub
                ScreenAssistStateHolder.latestAiAccessStatus = access
                _geminiState.update { current ->
                    current.copy(
                        aiSubscription = sub,
                        aiAccessStatus = access
                    )
                }
            }
        }
        viewModelScope.launch {
            repository.aiPaymentRequest.collect { req ->
                _geminiState.update { current ->
                    current.copy(aiPaymentRequest = req)
                }
            }
        }
    }

    /**
     * Event-driven presence update called strictly on ON_START (online=true) and ON_STOP (online=false).
     * Deduplicated in memory so there is never constant syncing or polling.
     */
    fun setPresenceOnline(online: Boolean) {
        if (lastPublishedPresenceOnline == online) return
        lastPublishedPresenceOnline = online
        presenceWriteJob?.cancel()
        presenceWriteJob = viewModelScope.launch(Dispatchers.IO) {
            val result = withContext(NonCancellable) {
                repository.updateUserPresence(online = online)
            }
            if (result.isFailure && lastPublishedPresenceOnline == online) {
                lastPublishedPresenceOnline = null
            }
        }
    }

    fun onAppResumed() {
        setPresenceOnline(true)
        if (!accountIsolated.value) return
        reconcileFocusTimer()
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
        val now = System.currentTimeMillis()
        if (repository.cloudSyncStatus.value is CloudSyncStatus.Error) {
            repository.startCloudSync(viewModelScope)
        }
        if (repository.accountMetadata.value.isConnected &&
            !controls.value.isSyncing &&
            now - lastAutoSyncAttemptMillis >= 30_000L
        ) {
            lastAutoSyncAttemptMillis = now
            syncCanvas(silentOnSuccess = true)
        }
        if (!_appUpdateState.value.isChecking &&
            now - _appUpdateState.value.lastCheckedMillis >= 5 * 60_000L
        ) {
            checkForAppUpdates(manual = false)
        }
    }

    fun checkForAppUpdates(manual: Boolean = true) {
        if (_appUpdateState.value.isChecking) return
        viewModelScope.launch {
            _appUpdateState.update { it.copy(isChecking = true, errorMessage = null) }
            val result = appUpdateChecker.checkForUpdates()
            val checkedAt = System.currentTimeMillis()
            result.fold(
                onSuccess = { info ->
                    val updateKey = info.updateKey
                    val dialogDismissed = updateKey.isNotBlank() &&
                        credentialsStore.getDismissedUpdateDialogKey() == updateKey
                    val bannerDismissed = updateKey.isNotBlank() &&
                        credentialsStore.getDismissedUpdateBannerKey() == updateKey

                    if (info.isUpdateAvailable) {
                        _appUpdateState.update {
                            it.copy(
                                isChecking = false,
                                availableUpdate = info,
                                latestKnownInfo = info,
                                isBannerDismissed = if (manual) false else bannerDismissed,
                                showPromptDialog = if (manual) true else !dialogDismissed,
                                lastCheckedMillis = checkedAt,
                                errorMessage = null
                            )
                        }
                    } else {
                        _appUpdateState.update {
                            it.copy(
                                isChecking = false,
                                availableUpdate = null,
                                latestKnownInfo = info,
                                isBannerDismissed = false,
                                showPromptDialog = false,
                                lastCheckedMillis = checkedAt,
                                errorMessage = null
                            )
                        }
                        if (manual) {
                            controls.update {
                                it.copy(
                                    snackbarMessage = "You're on the latest version of DueToday",
                                    snackbarActionLabel = null,
                                    snackbarEventId = it.snackbarEventId + 1L,
                                    pendingUndoAction = null
                                )
                            }
                        }
                    }
                },
                onFailure = { error ->
                    val message = error.localizedMessage ?: "Couldn't check for updates right now."
                    _appUpdateState.update {
                        it.copy(
                            isChecking = false,
                            errorMessage = if (manual) message else null
                        )
                    }
                    if (manual) {
                        controls.update {
                            it.copy(
                                snackbarMessage = message,
                                snackbarActionLabel = null,
                                snackbarEventId = it.snackbarEventId + 1L,
                                pendingUndoAction = null
                            )
                        }
                    }
                }
            )
        }
    }

    fun dismissAppUpdateDialog() {
        val key = _appUpdateState.value.availableUpdate?.updateKey.orEmpty()
        if (key.isNotBlank()) {
            credentialsStore.setDismissedUpdateDialogKey(key)
        }
        _appUpdateState.update { it.copy(showPromptDialog = false) }
    }

    fun dismissAppUpdateBanner() {
        val key = _appUpdateState.value.availableUpdate?.updateKey.orEmpty()
        if (key.isNotBlank()) {
            credentialsStore.setDismissedUpdateBannerKey(key)
        }
        _appUpdateState.update { it.copy(isBannerDismissed = true) }
    }

    fun onAppUpdateBrowserLaunchFailed(message: String) {
        showSnackbar(message)
    }

    private fun showSnackbar(message: String) {
        controls.update {
            it.copy(
                snackbarMessage = message,
                snackbarActionLabel = null,
                snackbarEventId = it.snackbarEventId + 1L,
                pendingUndoAction = null
            )
        }
    }

    fun syncCloudNow() {
        viewModelScope.launch {
            repository.restartCloudSyncIfNeeded(viewModelScope)
            val result = try {
                withTimeout(25_000L) {
                    repository.pushAllLocalToCloud()
                }
            } catch (e: TimeoutCancellationException) {
                Result.failure(Exception("Cloud sync timed out. Showing your saved data.", e))
            } catch (e: CancellationException) {
                throw e
            }
            result.fold(
                onSuccess = {
                    controls.update {
                        it.copy(
                            snackbarMessage = "Synced to your Google account",
                            snackbarActionLabel = null,
                            snackbarEventId = it.snackbarEventId + 1L,
                            pendingUndoAction = null
                        )
                    }
                },
                onFailure = { error ->
                    controls.update {
                        it.copy(
                            snackbarMessage = error.localizedMessage ?: "Cloud sync failed. Check your connection.",
                            snackbarActionLabel = null,
                            snackbarEventId = it.snackbarEventId + 1L,
                            pendingUndoAction = null
                        )
                    }
                }
            )
        }
    }

    // --- Google Calendar & Google Tasks Sync (for Gemini Workspace Connectors) ---

    fun syncToGoogleWorkspaceWithToken(accessToken: String) {
        workspaceAutoSyncJob?.cancel()
        viewModelScope.launch {
            controls.update { it.copy(workspaceSyncOverride = WorkspaceSyncStatus.Syncing) }
            try {
                val result = withTimeout(30_000L) {
                    workspaceSyncManager.syncAll(accessToken)
                }
                result.fold(
                    onSuccess = { summary ->
                        controls.update {
                            it.copy(
                                workspaceSyncOverride = null,
                                snackbarMessage = "Synced ${summary.eventsCount} events & ${summary.tasksCount} tasks to Google Calendar & Tasks"
                            )
                        }
                    },
                    onFailure = { error ->
                        val status = if (error is WorkspaceAuthExpiredException) {
                            WorkspaceSyncStatus.NeedsReconnect
                        } else {
                            WorkspaceSyncStatus.Error(error.localizedMessage ?: "Google Calendar & Tasks sync failed.")
                        }
                        controls.update {
                            it.copy(
                                workspaceSyncOverride = status,
                                snackbarMessage = error.localizedMessage ?: "Google Calendar & Tasks sync failed."
                            )
                        }
                    }
                )
            } catch (e: TimeoutCancellationException) {
                val msg = "Google Calendar & Tasks sync timed out. Check your connection."
                controls.update {
                    it.copy(
                        workspaceSyncOverride = WorkspaceSyncStatus.Error(msg),
                        snackbarMessage = msg
                    )
                }
            } catch (e: CancellationException) {
                if (controls.value.workspaceSyncOverride == WorkspaceSyncStatus.Syncing) {
                    controls.update { it.copy(workspaceSyncOverride = null) }
                }
                throw e
            }
        }
    }

    fun onWorkspaceAuthorizationError(message: String) {
        controls.update {
            it.copy(
                workspaceSyncOverride = WorkspaceSyncStatus.Error(message),
                snackbarMessage = message
            )
        }
    }

    fun disconnectGoogleWorkspaceSync() {
        workspaceAutoSyncJob?.cancel()
        credentialsStore.clearWorkspaceSync()
        controls.update {
            it.copy(
                workspaceSyncOverride = null,
                snackbarMessage = "Disconnected Google Calendar & Tasks sync"
            )
        }
    }

    private fun scheduleWorkspaceAutoSync(delayMillis: Long = 1_500L) {
        if (!credentialsStore.metadata.value.workspaceSyncEnabled) return
        workspaceAutoSyncJob?.cancel()
        workspaceAutoSyncJob = viewModelScope.launch {
            try {
                delay(delayMillis)
                if (!credentialsStore.metadata.value.workspaceSyncEnabled) return@launch
                controls.update { it.copy(workspaceSyncOverride = WorkspaceSyncStatus.Syncing) }
                val silentToken = withTimeout(12_000L) {
                    GoogleWorkspaceAuthHelper.getAccessTokenSilently(appContext)
                }
                if (silentToken.isNullOrBlank()) {
                    controls.update { it.copy(workspaceSyncOverride = WorkspaceSyncStatus.NeedsReconnect) }
                    return@launch
                }
                val result = withTimeout(30_000L) {
                    workspaceSyncManager.syncAll(silentToken)
                }
                result.fold(
                    onSuccess = {
                        controls.update { it.copy(workspaceSyncOverride = null) }
                    },
                    onFailure = { error ->
                        val nextStatus = if (error is WorkspaceAuthExpiredException) {
                            WorkspaceSyncStatus.NeedsReconnect
                        } else {
                            WorkspaceSyncStatus.Error(
                                error.localizedMessage ?: "Background Google Calendar & Tasks sync failed"
                            )
                        }
                        controls.update { it.copy(workspaceSyncOverride = nextStatus) }
                    }
                )
            } catch (e: TimeoutCancellationException) {
                controls.update {
                    it.copy(workspaceSyncOverride = WorkspaceSyncStatus.Error("Google Calendar & Tasks sync timed out"))
                }
            } catch (e: CancellationException) {
                if (controls.value.workspaceSyncOverride == WorkspaceSyncStatus.Syncing) {
                    controls.update { it.copy(workspaceSyncOverride = null) }
                }
                throw e
            }
        }
    }

    suspend fun prepareForSignOut() {
        accountIsolated.value = false
        lastPublishedPresenceOnline = false
        presenceWriteJob?.cancel()
        workspaceAutoSyncJob?.cancel()
        focusTickerJob?.cancel()
        geminiStreamJob?.cancel()
        ScreenAssistService.stop(appContext)
        ScreenAssistStateHolder.clearForSignOut()
        _focusState.value = FocusTimerUiState()
        _assistantConnectorState.value = AssistantConnectorUiState()
        repository.prepareForSignOutCleanup()
    }

    override fun onCleared() {
        presenceWriteJob?.cancel()
        workspaceAutoSyncJob?.cancel()
        focusTickerJob?.cancel()
        geminiStreamJob?.cancel()
        _assistantConnectorState.value = AssistantConnectorUiState()
        repository.dispose()
        super.onCleared()
    }

    fun loadAssistantConnectorStatus(force: Boolean = false) {
        val current = _assistantConnectorState.value
        if (!force && (current.isLoading || current.hasLoaded)) return
        _assistantConnectorState.update { it.copy(isLoading = true, errorMessage = null) }
        viewModelScope.launch {
            try {
                val res = com.example.data.remote.AssistantConnectorApi.fetchStatus()
                _assistantConnectorState.update { prev ->
                    prev.copy(
                        isLoading = false,
                        hasLoaded = true,
                        hasKey = res.hasKey,
                        keyPrefix = res.keyPrefix,
                        createdAtMillis = res.createdAtMillis,
                        lastUsedAtMillis = res.lastUsedAtMillis,
                        endpointUrl = res.endpointUrl,
                        errorMessage = null
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _assistantConnectorState.update { prev ->
                    prev.copy(
                        isLoading = false,
                        hasLoaded = true,
                        errorMessage = e.message ?: "Could not load assistant connector status."
                    )
                }
            }
        }
    }

    fun createOrRotateAssistantConnectorKey() {
        if (_assistantConnectorState.value.isBusy) return
        _assistantConnectorState.update { it.copy(isBusy = true, errorMessage = null) }
        viewModelScope.launch {
            try {
                val res = com.example.data.remote.AssistantConnectorApi.createOrRotateKey()
                _assistantConnectorState.update { prev ->
                    prev.copy(
                        isBusy = false,
                        hasLoaded = true,
                        hasKey = res.hasKey,
                        keyPrefix = res.keyPrefix,
                        createdAtMillis = res.createdAtMillis,
                        lastUsedAtMillis = 0L,
                        endpointUrl = res.endpointUrl,
                        justCreatedKey = res.apiKey,
                        errorMessage = null
                    )
                }
                showSnackbar("Read-only assistant key created — copy it now")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val msg = e.message ?: "Could not create assistant connector key."
                _assistantConnectorState.update { it.copy(isBusy = false, errorMessage = msg) }
                showSnackbar(msg)
            }
        }
    }

    fun revokeAssistantConnectorKey() {
        if (_assistantConnectorState.value.isBusy) return
        _assistantConnectorState.update { it.copy(isBusy = true, errorMessage = null) }
        viewModelScope.launch {
            try {
                val res = com.example.data.remote.AssistantConnectorApi.revokeKey()
                _assistantConnectorState.update { prev ->
                    prev.copy(
                        isBusy = false,
                        hasLoaded = true,
                        hasKey = false,
                        keyPrefix = "",
                        createdAtMillis = 0L,
                        lastUsedAtMillis = 0L,
                        endpointUrl = res.endpointUrl,
                        justCreatedKey = "",
                        errorMessage = null
                    )
                }
                showSnackbar("Assistant connector key revoked")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val msg = e.message ?: "Could not revoke assistant connector key."
                _assistantConnectorState.update { it.copy(isBusy = false, errorMessage = msg) }
                showSnackbar(msg)
            }
        }
    }

    fun hideAssistantConnectorKey() {
        _assistantConnectorState.update { it.copy(justCreatedKey = "") }
    }

    fun showCopiedFeedback(message: String) {
        showSnackbar(message)
    }

    fun selectTab(tab: AppTab) {
        controls.update { it.copy(selectedTab = tab) }
    }

    fun selectClassDay(isoDay: Int) {
        controls.update { it.copy(selectedClassDayIso = isoDay.coerceIn(1, 7)) }
    }

    fun openConnectScreen() {
        controls.update { it.copy(showConnectOverlay = true, connectError = null) }
    }

    fun dismissConnectScreen() {
        controls.update { it.copy(showConnectOverlay = false, connectError = null) }
    }

    fun skipOnboardingToClasses() {
        repository.skipOnboardingForNow()
        controls.update {
            it.copy(
                showConnectOverlay = false,
                connectError = null,
                selectedTab = AppTab.CLASSES
            )
        }
    }

    fun connectWithToken(rawDomain: String, rawToken: String, sessionOnly: Boolean = false) {
        if (controls.value.isSyncing) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true, connectError = null) }
            try {
                val result = withTimeout(45_000L) {
                    repository.connectWithAccessToken(rawDomain, rawToken, sessionOnly = sessionOnly)
                }
                result.fold(
                    onSuccess = { summary ->
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                showConnectOverlay = false,
                                connectError = null,
                                selectedTab = AppTab.TODAY,
                                snackbarMessage = "Synced ${summary.itemCount} items across ${summary.courseCount} courses"
                            )
                        }
                        scheduleWorkspaceAutoSync()
                    },
                    onFailure = { error ->
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                connectError = error.message ?: "Could not connect to Canvas."
                            )
                        }
                    }
                )
            } catch (e: TimeoutCancellationException) {
                controls.update {
                    it.copy(
                        isSyncing = false,
                        connectError = "Canvas connection timed out. Check your internet and try again."
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } finally {
                controls.update { it.copy(isSyncing = false) }
            }
        }
    }

    fun syncCanvas(silentOnSuccess: Boolean = false) {
        if (controls.value.isSyncing || !repository.accountMetadata.value.isConnected) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true) }
            try {
                val result = withTimeout(45_000L) {
                    repository.syncNow()
                }
                result.fold(
                    onSuccess = { summary ->
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                snackbarMessage = if (silentOnSuccess) {
                                    it.snackbarMessage
                                } else {
                                    "Canvas up to date (${summary.itemCount} items)"
                                }
                            )
                        }
                        scheduleWorkspaceAutoSync()
                        DueTodayWidgetUpdater.refreshAllAsync(appContext)
                    },
                    onFailure = { error ->
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                snackbarMessage = error.message ?: "Sync failed. Showing cached data."
                            )
                        }
                    }
                )
            } catch (e: TimeoutCancellationException) {
                controls.update {
                    it.copy(
                        isSyncing = false,
                        snackbarMessage = "Sync timed out. Showing your saved data."
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } finally {
                controls.update { it.copy(isSyncing = false) }
            }
        }
    }

    fun toggleItemCompleted(item: AcademicItemEntity) {
        if (!inFlightItemToggleIds.add(item.id)) return
        viewModelScope.launch {
            try {
                val prevAction = PendingUndoAction.RestoreAcademicItem(
                    itemId = item.id,
                    localCompleted = item.localCompleted,
                    canvasSubmitted = item.canvasSubmitted,
                    canvasGraded = item.canvasGraded
                )
                val markAsDue = item.isDone
                if (markAsDue) {
                    repository.setItemCompletionStatus(
                        itemId = item.id,
                        localCompleted = false,
                        canvasSubmitted = false,
                        canvasGraded = false
                    )
                } else {
                    repository.setItemCompletionStatus(
                        itemId = item.id,
                        localCompleted = true,
                        canvasSubmitted = item.canvasSubmitted,
                        canvasGraded = item.canvasGraded
                    )
                }
                controls.update {
                    it.copy(
                        snackbarMessage = if (markAsDue) "Marked as due" else "Marked as done",
                        snackbarActionLabel = "Undo",
                        snackbarEventId = it.snackbarEventId + 1L,
                        pendingUndoAction = prevAction
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                inFlightItemToggleIds.remove(item.id)
            }
        }
    }

    private var submissionDetailRefreshJob: Job? = null

    fun openItemDetail(item: AcademicItemEntity) {
        controls.update { it.copy(selectedItemIdForDetail = item.id) }
        refreshItemSubmissionInternal(item)
        prefetchAssignmentRichContent(item)
    }

    fun refreshSelectedItemSubmission() {
        val current = uiState.value.selectedDetailItem ?: return
        refreshItemSubmissionInternal(current)
        prefetchAssignmentRichContent(current)
    }

    private fun prefetchAssignmentRichContent(item: AcademicItemEntity) {
        assignmentRichContentJob?.cancel()
        coursePagesJob?.cancel()
        coursePageDetailJob?.cancel()
        courseFilesJob?.cancel()
        val initialParsed = com.example.data.remote.CanvasAssignmentContentParser.parse(
            descriptionHtml = null,
            descriptionPlain = item.descriptionPlain,
            schoolHost = repository.accountMetadata.value.schoolHost,
            defaultCourseId = item.courseId
        )
        _assignmentExtrasState.value = AssignmentDetailExtrasUiState(
            itemId = item.id,
            isLoadingContent = repository.accountMetadata.value.mode == com.example.data.security.ConnectionMode.CANVAS_API,
            richContent = com.example.data.repository.AssignmentRichContent(
                itemId = item.id,
                descriptionPlain = initialParsed.plainText,
                links = initialParsed.links,
                files = initialParsed.fileRefs
            ),
            coursePanel = com.example.ui.components.CourseResourcePanelUiState(courseId = item.courseId)
        )
        assignmentRichContentJob = viewModelScope.launch {
            try {
                val content = repository.fetchAssignmentRichContent(item)
                _assignmentExtrasState.update { current ->
                    if (current.itemId != item.id) current
                    else current.copy(isLoadingContent = false, richContent = content)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                _assignmentExtrasState.update { current ->
                    if (current.itemId != item.id) current else current.copy(isLoadingContent = false)
                }
            }
        }
    }

    fun downloadCanvasFile(
        fileItem: com.example.data.remote.CanvasFileItem,
        onReadyToOpen: (com.example.data.repository.DownloadedCanvasFile) -> Unit
    ) {
        val fid = fileItem.fileId
        if (_assignmentExtrasState.value.fileTransfers[fid]?.isDownloading == true) return
        viewModelScope.launch {
            _assignmentExtrasState.update { current ->
                current.copy(
                    fileTransfers = current.fileTransfers + (
                        fid to com.example.ui.components.CanvasFileTransferState(
                            isDownloading = true,
                            progressPercent = 0
                        )
                        )
                )
            }
            val result = repository.downloadCanvasFile(fileItem) { pct ->
                _assignmentExtrasState.update { current ->
                    val prev = current.fileTransfers[fid] ?: com.example.ui.components.CanvasFileTransferState()
                    current.copy(
                        fileTransfers = current.fileTransfers + (
                            fid to prev.copy(isDownloading = true, progressPercent = pct)
                            )
                    )
                }
            }
            result.fold(
                onSuccess = { downloaded ->
                    _assignmentExtrasState.update { current ->
                        current.copy(
                            fileTransfers = current.fileTransfers - fid
                        )
                    }
                    onReadyToOpen(downloaded)
                },
                onFailure = { err ->
                    _assignmentExtrasState.update { current ->
                        current.copy(
                            fileTransfers = current.fileTransfers + (
                                fid to com.example.ui.components.CanvasFileTransferState(
                                    isDownloading = false,
                                    error = err.localizedMessage ?: "Could not download file from Canvas. Open in Canvas instead."
                                )
                                )
                        )
                    }
                }
            )
        }
    }

    fun previewCanvasFile(
        fileItem: com.example.data.remote.CanvasFileItem,
        previewKind: com.example.data.remote.CanvasPreviewKind
    ) {
        val fid = fileItem.fileId
        if (_assignmentExtrasState.value.fileTransfers[fid]?.isPreviewLoading == true) return
        viewModelScope.launch {
            _assignmentExtrasState.update { current ->
                val prev = current.fileTransfers[fid] ?: com.example.ui.components.CanvasFileTransferState()
                current.copy(
                    fileTransfers = current.fileTransfers + (fid to prev.copy(isPreviewLoading = true, error = ""))
                )
            }
            val result = repository.downloadCanvasFile(fileItem)
            result.fold(
                onSuccess = { downloaded ->
                    _assignmentExtrasState.update { current ->
                        current.copy(
                            fileTransfers = current.fileTransfers - fid,
                            activePreview = CanvasFilePreviewState(
                                downloadedFile = downloaded,
                                previewKind = previewKind
                            )
                        )
                    }
                },
                onFailure = { err ->
                    _assignmentExtrasState.update { current ->
                        current.copy(
                            fileTransfers = current.fileTransfers + (
                                fid to com.example.ui.components.CanvasFileTransferState(
                                    isPreviewLoading = false,
                                    error = err.localizedMessage ?: "Could not preview this file. Open in Canvas instead."
                                )
                                )
                        )
                    }
                }
            )
        }
    }

    fun closeCanvasFilePreview() {
        _assignmentExtrasState.update { it.copy(activePreview = null) }
    }

    fun openCourseResourcePanel(courseId: String, mode: com.example.ui.components.CourseResourceMode) {
        val cleanCid = courseId.trim()
        _assignmentExtrasState.update { current ->
            val sameCourse = current.coursePanel.courseId == cleanCid
            val basePanel = if (sameCourse) current.coursePanel else com.example.ui.components.CourseResourcePanelUiState(courseId = cleanCid)
            current.copy(
                coursePanel = basePanel.copy(
                    isOpen = true,
                    mode = mode,
                    courseId = cleanCid
                )
            )
        }
        loadCourseResourcesIfNeeded(cleanCid, mode)
    }

    fun closeCourseResourcePanel() {
        _assignmentExtrasState.update { current ->
            current.copy(coursePanel = current.coursePanel.copy(isOpen = false))
        }
    }

    fun switchCourseResourceMode(mode: com.example.ui.components.CourseResourceMode) {
        val cid = _assignmentExtrasState.value.coursePanel.courseId
        _assignmentExtrasState.update { current ->
            current.copy(coursePanel = current.coursePanel.copy(mode = mode))
        }
        if (cid.isNotBlank()) {
            loadCourseResourcesIfNeeded(cid, mode)
        }
    }

    fun updateCoursePagesQuery(query: String) {
        _assignmentExtrasState.update { current ->
            current.copy(coursePanel = current.coursePanel.copy(pagesQuery = query))
        }
    }

    fun updateCourseFilesQuery(query: String) {
        _assignmentExtrasState.update { current ->
            current.copy(coursePanel = current.coursePanel.copy(filesQuery = query))
        }
    }

    fun openCoursePage(page: com.example.data.repository.CoursePageSummary) {
        val cid = _assignmentExtrasState.value.coursePanel.courseId
        if (cid.isBlank() || page.slug.isBlank()) return
        coursePageDetailJob?.cancel()
        _assignmentExtrasState.update { current ->
            current.copy(
                coursePanel = current.coursePanel.copy(
                    activePageSlug = page.slug,
                    activePageTitle = page.title,
                    activePageLoading = true,
                    activePageError = "",
                    activePageDetail = null
                )
            )
        }
        coursePageDetailJob = viewModelScope.launch {
            val detail = repository.fetchCoursePageDetail(cid, page.slug)
            _assignmentExtrasState.update { current ->
                if (current.coursePanel.activePageSlug != page.slug) current
                else current.copy(
                    coursePanel = current.coursePanel.copy(
                        activePageLoading = false,
                        activePageError = detail.error,
                        activePageDetail = if (detail.error.isBlank()) detail else null
                    )
                )
            }
        }
    }

    fun backToCoursePagesList() {
        coursePageDetailJob?.cancel()
        _assignmentExtrasState.update { current ->
            current.copy(
                coursePanel = current.coursePanel.copy(
                    activePageSlug = null,
                    activePageTitle = "",
                    activePageLoading = false,
                    activePageError = "",
                    activePageDetail = null
                )
            )
        }
    }

    private fun loadCourseResourcesIfNeeded(courseId: String, mode: com.example.ui.components.CourseResourceMode) {
        val panel = _assignmentExtrasState.value.coursePanel
        when (mode) {
            com.example.ui.components.CourseResourceMode.PAGES -> {
                if (panel.pagesLoaded || panel.pagesLoading) return
                coursePagesJob?.cancel()
                _assignmentExtrasState.update { cur ->
                    cur.copy(coursePanel = cur.coursePanel.copy(pagesLoading = true, pagesError = "", pagesDisabled = false))
                }
                coursePagesJob = viewModelScope.launch {
                    val res = repository.fetchCoursePages(courseId)
                    _assignmentExtrasState.update { cur ->
                        if (cur.coursePanel.courseId != courseId) cur
                        else cur.copy(
                            coursePanel = cur.coursePanel.copy(
                                pagesLoading = false,
                                pagesLoaded = true,
                                pagesDisabled = res.disabled,
                                pagesError = res.error,
                                pages = res.pages
                            )
                        )
                    }
                }
            }

            com.example.ui.components.CourseResourceMode.FILES -> {
                if (panel.filesLoaded || panel.filesLoading) return
                courseFilesJob?.cancel()
                _assignmentExtrasState.update { cur ->
                    cur.copy(coursePanel = cur.coursePanel.copy(filesLoading = true, filesError = "", filesDisabled = false))
                }
                courseFilesJob = viewModelScope.launch {
                    val res = repository.fetchCourseFiles(courseId)
                    _assignmentExtrasState.update { cur ->
                        if (cur.coursePanel.courseId != courseId) cur
                        else cur.copy(
                            coursePanel = cur.coursePanel.copy(
                                filesLoading = false,
                                filesLoaded = true,
                                filesDisabled = res.disabled,
                                filesError = res.error,
                                files = res.files
                            )
                        )
                    }
                }
            }
        }
    }

    private fun refreshItemSubmissionInternal(item: AcademicItemEntity) {
        if (repository.accountMetadata.value.mode != com.example.data.security.ConnectionMode.CANVAS_API) return
        val isCanvasAssignment = item.id.startsWith("asgn_", ignoreCase = true) ||
            item.id.startsWith("assign_", ignoreCase = true)
        if (!isCanvasAssignment || item.courseId.toLongOrNull() == null) return

        submissionDetailRefreshJob?.cancel()
        submissionDetailRefreshJob = viewModelScope.launch {
            controls.update { it.copy(isLoadingSubmissionDetail = true) }
            try {
                repository.refreshAssignmentSubmissionDetails(item)
            } finally {
                controls.update {
                    if (it.selectedItemIdForDetail == item.id || it.selectedItemIdForDetail == null) {
                        it.copy(isLoadingSubmissionDetail = false)
                    } else {
                        it
                    }
                }
            }
        }
    }

    fun closeItemDetail() {
        submissionDetailRefreshJob?.cancel()
        assignmentRichContentJob?.cancel()
        coursePagesJob?.cancel()
        coursePageDetailJob?.cancel()
        courseFilesJob?.cancel()
        _assignmentExtrasState.value = AssignmentDetailExtrasUiState()
        controls.update { it.copy(selectedItemIdForDetail = null, isLoadingSubmissionDetail = false) }
    }

    fun openAnnouncementDetail(announcement: AnnouncementEntity) {
        controls.update { it.copy(selectedAnnouncementIdForDetail = announcement.id) }
        if (!announcement.isRead) {
            viewModelScope.launch {
                repository.setAnnouncementRead(announcement.id, true)
            }
        }
    }

    fun closeAnnouncementDetail() {
        controls.update { it.copy(selectedAnnouncementIdForDetail = null) }
    }

    fun toggleAnnouncementRead(announcement: AnnouncementEntity) {
        val nextRead = !announcement.isRead
        viewModelScope.launch {
            repository.setAnnouncementRead(announcement.id, nextRead)
        }
    }

    fun markAllAnnouncementsRead() {
        viewModelScope.launch {
            repository.markAllAnnouncementsRead()
        }
    }

    fun openAllAnnouncementsSheet() {
        controls.update { it.copy(showAllAnnouncementsSheet = true) }
    }

    fun closeAllAnnouncementsSheet() {
        controls.update { it.copy(showAllAnnouncementsSheet = false) }
    }

    fun updateSearchQuery(query: String) {
        controls.update { it.copy(searchQuery = query) }
    }

    fun selectCourseFilter(courseId: String?) {
        controls.update { it.copy(selectedCourseId = courseId) }
    }

    fun openCourseInDueDates(courseId: String) {
        controls.update {
            it.copy(
                selectedCourseId = courseId,
                statusFilter = ScheduleStatusFilter.ALL,
                selectedTab = AppTab.DUE_DATES
            )
        }
    }

    fun selectStatusFilter(filter: ScheduleStatusFilter) {
        controls.update { it.copy(statusFilter = filter) }
    }

    fun selectDueAttentionFilter(filter: DueAttentionFilter) {
        controls.update { it.copy(dueAttentionFilter = filter) }
    }

    fun openCourseVisibilitySheet(initialTab: CourseVisibilityTab = CourseVisibilityTab.DUE_DATES) {
        controls.update {
            it.copy(
                showCourseVisibilitySheet = true,
                courseVisibilityTab = initialTab
            )
        }
    }

    fun selectCourseVisibilityTab(tab: CourseVisibilityTab) {
        controls.update { it.copy(courseVisibilityTab = tab) }
    }

    fun closeCourseVisibilitySheet() {
        controls.update { it.copy(showCourseVisibilitySheet = false) }
    }

    fun toggleCourseVisibleInDueAll(courseId: String) {
        val currentlyHidden = repository.accountMetadata.value.hiddenDueCourseIds.contains(courseId)
        viewModelScope.launch {
            repository.setCourseHiddenInDueAll(courseId, hidden = !currentlyHidden)
        }
    }

    fun setCourseVisibleInDueAll(courseId: String, visible: Boolean) {
        viewModelScope.launch {
            repository.setCourseHiddenInDueAll(courseId, hidden = !visible)
        }
    }

    fun showAllCoursesInDueAll() {
        viewModelScope.launch {
            repository.showAllCoursesInDueAll()
        }
    }

    fun toggleCourseCountedInGrades(courseId: String) {
        val currentlyExcluded = repository.accountMetadata.value.excludedGradeCourseIds.contains(courseId)
        viewModelScope.launch {
            repository.setCourseGradeExcluded(courseId, excluded = !currentlyExcluded)
        }
    }

    fun setExcludedGradeCourseIds(courseIds: Set<String>) {
        viewModelScope.launch {
            repository.setExcludedGradeCourseIds(courseIds)
        }
    }

    fun includeAllCoursesInGrades() {
        viewModelScope.launch {
            repository.includeAllCoursesInGrades()
        }
    }

    fun setShowCompletedInToday(show: Boolean) {
        viewModelScope.launch {
            repository.setShowCompletedInToday(show)
        }
    }

    fun disconnectCanvas() {
        viewModelScope.launch {
            repository.disconnectCanvas()
            controls.update {
                it.copy(
                    selectedCourseId = null,
                    selectedItemIdForDetail = null,
                    snackbarMessage = "Disconnected Canvas account"
                )
            }
            scheduleWorkspaceAutoSync()
        }
    }

    // --- Class Schedule & Reminders ---

    fun openAddClassSheet() {
        controls.update {
            it.copy(
                showAddEditClassSheet = true,
                editingClassSession = null
            )
        }
    }

    fun openEditClassSheet(session: ClassSessionEntity) {
        controls.update {
            it.copy(
                showAddEditClassSheet = true,
                editingClassSession = session
            )
        }
    }

    fun closeAddEditClassSheet() {
        controls.update {
            it.copy(
                showAddEditClassSheet = false,
                editingClassSession = null
            )
        }
    }

    fun saveClassSession(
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
    ) {
        if (isSavingClassSession) return
        val cleanName = className.trim()
        if (cleanName.isEmpty() || daysOfWeek.isEmpty() || endMinuteOfDay <= startMinuteOfDay) return
        isSavingClassSession = true
        viewModelScope.launch {
            try {
                repository.saveClassSessions(
                    editingSessionId = editingSessionId,
                    className = cleanName,
                    courseCode = courseCode,
                    location = location,
                    instructor = instructor,
                    daysOfWeek = daysOfWeek,
                    startMinuteOfDay = startMinuteOfDay.coerceIn(0, 1438),
                    endMinuteOfDay = endMinuteOfDay.coerceIn(1, 1439),
                    colorIndex = colorIndex,
                    reminderEnabled = reminderEnabled,
                    reminderMinutesBefore = reminderMinutesBefore.coerceIn(0, 180)
                )
                val firstDay = daysOfWeek.minOrNull() ?: controls.value.selectedClassDayIso
                controls.update {
                    it.copy(
                        showAddEditClassSheet = false,
                        editingClassSession = null,
                        selectedClassDayIso = firstDay,
                        snackbarMessage = if (editingSessionId == null) {
                            "Added $cleanName to your schedule"
                        } else {
                            "Updated $cleanName"
                        }
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                isSavingClassSession = false
            }
        }
    }

    fun deleteClassSession(session: ClassSessionEntity) {
        if (isDeletingClassSession) return
        isDeletingClassSession = true
        viewModelScope.launch {
            try {
                repository.deleteClassSession(session.id)
                controls.update {
                    it.copy(
                        showAddEditClassSheet = false,
                        editingClassSession = null,
                        snackbarMessage = "Removed ${session.className}"
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                isDeletingClassSession = false
            }
        }
    }

    fun setClassRemindersEnabled(enabled: Boolean) {
        viewModelScope.launch {
            repository.setClassRemindersEnabled(enabled)
            controls.update {
                it.copy(
                    snackbarMessage = if (enabled) {
                        "Class schedule reminders enabled"
                    } else {
                        "Class schedule reminders paused"
                    }
                )
            }
        }
    }

    fun setMorningSummary(enabled: Boolean, hour: Int, minute: Int) {
        viewModelScope.launch {
            repository.setMorningSummary(enabled, hour, minute)
        }
    }

    fun sendTestClassReminder() {
        viewModelScope.launch {
            val sent = repository.sendTestTodayClassesReminder()
            controls.update {
                it.copy(
                    snackbarMessage = if (sent) {
                        "Sent a reminder preview of today's classes"
                    } else {
                        "Enable notifications permission to preview reminders"
                    }
                )
            }
        }
    }

    // --- Alma / HKAA Screenshot Schedule Import ---

    fun importScheduleFromScreenshots(uris: List<Uri>) {
        if (uris.isEmpty()) return
        if (_screenshotImportState.value is ScreenshotImportUiState.Scanning) return
        lastImportUris = uris
        // Close Add/Edit sheet if user launched screenshot import from there
        controls.update { it.copy(showAddEditClassSheet = false, editingClassSession = null) }

        viewModelScope.launch {
            var bitmaps: List<Bitmap> = emptyList()
            _screenshotImportState.value = ScreenshotImportUiState.Scanning(
                imageCount = uris.size,
                previewBitmaps = emptyList()
            )
            try {
                bitmaps = scheduleExtractor.decodeScreenshots(uris)
                if (bitmaps.isEmpty()) {
                    _screenshotImportState.value = ScreenshotImportUiState.Error(
                        message = "Couldn't read the selected image(s). Please choose a PNG or JPG screenshot of your schedule.",
                        canRetry = false,
                        previewBitmaps = emptyList()
                    )
                    return@launch
                }

                _screenshotImportState.value = ScreenshotImportUiState.Scanning(
                    imageCount = bitmaps.size,
                    previewBitmaps = bitmaps
                )

                val result = scheduleExtractor.extractSchedule(bitmaps)
                if (result.classes.isEmpty()) {
                    val hint = result.notes.ifBlank {
                        "No class periods or times were detected in this screenshot. Make sure the timetable days, class titles, and times are clearly visible."
                    }
                    _screenshotImportState.value = ScreenshotImportUiState.Error(
                        message = hint,
                        canRetry = true,
                        previewBitmaps = bitmaps
                    )
                    return@launch
                }

                _screenshotImportState.value = ScreenshotImportUiState.Review(
                    sourceHint = result.sourceHint,
                    notes = result.notes,
                    drafts = result.classes,
                    replaceExisting = false,
                    reminderEnabled = true,
                    reminderMinutesBefore = 15,
                    previewBitmaps = bitmaps
                )
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Screenshot schedule extraction timed out", e)
                _screenshotImportState.value = ScreenshotImportUiState.Error(
                    message = "Schedule scan timed out. Try cropping closer to the timetable or tap Try Again.",
                    canRetry = true,
                    previewBitmaps = bitmaps
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Screenshot schedule extraction failed", e)
                _screenshotImportState.value = ScreenshotImportUiState.Error(
                    message = e.localizedMessage ?: "Could not scan the schedule screenshot. Please try again.",
                    canRetry = true,
                    previewBitmaps = bitmaps
                )
            }
        }
    }

    fun retryScreenshotImport() {
        if (lastImportUris.isNotEmpty()) {
            importScheduleFromScreenshots(lastImportUris)
        }
    }

    fun toggleDraftSelected(draftId: String) {
        _screenshotImportState.update { current ->
            if (current is ScreenshotImportUiState.Review) {
                current.copy(
                    drafts = current.drafts.map { draft ->
                        if (draft.id == draftId) draft.copy(selected = !draft.selected) else draft
                    }
                )
            } else {
                current
            }
        }
    }

    fun updateImportDraft(updated: ExtractedClassDraft) {
        _screenshotImportState.update { current ->
            if (current is ScreenshotImportUiState.Review) {
                current.copy(
                    drafts = current.drafts.map { draft ->
                        if (draft.id == updated.id) updated else draft
                    }
                )
            } else {
                current
            }
        }
    }

    fun removeImportDraft(draftId: String) {
        _screenshotImportState.update { current ->
            if (current is ScreenshotImportUiState.Review) {
                current.copy(drafts = current.drafts.filterNot { it.id == draftId })
            } else {
                current
            }
        }
    }

    fun setImportReplaceExisting(replace: Boolean) {
        _screenshotImportState.update { current ->
            if (current is ScreenshotImportUiState.Review) {
                current.copy(replaceExisting = replace)
            } else {
                current
            }
        }
    }

    fun setImportReminderSettings(enabled: Boolean, minutesBefore: Int) {
        _screenshotImportState.update { current ->
            if (current is ScreenshotImportUiState.Review) {
                current.copy(
                    reminderEnabled = enabled,
                    reminderMinutesBefore = minutesBefore
                )
            } else {
                current
            }
        }
    }

    fun confirmImportDrafts() {
        val review = _screenshotImportState.value as? ScreenshotImportUiState.Review ?: return
        val selectedDrafts = review.drafts.filter { it.selected && it.className.isNotBlank() && it.daysOfWeek.isNotEmpty() }
        if (selectedDrafts.isEmpty()) return

        viewModelScope.launch {
            val entities = selectedDrafts.flatMap { draft ->
                draft.daysOfWeek.sorted().map { day ->
                    ClassSessionEntity(
                        className = draft.className.trim(),
                        courseCode = draft.courseCode.trim(),
                        location = draft.location.trim(),
                        instructor = draft.instructor.trim(),
                        dayOfWeek = day,
                        startMinuteOfDay = draft.startMinuteOfDay,
                        endMinuteOfDay = draft.endMinuteOfDay,
                        colorIndex = draft.colorIndex,
                        reminderEnabled = review.reminderEnabled,
                        reminderMinutesBefore = review.reminderMinutesBefore
                    )
                }
            }

            val insertedCount = repository.importClassSessions(
                sessions = entities,
                replaceExisting = review.replaceExisting
            )
            repository.skipOnboardingForNow()

            val firstImportedDay = selectedDrafts
                .flatMap { it.daysOfWeek }
                .minOrNull()
                ?: controls.value.selectedClassDayIso

            _screenshotImportState.value = ScreenshotImportUiState.Idle
            controls.update {
                it.copy(
                    showConnectOverlay = false,
                    selectedTab = AppTab.CLASSES,
                    selectedClassDayIso = firstImportedDay,
                    snackbarMessage = "Imported ${selectedDrafts.size} classes ($insertedCount weekly sessions)"
                )
            }
            scheduleWorkspaceAutoSync()
        }
    }

    fun dismissScreenshotImport() {
        _screenshotImportState.value = ScreenshotImportUiState.Idle
    }

    // --- Assignment Due Reminders ---

    fun setAssignmentReminderSettings(enabled: Boolean, leadHours: Int) {
        viewModelScope.launch {
            repository.setAssignmentReminderSettings(enabled, leadHours)
            controls.update {
                it.copy(
                    snackbarMessage = if (enabled) {
                        "Assignment reminders enabled (${leadHours}h before due)"
                    } else {
                        "Assignment reminders paused"
                    }
                )
            }
        }
    }

    // --- Personal Notes & Custom Reminders ---

    fun selectNotesFilter(filter: NotesFilter) {
        controls.update { it.copy(notesFilter = filter) }
    }

    fun openNoteDetail(note: PersonalNoteEntity) {
        controls.update {
            it.copy(selectedNoteIdForDetail = note.id)
        }
    }

    fun closeNoteDetail() {
        controls.update {
            it.copy(selectedNoteIdForDetail = null)
        }
    }

    fun openAddNoteSheet() {
        controls.update {
            it.copy(
                showAddEditNoteSheet = true,
                editingNote = null
            )
        }
    }

    fun openEditNoteSheet(note: PersonalNoteEntity) {
        controls.update {
            it.copy(
                showAddEditNoteSheet = true,
                editingNote = note
            )
        }
    }

    fun closeAddEditNoteSheet() {
        controls.update {
            it.copy(
                showAddEditNoteSheet = false,
                editingNote = null
            )
        }
    }

    fun savePersonalNote(
        editingNoteId: Long?,
        title: String,
        body: String,
        remindAtMillis: Long?,
        isPinned: Boolean,
        colorIndex: Int,
        reminderRecurrence: String? = null,
        reminderStartMillis: Long? = null,
        reminderEndMillis: Long? = null,
        reminderMinuteOfDay: Int? = null
    ) {
        if (isSavingPersonalNote) return
        if (title.trim().isEmpty()) return
        isSavingPersonalNote = true
        viewModelScope.launch {
            try {
                repository.savePersonalNote(
                    editingId = editingNoteId,
                    title = title,
                    body = body,
                    remindAtMillis = remindAtMillis,
                    isPinned = isPinned,
                    colorIndex = colorIndex,
                    reminderRecurrence = reminderRecurrence,
                    reminderStartMillis = reminderStartMillis,
                    reminderEndMillis = reminderEndMillis,
                    reminderMinuteOfDay = reminderMinuteOfDay
                )
                val isDaily = com.example.reminders.NoteReminderSchedule.isDailyRecurrence(reminderRecurrence)
                val hasReminder = remindAtMillis != null || isDaily
                val msg = when {
                    editingNoteId == null && isDaily -> "Saved note & daily reminder schedule"
                    editingNoteId == null && hasReminder -> "Saved note & scheduled reminder"
                    editingNoteId == null -> "Saved note"
                    isDaily -> "Updated note & daily reminder schedule"
                    hasReminder -> "Updated note & reminder"
                    else -> "Updated note"
                }
                controls.update {
                    it.copy(
                        showAddEditNoteSheet = false,
                        editingNote = null,
                        snackbarMessage = msg
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                isSavingPersonalNote = false
            }
        }
    }

    fun toggleNoteCompleted(note: PersonalNoteEntity) {
        if (!inFlightNoteMutationIds.add(note.id)) return
        viewModelScope.launch {
            try {
                val wasCompleted = note.isCompleted
                repository.setNoteCompleted(note.id, !wasCompleted)
                controls.update {
                    it.copy(
                        snackbarMessage = if (wasCompleted) "Marked as due" else "Marked as done",
                        snackbarActionLabel = "Undo",
                        snackbarEventId = it.snackbarEventId + 1L,
                        pendingUndoAction = PendingUndoAction.RestorePersonalNote(
                            noteId = note.id,
                            completed = wasCompleted
                        )
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                inFlightNoteMutationIds.remove(note.id)
            }
        }
    }

    fun toggleNotePinned(note: PersonalNoteEntity) {
        if (!inFlightNoteMutationIds.add(note.id)) return
        viewModelScope.launch {
            try {
                repository.toggleNotePinned(note)
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                inFlightNoteMutationIds.remove(note.id)
            }
        }
    }

    fun deletePersonalNote(note: PersonalNoteEntity) {
        if (!inFlightNoteMutationIds.add(note.id)) return
        viewModelScope.launch {
            try {
                repository.deletePersonalNote(note.id)
                controls.update {
                    it.copy(
                        selectedNoteIdForDetail = if (it.selectedNoteIdForDetail == note.id) null else it.selectedNoteIdForDetail,
                        showAddEditNoteSheet = false,
                        editingNote = null,
                        snackbarMessage = "Deleted note",
                        snackbarActionLabel = "Undo",
                        snackbarEventId = it.snackbarEventId + 1L,
                        pendingUndoAction = PendingUndoAction.RestoreDeletedNote(note)
                    )
                }
                scheduleWorkspaceAutoSync()
                DueTodayWidgetUpdater.refreshAllAsync(appContext)
            } finally {
                inFlightNoteMutationIds.remove(note.id)
            }
        }
    }

    fun performUndo() {
        val action = controls.value.pendingUndoAction ?: return
        controls.update {
            it.copy(
                snackbarMessage = null,
                snackbarActionLabel = null,
                pendingUndoAction = null
            )
        }
        viewModelScope.launch {
            when (action) {
                is PendingUndoAction.RestoreAcademicItem -> {
                    repository.setItemCompletionStatus(
                        itemId = action.itemId,
                        localCompleted = action.localCompleted,
                        canvasSubmitted = action.canvasSubmitted,
                        canvasGraded = action.canvasGraded
                    )
                }
                is PendingUndoAction.RestorePersonalNote -> {
                    repository.setNoteCompleted(action.noteId, action.completed)
                }
                is PendingUndoAction.RestoreDeletedNote -> {
                    repository.restorePersonalNote(action.note)
                }
            }
            controls.update {
                it.copy(
                    snackbarMessage = "Undone",
                    snackbarActionLabel = null,
                    snackbarEventId = it.snackbarEventId + 1L,
                    pendingUndoAction = null
                )
            }
            scheduleWorkspaceAutoSync()
            DueTodayWidgetUpdater.refreshAllAsync(appContext)
        }
    }

    fun clearSnackbar() {
        controls.update {
            it.copy(
                snackbarMessage = null,
                snackbarActionLabel = null,
                pendingUndoAction = null
            )
        }
    }

    // --- Gemini Study Helper (Live Synced with Courses, Grades, Deadlines, Classes & Notes) ---

    fun openGeminiHelper(
        openTopUp: Boolean = false,
        preselectOption: AiPaymentOption? = null
    ) {
        _geminiState.update {
            it.copy(
                isOpen = true,
                openToTopUp = openTopUp,
                paywallPreselectOption = preselectOption
            )
        }
    }

    fun consumeGeminiTopUpFlag() {
        _geminiState.update { it.copy(openToTopUp = false) }
    }

    fun closeGeminiHelper() {
        _geminiState.update {
            it.copy(
                isOpen = false,
                openToTopUp = false,
                paywallPreselectOption = null
            )
        }
    }

    fun updateGeminiDraftPrompt(prompt: String) {
        _geminiState.update { it.copy(draftPrompt = prompt) }
    }

    fun openGeminiForAssignment(item: AcademicItemEntity) {
        controls.update { it.copy(selectedItemIdForDetail = null) }
        val matchingCourse = uiState.value.courses.firstOrNull { it.id == item.courseId }
        val isGradeExcluded = uiState.value.excludedGradeCourseIds.contains(item.courseId)
        val prompt = StudyContextBuilder.buildAssignmentHelpPrompt(
            item = item,
            course = matchingCourse,
            isGradeExcluded = isGradeExcluded
        )
        _geminiState.update {
            it.copy(
                isOpen = true,
                openToTopUp = false,
                draftPrompt = prompt,
                activeChatTitle = item.title.trim().take(64)
            )
        }
    }

    fun openGeminiForAnnouncement(announcement: AnnouncementEntity) {
        controls.update {
            it.copy(
                selectedAnnouncementIdForDetail = null,
                showAllAnnouncementsSheet = false
            )
        }
        val prompt = StudyContextBuilder.buildAnnouncementHelpPrompt(announcement)
        _geminiState.update {
            it.copy(
                isOpen = true,
                openToTopUp = false,
                draftPrompt = prompt,
                activeChatTitle = announcement.title.trim().take(64)
            )
        }
    }

    fun openGeminiForNote(note: PersonalNoteEntity) {
        controls.update { it.copy(selectedNoteIdForDetail = null) }
        val prompt = StudyContextBuilder.buildNoteHelpPrompt(note)
        _geminiState.update {
            it.copy(
                isOpen = true,
                openToTopUp = false,
                draftPrompt = prompt,
                activeChatTitle = note.title.trim().take(64)
            )
        }
    }

    fun clearReceiptScanFeedback() {
        _geminiState.update { it.copy(receiptScanError = null, receiptScanSummary = null) }
    }

    fun verifyReceiptAndUnlock(
        option: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptUri: Uri
    ) {
        if (_geminiState.value.isSubmittingPaymentRequest || _geminiState.value.isScanningReceipt) return
        val cleanNote = alipayNote.trim()
        val cleanPhone = alipayPhone.trim()
        if (cleanNote.isEmpty()) {
            showSnackbar(appContext.getString(R.string.ai_alipay_name_required_error))
            return
        }
        if (cleanPhone.count { it.isDigit() } < 6) {
            showSnackbar(appContext.getString(R.string.ai_alipay_phone_required_error))
            return
        }
        viewModelScope.launch {
            _geminiState.update {
                it.copy(
                    isScanningReceipt = true,
                    isSubmittingPaymentRequest = true,
                    receiptScanError = null,
                    receiptScanSummary = null
                )
            }
            try {
                val prepared = alipayReceiptVerifier.prepareReceiptImage(receiptUri).getOrElse { err ->
                    _geminiState.update {
                        it.copy(
                            receiptScanError = err.localizedMessage ?: "Could not load receipt screenshot."
                        )
                    }
                    return@launch
                }
                val verification = try {
                    alipayReceiptVerifier.verifyReceipt(prepared, option).getOrElse { err ->
                        _geminiState.update {
                            it.copy(
                                receiptScanError = err.localizedMessage
                                    ?: "Gemini couldn't scan the receipt right now. You can try again or submit for manual review."
                            )
                        }
                        return@launch
                    }
                } finally {
                    if (!prepared.scanBitmap.isRecycled) prepared.scanBitmap.recycle()
                }

                if (!verification.verified) {
                    _geminiState.update {
                        it.copy(
                            receiptScanError = verification.reason,
                            receiptScanSummary = verification.summary
                        )
                    }
                    return@launch
                }

                // Verified by Gemini! Immediately unlock access and queue receipt for Jeffrey's audit
                _geminiState.update { it.copy(isScanningReceipt = false) }
                val unlockRes = repository.submitAutoVerifiedAiPayment(
                    option = option,
                    alipayNote = cleanNote,
                    alipayPhone = cleanPhone,
                    receiptImageBase64 = verification.previewBase64DataUrl,
                    receiptHash = verification.receiptHash,
                    aiSummary = verification.summary,
                    aiExtractedAmountHkd = verification.extractedAmountHkd
                )
                unlockRes.fold(
                    onSuccess = {
                        _geminiState.update {
                            it.copy(
                                openToTopUp = false,
                                paywallPreselectOption = null,
                                receiptScanError = null,
                                receiptScanSummary = verification.summary
                            )
                        }
                        showSnackbar("Receipt verified and submitted for admin activation.")
                    },
                    onFailure = { err ->
                        _geminiState.update {
                            it.copy(
                                receiptScanError = err.localizedMessage ?: "Could not unlock access right now."
                            )
                        }
                        showSnackbar(err.localizedMessage ?: "Could not unlock access right now.")
                    }
                )
            } finally {
                _geminiState.update {
                    it.copy(
                        isScanningReceipt = false,
                        isSubmittingPaymentRequest = false
                    )
                }
            }
        }
    }

    fun submitAiPaymentRequest(
        option: AiPaymentOption,
        alipayNote: String,
        alipayPhone: String,
        receiptUri: Uri? = null,
        paidWithCash: Boolean = false
    ) {
        if (_geminiState.value.isSubmittingPaymentRequest || _geminiState.value.isScanningReceipt) return
        val cleanNote = alipayNote.trim()
        val cleanPhone = alipayPhone.trim()
        if (cleanNote.isEmpty()) {
            showSnackbar(appContext.getString(R.string.ai_alipay_name_required_error))
            return
        }
        if (!paidWithCash && cleanPhone.count { it.isDigit() } < 6) {
            showSnackbar(appContext.getString(R.string.ai_alipay_phone_required_error))
            return
        }
        viewModelScope.launch {
            _geminiState.update { it.copy(isSubmittingPaymentRequest = true, receiptScanError = null) }
            try {
                var previewBase64 = ""
                var receiptHash = ""
                if (receiptUri != null) {
                    alipayReceiptVerifier.prepareReceiptImage(receiptUri).onSuccess { prep ->
                        previewBase64 = prep.previewBase64DataUrl
                        receiptHash = prep.receiptHash
                        if (!prep.scanBitmap.isRecycled) prep.scanBitmap.recycle()
                    }
                }
                val result = repository.submitAiPaymentRequest(
                    option = option,
                    alipayNote = cleanNote,
                    alipayPhone = cleanPhone,
                    receiptImageBase64 = previewBase64,
                    receiptHash = receiptHash,
                    aiVerified = false,
                    aiSummary = _geminiState.value.receiptScanSummary.orEmpty(),
                    aiExtractedAmountHkd = 0.0,
                    paidWithCash = paidWithCash
                )
                result.fold(
                    onSuccess = {
                        val msg = when (option) {
                            AiPaymentOption.TOPUP_100 ->
                                "Top-up request (+100 requests · HK$5) sent for admin review!"
                            AiPaymentOption.BUNDLE_ALL ->
                                "All-in-One Bundle (HK$50) request sent for admin review!"
                            else ->
                                "${option.displayName} (HK$${option.priceHkd}) request sent for admin review!"
                        }
                        showSnackbar(msg)
                    },
                    onFailure = { err ->
                        showSnackbar(err.localizedMessage ?: "Could not submit payment request.")
                    }
                )
            } finally {
                _geminiState.update { it.copy(isSubmittingPaymentRequest = false) }
            }
        }
    }

    fun claimCircleToSearchTrial() {
        if (_geminiState.value.isClaimingCircleTrial) return
        viewModelScope.launch {
            _geminiState.update { it.copy(isClaimingCircleTrial = true) }
            try {
                repository.claimCircleToSearchTrial().fold(
                    onSuccess = {
                        showSnackbar("Circle to Search trial unlocked!")
                    },
                    onFailure = { err ->
                        showSnackbar(err.localizedMessage ?: "Could not claim Circle to Search trial.")
                    }
                )
            } finally {
                _geminiState.update { it.copy(isClaimingCircleTrial = false) }
            }
        }
    }

    fun openAdminAiDialog() {
        if (!isVerifiedAdminSession()) return
        _geminiState.update { it.copy(showAdminAiDialog = true) }
        refreshAdminPanel()
    }

    fun refreshAdminPanel() {
        if (!isVerifiedAdminSession()) return
        refreshAdminPresence(silent = false)
    }

    fun refreshAdminPresence(silent: Boolean = false) {
        if (!isVerifiedAdminSession()) return
        viewModelScope.launch {
            if (!silent) {
                _geminiState.update { it.copy(adminPresenceLoading = true, adminPresenceError = null) }
            }
            try {
                val result = repository.fetchAllUserPresenceAdmin()
                result.fold(
                    onSuccess = { users ->
                        _geminiState.update {
                            it.copy(
                                adminPresenceUsers = users,
                                adminPresenceLoading = false,
                                adminPresenceError = null
                            )
                        }
                    },
                    onFailure = { err ->
                        val needsVerify = err is AdminEmailUnverifiedException
                        _geminiState.update {
                            it.copy(
                                adminPresenceLoading = false,
                                adminNeedsEmailVerification = it.adminNeedsEmailVerification || needsVerify,
                                adminPresenceError = if (silent && !needsVerify) {
                                    it.adminPresenceError
                                } else {
                                    err.localizedMessage ?: "Could not load active users."
                                }
                            )
                        }
                    }
                )
            } finally {
                _geminiState.update { it.copy(adminPresenceLoading = false) }
            }
        }
    }

    fun closeAdminAiDialog() {
        _geminiState.update { it.copy(showAdminAiDialog = false) }
    }

    fun sendAdminVerificationEmail() {
        if (!isConfiguredAdminEmailCandidate(signedInEmail) || _geminiState.value.adminSendingVerificationEmail) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminSendingVerificationEmail = true) }
            val res = repository.sendAdminVerificationEmail()
            res.fold(
                onSuccess = {
                    _geminiState.update {
                        it.copy(
                            adminSendingVerificationEmail = false,
                            adminVerificationEmailSent = true
                        )
                    }
                    showSnackbar("Verification email sent! Check your inbox, then tap I Verified.")
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminSendingVerificationEmail = false,
                            adminAiError = err.localizedMessage ?: "Could not send verification email."
                        )
                    }
                }
            )
        }
    }

    fun refreshAdminAiRequests(silent: Boolean = false) {
        if (!isVerifiedAdminSession()) return
        viewModelScope.launch {
            if (!silent) {
                _geminiState.update { it.copy(adminAiLoading = true, adminAiError = null) }
            }
            try {
                val result = repository.fetchAllAiPaymentRequestsAdmin()
                result.fold(
                    onSuccess = { items ->
                        _geminiState.update {
                            it.copy(
                                adminAiRequests = items,
                                adminAiLoading = false,
                                adminAiError = null,
                                adminNeedsEmailVerification = false,
                                adminVerificationEmailSent = false
                            )
                        }
                        if (silent) {
                            val attentionItems = items.filter { it.request.needsAdminAttention() }
                            val newestTs = attentionItems.maxOfOrNull { it.request.updatedAtMillis.coerceAtLeast(it.request.createdAtMillis) } ?: 0L
                            if (attentionItems.isNotEmpty() && newestTs > lastAdminAlertedTsMillis) {
                                lastAdminAlertedTsMillis = newestTs
                                val autoCount = attentionItems.count { it.request.isAutoApproved() }
                                val pendingCount = attentionItems.count { it.request.isPending() }
                                val alertText = when {
                                    autoCount > 0 && pendingCount > 0 ->
                                        "AlipayHK Admin: $autoCount auto-unlocked receipt(s) & $pendingCount pending to check."
                                    autoCount > 0 ->
                                        "AlipayHK Admin: $autoCount auto-unlocked receipt(s) ready to review."
                                    else ->
                                        "AlipayHK Admin: $pendingCount payment request(s) waiting for review."
                                }
                                showSnackbar(alertText)
                            }
                        }
                    },
                    onFailure = { err ->
                        val needsVerify = err is AdminEmailUnverifiedException
                        _geminiState.update {
                            it.copy(
                                adminAiLoading = false,
                                adminNeedsEmailVerification = needsVerify,
                                adminAiError = if (silent && !needsVerify) {
                                    it.adminAiError
                                } else {
                                    err.localizedMessage ?: "Could not load requests."
                                }
                            )
                        }
                    }
                )
            } finally {
                _geminiState.update { it.copy(adminAiLoading = false) }
            }
        }
    }

    fun markStudentPaymentReviewed(item: AdminAiRequestItem) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.markAiPaymentReviewedAdmin(studentUid)
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    showSnackbar("Marked receipt as checked")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to mark checked."
                        )
                    }
                }
            )
        }
    }

    fun approveStudentAiAccess(item: AdminAiRequestItem, plan: AiPlanTier) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.approveAiAccessAdmin(
                studentUid = studentUid,
                studentEmail = item.request.email,
                studentDisplayName = item.request.displayName,
                plan = plan,
                durationDays = 30,
                resetUsage = false
            )
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    val detail = when (plan) {
                        AiPlanTier.BUNDLE_ALL -> "80 Neon + 100 Hydrogen + 100 Flash 3.8 · 30d"
                        AiPlanTier.NEON -> "50 Neon req · 30d"
                        AiPlanTier.HYDROGEN -> "100 Hydrogen req · 30d"
                        AiPlanTier.FLASH_38 -> "100 Flash 3.8 req · 30d"
                        AiPlanTier.NONE -> "30d"
                    }
                    showSnackbar("Approved ${plan.displayName} ($detail)")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to approve request."
                        )
                    }
                }
            )
        }
    }

    fun approveStudentAiTopUp(item: AdminAiRequestItem) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.approveAiTopUpAdmin(
                studentUid = studentUid,
                studentEmail = item.request.email,
                studentDisplayName = item.request.displayName,
                bonusRequests = TOPUP_REQUESTS_AMOUNT,
                durationDays = 30
            )
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    showSnackbar("Approved +$TOPUP_REQUESTS_AMOUNT requests (HK$5 · resets in 30 days)")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to approve top-up."
                        )
                    }
                }
            )
        }
    }

    fun resetStudentAiUsage(item: AdminAiRequestItem) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.resetStudentUsageAdmin(studentUid)
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    showSnackbar("Reset all active usage counters to 0")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to reset usage."
                        )
                    }
                }
            )
        }
    }

    fun revokeStudentAiAccess(item: AdminAiRequestItem) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.revokeAiAccessAdmin(
                studentUid = studentUid,
                studentEmail = item.request.email,
                studentDisplayName = item.request.displayName
            )
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    showSnackbar("Access revoked")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to revoke access."
                        )
                    }
                }
            )
        }
    }

    fun deleteStudentAiRequest(item: AdminAiRequestItem) {
        if (!isVerifiedAdminSession()) return
        val studentUid = item.request.userId.ifBlank { item.request.id }
        if (studentUid.isBlank()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = studentUid, adminAiError = null) }
            val res = repository.deleteAiPaymentRequestAdmin(studentUid)
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            res.fold(
                onSuccess = {
                    _geminiState.update { state ->
                        state.copy(
                            adminAiRequests = state.adminAiRequests.filterNot {
                                it.request.userId.ifBlank { it.request.id } == studentUid
                            }
                        )
                    }
                    showSnackbar("Deleted rejected AI request")
                    refreshAdminAiRequests(silent = true)
                },
                onFailure = { err ->
                    _geminiState.update {
                        it.copy(
                            adminNeedsEmailVerification = err is AdminEmailUnverifiedException,
                            adminAiError = err.localizedMessage ?: "Failed to delete request."
                        )
                    }
                }
            )
        }
    }

    fun deleteAllRejectedAiRequests() {
        if (!isVerifiedAdminSession()) return
        val rejected = _geminiState.value.adminAiRequests.filter {
            it.request.status.equals("REJECTED", ignoreCase = true)
        }
        if (rejected.isEmpty()) return
        viewModelScope.launch {
            _geminiState.update { it.copy(adminAiBusyUid = "__bulk_rejected__", adminAiError = null) }
            var deletedCount = 0
            var firstError: Throwable? = null
            for (item in rejected) {
                val uid = item.request.userId.ifBlank { item.request.id }
                if (uid.isBlank()) continue
                val res = repository.deleteAiPaymentRequestAdmin(uid)
                if (res.isSuccess) {
                    deletedCount++
                } else if (firstError == null) {
                    firstError = res.exceptionOrNull()
                    if (firstError is AdminEmailUnverifiedException) break
                }
            }
            _geminiState.update { it.copy(adminAiBusyUid = null) }
            if (deletedCount > 0) {
                showSnackbar("Cleared $deletedCount rejected AI request(s)")
                refreshAdminAiRequests(silent = true)
            }
            if (firstError != null) {
                _geminiState.update {
                    it.copy(
                        adminNeedsEmailVerification = firstError is AdminEmailUnverifiedException,
                        adminAiError = firstError.localizedMessage ?: "Failed to delete some requests."
                    )
                }
            }
        }
    }

    // --- Focus Timer (Pomodoro & Task-Linked Study Blocks) ---

    fun startOrResumeFocusTimer() {
        val now = System.currentTimeMillis()
        val current = _focusState.value
        if (current.isRunning) return
        val remaining = if (current.remainingMillis >= 1_000L) {
            current.remainingMillis
        } else {
            current.currentConfiguredMinutes * 60_000L
        }
        val total = if (current.remainingMillis >= 1_000L && current.totalDurationMillis >= remaining) {
            current.totalDurationMillis
        } else {
            current.currentConfiguredMinutes * 60_000L
        }
        val endAt = now + remaining
        val next = current.copy(
            totalDurationMillis = total,
            remainingMillis = remaining,
            endAtEpochMillis = endAt,
            isRunning = true
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
        ClassReminderScheduler.scheduleFocusTimerEnd(
            context = appContext,
            endAtMillis = endAt,
            modeName = next.mode.name,
            taskTitle = next.linkedTaskTitle
        )
        startFocusTickerIfNeeded()
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
    }

    fun pauseFocusTimer() {
        val now = System.currentTimeMillis()
        val current = _focusState.value
        if (!current.isRunning) return
        val remaining = current.endAtEpochMillis?.let { (it - now).coerceAtLeast(0L) } ?: current.remainingMillis
        val next = current.copy(
            remainingMillis = remaining,
            endAtEpochMillis = null,
            isRunning = false
        )
        focusTickerJob?.cancel()
        focusTimerStore.saveState(next, now)
        _focusState.value = next
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
    }

    fun resetFocusTimer() {
        val now = System.currentTimeMillis()
        val current = _focusState.value
        val freshMs = current.currentConfiguredMinutes * 60_000L
        val next = current.copy(
            totalDurationMillis = freshMs,
            remainingMillis = freshMs,
            endAtEpochMillis = null,
            isRunning = false
        )
        focusTickerJob?.cancel()
        focusTimerStore.saveState(next, now)
        _focusState.value = next
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
    }

    fun skipFocusPhase() {
        focusTickerJob?.cancel()
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        val result = focusTimerStore.completeRunningSessionIfDue(forceComplete = true) ?: return
        _focusState.value = result.nextState
        if (result.nextState.isRunning && result.nextState.endAtEpochMillis != null) {
            ClassReminderScheduler.scheduleFocusTimerEnd(
                context = appContext,
                endAtMillis = result.nextState.endAtEpochMillis,
                modeName = result.nextState.mode.name,
                taskTitle = result.nextState.linkedTaskTitle
            )
            startFocusTickerIfNeeded()
        }
        val msg = if (result.completedMode == FocusMode.FOCUS) {
            "Logged ${result.completedMinutes}m focus session"
        } else {
            "Skipped to focus session"
        }
        controls.update { it.copy(snackbarMessage = msg, snackbarActionLabel = null) }
    }

    fun selectFocusMode(mode: FocusMode) {
        val now = System.currentTimeMillis()
        val current = _focusState.value
        if (current.mode == mode && !current.isRunning) return
        focusTickerJob?.cancel()
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        val mins = when (mode) {
            FocusMode.FOCUS -> current.focusMinutes
            FocusMode.SHORT_BREAK -> current.shortBreakMinutes
            FocusMode.LONG_BREAK -> current.longBreakMinutes
        }
        val totalMs = mins * 60_000L
        val next = current.copy(
            mode = mode,
            totalDurationMillis = totalMs,
            remainingMillis = totalMs,
            endAtEpochMillis = null,
            isRunning = false
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun setFocusPresetMinutes(minutes: Int) {
        val now = System.currentTimeMillis()
        val current = _focusState.value
        focusTickerJob?.cancel()
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        val clamped = when (current.mode) {
            FocusMode.FOCUS -> minutes.coerceIn(5, 120)
            FocusMode.SHORT_BREAK -> minutes.coerceIn(1, 30)
            FocusMode.LONG_BREAK -> minutes.coerceIn(5, 60)
        }
        val totalMs = clamped * 60_000L
        val next = when (current.mode) {
            FocusMode.FOCUS -> current.copy(
                focusMinutes = clamped,
                totalDurationMillis = totalMs,
                remainingMillis = totalMs,
                endAtEpochMillis = null,
                isRunning = false
            )
            FocusMode.SHORT_BREAK -> current.copy(
                shortBreakMinutes = clamped,
                totalDurationMillis = totalMs,
                remainingMillis = totalMs,
                endAtEpochMillis = null,
                isRunning = false
            )
            FocusMode.LONG_BREAK -> current.copy(
                longBreakMinutes = clamped,
                totalDurationMillis = totalMs,
                remainingMillis = totalMs,
                endAtEpochMillis = null,
                isRunning = false
            )
        }
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun adjustFocusMinutes(deltaMinutes: Int) {
        val current = _focusState.value
        setFocusPresetMinutes(current.currentConfiguredMinutes + deltaMinutes)
    }

    fun linkFocusItem(item: AcademicItemEntity) {
        val now = System.currentTimeMillis()
        val course = uiState.value.courses.firstOrNull { it.id == item.courseId }
        val next = _focusState.value.copy(
            linkedTaskId = "item:${item.id}",
            linkedTaskTitle = item.title,
            linkedCourseName = course?.name ?: item.courseName
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun linkFocusNote(note: PersonalNoteEntity) {
        val now = System.currentTimeMillis()
        val next = _focusState.value.copy(
            linkedTaskId = "note:${note.id}",
            linkedTaskTitle = note.title,
            linkedCourseName = "Note"
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun setCustomFocusGoal(title: String) {
        val clean = title.trim()
        if (clean.isEmpty()) return
        val now = System.currentTimeMillis()
        val next = _focusState.value.copy(
            linkedTaskId = "custom",
            linkedTaskTitle = clean.take(120),
            linkedCourseName = "Custom Goal"
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun clearFocusGoal() {
        val now = System.currentTimeMillis()
        val next = _focusState.value.copy(
            linkedTaskId = null,
            linkedTaskTitle = "",
            linkedCourseName = ""
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun setFocusSoundEnabled(enabled: Boolean) {
        val now = System.currentTimeMillis()
        val next = _focusState.value.copy(soundEnabled = enabled)
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun setFocusAutoStartBreak(enabled: Boolean) {
        val now = System.currentTimeMillis()
        val next = _focusState.value.copy(autoStartBreak = enabled)
        focusTimerStore.saveState(next, now)
        _focusState.value = next
    }

    fun startFocusForItem(item: AcademicItemEntity) {
        val now = System.currentTimeMillis()
        val course = uiState.value.courses.firstOrNull { it.id == item.courseId }
        focusTickerJob?.cancel()
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        val current = _focusState.value
        val durationMs = current.focusMinutes * 60_000L
        val endAt = now + durationMs
        val next = current.copy(
            mode = FocusMode.FOCUS,
            totalDurationMillis = durationMs,
            remainingMillis = durationMs,
            endAtEpochMillis = endAt,
            isRunning = true,
            linkedTaskId = "item:${item.id}",
            linkedTaskTitle = item.title,
            linkedCourseName = course?.name ?: item.courseName
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
        controls.update {
            it.copy(
                selectedItemIdForDetail = null,
                selectedTab = AppTab.FOCUS,
                snackbarMessage = "Started ${current.focusMinutes}m focus for ${item.title}"
            )
        }
        ClassReminderScheduler.scheduleFocusTimerEnd(
            context = appContext,
            endAtMillis = endAt,
            modeName = next.mode.name,
            taskTitle = next.linkedTaskTitle
        )
        startFocusTickerIfNeeded()
    }

    fun startFocusForNote(note: PersonalNoteEntity) {
        val now = System.currentTimeMillis()
        focusTickerJob?.cancel()
        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
        val current = _focusState.value
        val durationMs = current.focusMinutes * 60_000L
        val endAt = now + durationMs
        val next = current.copy(
            mode = FocusMode.FOCUS,
            totalDurationMillis = durationMs,
            remainingMillis = durationMs,
            endAtEpochMillis = endAt,
            isRunning = true,
            linkedTaskId = "note:${note.id}",
            linkedTaskTitle = note.title,
            linkedCourseName = "Note"
        )
        focusTimerStore.saveState(next, now)
        _focusState.value = next
        controls.update {
            it.copy(
                selectedNoteIdForDetail = null,
                selectedTab = AppTab.FOCUS,
                snackbarMessage = "Started ${current.focusMinutes}m focus for ${note.title}"
            )
        }
        ClassReminderScheduler.scheduleFocusTimerEnd(
            context = appContext,
            endAtMillis = endAt,
            modeName = next.mode.name,
            taskTitle = next.linkedTaskTitle
        )
        startFocusTickerIfNeeded()
    }

    private fun reconcileFocusTimer() {
        val now = System.currentTimeMillis()
        val loaded = focusTimerStore.loadState(now)
        val anchorEnd = loaded.endAtEpochMillis
        if (loaded.isRunning && anchorEnd != null && anchorEnd <= now + 500L) {
            val completed = focusTimerStore.completeRunningSessionIfDue(nowMillis = now)
            if (completed != null) {
                onFocusPhaseCompleted(completed)
                return
            }
        }
        _focusState.value = loaded
        if (loaded.isRunning) {
            startFocusTickerIfNeeded()
        } else {
            focusTickerJob?.cancel()
        }
    }

    private fun startFocusTickerIfNeeded() {
        focusTickerJob?.cancel()
        focusTickerJob = viewModelScope.launch {
            while (true) {
                delay(250L)
                val now = System.currentTimeMillis()
                val current = _focusState.value
                val endAt = current.endAtEpochMillis
                if (!current.isRunning || endAt == null) {
                    break
                }
                val rem = (endAt - now).coerceAtLeast(0L)
                if (rem <= 0L) {
                    val result = focusTimerStore.completeRunningSessionIfDue(nowMillis = now)
                    if (result != null) {
                        onFocusPhaseCompleted(result)
                    } else {
                        _focusState.value = focusTimerStore.loadState(now)
                    }
                    if (!_focusState.value.isRunning) {
                        break
                    }
                } else {
                    _focusState.value = current.copy(remainingMillis = rem)
                }
            }
        }
    }

    private fun onFocusPhaseCompleted(result: FocusTimerStore.CompletionResult) {
        _focusState.value = result.nextState
        if (result.nextState.soundEnabled) {
            playFocusCompletionTone()
        }
        ClassReminderScheduler.postFocusTimerCompleteNotification(
            context = appContext,
            wasFocusSession = result.completedMode == FocusMode.FOCUS,
            durationMinutes = result.completedMinutes,
            taskTitle = result.taskTitle
        )
        val nextAnchor = result.nextState.endAtEpochMillis
        if (result.nextState.isRunning && nextAnchor != null) {
            ClassReminderScheduler.scheduleFocusTimerEnd(
                context = appContext,
                endAtMillis = nextAnchor,
                modeName = result.nextState.mode.name,
                taskTitle = result.nextState.linkedTaskTitle
            )
            startFocusTickerIfNeeded()
        } else {
            focusTickerJob?.cancel()
        }
        val msg = if (result.completedMode == FocusMode.FOCUS) {
            "Focus session complete (${result.completedMinutes}m)! Ready for a break."
        } else {
            "Break complete — ready for another Focus block."
        }
        controls.update { it.copy(snackbarMessage = msg, snackbarActionLabel = null) }
    }

    private fun playFocusCompletionTone() {
        runCatching {
            val toneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 85)
            toneGen.startTone(ToneGenerator.TONE_PROP_BEEP2, 420)
            viewModelScope.launch {
                delay(650L)
                runCatching { toneGen.release() }
            }
        }
    }

    fun clearGeminiChat() {
        geminiStreamJob?.cancel()
        _geminiState.update {
            it.copy(
                isStreaming = false,
                activeChatId = null,
                activeChatTitle = "",
                messages = emptyList(),
                pendingAttachments = emptyList()
            )
        }
    }

    fun openSavedGeminiChat(chatId: String) {
        val target = _geminiState.value.savedChats.firstOrNull { it.chatId == chatId } ?: return
        geminiStreamJob?.cancel()
        _geminiState.update {
            it.copy(
                isOpen = true,
                isStreaming = false,
                activeChatId = target.chatId,
                activeChatTitle = target.title,
                messages = target.messages,
                pendingAttachments = emptyList()
            )
        }
    }

    fun renameSavedGeminiChat(chatId: String, newTitle: String) {
        val cleanTitle = newTitle.trim().take(160)
        if (cleanTitle.isEmpty()) return
        val existing = _geminiState.value.savedChats.firstOrNull { it.chatId == chatId } ?: return
        val updated = existing.copy(
            title = cleanTitle,
            updatedAtMillis = System.currentTimeMillis()
        )
        if (_geminiState.value.activeChatId == chatId) {
            _geminiState.update { it.copy(activeChatTitle = cleanTitle) }
        }
        viewModelScope.launch {
            repository.saveGeminiChat(updated)
        }
    }

    fun deleteSavedGeminiChat(chatId: String) {
        val wasActive = _geminiState.value.activeChatId == chatId
        if (wasActive) {
            clearGeminiChat()
        }
        viewModelScope.launch {
            val res = repository.deleteGeminiChat(chatId)
            res.onSuccess {
                controls.update { it.copy(snackbarMessage = "Deleted chat") }
            }.onFailure { err ->
                controls.update { it.copy(snackbarMessage = err.message ?: "Could not delete chat") }
            }
        }
    }

    private fun persistActiveGeminiChat(chatId: String, messagesSnapshot: List<GeminiChatMessage>, preferredTitle: String = "") {
        val savable = messagesSnapshot.filter {
            !it.isStreaming && !it.isError && (it.text.isNotBlank() || it.attachments.isNotEmpty())
        }
        if (savable.isEmpty()) return
        val existing = _geminiState.value.savedChats.firstOrNull { it.chatId == chatId }
        val now = System.currentTimeMillis()
        val resolvedTitle = existing?.title?.takeIf { it.isNotBlank() }
            ?: preferredTitle.trim().takeIf { it.isNotBlank() }
            ?: GeminiChatCodec.generateTitle(savable)
        val savedChat = SavedGeminiChat(
            chatId = chatId,
            title = resolvedTitle.take(160),
            preview = GeminiChatCodec.generatePreview(savable),
            messages = savable,
            createdAtMillis = existing?.createdAtMillis ?: now,
            updatedAtMillis = now
        )
        if (_geminiState.value.activeChatId == chatId && _geminiState.value.activeChatTitle.isBlank()) {
            _geminiState.update { it.copy(activeChatTitle = savedChat.title) }
        }
        viewModelScope.launch {
            repository.saveGeminiChat(savedChat)
        }
    }

    fun attachGeminiFiles(uris: List<Uri>, onComplete: () -> Unit = {}) {
        if (uris.isEmpty()) {
            onComplete()
            return
        }
        val currentCount = _geminiState.value.pendingAttachments.size
        val slotsLeft = (MAX_GEMINI_ATTACHMENTS - currentCount).coerceAtLeast(0)
        if (slotsLeft == 0) {
            onComplete()
            controls.update {
                it.copy(snackbarMessage = "You can attach up to $MAX_GEMINI_ATTACHMENTS files per message.")
            }
            return
        }
        viewModelScope.launch {
            try {
                val hasPaidAccess = _geminiState.value.aiAccessStatus.hasPaidOrAdminAccess
                val result = studyAssistant.decodeAttachments(uris, maxCount = slotsLeft)
                val acceptedAttachments = if (hasPaidAccess) {
                    result.attachments
                } else {
                    result.attachments.filter { it.isImage }
                }
                val blockedNonPhotoCount = if (hasPaidAccess) {
                    0
                } else {
                    result.attachments.count { !it.isImage }
                }
                if (acceptedAttachments.isNotEmpty()) {
                    _geminiState.update { state ->
                        state.copy(
                            pendingAttachments = (state.pendingAttachments + acceptedAttachments)
                                .take(MAX_GEMINI_ATTACHMENTS)
                        )
                    }
                }
                if (blockedNonPhotoCount > 0) {
                    controls.update {
                        it.copy(snackbarMessage = "Free Gemini 3.5 Lite supports photos only. Upgrade to upload PDFs & other files.")
                    }
                } else if (result.rejectedReasons.isNotEmpty()) {
                    controls.update {
                        it.copy(snackbarMessage = result.rejectedReasons.first())
                    }
                } else if (uris.size > slotsLeft) {
                    controls.update {
                        it.copy(snackbarMessage = "Added the first $slotsLeft files (max $MAX_GEMINI_ATTACHMENTS per message).")
                    }
                } else if (acceptedAttachments.isEmpty()) {
                    controls.update {
                        it.copy(
                            snackbarMessage = if (hasPaidAccess) {
                                "Couldn't read the selected file. Try an image, PDF, text/code file, or audio."
                            } else {
                                "Free Gemini 3.5 Lite supports photos only. Please select an image."
                            }
                        )
                    }
                }
            } finally {
                onComplete()
            }
        }
    }

    fun removeGeminiPendingAttachment(index: Int) {
        _geminiState.update { state ->
            if (index in state.pendingAttachments.indices) {
                val updated = state.pendingAttachments.toMutableList().apply { removeAt(index) }
                state.copy(pendingAttachments = updated)
            } else {
                state
            }
        }
    }

    fun selectAiModel(choice: AiModelChoice) {
        val currentAccess = _geminiState.value.aiAccessStatus
        if (!choice.isAllowedFor(currentAccess)) {
            val requiredOption = choice.requiredPaymentOption()
            showSnackbar(
                appContext.getString(
                    R.string.ai_model_locked_message,
                    choice.fullLabel,
                    requiredOption.displayName,
                    requiredOption.priceHkd
                )
            )
            _geminiState.update {
                it.copy(
                    openToTopUp = true,
                    paywallPreselectOption = requiredOption
                )
            }
            return
        }
        saveSelectedAiModel(appContext, choice)
        ScreenAssistStateHolder.setSelectedModel(choice)
        _geminiState.update { it.copy(selectedAiModel = choice) }
    }

    fun selectAiSourceMode(mode: AiSourceMode) {
        saveSelectedAiSourceMode(appContext, mode)
        _geminiState.update { it.copy(selectedSourceMode = mode) }
    }

    fun sendGeminiMessage(rawPrompt: String) {
        val prompt = rawPrompt.trim()
        val currentState = _geminiState.value
        val liveAccess = evaluateAiAccess(
            email = signedInEmail,
            subscription = currentState.aiSubscription,
            isEmailVerified = currentEmailVerified()
        )
        val rawAttachedFiles = currentState.pendingAttachments
        val attachedFiles = if (liveAccess.hasPaidOrAdminAccess) {
            rawAttachedFiles
        } else {
            rawAttachedFiles.filter { it.isImage }
        }
        if ((prompt.isEmpty() && attachedFiles.isEmpty()) || currentState.isStreaming) {
            if (!liveAccess.hasPaidOrAdminAccess && rawAttachedFiles.any { !it.isImage }) {
                showSnackbar("Free Gemini 3.5 Lite supports photos only. Upgrade to upload PDFs & other files.")
            }
            return
        }
        if (!liveAccess.canChat) {
            _geminiState.update { it.copy(isOpen = true, openToTopUp = true, aiAccessStatus = liveAccess) }
            showSnackbar("You used all ${liveAccess.freeLiteLimit} free Gemini 3.5 Lite requests. Unlock an AlipayHK pack to continue.")
            return
        }

        val priorHistory = currentState.messages
        val targetChatId = currentState.activeChatId ?: GeminiChatCodec.newChatId()
        val userMessage = GeminiChatMessage(
            role = ChatRole.USER,
            text = prompt,
            attachments = attachedFiles
        )
        val resolvedTitle = currentState.activeChatTitle.ifBlank {
            GeminiChatCodec.generateTitle(priorHistory + userMessage)
        }
        val assistantPlaceholderId = UUID.randomUUID().toString()
        val assistantPlaceholder = GeminiChatMessage(
            id = assistantPlaceholderId,
            role = ChatRole.ASSISTANT,
            text = "",
            isStreaming = true
        )

        _geminiState.update {
            it.copy(
                isOpen = true,
                isStreaming = true,
                activeChatId = targetChatId,
                activeChatTitle = resolvedTitle,
                pendingAttachments = emptyList(),
                messages = priorHistory + userMessage + assistantPlaceholder
            )
        }

        launchGeminiStream(
            chatId = targetChatId,
            preferredTitle = resolvedTitle,
            priorHistory = priorHistory,
            userPrompt = prompt,
            attachedFiles = attachedFiles,
            assistantMessageId = assistantPlaceholderId
        )
    }

    fun retryLastGeminiMessage() {
        val currentState = _geminiState.value
        if (currentState.isStreaming) return
        val liveAccess = evaluateAiAccess(
            email = signedInEmail,
            subscription = currentState.aiSubscription,
            isEmailVerified = currentEmailVerified()
        )
        if (!liveAccess.canChat) {
            _geminiState.update { it.copy(openToTopUp = true, aiAccessStatus = liveAccess) }
            showSnackbar("You used all ${liveAccess.freeLiteLimit} free Gemini 3.5 Lite requests. Unlock an AlipayHK pack to continue.")
            return
        }
        val lastUserIdx = currentState.messages.indexOfLast { it.role == ChatRole.USER }
        if (lastUserIdx == -1) return

        val lastUserMsg = currentState.messages[lastUserIdx]
        val priorHistory = currentState.messages.take(lastUserIdx)
        val targetChatId = currentState.activeChatId ?: GeminiChatCodec.newChatId()
        val resolvedTitle = currentState.activeChatTitle.ifBlank {
            GeminiChatCodec.generateTitle(priorHistory + lastUserMsg)
        }
        val assistantPlaceholderId = UUID.randomUUID().toString()
        val assistantPlaceholder = GeminiChatMessage(
            id = assistantPlaceholderId,
            role = ChatRole.ASSISTANT,
            text = "",
            isStreaming = true
        )

        _geminiState.update {
            it.copy(
                isStreaming = true,
                activeChatId = targetChatId,
                activeChatTitle = resolvedTitle,
                messages = priorHistory + lastUserMsg + assistantPlaceholder
            )
        }

        launchGeminiStream(
            chatId = targetChatId,
            preferredTitle = resolvedTitle,
            priorHistory = priorHistory,
            userPrompt = lastUserMsg.text,
            attachedFiles = lastUserMsg.attachments,
            assistantMessageId = assistantPlaceholderId
        )
    }

    private fun launchGeminiStream(
        chatId: String,
        preferredTitle: String,
        priorHistory: List<GeminiChatMessage>,
        userPrompt: String,
        attachedFiles: List<GeminiAttachment>,
        assistantMessageId: String
    ) {
        geminiStreamJob?.cancel()
        val snapshotContext = StudyContextBuilder.buildWorkspaceSnapshot(uiState.value)
        val accessAtSend = evaluateAiAccess(
            email = signedInEmail,
            subscription = _geminiState.value.aiSubscription,
            isEmailVerified = currentEmailVerified()
        )
        if (!accessAtSend.canChat) {
            updateAssistantError(
                assistantMessageId,
                "You used all ${accessAtSend.freeLiteLimit} free Gemini 3.5 Lite requests. Unlock a monthly AlipayHK pack to continue."
            )
            return
        }

        geminiStreamJob = viewModelScope.launch {
            try {
                val selectedModel = _geminiState.value.selectedAiModel.effectiveFor(accessAtSend)
                val selectedSourceMode = _geminiState.value.selectedSourceMode
                val streamResult = studyAssistant.streamReply(
                    syncedWorkspaceContext = snapshotContext,
                    priorMessages = priorHistory,
                    userPrompt = userPrompt,
                    attachedFiles = attachedFiles,
                    accessStatus = accessAtSend,
                    preferredModel = selectedModel,
                    sourceMode = selectedSourceMode,
                    onStreamingText = { partialText ->
                        _geminiState.update { state ->
                            state.copy(
                                messages = state.messages.map { msg ->
                                    if (msg.id == assistantMessageId) {
                                        msg.copy(text = partialText, isStreaming = true)
                                    } else {
                                        msg
                                    }
                                }
                            )
                        }
                    }
                )
                val finalReply = streamResult.text
                val usedModel = streamResult.usedModel

                var settledMessages: List<GeminiChatMessage> = emptyList()
                _geminiState.update { state ->
                    val nextMsgs = state.messages.map { msg ->
                        if (msg.id == assistantMessageId) {
                            if (finalReply.isNotBlank()) {
                                msg.copy(
                                    text = finalReply,
                                    isStreaming = false,
                                    isError = false,
                                    webSources = streamResult.webSources,
                                    searchQueries = streamResult.searchQueries
                                )
                            } else {
                                msg.copy(
                                    text = "Gemini returned an empty response. Please try again.",
                                    isStreaming = false,
                                    isError = true
                                )
                            }
                        } else {
                            msg
                        }
                    }
                    settledMessages = nextMsgs
                    state.copy(
                        isStreaming = false,
                        messages = nextMsgs
                    )
                }
                if (finalReply.isNotBlank() && !accessAtSend.isAdmin) {
                    if (usedModel != null && accessAtSend.allowed) {
                        repository.consumeAiRequestQuota(usedModel)
                    } else {
                        repository.consumeFreeLiteQuota()
                    }
                }
                persistActiveGeminiChat(chatId, settledMessages, preferredTitle)
            } catch (e: TimeoutCancellationException) {
                Log.e(TAG, "Gemini Study Helper timed out", e)
                updateAssistantError(
                    assistantMessageId,
                    "Gemini timed out while reviewing your work. Please try again."
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Gemini Study Helper failed", e)
                updateAssistantError(
                    assistantMessageId,
                    e.localizedMessage ?: "Couldn't reach Gemini right now. Please try again."
                )
            }
        }
    }

    private fun updateAssistantError(messageId: String, errorText: String) {
        _geminiState.update { state ->
            state.copy(
                isStreaming = false,
                messages = state.messages.map { msg ->
                    if (msg.id == messageId) {
                        msg.copy(text = errorText, isStreaming = false, isError = true)
                    } else {
                        msg
                    }
                }
            )
        }
    }

    fun saveGeminiReplyAsNote(message: GeminiChatMessage) {
        if (message.savedAsNote || message.text.isBlank()) return
        val lines = message.text.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        val rawTitle = lines.firstOrNull()
            ?.trimStart('#', '-', '*', ' ')
            ?.replace("**", "")
            ?.replace("`", "")
            ?.take(80)
            ?.ifBlank { "Gemini Study Plan" }
            ?: "Gemini Study Plan"
        val bodyText = message.text.replace("**", "").trim()

        viewModelScope.launch {
            repository.savePersonalNote(
                editingId = null,
                title = rawTitle,
                body = bodyText,
                remindAtMillis = null,
                isPinned = true,
                colorIndex = 0
            )
            var updatedMessages: List<GeminiChatMessage> = emptyList()
            var currentChatId: String? = null
            var currentTitle = ""
            _geminiState.update { state ->
                val next = state.messages.map { msg ->
                    if (msg.id == message.id) msg.copy(savedAsNote = true) else msg
                }
                updatedMessages = next
                currentChatId = state.activeChatId
                currentTitle = state.activeChatTitle
                state.copy(messages = next)
            }
            currentChatId?.let { id ->
                persistActiveGeminiChat(id, updatedMessages, currentTitle)
            }
            controls.update { it.copy(snackbarMessage = "Saved Gemini plan to Notes") }
            scheduleWorkspaceAutoSync()
        }
    }
}
