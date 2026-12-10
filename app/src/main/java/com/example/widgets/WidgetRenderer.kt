package com.example.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.annotation.ColorInt
import androidx.compose.ui.graphics.toArgb
import com.example.MainActivity
import com.example.R
import com.example.ui.AppTab
import com.example.ui.focus.FocusMode
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter
import com.example.ui.util.GradeTier
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Builds customized, Samsung One UI-adapted [RemoteViews] for all 6 DueToday widgets.
 * Dynamically adapts layout density, row counts, corner radius, background opacity,
 * Samsung Color Palette / AMOLED themes, and responsive dimensions for Galaxy S, Z Fold,
 * Z Flip Cover Screen, and Galaxy Tab grids.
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
        appWidgetId: Int,
        config: WidgetStyleConfig,
        palette: ResolvedWidgetPalette,
        widthDp: Int,
        heightDp: Int,
        launchTab: AppTab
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
        rv.setOnClickPendingIntent(
            android.R.id.background,
            createLaunchAppPendingIntent(context, appWidgetId * 31 + 1, launchTab)
        )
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
    // 1. TODAY PULSE WIDGET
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.TODAY)

        val isNarrow = widthDp < 210
        val isShort = heightDp < 145

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, DueDateFormatter.formatHeaderDate(snapshot.nowMillis).uppercase())
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Today's Pulse")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(context, appWidgetId * 31 + 2, WidgetActionReceiver.ACTION_REFRESH_ALL)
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
            sizeDp = 46,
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

        val urgentItems = (snapshot.overdueItems + snapshot.dueTodayPendingItems)
            .distinctBy { it.id }
            .ifEmpty {
                snapshot.allItems.filter { !it.isDone }.take(3)
            }

        val maxRows = when {
            isShort -> 1
            else -> config.maxItems.coerceIn(1, 3)
        }

        val rowIds = listOf(
            Triple(R.id.widget_row_1, R.id.widget_row_1_check, R.id.widget_row_1_title to R.id.widget_row_1_badge),
            Triple(R.id.widget_row_2, R.id.widget_row_2_check, R.id.widget_row_2_title to R.id.widget_row_2_badge),
            Triple(R.id.widget_row_3, R.id.widget_row_3_check, R.id.widget_row_3_title to R.id.widget_row_3_badge)
        )

        if (urgentItems.isEmpty()) {
            rowIds.forEach { (rowId, _, _) -> rv.setViewVisibility(rowId, View.GONE) }
            rv.setViewVisibility(R.id.widget_empty_text, View.VISIBLE)
            rv.setTextViewText(R.id.widget_empty_text, "All clear for today — tap to plan ahead")
            rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
            rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        } else {
            rv.setViewVisibility(R.id.widget_empty_text, View.GONE)
            rowIds.forEachIndexed { idx, (rowId, checkId, textPair) ->
                val item = urgentItems.getOrNull(idx)
                if (item != null && idx < maxRows) {
                    rv.setViewVisibility(rowId, View.VISIBLE)
                    val isLate = DueDateFormatter.classifyBucket(
                        item.dueAtMillis,
                        isDone = false,
                        canvasMissing = item.canvasMissing,
                        nowMillis = snapshot.nowMillis
                    ) == DueBucket.OVERDUE
                    val checkBmp = WidgetThemeResolver.renderCheckboxBitmap(
                        context = context,
                        checked = item.isDone,
                        accentColor = palette.accentColor,
                        strokeColor = if (isLate) palette.urgentColor else palette.secondaryTextColor
                    )
                    rv.setImageViewBitmap(checkId, checkBmp)
                    rv.setOnClickPendingIntent(
                        checkId,
                        createToggleItemIntent(context, appWidgetId * 100 + idx, item.id)
                    )

                    rv.setTextViewText(textPair.first, item.title)
                    rv.setTextColor(textPair.first, palette.primaryTextColor)
                    rv.setTextViewTextSize(textPair.first, TypedValue.COMPLEX_UNIT_SP, scaledSp(12f, config))

                    val badge = DueDateFormatter.formatCountdownBadge(
                        item.dueAtMillis,
                        item.isAllDay,
                        item.isDone,
                        snapshot.nowMillis
                    )
                    rv.setViewVisibility(textPair.second, if (config.showBadges) View.VISIBLE else View.GONE)
                    rv.setTextViewText(textPair.second, badge)
                    rv.setTextColor(textPair.second, if (isLate) palette.urgentColor else palette.accentColor)
                    rv.setTextViewTextSize(textPair.second, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f, config))
                } else {
                    rv.setViewVisibility(rowId, View.GONE)
                }
            }
        }
        return rv
    }

    // ------------------------------------------------------------------------
    // 2. CLASS TIMETABLE WIDGET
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.CLASSES)

        val (dayLabel, classes) = snapshot.visibleClasses(config)
        val isShort = heightDp < 120
        val isTomorrow = dayLabel.startsWith("Tomorrow")

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader && !isShort) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, dayLabel.uppercase())
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Class Timetable")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(context, appWidgetId * 31 + 3, WidgetActionReceiver.ACTION_REFRESH_ALL)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        val rowSpecs = listOf(
            Triple(R.id.widget_class_row_1, R.id.widget_class_row_1_dot, R.id.widget_class_row_1_name to R.id.widget_class_row_1_time),
            Triple(R.id.widget_class_row_2, R.id.widget_class_row_2_dot, R.id.widget_class_row_2_name to R.id.widget_class_row_2_time),
            Triple(R.id.widget_class_row_3, R.id.widget_class_row_3_dot, R.id.widget_class_row_3_name to R.id.widget_class_row_3_time),
            Triple(R.id.widget_class_row_4, R.id.widget_class_row_4_dot, R.id.widget_class_row_4_name to R.id.widget_class_row_4_time)
        )

        if (classes.isEmpty()) {
            rv.setViewVisibility(R.id.widget_next_class_card, View.GONE)
            rowSpecs.forEach { (rowId, _, _) -> rv.setViewVisibility(rowId, View.GONE) }
            rv.setViewVisibility(R.id.widget_empty_text, View.VISIBLE)
            rv.setTextViewText(R.id.widget_empty_text, "No classes left today — tap to view weekly timetable")
            rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
            rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
            return rv
        }

        rv.setViewVisibility(R.id.widget_empty_text, View.GONE)
        val featured = classes.first()
        rv.setViewVisibility(R.id.widget_next_class_card, View.VISIBLE)

        val cardBg = WidgetThemeResolver.renderRoundedPillBitmap(
            context = context,
            fillColor = palette.cardSurfaceColor,
            strokeColor = palette.accentSoftColor,
            widthDp = widthDp - 24,
            heightDp = 50,
            cornerRadiusDp = (config.cornerStyle.radiusDp - 8).coerceAtLeast(10)
        )
        rv.setImageViewBitmap(R.id.widget_next_class_bg, cardBg)

        val dotColor = courseAccentColor(featured.colorIndex).toArgb()
        rv.setImageViewBitmap(
            R.id.widget_next_class_dot,
            WidgetThemeResolver.renderColorDotBitmap(context, dotColor, sizeDp = 10)
        )

        val nameLine = if (featured.location.isNotBlank()) {
            "${featured.className} · ${featured.location}"
        } else {
            featured.className
        }
        rv.setTextViewText(R.id.widget_next_class_name, nameLine)
        rv.setTextColor(R.id.widget_next_class_name, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_next_class_name, TypedValue.COMPLEX_UNIT_SP, scaledSp(12.5f, config))

        val timeLine = DueDateFormatter.formatTimeRange(featured.startMinuteOfDay, featured.endMinuteOfDay)
        rv.setTextViewText(R.id.widget_next_class_time, timeLine)
        rv.setTextColor(R.id.widget_next_class_time, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_next_class_time, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))

        val (status, statusLabel) = if (isTomorrow) {
            ClassLiveStatus.UPCOMING to "Tomorrow"
        } else {
            DueDateFormatter.evaluateClassStatusToday(
                featured.startMinuteOfDay,
                featured.endMinuteOfDay,
                snapshot.nowMinute
            )
        }
        rv.setViewVisibility(R.id.widget_next_class_status, if (config.showBadges) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_next_class_status, statusLabel)
        rv.setTextColor(
            R.id.widget_next_class_status,
            when (status) {
                ClassLiveStatus.HAPPENING_NOW -> palette.successColor
                ClassLiveStatus.STARTING_SOON -> palette.urgentColor
                else -> palette.accentColor
            }
        )
        rv.setTextViewTextSize(R.id.widget_next_class_status, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))

        val rest = if (isShort) emptyList() else classes.drop(1)
        val maxExtra = (config.maxItems - 1).coerceIn(0, 4)

        rowSpecs.forEachIndexed { idx, (rowId, dotId, pair) ->
            val session = rest.getOrNull(idx)
            if (session != null && idx < maxExtra) {
                rv.setViewVisibility(rowId, View.VISIBLE)
                val cDot = courseAccentColor(session.colorIndex).toArgb()
                rv.setImageViewBitmap(
                    dotId,
                    WidgetThemeResolver.renderColorDotBitmap(context, cDot, sizeDp = 8)
                )
                val rowTitle = if (session.location.isNotBlank()) {
                    "${session.className} · ${session.location}"
                } else {
                    session.className
                }
                rv.setTextViewText(pair.first, rowTitle)
                rv.setTextColor(pair.first, palette.primaryTextColor)
                rv.setTextViewTextSize(pair.first, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))

                rv.setTextViewText(pair.second, DueDateFormatter.formatMinuteOfDay(session.startMinuteOfDay))
                rv.setTextColor(pair.second, palette.secondaryTextColor)
                rv.setTextViewTextSize(pair.second, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))
            } else {
                rv.setViewVisibility(rowId, View.GONE)
            }
        }
        return rv
    }

    // ------------------------------------------------------------------------
    // 3. DEADLINES CHECKLIST WIDGET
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.DUE_DATES)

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

        rv.setTextViewText(R.id.widget_count_pill, "${items.size} due")
        rv.setTextColor(R.id.widget_count_pill, palette.accentColor)
        rv.setViewVisibility(R.id.widget_count_pill, if (config.showBadges) View.VISIBLE else View.GONE)

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_refresh, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_refresh, palette.secondaryTextColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_refresh,
            createActionBroadcastIntent(context, appWidgetId * 31 + 4, WidgetActionReceiver.ACTION_REFRESH_ALL)
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        val rows = listOf(
            DeadlineRowIds(R.id.widget_dl_row_1, R.id.widget_dl_1_check, R.id.widget_dl_1_title, R.id.widget_dl_1_sub, R.id.widget_dl_1_badge),
            DeadlineRowIds(R.id.widget_dl_row_2, R.id.widget_dl_2_check, R.id.widget_dl_2_title, R.id.widget_dl_2_sub, R.id.widget_dl_2_badge),
            DeadlineRowIds(R.id.widget_dl_row_3, R.id.widget_dl_3_check, R.id.widget_dl_3_title, R.id.widget_dl_3_sub, R.id.widget_dl_3_badge),
            DeadlineRowIds(R.id.widget_dl_row_4, R.id.widget_dl_4_check, R.id.widget_dl_4_title, R.id.widget_dl_4_sub, R.id.widget_dl_4_badge),
            DeadlineRowIds(R.id.widget_dl_row_5, R.id.widget_dl_5_check, R.id.widget_dl_5_title, R.id.widget_dl_5_sub, R.id.widget_dl_5_badge),
            DeadlineRowIds(R.id.widget_dl_row_6, R.id.widget_dl_6_check, R.id.widget_dl_6_title, R.id.widget_dl_6_sub, R.id.widget_dl_6_badge)
        )

        val heightCap = when {
            heightDp < 150 -> 2
            heightDp < 210 -> 4
            else -> 6
        }
        val maxRows = config.maxItems.coerceIn(2, heightCap)

        if (items.isEmpty()) {
            rows.forEach { rv.setViewVisibility(it.rowId, View.GONE) }
            rv.setViewVisibility(R.id.widget_empty_text, View.VISIBLE)
            rv.setTextViewText(R.id.widget_empty_text, "All caught up for ${config.deadlinesFilter.label.lowercase()}!")
            rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
            rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        } else {
            rv.setViewVisibility(R.id.widget_empty_text, View.GONE)
            rows.forEachIndexed { idx, row ->
                val item = items.getOrNull(idx)
                if (item != null && idx < maxRows) {
                    rv.setViewVisibility(row.rowId, View.VISIBLE)
                    val isLate = DueDateFormatter.classifyBucket(
                        item.dueAtMillis,
                        isDone = false,
                        canvasMissing = item.canvasMissing,
                        nowMillis = snapshot.nowMillis
                    ) == DueBucket.OVERDUE
                    val accentDot = courseAccentColor(item.courseColorIndex).toArgb()
                    val checkBmp = WidgetThemeResolver.renderCheckboxBitmap(
                        context = context,
                        checked = item.isDone,
                        accentColor = accentDot,
                        strokeColor = if (isLate) palette.urgentColor else accentDot
                    )
                    rv.setImageViewBitmap(row.checkId, checkBmp)
                    rv.setOnClickPendingIntent(
                        row.checkId,
                        createToggleItemIntent(context, appWidgetId * 100 + 20 + idx, item.id)
                    )

                    rv.setTextViewText(row.titleId, item.title)
                    rv.setTextColor(row.titleId, palette.primaryTextColor)
                    rv.setTextViewTextSize(row.titleId, TypedValue.COMPLEX_UNIT_SP, scaledSp(12f, config))

                    val subText = buildString {
                        append(item.courseName.ifBlank { "Canvas" })
                        val pts = DueDateFormatter.formatPoints(item.pointsPossible)
                        if (pts != null) append(" · ").append(pts)
                    }
                    rv.setTextViewText(row.subId, subText)
                    rv.setTextColor(row.subId, palette.secondaryTextColor)
                    rv.setTextViewTextSize(row.subId, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f, config))

                    val badge = DueDateFormatter.formatCountdownBadge(
                        item.dueAtMillis,
                        item.isAllDay,
                        item.isDone,
                        snapshot.nowMillis
                    )
                    rv.setViewVisibility(row.badgeId, if (config.showBadges) View.VISIBLE else View.GONE)
                    rv.setTextViewText(row.badgeId, badge)
                    rv.setTextColor(row.badgeId, if (isLate) palette.urgentColor else palette.accentColor)
                    rv.setTextViewTextSize(row.badgeId, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))
                } else {
                    rv.setViewVisibility(row.rowId, View.GONE)
                }
            }
        }
        return rv
    }

    // ------------------------------------------------------------------------
    // 4. FOCUS TIMER WIDGET (with zero-battery live Android Chronometer)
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.FOCUS)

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

        val modeText = buildString {
            append(focus.mode.shortLabel.uppercase())
            if (config.showBadges) {
                append(" · ")
                append(if (focus.isRunning) "LIVE" else "${focus.focusedMinutesToday}m today")
            }
        }
        rv.setTextViewText(R.id.widget_focus_mode_label, modeText)
        rv.setTextColor(R.id.widget_focus_mode_label, ringColor)
        rv.setTextViewTextSize(R.id.widget_focus_mode_label, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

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
        } else {
            rv.setViewVisibility(R.id.widget_focus_chronometer, View.GONE)
            rv.setViewVisibility(R.id.widget_focus_time_static, View.VISIBLE)
            rv.setTextViewText(R.id.widget_focus_time_static, formatTimerMmSs(focus.remainingMillis))
            rv.setTextColor(R.id.widget_focus_time_static, palette.primaryTextColor)
            rv.setTextViewTextSize(R.id.widget_focus_time_static, TypedValue.COMPLEX_UNIT_SP, scaledSp(21f, config))
        }

        val taskSubtitle = focus.linkedTaskTitle.ifBlank {
            "${focus.completedFocusSessionsToday} sessions · ${focus.focusedMinutesToday} min focused"
        }
        rv.setTextViewText(R.id.widget_focus_task_label, taskSubtitle)
        rv.setTextColor(R.id.widget_focus_task_label, palette.secondaryTextColor)
        rv.setTextViewTextSize(R.id.widget_focus_task_label, TypedValue.COMPLEX_UNIT_SP, scaledSp(10.5f, config))

        // Interactive Start/Pause & Reset buttons
        val toggleBg = WidgetThemeResolver.renderRoundedPillBitmap(
            context = context,
            fillColor = ringColor,
            widthDp = 40,
            heightDp = 40,
            cornerRadiusDp = 20
        )
        rv.setImageViewBitmap(R.id.widget_focus_toggle_bg, toggleBg)
        rv.setImageViewResource(
            R.id.widget_focus_toggle_icon,
            if (focus.isRunning) R.drawable.ic_widget_pause else R.drawable.ic_widget_play
        )
        applyIconTint(rv, R.id.widget_focus_toggle_icon, palette.onAccentColor)
        rv.setOnClickPendingIntent(
            R.id.widget_focus_toggle_btn,
            createActionBroadcastIntent(context, appWidgetId * 31 + 10, WidgetActionReceiver.ACTION_FOCUS_TOGGLE)
        )

        rv.setViewVisibility(
            R.id.widget_focus_reset_btn,
            if (config.showQuickActions && !isNarrow) View.VISIBLE else View.GONE
        )
        applyIconTint(rv, R.id.widget_focus_reset_btn, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_focus_reset_btn,
            createActionBroadcastIntent(context, appWidgetId * 31 + 11, WidgetActionReceiver.ACTION_FOCUS_RESET)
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
    // 5. PINNED NOTES & QUICK REMINDERS WIDGET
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.NOTES)

        val notes = snapshot.filteredNotes(config)

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, config.notesFilter.label.uppercase())
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Notes")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        val actionsVisible = if (config.showQuickActions) View.VISIBLE else View.GONE
        rv.setViewVisibility(R.id.widget_btn_add_note, actionsVisible)
        rv.setViewVisibility(R.id.widget_btn_settings, actionsVisible)
        applyIconTint(rv, R.id.widget_btn_add_note, palette.accentColor)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_add_note,
            createLaunchAppPendingIntent(
                context = context,
                requestCode = appWidgetId * 31 + 15,
                tab = AppTab.NOTES,
                quickAction = QUICK_ACTION_ADD_NOTE
            )
        )
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        val rows = listOf(
            NoteRowIds(R.id.widget_note_row_1, R.id.widget_note_1_check, R.id.widget_note_1_title, R.id.widget_note_1_sub),
            NoteRowIds(R.id.widget_note_row_2, R.id.widget_note_2_check, R.id.widget_note_2_title, R.id.widget_note_2_sub),
            NoteRowIds(R.id.widget_note_row_3, R.id.widget_note_3_check, R.id.widget_note_3_title, R.id.widget_note_3_sub),
            NoteRowIds(R.id.widget_note_row_4, R.id.widget_note_4_check, R.id.widget_note_4_title, R.id.widget_note_4_sub),
            NoteRowIds(R.id.widget_note_row_5, R.id.widget_note_5_check, R.id.widget_note_5_title, R.id.widget_note_5_sub)
        )

        val heightCap = if (heightDp < 165) 3 else 5
        val maxRows = config.maxItems.coerceIn(2, heightCap)

        if (notes.isEmpty()) {
            rows.forEach { rv.setViewVisibility(it.rowId, View.GONE) }
            rv.setViewVisibility(R.id.widget_empty_text, View.VISIBLE)
            rv.setTextViewText(R.id.widget_empty_text, "No notes yet — tap + to capture a quick reminder")
            rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
            rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        } else {
            rv.setViewVisibility(R.id.widget_empty_text, View.GONE)
            rows.forEachIndexed { idx, row ->
                val note = notes.getOrNull(idx)
                if (note != null && idx < maxRows) {
                    rv.setViewVisibility(row.rowId, View.VISIBLE)
                    val noteAccent = courseAccentColor(note.colorIndex).toArgb()
                    val checkBmp = WidgetThemeResolver.renderCheckboxBitmap(
                        context = context,
                        checked = note.isCompleted,
                        accentColor = noteAccent,
                        strokeColor = noteAccent
                    )
                    rv.setImageViewBitmap(row.checkId, checkBmp)
                    rv.setOnClickPendingIntent(
                        row.checkId,
                        createToggleNoteIntent(context, appWidgetId * 100 + 50 + idx, note.id)
                    )

                    rv.setTextViewText(row.titleId, note.title)
                    rv.setTextColor(row.titleId, palette.primaryTextColor)
                    rv.setTextViewTextSize(row.titleId, TypedValue.COMPLEX_UNIT_SP, scaledSp(12f, config))

                    val sub = buildString {
                        if (note.isPinned) append("Pinned")
                        if (note.remindAtMillis != null) {
                            if (isNotEmpty()) append(" · ")
                            append(DueDateFormatter.formatFullDueDateTime(note.remindAtMillis, isAllDay = false))
                        } else if (note.body.isNotBlank() && isEmpty()) {
                            append(note.body.lineSequence().firstOrNull().orEmpty())
                        }
                    }
                    rv.setViewVisibility(
                        row.subId,
                        if (config.showBadges && sub.isNotBlank()) View.VISIBLE else View.GONE
                    )
                    rv.setTextViewText(row.subId, sub)
                    rv.setTextColor(row.subId, palette.secondaryTextColor)
                    rv.setTextViewTextSize(row.subId, TypedValue.COMPLEX_UNIT_SP, scaledSp(10f, config))
                } else {
                    rv.setViewVisibility(row.rowId, View.GONE)
                }
            }
        }
        return rv
    }

    // ------------------------------------------------------------------------
    // 6. GRADES & GPA PULSE WIDGET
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
        applyBaseSurface(context, rv, appWidgetId, config, palette, widthDp, heightDp, AppTab.ACCOUNT)

        val graded = snapshot.gradedCourses()
        val avg = snapshot.overallAverageScore()

        rv.setViewVisibility(R.id.widget_header, if (config.showHeader) View.VISIBLE else View.GONE)
        rv.setTextViewText(R.id.widget_eyebrow, "CANVAS GRADES")
        rv.setTextColor(R.id.widget_eyebrow, palette.accentColor)
        rv.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, scaledSp(9.5f, config))

        rv.setTextViewText(R.id.widget_title, "Class Grades")
        rv.setTextColor(R.id.widget_title, palette.primaryTextColor)
        rv.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, scaledSp(14.5f, config))

        if (config.showOverallAverage && avg != null) {
            rv.setViewVisibility(R.id.widget_grades_avg_pill, View.VISIBLE)
            rv.setTextViewText(
                R.id.widget_grades_avg_pill,
                String.format(Locale.US, "Avg %.1f%%", avg)
            )
            rv.setTextColor(R.id.widget_grades_avg_pill, palette.successColor)
            rv.setTextViewTextSize(R.id.widget_grades_avg_pill, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        } else {
            rv.setViewVisibility(R.id.widget_grades_avg_pill, View.GONE)
        }

        rv.setViewVisibility(R.id.widget_btn_settings, if (config.showQuickActions) View.VISIBLE else View.GONE)
        applyIconTint(rv, R.id.widget_btn_settings, palette.secondaryTextColor)
        rv.setOnClickPendingIntent(
            R.id.widget_btn_settings,
            createConfigPendingIntent(context, appWidgetId)
        )

        val rows = listOf(
            GradeRowIds(R.id.widget_grade_row_1, R.id.widget_grade_1_dot, R.id.widget_grade_1_name, R.id.widget_grade_1_score),
            GradeRowIds(R.id.widget_grade_row_2, R.id.widget_grade_2_dot, R.id.widget_grade_2_name, R.id.widget_grade_2_score),
            GradeRowIds(R.id.widget_grade_row_3, R.id.widget_grade_3_dot, R.id.widget_grade_3_name, R.id.widget_grade_3_score),
            GradeRowIds(R.id.widget_grade_row_4, R.id.widget_grade_4_dot, R.id.widget_grade_4_name, R.id.widget_grade_4_score),
            GradeRowIds(R.id.widget_grade_row_5, R.id.widget_grade_5_dot, R.id.widget_grade_5_name, R.id.widget_grade_5_score),
            GradeRowIds(R.id.widget_grade_row_6, R.id.widget_grade_6_dot, R.id.widget_grade_6_name, R.id.widget_grade_6_score)
        )

        val heightCap = if (heightDp < 175) 4 else 6
        val maxRows = config.maxItems.coerceIn(2, heightCap)

        if (graded.isEmpty()) {
            rows.forEach { rv.setViewVisibility(it.rowId, View.GONE) }
            rv.setViewVisibility(R.id.widget_empty_text, View.VISIBLE)
            rv.setTextViewText(R.id.widget_empty_text, "Link Canvas in Account to display live class grades")
            rv.setTextColor(R.id.widget_empty_text, palette.secondaryTextColor)
            rv.setTextViewTextSize(R.id.widget_empty_text, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
        } else {
            rv.setViewVisibility(R.id.widget_empty_text, View.GONE)
            rows.forEachIndexed { idx, row ->
                val entry = graded.getOrNull(idx)
                if (entry != null && idx < maxRows) {
                    val (course, gradeDisplay) = entry
                    rv.setViewVisibility(row.rowId, View.VISIBLE)
                    val dotColor = courseAccentColor(course.colorIndex).toArgb()
                    rv.setImageViewBitmap(
                        row.dotId,
                        WidgetThemeResolver.renderColorDotBitmap(context, dotColor, sizeDp = 9)
                    )
                    rv.setTextViewText(row.nameId, course.name)
                    rv.setTextColor(row.nameId, palette.primaryTextColor)
                    rv.setTextViewTextSize(row.nameId, TypedValue.COMPLEX_UNIT_SP, scaledSp(12f, config))

                    val scoreLabel = if (config.showGradePercentages) {
                        gradeDisplay.label
                    } else {
                        gradeDisplay.letterGrade ?: gradeDisplay.label
                    }
                    rv.setTextViewText(row.scoreId, scoreLabel)
                    val tierColor = when (gradeDisplay.tier) {
                        GradeTier.HIGH -> palette.successColor
                        GradeTier.GOOD -> palette.accentColor
                        GradeTier.MODERATE -> if (palette.isDark) 0xFFF3C35F.toInt() else 0xFFB8760B.toInt()
                        GradeTier.NEEDS_WORK -> palette.urgentColor
                    }
                    rv.setTextColor(row.scoreId, tierColor)
                    rv.setTextViewTextSize(row.scoreId, TypedValue.COMPLEX_UNIT_SP, scaledSp(11.5f, config))
                } else {
                    rv.setViewVisibility(row.rowId, View.GONE)
                }
            }
        }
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
        action: String
    ): PendingIntent {
        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            this.action = action
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createToggleItemIntent(
        context: Context,
        requestCode: Int,
        itemId: String
    ): PendingIntent {
        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_TOGGLE_ITEM
            putExtra(WidgetActionReceiver.EXTRA_ITEM_ID, itemId)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun createToggleNoteIntent(
        context: Context,
        requestCode: Int,
        noteId: Long
    ): PendingIntent {
        val intent = Intent(context, WidgetActionReceiver::class.java).apply {
            action = WidgetActionReceiver.ACTION_TOGGLE_NOTE
            putExtra(WidgetActionReceiver.EXTRA_NOTE_ID, noteId)
        }
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private data class DeadlineRowIds(
        val rowId: Int,
        val checkId: Int,
        val titleId: Int,
        val subId: Int,
        val badgeId: Int
    )

    private data class NoteRowIds(
        val rowId: Int,
        val checkId: Int,
        val titleId: Int,
        val subId: Int
    )

    private data class GradeRowIds(
        val rowId: Int,
        val dotId: Int,
        val nameId: Int,
        val scoreId: Int
    )
}
