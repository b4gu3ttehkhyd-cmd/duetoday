package com.example.widgets

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

/**
 * Lightweight, synchronous-safe local store for per-widget (`appWidgetId`) and per-kind template
 * customization settings. Safe to read from AppWidgetProvider BroadcastReceivers and Compose UI.
 */
object WidgetConfigStore {

    private const val PREFS_NAME = "duetoday_widget_configs"
    private const val PREFIX_INSTANCE = "widget_instance_"
    private const val PREFIX_TEMPLATE = "widget_template_"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadForWidget(
        context: Context,
        appWidgetId: Int,
        fallbackKind: DueTodayWidgetKind
    ): WidgetStyleConfig {
        val raw = prefs(context).getString(PREFIX_INSTANCE + appWidgetId, null)
        if (!raw.isNullOrBlank()) {
            return decode(raw, fallbackKind)
        }
        return loadTemplate(context, fallbackKind)
    }

    fun hasInstanceConfig(context: Context, appWidgetId: Int): Boolean {
        return prefs(context).contains(PREFIX_INSTANCE + appWidgetId)
    }

    fun saveForWidget(
        context: Context,
        appWidgetId: Int,
        config: WidgetStyleConfig
    ) {
        prefs(context).edit()
            .putString(PREFIX_INSTANCE + appWidgetId, encode(config))
            .apply()
    }

    fun deleteForWidgets(context: Context, appWidgetIds: IntArray) {
        if (appWidgetIds.isEmpty()) return
        val editor = prefs(context).edit()
        appWidgetIds.forEach { id ->
            editor.remove(PREFIX_INSTANCE + id)
        }
        editor.apply()
    }

    fun loadTemplate(context: Context, kind: DueTodayWidgetKind): WidgetStyleConfig {
        val raw = prefs(context).getString(PREFIX_TEMPLATE + kind.id, null)
        if (!raw.isNullOrBlank()) {
            return decode(raw, kind)
        }
        return defaultConfigFor(kind)
    }

    fun saveTemplate(context: Context, config: WidgetStyleConfig) {
        prefs(context).edit()
            .putString(PREFIX_TEMPLATE + config.kind.id, encode(config))
            .apply()
    }

    /**
     * Applies a visual style (theme, accent, opacity, corners, border, density, text scale)
     * across all widget templates and every currently placed widget instance.
     */
    fun applyStyleToAllPlacedAndTemplates(
        context: Context,
        source: WidgetStyleConfig,
        placedWidgetKinds: Map<Int, DueTodayWidgetKind>
    ) {
        val p = prefs(context)
        val editor = p.edit()
        DueTodayWidgetKind.entries.forEach { kind ->
            val current = loadTemplate(context, kind)
            val merged = mergeVisualStyle(target = current, styleSource = source)
            editor.putString(PREFIX_TEMPLATE + kind.id, encode(merged))
        }
        placedWidgetKinds.forEach { (widgetId, kind) ->
            val current = loadForWidget(context, widgetId, kind)
            val merged = mergeVisualStyle(target = current, styleSource = source)
            editor.putString(PREFIX_INSTANCE + widgetId, encode(merged))
        }
        editor.apply()
    }

    private fun mergeVisualStyle(
        target: WidgetStyleConfig,
        styleSource: WidgetStyleConfig
    ): WidgetStyleConfig {
        return target.copy(
            themeMode = styleSource.themeMode,
            accentPreset = styleSource.accentPreset,
            backgroundOpacity = styleSource.backgroundOpacity,
            matchDarkModeDim = styleSource.matchDarkModeDim,
            cornerStyle = styleSource.cornerStyle,
            borderStyle = styleSource.borderStyle,
            density = styleSource.density,
            textScale = styleSource.textScale
        )
    }

