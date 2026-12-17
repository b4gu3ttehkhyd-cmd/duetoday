package com.example.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.annotation.ColorInt
import com.example.MainActivity
import com.example.R
import com.example.ui.AppTab
import com.example.ui.focus.FocusMode
import com.example.ui.util.DueDateFormatter
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Builds customized, natively scrollable, interactive [RemoteViews] for all 6 DueToday widgets.
 * Optimized for Samsung One UI Home, Galaxy S / Z Fold / Z Flip Cover Screen / Galaxy Tab.
 *
 * IMPORTANT: Never attaches an app-launch click listener to `android.R.id.background`, so
 * scrolling, checking off rows, switching days/filters, and controlling the Focus Timer work
 * directly on the home screen without accidentally opening the app.
 */
object WidgetRenderer {

    const val EXTRA_WIDGET_LAUNCH_TAB = "com.example.widgets.EXTRA_LAUNCH_TAB"
    const val EXTRA_WIDGET_QUICK_ACTION = "com.example.widgets.EXTRA_QUICK_ACTION"
    const val QUICK_ACTION_ADD_NOTE = "add_note"
    const val QUICK_ACTION_WIDGET_STUDIO = "widget_studio"

    fun buildRemoteViews(
        context: Context,
        appWidgetId: Int,
        kind: DueTodayWidgetKind,
        config: WidgetStyleConfig,
        snapshot: WidgetDataSnapshot,
        options: Bundle? = null
    ): RemoteViews {
        val widthDp = resolveWidgetWidthDp(options, kind)
        val heightDp = resolveWidgetHeightDp(options, kind)
        val palette = WidgetThemeResolver.resolve(context, config)

        return when (kind) {
            DueTodayWidgetKind.TODAY_OVERVIEW -> buildTodayOverview(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
            DueTodayWidgetKind.CLASS_SCHEDULE -> buildClassSchedule(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
            DueTodayWidgetKind.DEADLINES_LIST -> buildDeadlinesList(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
            DueTodayWidgetKind.FOCUS_TIMER -> buildFocusTimer(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
            DueTodayWidgetKind.PINNED_NOTES -> buildPinnedNotes(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
            DueTodayWidgetKind.GRADES_PULSE -> buildGradesPulse(
                context, appWidgetId, config, palette, snapshot, widthDp, heightDp
            )
        }
    }

    private fun resolveWidgetWidthDp(options: Bundle?, kind: DueTodayWidgetKind): Int {
        val minW = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
        if (minW > 40) return minW
        return when (kind) {
            DueTodayWidgetKind.PINNED_NOTES -> 180
            else -> 320
        }
    }

    private fun resolveWidgetHeightDp(options: Bundle?, kind: DueTodayWidgetKind): Int {
        val minH = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0
        if (minH > 40) return minH
        return when (kind) {
            DueTodayWidgetKind.FOCUS_TIMER -> 96
            DueTodayWidgetKind.DEADLINES_LIST -> 240
            else -> 165
        }
    }

    private fun applyBaseSurface(
        context: Context,
        rv: RemoteViews,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        widthDp: Int,
        heightDp: Int
    ) {
        val bgBitmap = WidgetThemeResolver.renderBackgroundBitmap(
            context = context,
            config = config,
            palette = palette,
            widthDp = widthDp,
            heightDp = heightDp
        )
        rv.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)

        val padPx = dpToPx(context, config.density.paddingDp)
        rv.setViewPadding(R.id.widget_content_root, padPx, padPx, padPx, padPx)
    }

    private fun bindScrollableList(
        context: Context,
        rv: RemoteViews,
        appWidgetId: Int,
        kind: DueTodayWidgetKind
    ) {
        val adapterIntent = Intent(context, DueTodayWidgetListService::class.java).apply {
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(DueTodayWidgetListService.EXTRA_WIDGET_KIND, kind.id)
            // Unique URI so Android AppWidgetService maintains an isolated RemoteViewsFactory per widget
            data = Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
        }
        rv.setRemoteAdapter(R.id.widget_list_view, adapterIntent)
        rv.setEmptyView(R.id.widget_list_view, R.id.widget_empty_text)

        // Explicit mutable broadcast PendingIntent template for Android 14+ compliance
        val templateIntent = Intent(context, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_LIST_ITEM_CLICK
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            data = Uri.parse("duetoday://list_template/$appWidgetId/${kind.id}")
        }
        val mutableFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val templatePendingIntent = PendingIntent.getBroadcast(
            context,
            400_000 + appWidgetId * 13 + kind.ordinal,
            templateIntent,
            mutableFlags
        )
        rv.setPendingIntentTemplate(R.id.widget_list_view, templatePendingIntent)
    }

    private fun applyIconTint(rv: RemoteViews, viewId: Int, @ColorInt color: Int) {
        rv.setInt(viewId, "setColorFilter", color)
    }

    private fun scaledSp(baseSp: Float, config: WidgetStyleConfig): Float {
        return baseSp * config.textScale.multiplier
    }

    private fun dpToPx(context: Context, dp: Int): Int {
        return (dp * context.resources.displayMetrics.density).roundToInt()
    }

    // ------------------------------------------------------------------------
    // 1. TODAY PULSE WIDGET (Scrollable tasks + interactive check-off)
    // ------------------------------------------------------------------------
    private fun buildTodayOverview(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_today_overview)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        val isNarrow = widthDp < 210

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, DueDateFormatter.formatHeaderDate(snapshot.nowMillis).uppercase())
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Today's Pulse")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        // Only tapping the header title or stat tiles opens DueToday
        rv.setOnClickPendingIntent(
            R.id.widget_header_title_group,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 1, AppTab.TODAY)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_progress_ring_group,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 2, AppTab.TODAY)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_stat_classes_col,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 3, AppTab.CLASSES)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_stat_due_col,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 4, AppTab.DUE_DATES)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_stat_overdue_col,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 5, AppTab.DUE_DATES)
        )

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 6,
                action = WidgetActionReceiver.ACTION_REFRESH_ALL,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.TODAY_OVERVIEW,
                ownerUid = snapshot.ownerUid,
                tag = "today_refresh"
            )
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        // Progress ring & stats
        val progress = snapshot.todayCompletionProgress
        val pct = (progress * 100f).roundToInt()
        val ringBitmap = WidgetThemeResolver.renderProgressRingBitmap(
            context = context,
            progress = progress,
            activeColor = if (snapshot.overdueItems.isNotEmpty()) palette.urgentColor else palette.accentColor,
            trackColor = palette.dividerColor,
            sizeDp = 44,
            strokeDp = 5f
        )
        rv.setImageViewBitmap(R.id.widget_progress_ring, ringBitmap)
        rv.setTextViewText(R.id.widget_progress_percent, "$pct%")
        rv.setTextColor(R.id.widget_progress_percent, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_progress_percent, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))

        rv.setTextViewText(R.id.widget_stat_classes_val, snapshot.todayClasses.size.toString())
        rv.setTextColor(R.id.widget_stat_classes_val, palette.primaryTextColor)
        rv.setTextColor(R.id.widget_stat_classes_lbl, palette.secondaryTextColor)

        rv.setTextViewText(R.id.widget_stat_due_val, snapshot.dueTodayPendingItems.size.toString())
        rv.setTextColor(R.id.widget_stat_due_val, palette.accentColor)
        rv.setTextColor(R.id.widget_stat_due_lbl, palette.secondaryTextColor)

        val overdueCount = snapshot.overdueItems.size
        rv.setViewVisibility(R.id.widget_stat_overdue_col, if (isNarrow) View.GONE else View.VISIBLE)
        rv.setTextViewText(R.id.widget_stat_overdue_val, overdueCount.toString())
        rv.setTextColor(
            R.id.widget_stat_overdue_val,
            if (overdueCount > 0) palette.urgentColor else palette.successColor
        )
        rv.setTextColor(R.id.widget_stat_overdue_lbl, palette.secondaryTextColor)

        rv.setTextViewText(R.id.widget_empty_text, "All clear for today — tap to plan ahead")
        rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_empty_text,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 7, AppTab.TODAY)
        )

        bindScrollableList(context, rv, appWidgetId, DueTodayWidgetKind.TODAY_OVERVIEW)
        return rv
    }

    // ------------------------------------------------------------------------
    // 2. CLASS TIMETABLE WIDGET (Scrollable classes + interactive < Day > switcher)
    // ------------------------------------------------------------------------
    private fun buildClassSchedule(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_class_schedule)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        val dayOffset = WidgetConfigStore.getClassDayOffset(context, appWidgetId, snapshot.nowMillis)
        val selection = snapshot.visibleClassesForOffset(config, dayOffset)

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, selection.fullDayHeader.uppercase())
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Class Timetable")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        rv.setOnClickPendingIntent(
            R.id.widget_header_title_group,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 10, AppTab.CLASSES)
        )

        // Interactive Day Switcher (< Today >) right on the home screen!
        rv.setTextViewText(R.id.widget_day_pill, selection.shortPillLabel)
        rv.setTextColor(R.id.widget_day_pill, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_day_pill, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.8f, config))
        applyIconTint(rv, R.id.widget_btn_prev_day, palette.primaryTextColor)
        applyIconTint(rv, R.id.widget_btn_next_day, palette.primaryTextColor)

        rv.setOnClickPendingIntent(
            R.id.widget_btn_prev_day,
            createDayShiftBroadcastIntent(context, appWidgetId, snapshot.ownerUid, delta = -1)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_day_pill,
            createDayShiftBroadcastIntent(context, appWidgetId, snapshot.ownerUid, delta = 0)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_next_day,
            createDayShiftBroadcastIntent(context, appWidgetId, snapshot.ownerUid, delta = +1)
        )

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        rv.setTextViewText(
            R.id.widget_empty_text,
            "No classes scheduled for ${selection.fullDayHeader}"
        )
        rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_empty_text,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 11, AppTab.CLASSES)
        )

        bindScrollableList(context, rv, appWidgetId, DueTodayWidgetKind.CLASS_SCHEDULE)
        return rv
    }

    // ------------------------------------------------------------------------
    // 3. DEADLINES CHECKLIST WIDGET (Scrollable + tap row to check off + filter cycle pill)
    // ------------------------------------------------------------------------
    private fun buildDeadlinesList(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_deadlines_list)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        val items = snapshot.filteredDeadlines(config)
        val courseLabel = config.selectedCourseId?.let { cid ->
            snapshot.courses.firstOrNull { it.id == cid }?.name
        }

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(
            R.id.widget_eyebrow,
            (courseLabel ?: config.deadlinesFilter.label).uppercase()
        )
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Deadlines")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        rv.setOnClickPendingIntent(
            R.id.widget_header_title_group,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 20, AppTab.DUE_DATES)
        )

        // Interactive Filter Cycle Pill (cycles Overdue+Today -> 7d -> All -> Overdue directly!)
        val filterShort = when (config.deadlinesFilter) {
            DeadlinesWidgetFilter.OVERDUE_AND_TODAY -> "Today"
            DeadlinesWidgetFilter.UPCOMING_7_DAYS -> "7d"
            DeadlinesWidgetFilter.ALL_PENDING -> "All"
            DeadlinesWidgetFilter.OVERDUE_ONLY -> "Late"
        }
        val pillBg = WidgetThemeResolver.renderRoundedPillBitmap(
            context = context,
            fillColor = palette.cardSurfaceColor,
            strokeColor = palette.borderColor,
            widthDp = 82,
            heightDp = 30,
            cornerRadiusDp = 15
        )
        rv.setImageViewBitmap(R.id.widget_filter_pill_bg, pillBg)
        rv.setTextViewText(R.id.widget_filter_pill_text, "$filterShort · ${items.size} ▾")
        rv.setTextColor(R.id.widget_filter_pill_text, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_filter_pill_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.2f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_filter_pill,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 21,
                action = WidgetActionReceiver.ACTION_CYCLE_DEADLINES_FILTER,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.DEADLINES_LIST,
                ownerUid = snapshot.ownerUid,
                tag = "cycle_dl_filter"
            )
        )

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 22,
                action = WidgetActionReceiver.ACTION_REFRESH_ALL,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.DEADLINES_LIST,
                ownerUid = snapshot.ownerUid,
                tag = "dl_refresh"
            )
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        rv.setTextViewText(
            R.id.widget_empty_text,
            "All caught up for ${config.deadlinesFilter.label.lowercase()}!"
        )
        rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_empty_text,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 23, AppTab.DUE_DATES)
        )

        bindScrollableList(context, rv, appWidgetId, DueTodayWidgetKind.DEADLINES_LIST)
        return rv
    }

    // ------------------------------------------------------------------------
    // 4. FOCUS TIMER WIDGET (In-place Play/Pause, Reset, Mode switch, +5m)
    // ------------------------------------------------------------------------
    private fun buildFocusTimer(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_focus_timer)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        val focus = snapshot.focusState
        val isNarrow = widthDp < 210

        val ringColor = when (focus.mode) {
            FocusMode.FOCUS -> palette.accentColor
            FocusMode.SHORT_BREAK, FocusMode.LONG_BREAK -> palette.successColor
        }
        rv.setViewVisibility(R.id.widget_focus_ring_box, if (isNarrow) View.GONE else View.VISIBLE)
        val ringBmp = WidgetThemeResolver.renderProgressRingBitmap(
            context = context,
            progress = if (focus.isRunning) focus.progressFraction.coerceAtLeast(0.08f) else focus.progressFraction,
            activeColor = ringColor,
            trackColor = palette.dividerColor,
            sizeDp = 46,
            strokeDp = 5f
        )
        rv.setImageViewBitmap(R.id.widget_focus_ring, ringBmp)
        rv.setTextViewText(R.id.widget_focus_sessions_badge, "${focus.completedFocusSessionsToday}")
        rv.setTextColor(R.id.widget_focus_sessions_badge, palette.primaryTextColor)

        // Only tapping the ring or bottom task subtitle opens Focus tab
        rv.setOnClickPendingIntent(
            R.id.widget_focus_ring_box,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 30, AppTab.FOCUS)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_focus_task_label,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 31, AppTab.FOCUS)
        )

        // Interactive Mode Cycle label (FOCUS ▾ -> SHORT ▾ -> LONG ▾ directly on home screen!)
        val modeText = buildString {
            append(focus.mode.shortLabel.uppercase())
            append(" ▾")
            if (config.showBadges && focus.isRunning) {
                append(" · LIVE")
            }
        }
        rv.setTextViewText(R.id.widget_focus_mode_label, modeText)
        rv.setTextColor(R.id.widget_focus_mode_label, ringColor)
        rv.setTextViewTextSize(R.id.widget_focus_mode_label, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_focus_mode_label,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 32,
                action = WidgetActionReceiver.ACTION_FOCUS_CYCLE_MODE,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.FOCUS_TIMER,
                ownerUid = snapshot.ownerUid,
                tag = "focus_cycle_mode"
            )
        )

        // Interactive +5m chip
        rv.setViewVisibility(R.id.widget_focus_plus5_btn, if (isNarrow) View.GONE else View.VISIBLE)
        rv.setTextColor(R.id.widget_focus_plus5_btn, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_focus_plus5_btn, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_focus_plus5_btn,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 33,
                action = WidgetActionReceiver.ACTION_FOCUS_ADD_5M,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.FOCUS_TIMER,
                ownerUid = snapshot.ownerUid,
                tag = "focus_add_5m"
            )
        )

        // Live countdown Chronometer when running (API 24+ natively supports setChronometerCountDown)
        val endAt = focus.endAtEpochMillis
        if (focus.isRunning && endAt != null && endAt > snapshot.nowMillis) {
            val remainingMs = (endAt - snapshot.nowMillis).coerceAtLeast(1_000L)
            val baseElapsed = SystemClock.elapsedRealtime() + remainingMs
            rv.setViewVisibility(R.id.widget_focus_chronometer, View.VISIBLE)
            rv.setViewVisibility(R.id.widget_focus_time_static, View.GONE)
            rv.setChronometer(R.id.widget_focus_chronometer, baseElapsed, null, true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                rv.setChronometerCountDown(R.id.widget_focus_chronometer, true)
            }
            rv.setTextColor(R.id.widget_focus_chronometer, palette.primaryTextColor)
            rv.setTextViewTextSize(R.id.widget_focus_chronometer, TypedValue.COMPLEX_UNIT_SP, scaledSp(21f, config))
            // Tapping the timer digits itself also toggles pause/resume!
            rv.setOnClickPendingIntent(
                R.id.widget_focus_chronometer,
                createActionBroadcastIntent(
                    context = context,
                    requestCode = appWidgetId * 31 + 34,
                    action = WidgetActionReceiver.ACTION_FOCUS_TOGGLE,
                    appWidgetId = appWidgetId,
                    kind = DueTodayWidgetKind.FOCUS_TIMER,
                    ownerUid = snapshot.ownerUid,
                    tag = "focus_chrono_toggle"
                )
            )
        } else {
            rv.setViewVisibility(R.id.widget_focus_chronometer, View.GONE)
            rv.setViewVisibility(R.id.widget_focus_time_static, View.VISIBLE)
            rv.setTextViewText(R.id.widget_focus_time_static, formatTimerMmSs(focus.remainingMillis))
            rv.setTextColor(R.id.widget_focus_time_static, palette.primaryTextColor)
            rv.setTextViewTextSize(R.id.widget_focus_time_static, TypedValue.COMPLEX_UNIT_SP, scaledSp(21f, config))
            rv.setOnClickPendingIntent(
                R.id.widget_focus_time_static,
                createActionBroadcastIntent(
                    context = context,
                    requestCode = appWidgetId * 31 + 35,
                    action = WidgetActionReceiver.ACTION_FOCUS_TOGGLE,
                    appWidgetId = appWidgetId,
                    kind = DueTodayWidgetKind.FOCUS_TIMER,
                    ownerUid = snapshot.ownerUid,
                    tag = "focus_static_toggle"
                )
            )
        }

        val taskSubtitle = focus.linkedTaskTitle.ifBlank {
            "${focus.completedFocusSessionsToday} sessions · ${focus.focusedMinutesToday} min focused"
        }
        rv.setTextViewText(R.id.widget_focus_task_label, taskSubtitle)
        rv.setTextColor(R.id.widget_focus_task_label, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_focus_task_label, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))

        // Large 46dp interactive Start/Pause button
        val toggleBg = WidgetThemeResolver.renderRoundedPillBitmap(
            context = context,
            fillColor = ringColor,
            strokeColor = if (palette.isDark) 0x55FFFFFF else 0x26000000,
            widthDp = 46,
            heightDp = 46,
            cornerRadiusDp = 23
        )
        rv.setImageViewBitmap(R.id.widget_focus_toggle_bg, toggleBg)
        rv.setImageViewResource(
            R.id.widget_focus_toggle_icon,
            if (focus.isRunning) R.drawable.ic_widget_pause else R.drawable.ic_widget_play
        )
        applyIconTint(rv, R.id.widget_focus_toggle_icon, palette.onAccentColor)
        rv.setOnClickPendingIntent(
            R.id.widget_focus_toggle_btn,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 36,
                action = WidgetActionReceiver.ACTION_FOCUS_TOGGLE,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.FOCUS_TIMER,
                ownerUid = snapshot.ownerUid,
                tag = "focus_toggle_btn"
            )
        )

        rv.setViewVisibility(
            R.id.widget_focus_reset_btn,
            if (config.showQuickActions && !isNarrow) View.VISIBLE else View.GONE
        )
        applyIconTint(rv, R.id.widget_focus_reset_btn, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_focus_reset_btn,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 37,
                action = WidgetActionReceiver.ACTION_FOCUS_RESET,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.FOCUS_TIMER,
                ownerUid = snapshot.ownerUid,
                tag = "focus_reset_btn"
            )
        )

        rv.setViewVisibility(
            R.id.widget_btn_settings,
            if (config.showQuickActions && !isNarrow) View.VISIBLE else View.GONE
        )
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        return rv
    }

    // ------------------------------------------------------------------------
    // 5. PINNED NOTES & QUICK REMINDERS WIDGET (Scrollable + tap row to check off + filter cycle)
    // ------------------------------------------------------------------------
    private fun buildPinnedNotes(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_pinned_notes)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        // Eyebrow cycles Notes filter in-place; Title opens Notes tab (no overlapping parent click)
        rv.setTextViewText(R.id.widget_eyebrow, "${config.notesFilter.label.uppercase()} ▾")
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_eyebrow,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 40,
                action = WidgetActionReceiver.ACTION_CYCLE_NOTES_FILTER,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.PINNED_NOTES,
                ownerUid = snapshot.ownerUid,
                tag = "cycle_notes_filter"
            )
        )

        rv.setTextViewText(R.id.widget_title, "Notes")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_title,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 41, AppTab.NOTES)
        )

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_add_note, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_add_note, palette.accentColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_add_note,
            createLaunchAppPendingIntent(
                context = context,
                requestCode = appWidgetId * 31 + 42,
                tab = AppTab.NOTES,
                quickAction = QUICK_ACTION_ADD_NOTE
            )
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        rv.setTextViewText(R.id.widget_empty_text, "No notes yet — tap + to capture a quick reminder")
        rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_empty_text,
            createLaunchAppPendingIntent(
                context = context,
                requestCode = appWidgetId * 31 + 43,
                tab = AppTab.NOTES,
                quickAction = QUICK_ACTION_ADD_NOTE
            )
        )

        bindScrollableList(context, rv, appWidgetId, DueTodayWidgetKind.PINNED_NOTES)
        return rv
    }

    // ------------------------------------------------------------------------
    // 6. GRADES & GPA PULSE WIDGET (Scrollable courses + tap Avg pill to toggle % vs Letter)
    // ------------------------------------------------------------------------
    private fun buildGradesPulse(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        snapshot: WidgetDataSnapshot,
        widthDp: Int,
        heightDp: Int
    ): RemoteViews {
        val rv = RemoteViews(context.packageName, R.layout.widget_grades_pulse)
        applyBaseSurface(context, rv, config, palette, widthDp, heightDp)

        val avg = snapshot.overallAverageScore(config)

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, "CANVAS GRADES")
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Class Grades")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_header_title_group,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 50, AppTab.ACCOUNT)
        )

        if (config.showOverallAverage && avg != null) {
            rv.setViewVisibility(R.id.widget_grades_avg_pill, View.VISIBLE)
            val pillBg = WidgetThemeResolver.renderRoundedPillBitmap(
                context = context,
                fillColor = palette.cardSurfaceColor,
                strokeColor = palette.borderColor,
                widthDp = 82,
                heightDp = 30,
                cornerRadiusDp = 15
            )
            rv.setImageViewBitmap(R.id.widget_grades_avg_pill_bg, pillBg)
            val avgLabel = if (config.showGradePercentages) {
                String.format(Locale.US, "Avg %.1f%%", avg)
            } else {
                "Letters"
            }
            rv.setTextViewText(R.id.widget_grades_avg_text, avgLabel)
            rv.setTextColor(R.id.widget_grades_avg_text, palette.successColor)
            rv.setTextViewTextSize(R.id.widget_grades_avg_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))
            rv.setOnClickPendingIntent(
                R.id.widget_grades_avg_pill,
                createActionBroadcastIntent(
                    context = context,
                    requestCode = appWidgetId * 31 + 51,
                    action = WidgetActionReceiver.ACTION_TOGGLE_GRADES_PCT,
                    appWidgetId = appWidgetId,
                    kind = DueTodayWidgetKind.GRADES_PULSE,
                    ownerUid = snapshot.ownerUid,
                    tag = "toggle_grades_pct"
                )
            )
        } else {
            rv.setViewVisibility(R.id.widget_grades_avg_pill, View.GONE)
        }

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(
                context = context,
                requestCode = appWidgetId * 31 + 52,
                action = WidgetActionReceiver.ACTION_REFRESH_ALL,
                appWidgetId = appWidgetId,
                kind = DueTodayWidgetKind.GRADES_PULSE,
                ownerUid = snapshot.ownerUid,
                tag = "grades_refresh"
            )
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        val emptyMessage = if (snapshot.courses.isNotEmpty() && snapshot.gradedCourses(config).isEmpty()) {
            "No counted classes — tap settings to enable class grades"
        } else {
            "Link Canvas in Account to display live class grades"
        }
        rv.setTextViewText(R.id.widget_empty_text, emptyMessage)
        rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        rv.setOnClickPendingIntent(
            R.id.widget_empty_text,
            if (snapshot.courses.isNotEmpty()) {
                createConfigPendingIntent(context, appWidgetId)
            } else {
                createLaunchAppPendingIntent(context, appWidgetId * 31 + 53, AppTab.ACCOUNT)
            }
        )

        bindScrollableList(context, rv, appWidgetId, DueTodayWidgetKind.GRADES_PULSE)
        return rv
    }

    fun formatTimerMmSs(millis: Long): String {
        val totalSeconds = ((millis.coerceAtLeast(0L) + 999L) / 1_000L).toInt()
        val minutes = totalSeconds / 60
        val seconds = totalSeconds % 60
        return String.format(Locale.US, "%02d:%02d", minutes, seconds)
    }

    // ------------------------------------------------------------------------
    // PendingIntent Helpers
    // ------------------------------------------------------------------------
    private fun createLaunchAppPendingIntent(
        context: Context,
        requestCode: Int,
        tab: AppTab,
        quickAction: String? = null
    ): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(EXTRA_WIDGET_LAUNCH_TAB, tab.name)
            if (quickAction != null) {
                putExtra(EXTRA_WIDGET_QUICK_ACTION, quickAction)
            }
            data = Uri.parse("duetoday://open_tab/${tab.name}/${quickAction.orEmpty()}/$requestCode")
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createConfigPendingIntent(context: Context, appWidgetId: Int): PendingIntent {
        val intent = Intent(context, WidgetConfigActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            data = Uri.parse("duetoday://config/$appWidgetId")
        }
        return PendingIntent.getActivity(
            context,
            900_000 + appWidgetId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createActionBroadcastIntent(
        context: Context,
        requestCode: Int,
        action: String,
        appWidgetId: Int,
        kind: DueTodayWidgetKind,
        ownerUid: String?,
        tag: String
    ): PendingIntent {
        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            this.action = action
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, kind.id)
            if (!ownerUid.isNullOrBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = ownerUid,
                        appWidgetId = appWidgetId,
                        kindId = kind.id,
                        action = action,
                        targetId = ""
                    )
                )
            }
            data = Uri.parse("duetoday://action/$appWidgetId/${kind.id}/$tag")
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createDayShiftBroadcastIntent(
        context: Context,
        appWidgetId: Int,
        ownerUid: String?,
        delta: Int
    ): PendingIntent {
        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_CLASS_DAY_SHIFT
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            putExtra(WidgetActionReceiver.EXTRA_WIDGET_KIND, DueTodayWidgetKind.CLASS_SCHEDULE.id)
            putExtra(WidgetActionReceiver.EXTRA_DAY_DELTA, delta)
            if (!ownerUid.isNullOrBlank()) {
                putExtra(
                    WidgetActionReceiver.EXTRA_ACTION_TOKEN,
                    WidgetActionAuth.signAction(
                        context = context,
                        ownerUid = ownerUid,
                        appWidgetId = appWidgetId,
                        kindId = DueTodayWidgetKind.CLASS_SCHEDULE.id,
                        action = WidgetActionReceiver.ACTION_CLASS_DAY_SHIFT,
                        targetId = delta.toString()
                    )
                )
            }
            data = Uri.parse("duetoday://class_day/$appWidgetId/$delta")
        }
        return PendingIntent.getBroadcast(
            context,
            600_000 + appWidgetId * 7 + (delta + 2),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }
}
