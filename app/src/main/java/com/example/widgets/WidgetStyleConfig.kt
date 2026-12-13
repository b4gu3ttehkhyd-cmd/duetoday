package com.example.widgets

import androidx.compose.runtime.Immutable

/**
 * The 6 distinct Android Home Screen widget types built for DueToday and optimized for Samsung One UI.
 */
enum class DueTodayWidgetKind(
    val id: String,
    val title: String,
    val subtitle: String,
    val defaultGridLabel: String,
    val supportsCourseFilter: Boolean = false,
    val supportsCompactGrid: Boolean = false
) {
    TODAY_OVERVIEW(
        id = "today_overview",
        title = "Today Pulse",
        subtitle = "Daily progress ring, classes, due count & urgent tasks",
        defaultGridLabel = "4×2"
    ),
    CLASS_SCHEDULE(
        id = "class_schedule",
        title = "Class Timetable",
        subtitle = "Live next-class countdown, room & today's periods",
        defaultGridLabel = "4×2"
    ),
    DEADLINES_LIST(
        id = "deadlines_list",
        title = "Deadlines Checklist",
        subtitle = "Check off Canvas assignments directly from home screen",
        defaultGridLabel = "4×3",
        supportsCourseFilter = true
    ),
    FOCUS_TIMER(
        id = "focus_timer",
        title = "Focus Timer",
        subtitle = "Live Pomodoro countdown with Start, Pause & Reset",
        defaultGridLabel = "4×1"
    ),
    PINNED_NOTES(
        id = "pinned_notes",
        title = "Notes & To-Dos",
        subtitle = "Pinned reminders with one-tap check-off & quick add",
        defaultGridLabel = "2×2"
    ),
    GRADES_PULSE(
        id = "grades_pulse",
        title = "Grades Pulse",
        subtitle = "Live Canvas course grades & overall GPA average",
        defaultGridLabel = "4×2",
        supportsCompactGrid = true
    );

    companion object {
        fun fromId(raw: String?): DueTodayWidgetKind {
            return entries.firstOrNull { it.id == raw } ?: TODAY_OVERVIEW
        }
    }
}

/**
 * Theme modes tailored for DueToday Liquid Optics, Samsung One UI, AMOLED screens, and Material You.
 */
enum class WidgetThemeMode(
    val id: String,
    val label: String,
    val description: String
) {
    LIQUID_OPTICS(
        id = "liquid_optics",
        label = "Liquid Glass",
        description = "Smoked obsidian glass with luminous bottom-rim caustic glow"
    ),
    AMOLED_BLACK(
        id = "amoled_black",
        label = "Obsidian OLED",
        description = "True #030305 obsidian black for OLED panels"
    ),
    FROSTED_GLASS(
        id = "frosted_glass",
        label = "Smoked Frosted",
        description = "Translucent smoked finish with crisp specular rim"
    ),
    LIGHT_PAPER(
        id = "light_paper",
        label = "Crystal Light",
        description = "Clean frosted alabaster monochrome surface"
    ),
    MATCH_SYSTEM(
        id = "match_system",
        label = "Match Dark Mode",
        description = "Follows system Light / Dark schedule automatically"
    ),
    ONE_UI_DYNAMIC(
        id = "one_ui_dynamic",
        label = "Galaxy Palette",
        description = "Syncs with Samsung Wallpaper & Color Palette"
    ),
    DARK_SLATE(
        id = "dark_slate",
        label = "Carbon Matte",
        description = "Low-glare matte carbon study desk surface"
    );

    companion object {
        fun fromId(raw: String?): WidgetThemeMode =
            entries.firstOrNull { it.id == raw } ?: LIQUID_OPTICS
    }
}

enum class WidgetAccentPreset(
    val id: String,
    val label: String,
    val lightArgb: Int,
    val darkArgb: Int
) {
    CRYSTAL_WHITE("crystal_white", "Crystal White", 0xFF14141A.toInt(), 0xFFFFFFFF.toInt()),
    MONOCHROME("monochrome", "Silver", 0xFF2B2B34.toInt(), 0xFFD4D4DF.toInt()),
    FOREST_SAGE("forest_sage", "Mint", 0xFF1F7A63.toInt(), 0xFF6AD4B5.toInt()),
    DYNAMIC("dynamic", "Wallpaper", 0xFF1B72E8.toInt(), 0xFF8AB4F8.toInt()),
    GALAXY_BLUE("galaxy_blue", "Ice Blue", 0xFF0381FE.toInt(), 0xFF7CB9FF.toInt()),
    DEEP_INDIGO("deep_indigo", "Slate", 0xFF263852.toInt(), 0xFFAABDE0.toInt()),
    AMETHYST("amethyst", "Violet", 0xFF6B4C8C.toInt(), 0xFFD0B2F0.toInt()),
    OCHRE_GOLD("ochre_gold", "Amber", 0xFFB07818.toInt(), 0xFFF0C674.toInt()),
    TERRACOTTA("terracotta", "Sand", 0xFFB86B3B.toInt(), 0xFFE8AE84.toInt()),
    BERRY_ROSE("berry_rose", "Blush", 0xFF9E4A6C.toInt(), 0xFFE6A5BE.toInt());

    companion object {
        fun fromId(raw: String?): WidgetAccentPreset =
            entries.firstOrNull { it.id == raw } ?: CRYSTAL_WHITE
    }
}

enum class WidgetCornerStyle(
    val id: String,
    val label: String,
    val radiusDp: Int
) {
    SHARP("sharp", "Crisp", 12),
    COMPACT("compact", "Soft", 18),
    ONE_UI("one_ui", "Liquid", 24),
    PILL("pill", "Extra Round", 30);

    companion object {
        fun fromId(raw: String?): WidgetCornerStyle =
            entries.firstOrNull { it.id == raw } ?: ONE_UI
    }
}

