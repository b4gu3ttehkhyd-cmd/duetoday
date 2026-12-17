package com.example.widgets

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Lightweight, synchronous-safe local store for per-widget (`appWidgetId`) and per-kind template
 * customization settings. Safe to read from AppWidgetProvider BroadcastReceivers and Compose UI.
 */
object WidgetConfigStore {

    private const val PREFS_NAME = "duetoday_widget_configs"
    private const val KEY_STYLE_EPOCH = "widget_style_epoch"
    private const val CURRENT_STYLE_EPOCH = 2
    private const val PREFIX_INSTANCE = "widget_instance_"
    private const val PREFIX_TEMPLATE = "widget_template_"
    private const val PREFIX_CLASS_DAY_OFFSET = "widget_class_day_offset_"
    private const val PREFIX_CLASS_DAY_STAMP = "widget_class_day_stamp_"

    private fun prefs(context: Context): SharedPreferences {
        val sp = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        ensureLiquidOpticsMigration(sp)
        return sp
    }

    /**
     * One-time upgrade so widgets placed prior to the Liquid Optics redesign automatically
     * transition from legacy blue/terracotta themes to obsidian Liquid Glass while preserving
     * filters, course selections, density, and text size.
     */
    private fun ensureLiquidOpticsMigration(sp: SharedPreferences) {
        if (sp.getInt(KEY_STYLE_EPOCH, 0) >= CURRENT_STYLE_EPOCH) return
        val editor = sp.edit()
        sp.all.forEach { (key, value) ->
            if ((key.startsWith(PREFIX_INSTANCE) || key.startsWith(PREFIX_TEMPLATE)) && value is String) {
                runCatching {
                    val obj = JSONObject(value)
                    obj.put("themeMode", WidgetThemeMode.LIQUID_OPTICS.id)
                    obj.put("accentPreset", WidgetAccentPreset.CRYSTAL_WHITE.id)
                    obj.put("backgroundOpacity", 82)
                    obj.put("borderStyle", WidgetBorderStyle.HAIRLINE.id)
                    editor.putString(key, obj.toString())
                }
            }
        }
        editor.putInt(KEY_STYLE_EPOCH, CURRENT_STYLE_EPOCH)
        editor.apply()
    }

