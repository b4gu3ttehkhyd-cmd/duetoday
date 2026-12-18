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
import com.example.ai.ExtractedClassDraft
import com.example.ai.ScheduleScreenshotExtractor
import com.example.ai.StudyContextBuilder
import com.example.auth.GoogleWorkspaceAuthHelper
import com.example.data.cloud.AdminEmailUnverifiedException
import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.isConfiguredAdminEmailCandidate
import com.example.data.cloud.isVerifiedAdminEmail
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
import com.example.ui.theme.shouldTriggerCompletionConfetti
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import com.example.widgets.DueTodayWidgetUpdater
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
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
    val showAdminPresenceDialog: Boolean = false,
    val adminNeedsEmailVerification: Boolean = false,
    val adminVerificationEmailSent: Boolean = false,
    val adminSendingVerificationEmail: Boolean = false,
    val adminPresenceUsers: List<CloudUserPresence> = emptyList(),
    val adminPresenceLoading: Boolean = false,
    val adminPresenceError: String? = null
) {
    val onlineUsersCount: Int
        get() = adminPresenceUsers.count { it.online }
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

enum class DueSortOrder {
    DUE_DATE,
    NAME,
    STATUS
}

enum class NotesSortOrder {
    CUSTOM,
    NAME,
    STATUS
}

enum class ClassesSortOrder {
    TIME,
    NAME
}

internal fun sortAcademicItems(
    items: List<AcademicItemEntity>,
    order: DueSortOrder
): List<AcademicItemEntity> = when (order) {
    DueSortOrder.DUE_DATE -> items.sortedWith(
        compareBy<AcademicItemEntity> { it.dueAtMillis ?: Long.MAX_VALUE }
            .thenBy { it.title.lowercase() }
    )
    DueSortOrder.NAME -> items.sortedWith(
        compareBy<AcademicItemEntity> { it.title.lowercase() }
            .thenBy { it.dueAtMillis ?: Long.MAX_VALUE }
    )
    DueSortOrder.STATUS -> items.sortedWith(
        compareBy<AcademicItemEntity> {
            when {
                !it.isDone && it.canvasMissing -> 0
                !it.isDone -> 1
                else -> 2
            }
        }
            .thenBy { it.dueAtMillis ?: Long.MAX_VALUE }
            .thenBy { it.title.lowercase() }
    )
}

internal fun sortClassSessions(
    sessions: List<ClassSessionEntity>,
    order: ClassesSortOrder
): List<ClassSessionEntity> = when (order) {
    ClassesSortOrder.TIME -> sessions.sortedWith(
        compareBy<ClassSessionEntity> { it.startMinuteOfDay }
            .thenBy { it.className.lowercase() }
    )
    ClassesSortOrder.NAME -> sessions.sortedWith(
        compareBy<ClassSessionEntity> { it.className.lowercase() }
            .thenBy { it.startMinuteOfDay }
    )
}

internal fun sortPersonalNotes(
    notes: List<PersonalNoteEntity>,
    order: NotesSortOrder,
    customOrder: List<Long>
): List<PersonalNoteEntity> = when (order) {
    NotesSortOrder.CUSTOM -> {
        if (customOrder.isEmpty()) {
            notes
        } else {
            val rankMap = customOrder.withIndex().associate { (idx, id) -> id to idx }
            notes.sortedWith(
                compareBy<PersonalNoteEntity> { !it.isPinned }
                    .thenBy { rankMap[it.id] ?: Int.MAX_VALUE }
                    .thenByDescending { it.updatedAtMillis }
            )
        }
    }
    NotesSortOrder.NAME -> notes.sortedWith(
        compareBy<PersonalNoteEntity> { it.title.lowercase() }
            .thenByDescending { it.updatedAtMillis }
    )
    NotesSortOrder.STATUS -> notes.sortedWith(
        compareBy<PersonalNoteEntity> {
            when {
                !it.isCompleted && it.isPinned -> 0
                !it.isCompleted -> 1
                else -> 2
            }
        }
            .thenBy { it.title.lowercase() }
    )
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
    val syncError: String? = null,
    val snackbarMessage: String? = null,
    val snackbarActionLabel: String? = null,
    val snackbarEventId: Long = 0L,
    val confettiBurstEventId: Long = 0L,
    val pendingUndoAction: PendingUndoAction? = null,
    val pendingDeletedNoteIds: Set<Long> = emptySet(),
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val dueAttentionFilter: DueAttentionFilter = DueAttentionFilter.ALL,
    val dueSortOrder: DueSortOrder = DueSortOrder.DUE_DATE,
    val notesSortOrder: NotesSortOrder = NotesSortOrder.CUSTOM,
    val classesSortOrder: ClassesSortOrder = ClassesSortOrder.TIME,
    val noteCustomOrder: List<Long> = emptyList(),
    val selectedItemIdForDetail: String? = null,
    val isLoadingSubmissionDetail: Boolean = false,
    val selectedAnnouncementIdForDetail: String? = null,
    val showAllAnnouncementsSheet: Boolean = false,
    val isAnnouncementsCollapsed: Boolean = false,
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
    val isAnnouncementsCollapsed: Boolean = false,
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
    val syncError: String? = null,
    val snackbarMessage: String? = null,
    val snackbarActionLabel: String? = null,
    val snackbarEventId: Long = 0L,
    val confettiBurstEventId: Long = 0L,
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val dueAttentionFilter: DueAttentionFilter = DueAttentionFilter.ALL,
    val dueSortOrder: DueSortOrder = DueSortOrder.DUE_DATE,
    val notesSortOrder: NotesSortOrder = NotesSortOrder.CUSTOM,
    val classesSortOrder: ClassesSortOrder = ClassesSortOrder.TIME,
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
    private val appUpdateChecker: AppUpdateChecker = AppUpdateChecker(appContext)
) : ViewModel() {

    private fun currentEmailVerified(): Boolean =
        runCatching { Firebase.auth.currentUser?.isEmailVerified }.getOrNull() ?: signedInEmailVerified

    private fun isVerifiedAdminSession(): Boolean =
        isVerifiedAdminEmail(signedInEmail, isEmailVerified = currentEmailVerified())

    private val noteOrderPrefs by lazy {
        appContext.getSharedPreferences("duetoday_ui_order_prefs", Context.MODE_PRIVATE)
    }

    private fun noteOrderPrefKey(): String =
        "note_order_v1_${signedInEmail.lowercase().hashCode()}"

    private fun loadPersistedNoteOrder(): List<Long> = runCatching {
        val raw = noteOrderPrefs.getString(noteOrderPrefKey(), "").orEmpty()
        if (raw.isBlank()) emptyList()
        else raw.split(",").mapNotNull { it.trim().toLongOrNull() }.distinct()
    }.getOrDefault(emptyList())

    private fun persistNoteOrder(order: List<Long>) {
        runCatching {
            noteOrderPrefs.edit()
                .putString(noteOrderPrefKey(), order.distinct().joinToString(","))
                .apply()
        }
    }

    private fun announcementsCollapsedPrefKey(): String =
        "announcements_collapsed_v1_${signedInEmail.lowercase().hashCode()}"

    private fun loadPersistedAnnouncementsCollapsed(): Boolean = runCatching {
        noteOrderPrefs.getBoolean(announcementsCollapsedPrefKey(), false)
    }.getOrDefault(false)

    private fun persistAnnouncementsCollapsed(collapsed: Boolean) {
        runCatching {
            noteOrderPrefs.edit()
                .putBoolean(announcementsCollapsedPrefKey(), collapsed)
                .apply()
        }
    }

    private val accountIsolated = MutableStateFlow(false)
    private val controls = MutableStateFlow(
        UiControlState(
            noteCustomOrder = loadPersistedNoteOrder(),
            isAnnouncementsCollapsed = loadPersistedAnnouncementsCollapsed()
        )
    )

    private val _screenshotImportState = MutableStateFlow<ScreenshotImportUiState>(ScreenshotImportUiState.Idle)
    val screenshotImportState: StateFlow<ScreenshotImportUiState> = _screenshotImportState.asStateFlow()

    private val _geminiState = MutableStateFlow(GeminiStudyUiState())
    val geminiState: StateFlow<GeminiStudyUiState> = _geminiState.asStateFlow()

    private val _appUpdateState = MutableStateFlow(
        AppUpdateUiState(installedSummary = appUpdateChecker.installedVersionSummary())
    )
    val appUpdateState: StateFlow<AppUpdateUiState> = _appUpdateState.asStateFlow()

    @Volatile
    private var lastPublishedPresenceOnline: Boolean? = null
    @Volatile
    private var lastPresenceWriteAtMillis: Long = 0L
    private var presenceWriteJob: Job? = null
    private var presenceHeartbeatJob: Job? = null

    private val focusTimerStore = FocusTimerStore(appContext)
    private val _focusState = MutableStateFlow(FocusTimerUiState())
    val focusState: StateFlow<FocusTimerUiState> = _focusState.asStateFlow()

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
        val (classSessions, rawPersonalNotes) = sessionsAndNotes
        val personalNotes = if (ctrl.pendingDeletedNoteIds.isEmpty()) {
            rawPersonalNotes
        } else {
            rawPersonalNotes.filterNot { it.id in ctrl.pendingDeletedNoteIds }
        }
        val now = System.currentTimeMillis()
        val todayIso = DueDateFormatter.currentIsoDayOfWeek(now)

        val todayClasses = classSessions
            .filter { it.dayOfWeek == todayIso }
            .sortedBy { it.startMinuteOfDay }

        val selectedDayClasses = sortClassSessions(
            classSessions.filter { it.dayOfWeek == ctrl.selectedClassDayIso },
            ctrl.classesSortOrder
        )

        val activeNotes = personalNotes.filter { !it.isCompleted }
        val activeNotesRemindersCount = activeNotes.count {
            it.remindAtMillis != null || com.example.reminders.NoteReminderSchedule.isDailyRecurring(it)
        }
        val rawFilteredNotes = when (ctrl.notesFilter) {
            NotesFilter.ACTIVE -> activeNotes
            NotesFilter.REMINDERS -> activeNotes.filter {
                it.remindAtMillis != null || com.example.reminders.NoteReminderSchedule.isDailyRecurring(it)
            }
            NotesFilter.PINNED -> activeNotes.filter { it.isPinned }
            NotesFilter.DONE -> personalNotes.filter { it.isCompleted }
        }
        val filteredNotes = sortPersonalNotes(
            notes = rawFilteredNotes,
            order = ctrl.notesSortOrder,
            customOrder = ctrl.noteCustomOrder
        )
        val todayPreviewNotes = sortPersonalNotes(
            notes = activeNotes,
            order = NotesSortOrder.CUSTOM,
            customOrder = ctrl.noteCustomOrder
        ).take(4)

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
            val list = sortAcademicItems(groupedMap[bucket].orEmpty(), ctrl.dueSortOrder)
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
            isAnnouncementsCollapsed = ctrl.isAnnouncementsCollapsed,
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
            syncError = ctrl.syncError,
            snackbarMessage = ctrl.snackbarMessage,
            snackbarActionLabel = ctrl.snackbarActionLabel,
            snackbarEventId = ctrl.snackbarEventId,
            confettiBurstEventId = ctrl.confettiBurstEventId,
            searchQuery = ctrl.searchQuery,
            selectedCourseId = ctrl.selectedCourseId,
            statusFilter = ctrl.statusFilter,
            dueAttentionFilter = ctrl.dueAttentionFilter,
            dueSortOrder = ctrl.dueSortOrder,
            notesSortOrder = ctrl.notesSortOrder,
            classesSortOrder = ctrl.classesSortOrder,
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
    }

    /**
     * Updates signed-in user presence on foreground/background transitions and maintains a
     * lightweight foreground-only heartbeat so genuinely active sessions stay fresh while
     * stale/killed sessions expire cleanly.
     */
    fun setPresenceOnline(online: Boolean, forceRefresh: Boolean = false) {
        val now = System.currentTimeMillis()
        val sameState = lastPublishedPresenceOnline == online
        val heartbeatDue = online &&
            lastPresenceWriteAtMillis > 0L &&
            (now - lastPresenceWriteAtMillis) >= (com.example.data.cloud.PresencePolicy.HEARTBEAT_INTERVAL_MS - 10_000L)

        if (!online) {
            presenceHeartbeatJob?.cancel()
            presenceHeartbeatJob = null
        } else {
            ensurePresenceHeartbeatRunning()
        }

        if (sameState && !forceRefresh && !heartbeatDue) return
        lastPublishedPresenceOnline = online
        lastPresenceWriteAtMillis = now
        presenceWriteJob?.cancel()
        presenceWriteJob = viewModelScope.launch(Dispatchers.IO) {
            val result = withContext(NonCancellable) {
                repository.updateUserPresence(online = online)
            }
            if (result.isFailure && lastPublishedPresenceOnline == online) {
                lastPublishedPresenceOnline = null
                lastPresenceWriteAtMillis = 0L
            }
        }
    }

    private fun ensurePresenceHeartbeatRunning() {
        if (presenceHeartbeatJob?.isActive == true) return
        presenceHeartbeatJob = viewModelScope.launch(Dispatchers.IO) {
            while (true) {
                delay(com.example.data.cloud.PresencePolicy.HEARTBEAT_INTERVAL_MS)
                if (lastPublishedPresenceOnline != true) break
                val result = repository.updateUserPresence(online = true)
                if (result.isSuccess) {
                    lastPresenceWriteAtMillis = System.currentTimeMillis()
                }
            }
        }
    }

    fun onAppResumed() {
        setPresenceOnline(online = true, forceRefresh = true)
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
        flushPendingNoteDeletesNow()
        accountIsolated.value = false
        lastPublishedPresenceOnline = false
        lastPresenceWriteAtMillis = 0L
        presenceHeartbeatJob?.cancel()
        presenceHeartbeatJob = null
        presenceWriteJob?.cancel()
        workspaceAutoSyncJob?.cancel()
        focusTickerJob?.cancel()
        _focusState.value = FocusTimerUiState()
        repository.prepareForSignOutCleanup()
    }

    override fun onCleared() {
        val pendingIds = controls.value.pendingDeletedNoteIds
        if (pendingIds.isNotEmpty()) {
            CoroutineScope(SupervisorJob() + Dispatchers.IO).launch {
                pendingIds.forEach { id ->
                    runCatching { repository.deletePersonalNote(id) }
                }
            }
        }
        presenceHeartbeatJob?.cancel()
        presenceWriteJob?.cancel()
        workspaceAutoSyncJob?.cancel()
        focusTickerJob?.cancel()
        repository.dispose()
        super.onCleared()
    }

    fun selectTab(tab: AppTab) {
        controls.update { it.copy(selectedTab = tab) }
    }

    fun selectClassDay(isoDay: Int) {
        controls.update { it.copy(selectedClassDayIso = isoDay.coerceIn(1, 7)) }
    }

    fun setDueSortOrder(order: DueSortOrder) {
        controls.update { it.copy(dueSortOrder = order) }
    }

    fun setNotesSortOrder(order: NotesSortOrder) {
        controls.update { it.copy(notesSortOrder = order) }
    }

    fun setClassesSortOrder(order: ClassesSortOrder) {
        controls.update { it.copy(classesSortOrder = order) }
    }

    fun movePersonalNote(fromId: Long, toId: Long) {
        if (fromId == toId) return
        val visibleIds = uiState.value.filteredNotes.map { it.id }
        val existingOrder = controls.value.noteCustomOrder.toMutableList()
        // Ensure all currently visible notes are represented in customOrder
        visibleIds.forEach { id ->
            if (id !in existingOrder) existingOrder.add(id)
        }
        val fromIdx = existingOrder.indexOf(fromId)
        val toIdx = existingOrder.indexOf(toId)
        if (fromIdx == -1 || toIdx == -1 || fromIdx == toIdx) return
        val moved = existingOrder.removeAt(fromIdx)
        existingOrder.add(toIdx, moved)
        controls.update {
            it.copy(
                notesSortOrder = NotesSortOrder.CUSTOM,
                noteCustomOrder = existingOrder.toList()
            )
        }
        persistNoteOrder(existingOrder)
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

    fun connectWithToken(rawDomain: String, rawToken: String) {
        if (controls.value.isSyncing) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true, connectError = null, syncError = null) }
            try {
                val result = withTimeout(45_000L) {
                    repository.connectWithAccessToken(rawDomain, rawToken)
                }
                result.fold(
                    onSuccess = { summary ->
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                showConnectOverlay = false,
                                connectError = null,
                                syncError = null,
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
            val syncNowMillis = System.currentTimeMillis()
            val priorItems = runCatching { repository.academicItems.first() }.getOrDefault(uiState.value.allItems)
            val prevUnsubmittedDueTodayIds = if (priorItems.isNotEmpty()) {
                priorItems
                    .filter { !it.canvasSubmitted && DueDateFormatter.isDueTodayCalendarDay(it.dueAtMillis, syncNowMillis) }
                    .map { it.id }
                    .toSet()
            } else {
                emptySet()
            }
            controls.update { it.copy(isSyncing = true, connectError = null, syncError = null) }
            try {
                val result = withTimeout(45_000L) {
                    repository.syncNow()
                }
                result.fold(
                    onSuccess = { summary ->
                        val newlySubmittedDueToday = if (prevUnsubmittedDueTodayIds.isNotEmpty()) {
                            val updatedItems = runCatching { repository.academicItems.first() }.getOrDefault(emptyList())
                            updatedItems.any { nextIt ->
                                nextIt.id in prevUnsubmittedDueTodayIds &&
                                    nextIt.canvasSubmitted &&
                                    DueDateFormatter.isDueTodayCalendarDay(nextIt.dueAtMillis, syncNowMillis)
                            }
                        } else {
                            false
                        }
                        val fireConfetti = shouldTriggerCompletionConfetti(
                            prevPendingDueToday = 0,
                            nextPendingDueToday = 0,
                            nextTotalDueToday = 0,
                            newlySubmittedDueToday = newlySubmittedDueToday
                        )
                        controls.update {
                            val nextConfettiId = if (fireConfetti) it.confettiBurstEventId + 1L else it.confettiBurstEventId
                            if (silentOnSuccess) {
                                it.copy(
                                    isSyncing = false,
                                    connectError = null,
                                    syncError = null,
                                    confettiBurstEventId = nextConfettiId
                                )
                            } else {
                                it.copy(
                                    isSyncing = false,
                                    connectError = null,
                                    syncError = null,
                                    snackbarMessage = "Canvas up to date (${summary.itemCount} items)",
                                    snackbarActionLabel = null,
                                    snackbarEventId = it.snackbarEventId + 1L,
                                    confettiBurstEventId = nextConfettiId,
                                    pendingUndoAction = null
                                )
                            }
                        }
                        scheduleWorkspaceAutoSync()
                        DueTodayWidgetUpdater.refreshAllAsync(appContext)
                    },
                    onFailure = { error ->
                        val message = error.message ?: "Sync failed. Showing cached data."
                        controls.update {
                            it.copy(
                                isSyncing = false,
                                syncError = message,
                                snackbarMessage = message,
                                snackbarActionLabel = null,
                                snackbarEventId = it.snackbarEventId + 1L,
                                pendingUndoAction = null
                            )
                        }
                    }
                )
            } catch (e: TimeoutCancellationException) {
                val timeoutMessage = "Sync timed out. Showing your saved data."
                controls.update {
                    it.copy(
                        isSyncing = false,
                        syncError = timeoutMessage,
                        snackbarMessage = timeoutMessage,
                        snackbarActionLabel = null,
                        snackbarEventId = it.snackbarEventId + 1L,
                        pendingUndoAction = null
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
                val nowMillis = System.currentTimeMillis()
                val currentItems = runCatching { repository.academicItems.first() }.getOrDefault(uiState.value.allItems)
                val prevDueToday = currentItems.filter { DueDateFormatter.isDueTodayCalendarDay(it.dueAtMillis, nowMillis) }
                val prevPendingDueToday = prevDueToday.count { !it.isDone }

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
                val isItemDueToday = DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, nowMillis)
                val nextPendingDueToday = when {
                    !isItemDueToday -> prevPendingDueToday
                    markAsDue -> prevPendingDueToday + 1
                    else -> (prevPendingDueToday - 1).coerceAtLeast(0)
                }
                val fireConfetti = shouldTriggerCompletionConfetti(
                    prevPendingDueToday = prevPendingDueToday,
                    nextPendingDueToday = nextPendingDueToday,
                    nextTotalDueToday = prevDueToday.size,
                    isUndoOrMarkDue = markAsDue
                )
                flushPendingNoteDeletesNow()
                controls.update {
                    it.copy(
                        snackbarMessage = if (markAsDue) "Marked as due" else "Marked as done",
                        snackbarActionLabel = "Undo",
                        snackbarEventId = it.snackbarEventId + 1L,
                        confettiBurstEventId = if (fireConfetti) it.confettiBurstEventId + 1L else it.confettiBurstEventId,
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
    }

    fun refreshSelectedItemSubmission() {
        val current = uiState.value.selectedDetailItem ?: return
        refreshItemSubmissionInternal(current)
    }

    private fun refreshItemSubmissionInternal(item: AcademicItemEntity) {
        if (repository.accountMetadata.value.mode != com.example.data.security.ConnectionMode.CANVAS_API) return
        val isCanvasAssignment = item.id.startsWith("asgn_", ignoreCase = true) ||
            item.id.startsWith("assign_", ignoreCase = true)
        if (!isCanvasAssignment || item.courseId.toLongOrNull() == null) return

        submissionDetailRefreshJob?.cancel()
        submissionDetailRefreshJob = viewModelScope.launch {
            val wasUnsubmittedDueToday = !item.canvasSubmitted &&
                DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, System.currentTimeMillis())
            controls.update { it.copy(isLoadingSubmissionDetail = true) }
            try {
                repository.refreshAssignmentSubmissionDetails(item)
                if (wasUnsubmittedDueToday) {
                    val refreshed = runCatching {
                        repository.academicItems.first().firstOrNull { it.id == item.id }
                    }.getOrNull()
                    if (
                        refreshed != null &&
                        shouldTriggerCompletionConfetti(
                            prevPendingDueToday = 0,
                            nextPendingDueToday = 0,
                            nextTotalDueToday = 0,
                            newlySubmittedDueToday = refreshed.canvasSubmitted
                        )
                    ) {
                        controls.update { it.copy(confettiBurstEventId = it.confettiBurstEventId + 1L) }
                    }
                }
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
                searchQuery = "",
                statusFilter = ScheduleStatusFilter.ALL,
                selectedTab = AppTab.DUE_DATES
            )
        }
    }

    fun openClassAssignmentsInDueDates(session: ClassSessionEntity) {
        val matchedCourse = com.example.ui.util.GradeFormatter.findMatchingCourseForSessionAny(
            session = session,
            courses = uiState.value.courses
        )
        controls.update {
            if (matchedCourse != null) {
                it.copy(
                    selectedCourseId = matchedCourse.id,
                    searchQuery = "",
                    statusFilter = ScheduleStatusFilter.ALL,
                    selectedTab = AppTab.DUE_DATES
                )
            } else {
                it.copy(
                    selectedCourseId = null,
                    searchQuery = session.courseCode.ifBlank { session.className }.trim(),
                    statusFilter = ScheduleStatusFilter.ALL,
                    selectedTab = AppTab.DUE_DATES
                )
            }
        }
    }

    fun toggleAnnouncementsCollapsed() {
        val next = !controls.value.isAnnouncementsCollapsed
        persistAnnouncementsCollapsed(next)
        controls.update { it.copy(isAnnouncementsCollapsed = next) }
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
                    connectError = null,
                    syncError = null,
                    selectedCourseId = null,
                    selectedItemIdForDetail = null,
                    snackbarMessage = "Disconnected Canvas account",
                    snackbarActionLabel = null,
                    snackbarEventId = it.snackbarEventId + 1L,
                    pendingUndoAction = null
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
                flushPendingNoteDeletesNow()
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

    private suspend fun flushPendingNoteDeletesNow(excludingNoteId: Long? = null) {
        val idsToCommit = controls.value.pendingDeletedNoteIds.filter { it != excludingNoteId }
        if (idsToCommit.isEmpty()) return
        controls.update {
            it.copy(pendingDeletedNoteIds = it.pendingDeletedNoteIds - idsToCommit.toSet())
        }
        idsToCommit.forEach { id ->
            runCatching { repository.deletePersonalNote(id) }
        }
        scheduleWorkspaceAutoSync()
        DueTodayWidgetUpdater.refreshAllAsync(appContext)
    }

    fun deletePersonalNote(note: PersonalNoteEntity) {
        if (!inFlightNoteMutationIds.add(note.id)) return
        viewModelScope.launch {
            try {
                // Commit any earlier deferred deletion so rapid repeated deletes never drop commits
                flushPendingNoteDeletesNow(excludingNoteId = note.id)
                val shortTitle = note.title.trim().take(28).ifBlank { "note" }
                controls.update {
                    it.copy(
                        selectedNoteIdForDetail = if (it.selectedNoteIdForDetail == note.id) null else it.selectedNoteIdForDetail,
                        showAddEditNoteSheet = false,
                        editingNote = null,
                        pendingDeletedNoteIds = it.pendingDeletedNoteIds + note.id,
                        snackbarMessage = "Deleted \"$shortTitle\"",
                        snackbarActionLabel = "Undo",
                        snackbarEventId = it.snackbarEventId + 1L,
                        pendingUndoAction = PendingUndoAction.RestoreDeletedNote(note)
                    )
                }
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
                    controls.update {
                        it.copy(pendingDeletedNoteIds = it.pendingDeletedNoteIds - action.note.id)
                    }
                }
            }
            controls.update {
                it.copy(
                    snackbarMessage = "Restored",
                    snackbarActionLabel = null,
                    snackbarEventId = it.snackbarEventId + 1L,
                    pendingUndoAction = null
                )
            }
            scheduleWorkspaceAutoSync()
        }
    }

    fun clearSnackbar() {
        val pendingIds = controls.value.pendingDeletedNoteIds
        controls.update {
            it.copy(
                snackbarMessage = null,
                snackbarActionLabel = null,
                pendingUndoAction = null
            )
        }
        if (pendingIds.isNotEmpty()) {
            viewModelScope.launch {
                flushPendingNoteDeletesNow()
            }
        }
    }

    // --- Free Gemini Study Handoff (Prompt Prep + Official gemini.google.com) ---

    fun openGeminiHelper() {
        _geminiState.update { it.copy(isOpen = true) }
    }

    fun closeGeminiHelper() {
        _geminiState.update { it.copy(isOpen = false) }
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
                draftPrompt = prompt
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
                draftPrompt = prompt
            )
        }
    }

    fun openGeminiForNote(note: PersonalNoteEntity) {
        controls.update { it.copy(selectedNoteIdForDetail = null) }
        val prompt = StudyContextBuilder.buildNoteHelpPrompt(note)
        _geminiState.update {
            it.copy(
                isOpen = true,
                draftPrompt = prompt
            )
        }
    }

    // --- Admin Console (Active Users Presence) ---

    fun openAdminPresenceDialog() {
        if (!isVerifiedAdminSession()) return
        _geminiState.update { it.copy(showAdminPresenceDialog = true) }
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
                                adminPresenceError = null,
                                adminNeedsEmailVerification = false,
                                adminVerificationEmailSent = false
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

    fun closeAdminPresenceDialog() {
        _geminiState.update { it.copy(showAdminPresenceDialog = false) }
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
                            adminPresenceError = err.localizedMessage ?: "Could not send verification email."
                        )
                    }
                }
            )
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
}
