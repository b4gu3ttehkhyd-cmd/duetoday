package com.example.widgets

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.os.Binder
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import androidx.compose.ui.graphics.toArgb
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.AppTab
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.CourseGradeDisplay
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeTier
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

/**
 * Provides natively scrollable [android.widget.ListView] rows for all list-based DueToday widgets
 * (Today Pulse, Class Timetable, Deadlines Checklist, Notes & To-Dos, and Grades Pulse) across
 * Samsung One UI Home and standard Android launchers.
 */
class DueTodayWidgetListService : RemoteViewsService() {

    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory {
        val appWidgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        )
        val kind = DueTodayWidgetKind.fromId(intent.getStringExtra(EXTRA_WIDGET_KIND))
        return DueTodayListFactory(applicationContext, appWidgetId, kind)
    }

    companion object {
        const val EXTRA_WIDGET_KIND = "com.example.widgets.EXTRA_WIDGET_KIND"
    }
}

private class DueTodayListFactory(
    private val context: Context,
    private val appWidgetId: Int,
    private val kind: DueTodayWidgetKind
) : RemoteViewsService.RemoteViewsFactory {

    private var config: WidgetStyleConfig = WidgetConfigStore.defaultConfigFor(kind)
    private var palette: ResolvedWidgetPalette = WidgetThemeResolver.resolve(context, config)
    private var nowMillis: Long = System.currentTimeMillis()
    private var nowMinute: Int = DueDateFormatter.currentMinuteOfDay(nowMillis)
    private var isTodayClassesLive: Boolean = true

    private var ownerUid: String? = null
    private var taskItems: List<AcademicItemEntity> = emptyList()
    private var classItems: List<ClassSessionEntity> = emptyList()
    private var noteItems: List<PersonalNoteEntity> = emptyList()
    private var gradeItems: List<Pair<CourseEntity, CourseGradeDisplay>> = emptyList()

    override fun onCreate() {
        // Initial load occurs in onDataSetChanged()
    }

    override fun onDataSetChanged() {
        val identityToken = Binder.clearCallingIdentity()
        try {
            val loadedConfig = WidgetConfigStore.loadForWidget(context, appWidgetId, kind)
            val loadedPalette = WidgetThemeResolver.resolve(context, loadedConfig)
            val snapshot = runBlocking(Dispatchers.IO) {
                runCatching { WidgetDataSnapshot.loadFromDevice(context) }.getOrNull()
            }

            config = loadedConfig
            palette = loadedPalette

            val verifiedUid = snapshot?.ownerUid?.takeIf { it.isNotBlank() }
            ownerUid = verifiedUid
            if (snapshot == null || verifiedUid == null) {
                taskItems = emptyList()
                classItems = emptyList()
                noteItems = emptyList()
                gradeItems = emptyList()
                return
            }

            nowMillis = snapshot.nowMillis
            nowMinute = snapshot.nowMinute

            when (kind) {
                DueTodayWidgetKind.TODAY_OVERVIEW -> {
                    taskItems = snapshot.todayPulseItems()
                }
                DueTodayWidgetKind.DEADLINES_LIST -> {
                    taskItems = snapshot.filteredDeadlines(loadedConfig).take(40)
                }
                DueTodayWidgetKind.CLASS_SCHEDULE -> {
                    val dayOffset = WidgetConfigStore.getClassDayOffset(context, appWidgetId, snapshot.nowMillis)
                    val selection = snapshot.visibleClassesForOffset(loadedConfig, dayOffset)
                    isTodayClassesLive = selection.isTodayLive
                    classItems = selection.sessions
                }
                DueTodayWidgetKind.PINNED_NOTES -> {
                    noteItems = snapshot.filteredNotes(loadedConfig).take(40)
                }
                DueTodayWidgetKind.GRADES_PULSE -> {
                    gradeItems = snapshot.gradedCourses(loadedConfig)
                }
                DueTodayWidgetKind.FOCUS_TIMER -> Unit
            }
        } finally {
            Binder.restoreCallingIdentity(identityToken)
        }
    }

    override fun onDestroy() {
        taskItems = emptyList()
        classItems = emptyList()
        noteItems = emptyList()
        gradeItems = emptyList()
    }

    override fun getCount(): Int = when (kind) {
        DueTodayWidgetKind.TODAY_OVERVIEW,
        DueTodayWidgetKind.DEADLINES_LIST -> taskItems.size
        DueTodayWidgetKind.CLASS_SCHEDULE -> classItems.size
        DueTodayWidgetKind.PINNED_NOTES -> noteItems.size
        DueTodayWidgetKind.GRADES_PULSE -> gradeItems.size
        DueTodayWidgetKind.FOCUS_TIMER -> 0
    }

    override fun getViewAt(position: Int): RemoteViews? {
        if (position < 0 || position >= count) return null
        return when (kind) {
            DueTodayWidgetKind.TODAY_OVERVIEW -> buildTaskRow(taskItems[position], compactSub = true)
            DueTodayWidgetKind.DEADLINES_LIST -> buildTaskRow(taskItems[position], compactSub = false)
            DueTodayWidgetKind.CLASS_SCHEDULE -> buildClassRow(classItems[position])
            DueTodayWidgetKind.PINNED_NOTES -> buildNoteRow(noteItems[position])
            DueTodayWidgetKind.GRADES_PULSE -> buildGradeRow(gradeItems[position])
            DueTodayWidgetKind.FOCUS_TIMER -> null
        }
    }

    private fun buildTaskRow(item: AcademicItemEntity, compactSub: Boolean): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_item_task)
        val isLate = DueDateFormatter.classifyBucket(
            dueAtMillis = item.dueAtMillis,
            isDone = item.isDone,
            canvasMissing = item.canvasMissing,
            nowMillis = nowMillis,
            isAllDay = item.isAllDay,
            itemType = item.itemType
        ) == DueBucket.OVERDUE
        val isPastDueLate = DueDateFormatter.isItemLate(item, nowMillis)

        val courseAccent = courseAccentColor(item.courseColorIndex).toArgb()
        val checkBmp = WidgetThemeResolver.renderCheckboxBitmap(
            context = context,
            checked = item.isDone,
            accentColor = if (compactSub) palette.accentColor else courseAccent,
            strokeColor = if (isLate) palette.urgentColor else if (compactSub) palette.secondaryTextColor else courseAccent
        )
        rv.setImageViewBitmap(R.id.widget_item_check, checkBmp)

        rv.setTextViewText(R.id.widget_item_title, item.title)
        rv.setTextColor(R.id.widget_item_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(12.2f))

        val subText = buildString {
            append(item.courseName.ifBlank { "Canvas" })
            when {
                item.canvasMissing && item.canvasGraded && !item.isDone ->
                    append(" · Graded · Missing")
                item.canvasMissing && !item.isDone ->
                    append(" · Missing")
                isPastDueLate ->
                    append(" · Late")
                !compactSub -> {
                    val pts = DueDateFormatter.formatPoints(item.pointsPossible)
                    if (pts != null) append(" · ").append(pts)
                }
            }
        }
        rv.setViewVisibility(
            R.id.widget_item_sub,
            if (subText.isNotBlank()) View.VISIBLE else View.GONE
        )
        rv.setTextViewText(R.id.widget_item_sub, subText)
        rv.setTextColor(
            R.id.widget_item_sub,
            if ((item.canvasMissing && !item.isDone) || isPastDueLate) palette.urgentColor else palette.secondaryTextColor
        )
        rv.setTextViewTextSize(R.id.widget_item_sub, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f))

        val badge = if (item.canvasMissing && !item.isDone) {
            "Missing"
        } else {
            DueDateFormatter.formatCountdownBadge(
                dueAtMillis = item.dueAtMillis,
                isAllDay = item.isAllDay,
                isDone = item.isDone,
                nowMillis = nowMillis
            )
        }
        rv.setViewVisibility(R.id.widget_item_badge, if (config.showBadges) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_item_badge, badge)
        rv.setTextColor(R.id.widget_item_badge, if (isLate) palette.urgentColor else palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_item_badge, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.2f))

        // Entire row checks off this exact task directly on the home screen with per-record auth token
        val uid = ownerUid.orEmpty()
        val fillInIntent = Intent().apply {
            putExtra(WidgetActionReceiver.EXTRA_LIST_ACTION, WidgetActionReceiver.ACTION_TOGGLE_ITEM)
            putExtra(WidgetActionReceiver.EXTRA_ITEM_ID, item.id)
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            if (uid.isNotBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = uid,
                        appWidgetId = appWidgetId,
                        kindId = kind.id,
                        action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                        targetId = item.id
                    )
                )
            }
        }
        rv.setOnClickFillInIntent(R.id.widget_item_root, fillInIntent)
        return rv
    }

    private fun buildClassRow(session: ClassSessionEntity): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_item_class)
        val dotColor = courseAccentColor(session.colorIndex).toArgb()
        rv.setImageViewBitmap(
            R.id.widget_item_dot,
            WidgetThemeResolver.renderColorDotBitmap(context, dotColor, sizeDp = 10)
        )

        val nameLine = if (session.location.isNotBlank()) {
            "${session.className} · ${session.location}"
        } else {
            session.className
        }
        rv.setTextViewText(R.id.widget_item_title, nameLine)
        rv.setTextColor(R.id.widget_item_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(12.2f))

        val timeRange = DueDateFormatter.formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay)
        rv.setTextViewText(R.id.widget_item_sub, timeRange)
        rv.setTextColor(R.id.widget_item_sub, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_sub, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.2f))

        if (isTodayClassesLive) {
            val (status, statusLabel) = DueDateFormatter.evaluateClassStatusToday(
                session.startMinuteOfDay,
                session.endMinuteOfDay,
                nowMinute
            )
            rv.setViewVisibility(R.id.widget_item_badge, if (config.showBadges) View.VISIBLE else View.GONE)
            rv.setTextViewText(R.id.widget_item_badge, statusLabel)
            rv.setTextColor(
                R.id.widget_item_badge,
                when (status) {
                    ClassLiveStatus.HAPPENING_NOW -> palette.successColor
                    ClassLiveStatus.STARTING_SOON -> palette.urgentColor
                    ClassLiveStatus.FINISHED -> palette.secondaryTextColor
                    ClassLiveStatus.UPCOMING -> palette.accentColor
                }
            )
        } else {
            rv.setViewVisibility(R.id.widget_item_badge, if (config.showBadges) View.VISIBLE else View.GONE)
            rv.setTextViewText(
                R.id.widget_item_badge,
                DueDateFormatter.formatMinuteOfDay(session.startMinuteOfDay)
            )
            rv.setTextColor(R.id.widget_item_badge, palette.accentColor)
        }
        rv.setTextViewTextSize(R.id.widget_item_badge, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.2f))

        val uid = ownerUid.orEmpty()
        val fillInIntent = Intent().apply {
            putExtra(WidgetActionReceiver.EXTRA_LIST_ACTION, WidgetActionReceiver.ACTION_OPEN_TAB)
            putExtra(WidgetActionReceiver.EXTRA_TARGET_TAB, AppTab.CLASSES.name)
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            if (uid.isNotBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = uid,
                        appWidgetId = appWidgetId,
                        kindId = kind.id,
                        action = WidgetActionReceiver.ACTION_OPEN_TAB,
                        targetId = AppTab.CLASSES.name
                    )
                )
            }
        }
        rv.setOnClickFillInIntent(R.id.widget_item_root, fillInIntent)
        return rv
    }

    private fun buildNoteRow(note: PersonalNoteEntity): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_item_note)
        val noteAccent = courseAccentColor(note.colorIndex).toArgb()
        val checkBmp = WidgetThemeResolver.renderCheckboxBitmap(
            context = context,
            checked = note.isCompleted,
            accentColor = noteAccent,
            strokeColor = noteAccent
        )
        rv.setImageViewBitmap(R.id.widget_item_check, checkBmp)

        rv.setTextViewText(R.id.widget_item_title, note.title)
        rv.setTextColor(R.id.widget_item_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(12.2f))

        val remSummary = com.example.reminders.NoteReminderSchedule.formatNoteScheduleSummary(note)
        val sub = buildString {
            if (note.isPinned) append("Pinned")
            if (remSummary != null) {
                if (isNotEmpty()) append(" · ")
                append(remSummary)
            } else if (note.body.isNotBlank() && isEmpty()) {
                append(note.body.lineSequence().firstOrNull().orEmpty())
            }
        }
        rv.setViewVisibility(
            R.id.widget_item_sub,
            if (config.showBadges && sub.isNotBlank()) View.VISIBLE else View.GONE
        )
        rv.setTextViewText(R.id.widget_item_sub, sub)
        rv.setTextColor(R.id.widget_item_sub, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_sub, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f))

        // Entire note row toggles Done right on the home screen with per-record auth token
        val uid = ownerUid.orEmpty()
        val fillInIntent = Intent().apply {
            putExtra(WidgetActionReceiver.EXTRA_LIST_ACTION, WidgetActionReceiver.ACTION_TOGGLE_NOTE)
            putExtra(WidgetActionReceiver.EXTRA_NOTE_ID, note.id)
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            if (uid.isNotBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = uid,
                        appWidgetId = appWidgetId,
                        kindId = kind.id,
                        action = WidgetActionReceiver.ACTION_TOGGLE_NOTE,
                        targetId = note.id.toString()
                    )
                )
            }
        }
        rv.setOnClickFillInIntent(R.id.widget_item_root, fillInIntent)
        return rv
    }

    private fun buildGradeRow(entry: Pair<CourseEntity, CourseGradeDisplay>): RemoteViews {
        val (course, gradeDisplay) = entry
        val rv = RemoteViews(context.packageName, R.layout.widget_item_grade)
        val dotColor = courseAccentColor(course.colorIndex).toArgb()
        rv.setImageViewBitmap(
            R.id.widget_item_dot,
            WidgetThemeResolver.renderColorDotBitmap(context, dotColor, sizeDp = 9)
        )

        rv.setTextViewText(R.id.widget_item_title, course.name)
        rv.setTextColor(R.id.widget_item_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_item_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(12.2f))

        val scoreLabel = if (config.showGradePercentages) {
            gradeDisplay.label
        } else {
            gradeDisplay.letterGrade ?: gradeDisplay.label
        }
        rv.setTextViewText(R.id.widget_item_badge, scoreLabel)
        val tierColor = when (gradeDisplay.tier) {
            GradeTier.HIGH -> palette.successColor
            GradeTier.GOOD -> palette.accentColor
            GradeTier.MODERATE -> if (palette.isDark) 0xFFF3C35F.toInt() else 0xFFB8760B.toInt()
            GradeTier.NEEDS_WORK -> palette.urgentColor
        }
        rv.setTextColor(R.id.widget_item_badge, tierColor)
        rv.setTextViewTextSize(R.id.widget_item_badge, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.8f))

        val uid = ownerUid.orEmpty()
        val fillInIntent = Intent().apply {
            putExtra(WidgetActionReceiver.EXTRA_LIST_ACTION, WidgetActionReceiver.ACTION_OPEN_TAB)
            putExtra(WidgetActionReceiver.EXTRA_TARGET_TAB, AppTab.ACCOUNT.name)
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            if (uid.isNotBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = uid,
                        appWidgetId = appWidgetId,
                        kindId = kind.id,
                        action = WidgetActionReceiver.ACTION_OPEN_TAB,
                        targetId = AppTab.ACCOUNT.name
                    )
                )
            }
        }
        rv.setOnClickFillInIntent(R.id.widget_item_root, fillInIntent)
        return rv
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long {
        if (position < 0 || position >= count) return position.toLong()
        return when (kind) {
            DueTodayWidgetKind.TODAY_OVERVIEW,
            DueTodayWidgetKind.DEADLINES_LIST -> taskItems[position].id.hashCode().toLong()
            DueTodayWidgetKind.CLASS_SCHEDULE -> classItems[position].id
            DueTodayWidgetKind.PINNED_NOTES -> noteItems[position].id
            DueTodayWidgetKind.GRADES_PULSE -> gradeItems[position].first.id.hashCode().toLong()
            DueTodayWidgetKind.FOCUS_TIMER -> position.toLong()
        }
    }

    override fun hasStableIds(): Boolean = true

    private fun scaledSp(baseSp: Float): Float = baseSp * config.textScale.multiplier
}