    fun defaultConfigFor(kind: DueTodayWidgetKind): WidgetStyleConfig {
        return when (kind) {
            DueTodayWidgetKind.TODAY_OVERVIEW -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.ONE_UI_DYNAMIC,
                accentPreset = WidgetAccentPreset.GALAXY_BLUE,
                backgroundOpacity = 88,
                maxItems = 3
            )
            DueTodayWidgetKind.CLASS_SCHEDULE -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.ONE_UI_DYNAMIC,
                accentPreset = WidgetAccentPreset.DEEP_INDIGO,
                backgroundOpacity = 90,
                maxItems = 4
            )
            DueTodayWidgetKind.DEADLINES_LIST -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.MATCH_SYSTEM,
                accentPreset = WidgetAccentPreset.TERRACOTTA,
                backgroundOpacity = 92,
                maxItems = 5,
                deadlinesFilter = DeadlinesWidgetFilter.UPCOMING_7_DAYS
            )
            DueTodayWidgetKind.FOCUS_TIMER -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.AMOLED_BLACK,
                accentPreset = WidgetAccentPreset.FOREST_SAGE,
                backgroundOpacity = 92,
                maxItems = 2
            )
            DueTodayWidgetKind.PINNED_NOTES -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.FROSTED_GLASS,
                accentPreset = WidgetAccentPreset.OCHRE_GOLD,
                backgroundOpacity = 76,
                maxItems = 4
            )
            DueTodayWidgetKind.GRADES_PULSE -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.ONE_UI_DYNAMIC,
                accentPreset = WidgetAccentPreset.FOREST_SAGE,
                backgroundOpacity = 90,
                maxItems = 4
            )
        }
    }

    private fun encode(config: WidgetStyleConfig): String {
        return JSONObject().apply {
            put("kind", config.kind.id)
            put("themeMode", config.themeMode.id)
            put("accentPreset", config.accentPreset.id)
            put("backgroundOpacity", config.backgroundOpacity.coerceIn(0, 100))
            put("matchDarkModeDim", config.matchDarkModeDim)
            put("cornerStyle", config.cornerStyle.id)
            put("borderStyle", config.borderStyle.id)
            put("density", config.density.id)
            put("textScale", config.textScale.id)
            put("showHeader", config.showHeader)
            put("showQuickActions", config.showQuickActions)
            put("showBadges", config.showBadges)
            put("maxItems", config.maxItems.coerceIn(2, 6))
            put("deadlinesFilter", config.deadlinesFilter.id)
            if (config.selectedCourseId != null) {
                put("selectedCourseId", config.selectedCourseId)
            }
            put("showFinishedClasses", config.showFinishedClasses)
            put("previewTomorrowWhenDone", config.previewTomorrowWhenDone)
            put("notesFilter", config.notesFilter.id)
            put("showGradePercentages", config.showGradePercentages)
            put("showOverallAverage", config.showOverallAverage)
        }.toString()
    }

    private fun decode(raw: String, fallbackKind: DueTodayWidgetKind): WidgetStyleConfig {
        val defaults = defaultConfigFor(fallbackKind)
        return runCatching {
            val obj = JSONObject(raw)
            val kind = if (obj.has("kind")) {
                DueTodayWidgetKind.fromId(obj.optString("kind"))
            } else {
                fallbackKind
            }
            val courseId = obj.optString("selectedCourseId", "").takeIf { it.isNotBlank() }
            WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.fromId(obj.optString("themeMode", defaults.themeMode.id)),
                accentPreset = WidgetAccentPreset.fromId(obj.optString("accentPreset", defaults.accentPreset.id)),
                backgroundOpacity = obj.optInt("backgroundOpacity", defaults.backgroundOpacity).coerceIn(0, 100),
                matchDarkModeDim = obj.optBoolean("matchDarkModeDim", defaults.matchDarkModeDim),
                cornerStyle = WidgetCornerStyle.fromId(obj.optString("cornerStyle", defaults.cornerStyle.id)),
                borderStyle = WidgetBorderStyle.fromId(obj.optString("borderStyle", defaults.borderStyle.id)),
                density = WidgetDensity.fromId(obj.optString("density", defaults.density.id)),
                textScale = WidgetTextScale.fromId(obj.optString("textScale", defaults.textScale.id)),
                showHeader = obj.optBoolean("showHeader", defaults.showHeader),
                showQuickActions = obj.optBoolean("showQuickActions", defaults.showQuickActions),
                showBadges = obj.optBoolean("showBadges", defaults.showBadges),
                maxItems = obj.optInt("maxItems", defaults.maxItems).coerceIn(2, 6),
                deadlinesFilter = DeadlinesWidgetFilter.fromId(
                    obj.optString("deadlinesFilter", defaults.deadlinesFilter.id)
                ),
                selectedCourseId = courseId,
                showFinishedClasses = obj.optBoolean("showFinishedClasses", defaults.showFinishedClasses),
                previewTomorrowWhenDone = obj.optBoolean(
                    "previewTomorrowWhenDone",
                    defaults.previewTomorrowWhenDone
                ),
                notesFilter = NotesWidgetFilter.fromId(
                    obj.optString("notesFilter", defaults.notesFilter.id)
                ),
                showGradePercentages = obj.optBoolean("showGradePercentages", defaults.showGradePercentages),
                showOverallAverage = obj.optBoolean("showOverallAverage", defaults.showOverallAverage)
            )
        }.getOrDefault(defaults)
    }
}
