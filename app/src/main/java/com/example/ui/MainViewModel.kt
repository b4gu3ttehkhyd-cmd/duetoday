package com.example.ui

import android.graphics.Bitmap
import android.net.Uri
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.ai.ExtractedClassDraft
import com.example.ai.ScheduleScreenshotExtractor
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.data.repository.CanvasRepository
import com.example.data.repository.CloudSyncStatus
import com.example.data.security.AccountMetadata
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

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

enum class AppTab {
    TODAY,
    CLASSES,
    DUE_DATES,
    NOTES,
    ACCOUNT
}

enum class ScheduleStatusFilter {
    PENDING,
    ALL,
    DONE
}

enum class NotesFilter {
    ACTIVE,
    REMINDERS,
    PINNED,
    DONE
}

data class DueGroup(
    val bucket: DueBucket,
    val items: List<AcademicItemEntity>
)

private data class UiControlState(
    val selectedTab: AppTab = AppTab.TODAY,
    val selectedClassDayIso: Int = DueDateFormatter.currentIsoDayOfWeek(),
    val showConnectOverlay: Boolean = false,
    val isSyncing: Boolean = false,
    val connectError: String? = null,
    val snackbarMessage: String? = null,
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val selectedItemIdForDetail: String? = null,
    val showAddEditClassSheet: Boolean = false,
    val editingClassSession: ClassSessionEntity? = null,
    val notesFilter: NotesFilter = NotesFilter.ACTIVE,
    val showAddEditNoteSheet: Boolean = false,
    val editingNote: PersonalNoteEntity? = null
)

data class MainUiState(
    val signedInEmail: String = "",
    val signedInDisplayName: String = "",
    val cloudSyncStatus: CloudSyncStatus = CloudSyncStatus.Syncing,
    val account: AccountMetadata = AccountMetadata(),
    val courses: List<CourseEntity> = emptyList(),
    val allItems: List<AcademicItemEntity> = emptyList(),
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
    val searchQuery: String = "",
    val selectedCourseId: String? = null,
    val statusFilter: ScheduleStatusFilter = ScheduleStatusFilter.PENDING,
    val selectedDetailItem: AcademicItemEntity? = null,
    val showAddEditClassSheet: Boolean = false,
    val editingClassSession: ClassSessionEntity? = null,
    val showAddEditNoteSheet: Boolean = false,
    val editingNote: PersonalNoteEntity? = null
)