enum class WidgetBorderStyle(
    val id: String,
    val label: String
) {
    NONE("none", "None"),
    HAIRLINE("hairline", "Optical Rim"),
    ACCENT_RIM("accent_rim", "Bright Rim");

    companion object {
        fun fromId(raw: String?): WidgetBorderStyle =
            entries.firstOrNull { it.id == raw } ?: HAIRLINE
    }
}

enum class WidgetDensity(
    val id: String,
    val label: String,
    val paddingDp: Int,
    val itemSpacingDp: Int
) {
    COMPACT("compact", "Compact", 10, 4),
    BALANCED("balanced", "Balanced", 14, 6),
    COZY("cozy", "Cozy", 18, 8);

    companion object {
        fun fromId(raw: String?): WidgetDensity =
            entries.firstOrNull { it.id == raw } ?: BALANCED
    }
}

enum class WidgetTextScale(
    val id: String,
    val label: String,
    val multiplier: Float
) {
    SMALL("small", "Small", 0.90f),
    STANDARD("standard", "Standard", 1.0f),
    LARGE("large", "Large", 1.12f);

    companion object {
        fun fromId(raw: String?): WidgetTextScale =
            entries.firstOrNull { it.id == raw } ?: STANDARD
    }
}

enum class DeadlinesWidgetFilter(
    val id: String,
    val label: String
) {
    OVERDUE_AND_TODAY("overdue_today", "Overdue + Today"),
    UPCOMING_7_DAYS("upcoming_7d", "Next 7 Days"),
    ALL_PENDING("all_pending", "All To Do"),
    OVERDUE_ONLY("overdue_only", "Overdue Only");

    companion object {
        fun fromId(raw: String?): DeadlinesWidgetFilter =
            entries.firstOrNull { it.id == raw } ?: UPCOMING_7_DAYS
    }
}

enum class NotesWidgetFilter(
    val id: String,
    val label: String
) {
    ALL_ACTIVE("all_active", "Pinned First"),
    PINNED_ONLY("pinned_only", "Pinned Only"),
    REMINDERS_ONLY("reminders_only", "With Reminders");

    companion object {
        fun fromId(raw: String?): NotesWidgetFilter =
            entries.firstOrNull { it.id == raw } ?: ALL_ACTIVE
    }
}

/**
 * Full per-widget customization configuration saved locally for each [appWidgetId]
 * as well as each [DueTodayWidgetKind] default template.
 */
@Immutable
data class WidgetStyleConfig(
    val kind: DueTodayWidgetKind = DueTodayWidgetKind.TODAY_OVERVIEW,
    val themeMode: WidgetThemeMode = WidgetThemeMode.LIQUID_OPTICS,
    val accentPreset: WidgetAccentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
    val backgroundOpacity: Int = 82, // 0..100 (translucent obsidian glass default)
    val matchDarkModeDim: Boolean = true,
    val cornerStyle: WidgetCornerStyle = WidgetCornerStyle.ONE_UI,
    val borderStyle: WidgetBorderStyle = WidgetBorderStyle.HAIRLINE,
    val density: WidgetDensity = WidgetDensity.BALANCED,
    val textScale: WidgetTextScale = WidgetTextScale.STANDARD,
    val showHeader: Boolean = true,
    val showQuickActions: Boolean = true,
    val showBadges: Boolean = true,
    val maxItems: Int = 4, // 2..6
    val deadlinesFilter: DeadlinesWidgetFilter = DeadlinesWidgetFilter.UPCOMING_7_DAYS,
    val selectedCourseId: String? = null,
    val showFinishedClasses: Boolean = false,
    val previewTomorrowWhenDone: Boolean = true,
    val notesFilter: NotesWidgetFilter = NotesWidgetFilter.ALL_ACTIVE,
    val showGradePercentages: Boolean = true,
    val showOverallAverage: Boolean = true,
    val excludedGradeCourseIds: Set<String> = emptySet()
)

@Immutable
data class WidgetStylePreset(
    val id: String,
    val name: String,
    val tagline: String,
    val apply: (WidgetStyleConfig) -> WidgetStyleConfig
)

object SamsungWidgetPresets {
    val all: List<WidgetStylePreset> = listOf(
        WidgetStylePreset(
            id = "liquid_optics",
            name = "Liquid Glass",
            tagline = "Obsidian smoked glass & white rim"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 82,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "galaxy_amoled",
            name = "Obsidian OLED",
            tagline = "Deep #030305 pure monochrome"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.AMOLED_BLACK,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 96,
                matchDarkModeDim = false,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "minimal_clear",
            name = "Clear Optics",
            tagline = "Translucent floating glass rim"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.LIQUID_OPTICS,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 28,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "editorial_paper",
            name = "Crystal Light",
            tagline = "Frosted white daylight glass"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.LIGHT_PAPER,
                accentPreset = WidgetAccentPreset.CRYSTAL_WHITE,
                backgroundOpacity = 94,
                matchDarkModeDim = false,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "one_ui_glass",
            name = "Smoked Frost",
            tagline = "Soft smoked glass & mint"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.FROSTED_GLASS,
                accentPreset = WidgetAccentPreset.FOREST_SAGE,
                backgroundOpacity = 68,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "galaxy_palette",
            name = "Wallpaper Sync",
            tagline = "Material You Color Palette"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.ONE_UI_DYNAMIC,
                accentPreset = WidgetAccentPreset.DYNAMIC,
                backgroundOpacity = 88,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        }
    )
}
