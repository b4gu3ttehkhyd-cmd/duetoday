package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.repository.CanvasRepository
import com.example.data.security.AccountMetadata
import com.example.data.security.SecureCredentialsStore
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class AppTab {
    TODAY,
    CLASSES,
    DUE_DATES,
    ACCOUNT
}

enum class ScheduleStatusFilter {
    PENDING,
    ALL,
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
    val editingClassSession: ClassSessionEntity? = null
)

data class MainUiState(
    val account: AccountMetadata = AccountMetadata(),
    val courses: List<CourseEntity> = emptyList(),
    val allItems: List<AcademicItemEntity> = emptyList(),
    val allClassSessions: List<ClassSessionEntity> = emptyList(),
    val todayClasses: List<ClassSessionEntity> = emptyList(),
    val selectedDayClasses: List<ClassSessionEntity> = emptyList(),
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
    val editingClassSession: ClassSessionEntity? = null
)

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val repository = CanvasRepository(
        context = application,
        database = DueTodayDatabase.getInstance(application),
        credentialsStore = SecureCredentialsStore(application)
    )

    private val controls = MutableStateFlow(UiControlState())

    val uiState: StateFlow<MainUiState> = combine(
        repository.accountMetadata,
        repository.courses,
        repository.academicItems,
        repository.classSessions,
        controls
    ) { account, courses, items, classSessions, ctrl ->
        val now = System.currentTimeMillis()
        val todayIso = DueDateFormatter.currentIsoDayOfWeek(now)

        val todayClasses = classSessions
            .filter { it.dayOfWeek == todayIso }
            .sortedBy { it.startMinuteOfDay }

        val selectedDayClasses = classSessions
            .filter { it.dayOfWeek == ctrl.selectedClassDayIso }
            .sortedBy { it.startMinuteOfDay }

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

        val hasEnteredApp = account.isConnected || account.onboardingSkipped || classSessions.isNotEmpty()
        val showConnect = !hasEnteredApp || ctrl.showConnectOverlay
        val selectedDetail = ctrl.selectedItemIdForDetail?.let { id -> items.firstOrNull { it.id == id } }

        MainUiState(
            account = account,
            courses = courses,
            allItems = items,
            allClassSessions = classSessions,
            todayClasses = todayClasses,
            selectedDayClasses = selectedDayClasses,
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
            editingClassSession = ctrl.editingClassSession
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = MainUiState()
    )

    init {
        viewModelScope.launch {
            repository.rescheduleRemindersInternal()
            val meta = repository.accountMetadata.value
            if (meta.isConnected) {
                val ageMillis = System.currentTimeMillis() - meta.lastSyncEpochMillis
                if (ageMillis > 15 * 60 * 1000L) {
                    syncCanvas(silentOnSuccess = true)
                }
            }
        }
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
        repository.setShowCompletedInToday(show)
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

    fun clearSnackbar() {
        controls.update { it.copy(snackbarMessage = null) }
    }
}
