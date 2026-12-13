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
 * Theme modes tailored for Samsung One UI 6/7/8, AMOLED screens, and Material You Color Palette.
 */
enum class WidgetThemeMode(
    val id: String,
    val label: String,
    val description: String
) {
    ONE_UI_DYNAMIC(
        id = "one_ui_dynamic",
        label = "Galaxy Palette",
        description = "Syncs with Samsung Wallpaper & Color Palette"
    ),
    MATCH_SYSTEM(
        id = "match_system",
        label = "Match Dark Mode",
        description = "Follows One UI automatic Light / Dark schedule"
    ),
    LIGHT_PAPER(
        id = "light_paper",
        label = "Warm Paper",
        description = "DueToday signature editorial light surface"
    ),
    DARK_SLATE(
        id = "dark_slate",
        label = "Midnight Slate",
        description = "Low-glare dark study desk palette"
    ),
    AMOLED_BLACK(
        id = "amoled_black",
        label = "AMOLED Black",
        description = "True #000000 black for Galaxy OLED panels"
    ),
    FROSTED_GLASS(
        id = "frosted_glass",
        label = "One UI Glass",
        description = "Translucent frosted finish with luminous rim"
    );

    companion object {
        fun fromId(raw: String?): WidgetThemeMode =
            entries.firstOrNull { it.id == raw } ?: ONE_UI_DYNAMIC
    }
}

enum class WidgetAccentPreset(
    val id: String,
    val label: String,
    val lightArgb: Int,
    val darkArgb: Int
) {
    DYNAMIC("dynamic", "Wallpaper", 0xFF1B72E8.toInt(), 0xFF8AB4F8.toInt()),
    GALAXY_BLUE("galaxy_blue", "Galaxy Blue", 0xFF0381FE.toInt(), 0xFF5DAEFF.toInt()),
    DEEP_INDIGO("deep_indigo", "Indigo", 0xFF1F3A5F.toInt(), 0xFF9EC2F7.toInt()),
    TERRACOTTA("terracotta", "Terracotta", 0xFFC85A32.toInt(), 0xFFF08A62.toInt()),
    FOREST_SAGE("forest_sage", "Sage", 0xFF2E6F5E.toInt(), 0xFF7AD1B8.toInt()),
    AMETHYST("amethyst", "Amethyst", 0xFF7B4B94.toInt(), 0xFFD0A8E8.toInt()),
    OCHRE_GOLD("ochre_gold", "Amber", 0xFFC48A1E.toInt(), 0xFFF3C35F.toInt()),
    BERRY_ROSE("berry_rose", "Rose", 0xFFB8446C.toInt(), 0xFFF299B6.toInt()),
    MONOCHROME("monochrome", "Graphite", 0xFF2C313A.toInt(), 0xFFD7DCE6.toInt());

    companion object {
        fun fromId(raw: String?): WidgetAccentPreset =
            entries.firstOrNull { it.id == raw } ?: GALAXY_BLUE
    }
}

enum class WidgetCornerStyle(
    val id: String,
    val label: String,
    val radiusDp: Int
) {
    SHARP("sharp", "Crisp", 10),
    COMPACT("compact", "Soft", 16),
    ONE_UI("one_ui", "One UI", 24),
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
    HAIRLINE("hairline", "Hairline"),
    ACCENT_RIM("accent_rim", "Accent Rim");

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
    BALANCED("balanced", "One UI", 14, 6),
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
    val themeMode: WidgetThemeMode = WidgetThemeMode.ONE_UI_DYNAMIC,
    val accentPreset: WidgetAccentPreset = WidgetAccentPreset.GALAXY_BLUE,
    val backgroundOpacity: Int = 88, // 0..100 (Samsung One UI style transparency)
    val matchDarkModeDim: Boolean = true, // Matches Samsung's "Match with Dark mode" switch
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
            id = "one_ui_glass",
            name = "One UI Glass",
            tagline = "Frosted Samsung aesthetic"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.FROSTED_GLASS,
                accentPreset = WidgetAccentPreset.DYNAMIC,
                backgroundOpacity = 64,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "galaxy_amoled",
            name = "Galaxy AMOLED",
            tagline = "True black OLED contrast"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.AMOLED_BLACK,
                accentPreset = WidgetAccentPreset.GALAXY_BLUE,
                backgroundOpacity = 96,
                matchDarkModeDim = false,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.ACCENT_RIM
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
                backgroundOpacity = 90,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "minimal_clear",
            name = "Crystal Clear",
            tagline = "0% transparent wallpaper look"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.MATCH_SYSTEM,
                accentPreset = WidgetAccentPreset.GALAXY_BLUE,
                backgroundOpacity = 0,
                matchDarkModeDim = true,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.NONE
            )
        },
        WidgetStylePreset(
            id = "editorial_paper",
            name = "DueToday Paper",
            tagline = "Warm alabaster & indigo"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.LIGHT_PAPER,
                accentPreset = WidgetAccentPreset.DEEP_INDIGO,
                backgroundOpacity = 100,
                matchDarkModeDim = false,
                cornerStyle = WidgetCornerStyle.ONE_UI,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        },
        WidgetStylePreset(
            id = "midnight_coral",
            name = "Midnight Study",
            tagline = "Deep slate & warm coral"
        ) { base ->
            base.copy(
                themeMode = WidgetThemeMode.DARK_SLATE,
                accentPreset = WidgetAccentPreset.TERRACOTTA,
                backgroundOpacity = 94,
                matchDarkModeDim = false,
                cornerStyle = WidgetCornerStyle.PILL,
                borderStyle = WidgetBorderStyle.HAIRLINE
            )
        }
    )
}