class MainViewModel(
    private val signedInEmail: String,
    private val signedInDisplayName: String,
    private val repository: CanvasRepository,
    private val scheduleExtractor: ScheduleScreenshotExtractor
) : ViewModel() {

    private val controls = MutableStateFlow(UiControlState())

    private val _screenshotImportState = MutableStateFlow<ScreenshotImportUiState>(ScreenshotImportUiState.Idle)
    val screenshotImportState: StateFlow<ScreenshotImportUiState> = _screenshotImportState.asStateFlow()

    private var lastImportUris: List<Uri> = emptyList()
    private var lastAutoSyncAttemptMillis: Long = 0L

    val uiState: StateFlow<MainUiState> = combine(
        combine(repository.accountMetadata, repository.cloudSyncStatus) { acc, syncStatus -> acc to syncStatus },
        repository.courses,
        repository.academicItems,
        combine(repository.classSessions, repository.personalNotes) { sessions, notes -> sessions to notes },
        controls
    ) { accountAndCloud, courses, items, sessionsAndNotes, ctrl ->
        val (account, cloudStatus) = accountAndCloud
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
        val activeNotesRemindersCount = activeNotes.count { it.remindAtMillis != null }
        val filteredNotes = when (ctrl.notesFilter) {
            NotesFilter.ACTIVE -> activeNotes
            NotesFilter.REMINDERS -> activeNotes.filter { it.remindAtMillis != null }
            NotesFilter.PINNED -> activeNotes.filter { it.isPinned }
            NotesFilter.DONE -> personalNotes.filter { it.isCompleted }
        }
        val todayPreviewNotes = activeNotes.take(4)

        val overdue = items.filter { item ->
            !item.isDone && (
                item.canvasMissing ||
                    (item.dueAtMillis != null && item.dueAtMillis < now)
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

        // Schedule / Due Dates filtering
        val query = ctrl.searchQuery.trim()
        val filteredItems = items.filter { item ->
            val matchesCourse = ctrl.selectedCourseId == null || item.courseId == ctrl.selectedCourseId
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

        val groupedMap = filteredItems.groupBy { item ->
            DueDateFormatter.classifyBucket(
                dueAtMillis = item.dueAtMillis,
                isDone = item.isDone,
                canvasMissing = item.canvasMissing,
                nowMillis = now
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

        MainUiState(
            signedInEmail = signedInEmail,
            signedInDisplayName = signedInDisplayName,
            cloudSyncStatus = cloudStatus,
            account = account,
            courses = courses,
            allItems = items,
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
            searchQuery = ctrl.searchQuery,
            selectedCourseId = ctrl.selectedCourseId,
            statusFilter = ctrl.statusFilter,
            selectedDetailItem = selectedDetail,
            showAddEditClassSheet = ctrl.showAddEditClassSheet,
            editingClassSession = ctrl.editingClassSession,
            showAddEditNoteSheet = ctrl.showAddEditNoteSheet,
            editingNote = ctrl.editingNote
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = MainUiState(
            signedInEmail = signedInEmail,
            signedInDisplayName = signedInDisplayName
        )
    )

    init {
        repository.startCloudSync(viewModelScope)
        viewModelScope.launch {
            repository.rescheduleRemindersInternal()
            // Auto-sync Canvas immediately whenever the app opens
            if (repository.accountMetadata.value.isConnected) {
                lastAutoSyncAttemptMillis = System.currentTimeMillis()
                syncCanvas(silentOnSuccess = true)
            }
        }
    }

    fun onAppResumed() {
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
    }

    fun syncCloudNow() {
        viewModelScope.launch {
            val result = repository.pushAllLocalToCloud()
            result.fold(
                onSuccess = {
                    controls.update { it.copy(snackbarMessage = "Synced to your Google account") }
                },
                onFailure = { error ->
                    controls.update {
                        it.copy(snackbarMessage = error.localizedMessage ?: "Cloud sync failed. Check your connection.")
                    }
                }
            )
        }
    }

    fun prepareForSignOut() {
        repository.stopCloudSync()
    }

    override fun onCleared() {
        repository.stopCloudSync()
        super.onCleared()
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

    fun connectWithToken(rawDomain: String, rawToken: String) {
        if (controls.value.isSyncing) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true, connectError = null) }
            val result = repository.connectWithAccessToken(rawDomain, rawToken)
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
        }
    }

    fun connectWithIcs(rawIcsUrl: String) {
        if (controls.value.isSyncing) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true, connectError = null) }
            val result = repository.connectWithIcsFeed(rawIcsUrl)
            result.fold(
                onSuccess = { summary ->
                    controls.update {
                        it.copy(
                            isSyncing = false,
                            showConnectOverlay = false,
                            connectError = null,
                            selectedTab = AppTab.TODAY,
                            snackbarMessage = "Synced ${summary.itemCount} calendar items"
                        )
                    }
                },
                onFailure = { error ->
                    controls.update {
                        it.copy(
                            isSyncing = false,
                            connectError = error.message ?: "Could not load Canvas calendar feed."
                        )
                    }
                }
            )
        }
    }

    fun syncCanvas(silentOnSuccess: Boolean = false) {
        if (controls.value.isSyncing || !repository.accountMetadata.value.isConnected) return
        viewModelScope.launch {
            controls.update { it.copy(isSyncing = true) }
            val result = repository.syncNow()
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
        }
    }

    fun toggleItemCompleted(item: AcademicItemEntity) {
        viewModelScope.launch {
            val nextCompleted = !item.localCompleted
            repository.toggleLocalCompleted(item.id, nextCompleted)
        }
    }

    fun openItemDetail(item: AcademicItemEntity) {
        controls.update { it.copy(selectedItemIdForDetail = item.id) }
    }

    fun closeItemDetail() {
        controls.update { it.copy(selectedItemIdForDetail = null) }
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
        viewModelScope.launch {
            repository.saveClassSessions(
                editingSessionId = editingSessionId,
                className = className,
                courseCode = courseCode,
                location = location,
                instructor = instructor,
                daysOfWeek = daysOfWeek,
                startMinuteOfDay = startMinuteOfDay,
                endMinuteOfDay = endMinuteOfDay,
                colorIndex = colorIndex,
                reminderEnabled = reminderEnabled,
                reminderMinutesBefore = reminderMinutesBefore
            )
            val firstDay = daysOfWeek.minOrNull() ?: controls.value.selectedClassDayIso
            controls.update {
                it.copy(
                    showAddEditClassSheet = false,
                    editingClassSession = null,
                    selectedClassDayIso = firstDay,
                    snackbarMessage = if (editingSessionId == null) {
                        "Added $className to your schedule"
                    } else {
                        "Updated $className"
                    }
                )
            }
        }
    }

    fun deleteClassSession(session: ClassSessionEntity) {
        viewModelScope.launch {
            repository.deleteClassSession(session.id)
            controls.update {
                it.copy(
                    showAddEditClassSheet = false,
                    editingClassSession = null,
                    snackbarMessage = "Removed ${session.className}"
                )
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
                    message = "Schedule scan timed out after 60 seconds. Try cropping closer to the timetable or scanning fewer screenshots at once.",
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
        colorIndex: Int
    ) {
        viewModelScope.launch {
            repository.savePersonalNote(
                editingId = editingNoteId,
                title = title,
                body = body,
                remindAtMillis = remindAtMillis,
                isPinned = isPinned,
                colorIndex = colorIndex
            )
            val msg = when {
                editingNoteId == null && remindAtMillis != null -> "Saved note & scheduled reminder"
                editingNoteId == null -> "Saved note"
                remindAtMillis != null -> "Updated note & reminder"
                else -> "Updated note"
            }
            controls.update {
                it.copy(
                    showAddEditNoteSheet = false,
                    editingNote = null,
                    snackbarMessage = msg
                )
            }
        }
    }

    fun toggleNoteCompleted(note: PersonalNoteEntity) {
        viewModelScope.launch {
            repository.toggleNoteCompleted(note)
        }
    }

    fun toggleNotePinned(note: PersonalNoteEntity) {
        viewModelScope.launch {
            repository.toggleNotePinned(note)
        }
    }

    fun deletePersonalNote(note: PersonalNoteEntity) {
        viewModelScope.launch {
            repository.deletePersonalNote(note.id)
            controls.update {
                it.copy(
                    showAddEditNoteSheet = false,
                    editingNote = null,
                    snackbarMessage = "Deleted note"
                )
            }
        }
    }

    fun clearSnackbar() {
        controls.update { it.copy(snackbarMessage = null) }
    }
}
