package com.example.widgets

import android.content.Context
import androidx.compose.runtime.Immutable
import com.example.data.focus.FocusTimerStore
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.DueTodayDatabase
import com.example.data.local.PersonalNoteEntity
import com.example.data.security.SecureCredentialsStore
import com.example.ui.focus.FocusTimerUiState
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.CourseGradeDisplay
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter

/**
 * Unified snapshot of real live DueToday data used to populate all 6 home screen widgets
 * and the in-app live preview.
 */
@Immutable
data class WidgetDataSnapshot(
    val nowMillis: Long,
    val courses: List<CourseEntity>,
    val allItems: List<AcademicItemEntity>,
    val allClasses: List<ClassSessionEntity>,
    val allNotes: List<PersonalNoteEntity>,
    val focusState: FocusTimerUiState,
    val excludedGradeCourseIds: Set<String> = emptySet(),
    val ownerUid: String? = null
) {
    val todayIso: Int get() = DueDateFormatter.currentIsoDayOfWeek(nowMillis)
    val nowMinute: Int get() = DueDateFormatter.currentMinuteOfDay(nowMillis)

    val todayClasses: List<ClassSessionEntity>
        get() = allClasses
            .filter { it.dayOfWeek == todayIso }
            .sortedBy { it.startMinuteOfDay }

    val tomorrowClasses: List<ClassSessionEntity>
        get() {
            val tomorrowIso = if (todayIso == 7) 1 else todayIso + 1
            return allClasses
                .filter { it.dayOfWeek == tomorrowIso }
                .sortedBy { it.startMinuteOfDay }
        }

    val overdueItems: List<AcademicItemEntity>
        get() = allItems.filter { item ->
            !item.isDone && DueDateFormatter.classifyBucket(
                dueAtMillis = item.dueAtMillis,
                isDone = false,
                canvasMissing = item.canvasMissing,
                nowMillis = nowMillis,
                isAllDay = item.isAllDay,
                itemType = item.itemType
            ) == DueBucket.OVERDUE
        }

    val dueTodayPendingItems: List<AcademicItemEntity>
        get() = allItems.filter { item ->
            !item.isDone && DueDateFormatter.classifyBucket(
                dueAtMillis = item.dueAtMillis,
                isDone = false,
                canvasMissing = item.canvasMissing,
                nowMillis = nowMillis,
                isAllDay = item.isAllDay,
                itemType = item.itemType
            ) == DueBucket.TODAY
        }

    val dueTodayCompletedItems: List<AcademicItemEntity>
        get() = allItems.filter { item ->
            item.isDone && DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, nowMillis)
        }

    val thisWeekPendingCount: Int
        get() = allItems.count { item ->
            !item.isDone && DueDateFormatter.isWithinThisWeek(item.dueAtMillis, nowMillis)
        }

    val todayCompletionProgress: Float
        get() {
            val total = dueTodayPendingItems.size + dueTodayCompletedItems.size
            return if (total <= 0) 1f else dueTodayCompletedItems.size.toFloat() / total.toFloat()
        }

    fun filteredDeadlines(config: WidgetStyleConfig): List<AcademicItemEntity> {
        val base = allItems.filter { !it.isDone }
            .let { list ->
                val courseFilter = config.selectedCourseId
                if (!courseFilter.isNullOrBlank()) list.filter { it.courseId == courseFilter } else list
            }
        return when (config.deadlinesFilter) {
            DeadlinesWidgetFilter.OVERDUE_ONLY -> base.filter { item ->
                DueDateFormatter.classifyBucket(
                    item.dueAtMillis,
                    isDone = false,
                    canvasMissing = item.canvasMissing,
                    nowMillis = nowMillis,
                    isAllDay = item.isAllDay,
                    itemType = item.itemType
                ) == DueBucket.OVERDUE
            }
            DeadlinesWidgetFilter.OVERDUE_AND_TODAY -> base.filter { item ->
                val bucket = DueDateFormatter.classifyBucket(
                    item.dueAtMillis,
                    isDone = false,
                    canvasMissing = item.canvasMissing,
                    nowMillis = nowMillis,
                    isAllDay = item.isAllDay,
                    itemType = item.itemType
                )
                bucket == DueBucket.OVERDUE || bucket == DueBucket.TODAY
            }
            DeadlinesWidgetFilter.UPCOMING_7_DAYS -> base.filter { item ->
                val bucket = DueDateFormatter.classifyBucket(
                    item.dueAtMillis,
                    isDone = false,
                    canvasMissing = item.canvasMissing,
                    nowMillis = nowMillis,
                    isAllDay = item.isAllDay,
                    itemType = item.itemType
                )
                bucket == DueBucket.OVERDUE ||
                    bucket == DueBucket.TODAY ||
                    bucket == DueBucket.TOMORROW ||
                    bucket == DueBucket.THIS_WEEK
            }
            DeadlinesWidgetFilter.ALL_PENDING -> base
        }.sortedWith(
            compareBy<AcademicItemEntity> { it.dueAtMillis == null }
                .thenBy { it.dueAtMillis ?: Long.MAX_VALUE }
                .thenBy { it.title }
        )
    }

    fun todayPulseItems(): List<AcademicItemEntity> {
        val urgent = (overdueItems + dueTodayPendingItems).distinctBy { it.id }
        val urgentIds = urgent.map { it.id }.toSet()
        val upcomingRest = allItems
            .filter { !it.isDone && !urgentIds.contains(it.id) }
            .sortedWith(
                compareBy<AcademicItemEntity> { it.dueAtMillis == null }
                    .thenBy { it.dueAtMillis ?: Long.MAX_VALUE }
                    .thenBy { it.title }
            )
        return (urgent + upcomingRest).take(30)
    }

    fun visibleClasses(config: WidgetStyleConfig): Pair<String, List<ClassSessionEntity>> {
        val activeToday = if (config.showFinishedClasses) {
            todayClasses
        } else {
            todayClasses.filter { session ->
                DueDateFormatter.evaluateClassStatusToday(
                    session.startMinuteOfDay,
                    session.endMinuteOfDay,
                    nowMinute
                ).first != ClassLiveStatus.FINISHED
            }
        }
        if (activeToday.isNotEmpty()) {
            return DueDateFormatter.fullDayLabel(todayIso) to activeToday
        }
        if (config.previewTomorrowWhenDone && tomorrowClasses.isNotEmpty()) {
            val tomorrowIso = if (todayIso == 7) 1 else todayIso + 1
            return "Tomorrow · ${DueDateFormatter.shortDayLabel(tomorrowIso)}" to tomorrowClasses
        }
        return DueDateFormatter.fullDayLabel(todayIso) to emptyList()
    }

    data class ClassDaySelection(
        val fullDayHeader: String,
        val shortPillLabel: String,
        val isTodayLive: Boolean,
        val targetIsoDay: Int,
        val sessions: List<ClassSessionEntity>
    )

    fun visibleClassesForOffset(config: WidgetStyleConfig, dayOffset: Int): ClassDaySelection {
        if (dayOffset == 0) {
            val (label, list) = visibleClasses(config)
            val showingTomorrowAuto = label.startsWith("Tomorrow")
            val targetIso = if (showingTomorrowAuto) {
                if (todayIso == 7) 1 else todayIso + 1
            } else {
                todayIso
            }
            return ClassDaySelection(
                fullDayHeader = label,
                shortPillLabel = if (showingTomorrowAuto) "Tmrw" else "Today",
                isTodayLive = !showingTomorrowAuto,
                targetIsoDay = targetIso,
                sessions = list
            )
        }
        val targetIso = (((todayIso - 1 + dayOffset) % 7) + 7) % 7 + 1
        val dayClasses = allClasses
            .filter { it.dayOfWeek == targetIso }
            .sortedBy { it.startMinuteOfDay }
        val shortDay = DueDateFormatter.shortDayLabel(targetIso)
        val fullDay = DueDateFormatter.fullDayLabel(targetIso)
        val header = when (dayOffset) {
            1 -> "Tomorrow · $fullDay"
            -1 -> "Yesterday · $fullDay"
            else -> fullDay
        }
        val pill = when (dayOffset) {
            1 -> "Tmrw"
            -1 -> "Yest"
            else -> shortDay
        }
        return ClassDaySelection(
            fullDayHeader = header,
            shortPillLabel = pill,
            isTodayLive = false,
            targetIsoDay = targetIso,
            sessions = dayClasses
        )
    }

    fun filteredNotes(config: WidgetStyleConfig): List<PersonalNoteEntity> {
        val active = allNotes.filter { !it.isCompleted }
        val filtered = when (config.notesFilter) {
            NotesWidgetFilter.ALL_ACTIVE -> active
            NotesWidgetFilter.PINNED_ONLY -> active.filter { it.isPinned }
            NotesWidgetFilter.REMINDERS_ONLY -> active.filter {
                it.remindAtMillis != null || com.example.reminders.NoteReminderSchedule.isDailyRecurring(it)
            }
        }
        return filtered.sortedWith(
            compareByDescending<PersonalNoteEntity> { it.isPinned }
                .thenBy { com.example.reminders.NoteReminderSchedule.effectiveDisplayTriggerMillis(it, nowMillis) == null }
                .thenBy { com.example.reminders.NoteReminderSchedule.effectiveDisplayTriggerMillis(it, nowMillis) ?: Long.MAX_VALUE }
                .thenByDescending { it.updatedAtMillis }
        )
    }

    fun gradedCourses(config: WidgetStyleConfig? = null): List<Pair<CourseEntity, CourseGradeDisplay>> {
        val excluded = config?.excludedGradeCourseIds ?: excludedGradeCourseIds
        return courses
            .filter { !excluded.contains(it.id) }
            .mapNotNull { course ->
                GradeFormatter.formatCourseGrade(course)?.let { course to it }
            }
    }

    fun overallAverageScore(config: WidgetStyleConfig? = null): Double? {
        val excluded = config?.excludedGradeCourseIds ?: excludedGradeCourseIds
        val scores = courses
            .filter { !excluded.contains(it.id) }
            .mapNotNull { it.currentScore?.takeIf { s -> !s.isNaN() && !s.isInfinite() && s >= 0.0 } }
        return if (scores.isEmpty()) null else scores.average()
    }

    companion object {
        fun emptySignedOut(nowMillis: Long = System.currentTimeMillis()): WidgetDataSnapshot =
            WidgetDataSnapshot(
                nowMillis = nowMillis,
                courses = emptyList(),
                allItems = emptyList(),
                allClasses = emptyList(),
                allNotes = emptyList(),
                focusState = FocusTimerUiState(),
                excludedGradeCourseIds = emptySet(),
                ownerUid = null
            )

        suspend fun loadFromDevice(context: Context): WidgetDataSnapshot {
            val appContext = context.applicationContext
            val now = System.currentTimeMillis()
            val verifiedUid = WidgetActionAuth.resolveVerifiedOwnerUid(appContext)
                ?: return emptySignedOut(now)
            val db = DueTodayDatabase.getInstance(appContext)
            val focusStore = FocusTimerStore(appContext)
            val credentialsStore = SecureCredentialsStore(appContext)
            return WidgetDataSnapshot(
                nowMillis = now,
                courses = db.canvasDao().getAllCoursesOnce(),
                allItems = db.canvasDao().getAllItemsOnce(),
                allClasses = db.classScheduleDao().getAllSessionsOnce(),
                allNotes = db.personalNoteDao().getAllNotesOnce(),
                focusState = focusStore.loadState(now),
                excludedGradeCourseIds = credentialsStore.metadata.value.excludedGradeCourseIds,
                ownerUid = verifiedUid
            )
        }
    }
}