    fun loadForWidget(
        context: Context,
        appWidgetId: Int,
        fallbackKind: DueTodayWidgetKind
    ): WidgetStyleConfig {
        val raw = prefs(context).getString(PREFIX_INSTANCE + appWidgetId, null)
        if (!raw.isNullOrBlank()) {
            return decode(context, raw, fallbackKind)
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

    fun getClassDayOffset(context: Context, appWidgetId: Int, nowMillis: Long): Int {
        val p = prefs(context)
        val todayStamp = localDayStamp(nowMillis)
        val savedStamp = p.getInt(PREFIX_CLASS_DAY_STAMP + appWidgetId, -1)
        if (savedStamp != todayStamp) return 0
        return p.getInt(PREFIX_CLASS_DAY_OFFSET + appWidgetId, 0)
    }

    fun shiftClassDayOffset(
        context: Context,
        appWidgetId: Int,
        delta: Int,
        nowMillis: Long
    ): Int {
        val current = getClassDayOffset(context, appWidgetId, nowMillis)
        val next = if (delta == 0) 0 else ((current + delta) % 7)
        val normalized = when {
            next > 6 -> next - 7
            next < -6 -> next + 7
            else -> next
        }
        prefs(context).edit()
            .putInt(PREFIX_CLASS_DAY_OFFSET + appWidgetId, normalized)
            .putInt(PREFIX_CLASS_DAY_STAMP + appWidgetId, localDayStamp(nowMillis))
            .apply()
        return normalized
    }

    private fun localDayStamp(nowMillis: Long): Int {
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = nowMillis }
        return cal.get(java.util.Calendar.YEAR) * 1000 + cal.get(java.util.Calendar.DAY_OF_YEAR)
    }

    fun deleteForWidgets(context: Context, appWidgetIds: IntArray) {
        if (appWidgetIds.isEmpty()) return
        val editor = prefs(context).edit()
        appWidgetIds.forEach { id ->
            editor.remove(PREFIX_INSTANCE + id)
            editor.remove(PREFIX_CLASS_DAY_OFFSET + id)
            editor.remove(PREFIX_CLASS_DAY_STAMP + id)
        }
        editor.apply()
    }

    /**
     * Clears account-scoped course filters, excluded grade IDs, and class day offsets from all
     * stored widget configs & templates on sign-out or account switch while preserving theme style.
     */
    fun clearAccountScopedFilters(context: Context) {
        val sp = prefs(context)
        val editor = sp.edit()
        sp.all.forEach { (key, value) ->
            when {
                key.startsWith(PREFIX_CLASS_DAY_OFFSET) || key.startsWith(PREFIX_CLASS_DAY_STAMP) -> {
                    editor.remove(key)
                }
                (key.startsWith(PREFIX_INSTANCE) || key.startsWith(PREFIX_TEMPLATE)) && value is String -> {
                    runCatching {
                        val obj = JSONObject(value)
                        obj.remove("selectedCourseId")
                        obj.put("excludedGradeCourseIds", JSONArray())
                        editor.putString(key, obj.toString())
                    }
                }
            }
        }
        editor.apply()
    }

    fun loadTemplate(context: Context, kind: DueTodayWidgetKind): WidgetStyleConfig {
        val raw = prefs(context).getString(PREFIX_TEMPLATE + kind.id, null)
        if (!raw.isNullOrBlank()) {
            return decode(context, raw, kind)
        }
        val defaults = defaultConfigFor(kind)
        return if (kind == DueTodayWidgetKind.GRADES_PULSE) {
            defaults.copy(excludedGradeCourseIds = readAccountExcludedGradeIds(context))
        } else {
            defaults
        }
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

    fun syncExcludedGradeCourseIds(
        context: Context,
        excludedCourseIds: Set<String>,
        placedWidgetKinds: Map<Int, DueTodayWidgetKind>
    ) {
        val clean = excludedCourseIds.mapNotNull { it.trim().takeIf(String::isNotEmpty) }.toSet()
        val editor = prefs(context).edit()
        val template = loadTemplate(context, DueTodayWidgetKind.GRADES_PULSE)
            .copy(excludedGradeCourseIds = clean)
        editor.putString(PREFIX_TEMPLATE + DueTodayWidgetKind.GRADES_PULSE.id, encode(template))

        placedWidgetKinds.forEach { (widgetId, kind) ->
            if (kind == DueTodayWidgetKind.GRADES_PULSE) {
                val current = loadForWidget(context, widgetId, kind)
                editor.putString(
                    PREFIX_INSTANCE + widgetId,
                    encode(current.copy(excludedGradeCourseIds = clean))
                )
            }
        }
        editor.apply()
    }

    private fun readAccountExcludedGradeIds(context: Context): Set<String> {
        val accountPrefs = context.applicationContext.getSharedPreferences(
            "duetoday_secure_account",
            Context.MODE_PRIVATE
        )
        return (accountPrefs.getStringSet("excluded_grade_course_ids", emptySet()) ?: emptySet())
            .mapNotNull { it.trim().takeIf(String::isNotEmpty) }
            .toSet()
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
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 82,
                borderStyle = WidgetBorderStyle.HAIRLINE,
                maxItems = 3
            )
            DueTodayWidgetKind.CLASS_SCHEDULE -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 82,
                borderStyle = WidgetBorderStyle.HAIRLINE,
                maxItems = 4
            )
            DueTodayWidgetKind.DEADLINES_LIST -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 82,
                borderStyle = WidgetBorderStyle.HAIRLINE,
                maxItems = 5,
                deadlinesFilter = DeadlinesWidgetFilter.UPCOMING_7_DAYS
            )
            DueTodayWidgetKind.FOCUS_TIMER -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 84,
                borderStyle = WidgetBorderStyle.HAIRLINE,
                maxItems = 2
            )
            DueTodayWidgetKind.PINNED_NOTES -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 80,
                borderStyle = WidgetBorderStyle.HAIRLINE,
                maxItems = 4
            )
            DueTodayWidgetKind.GRADES_PULSE -> WidgetStyleConfig(
                kind = kind,
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 82,
                borderStyle = WidgetBorderStyle.HAIRLINE,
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
            put(
                "excludedGradeCourseIds",
                JSONArray().apply {
                    config.excludedGradeCourseIds
                        .mapNotNull { it.trim().takeIf(String::isNotEmpty) }
                        .sorted()
                        .forEach { put(it) }
                }
            )
        }.toString()
    }

    private fun decode(context: Context, raw: String, fallbackKind: DueTodayWidgetKind): WidgetStyleConfig {
        val defaults = defaultConfigFor(fallbackKind)
        return runCatching {
            val obj = JSONObject(raw)
            val kind = if (obj.has("kind")) {
                DueTodayWidgetKind.fromId(obj.optString("kind"))
            } else {
                fallbackKind
            }
            val courseId = obj.optString("selectedCourseId", "").takeIf { it.isNotBlank() }
            val excludedGradeCourseIds = if (obj.has("excludedGradeCourseIds")) {
                val arr = obj.optJSONArray("excludedGradeCourseIds")
                buildSet {
                    if (arr != null) {
                        for (i in 0 until arr.length()) {
                            val id = arr.optString(i, "").trim()
                            if (id.isNotEmpty()) add(id)
                        }
                    }
                }
            } else if (kind == DueTodayWidgetKind.GRADES_PULSE) {
                readAccountExcludedGradeIds(context)
            } else {
                emptySet()
            }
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
                showOverallAverage = obj.optBoolean("showOverallAverage", defaults.showOverallAverage),
                excludedGradeCourseIds = excludedGradeCourseIds
            )
        }.getOrDefault(defaults)
    }
}
