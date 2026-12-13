package com.example.ui.widgets

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.local.CourseEntity
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassSlider
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.GradeFormatter
import com.example.widgets.DeadlinesWidgetFilter
import com.example.widgets.DueTodayWidgetKind
import com.example.widgets.NotesWidgetFilter
import com.example.widgets.SamsungWidgetPresets
import com.example.widgets.WidgetAccentPreset
import com.example.widgets.WidgetBorderStyle
import com.example.widgets.WidgetCornerStyle
import com.example.widgets.WidgetDensity
import com.example.widgets.WidgetStyleConfig
import com.example.widgets.WidgetTextScale
import com.example.widgets.WidgetThemeMode
import kotlin.math.roundToInt

/**
 * Reusable Samsung One UI-style widget customization controls shared between the in-app
 * Widget Studio and the native Android long-press [WidgetConfigActivity].
 */
@Composable
fun WidgetCustomizerPanel(
    config: WidgetStyleConfig,
    courses: List<CourseEntity>,
    onConfigChange: (WidgetStyleConfig) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // 1. One-Tap Samsung Presets
        CustomizerSectionCard(
            eyebrow = "ONE-TAP LOOKS",
            title = "Samsung One UI Presets"
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                SamsungWidgetPresets.all.forEach { preset ->
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                        modifier = Modifier
                            .clickable { onConfigChange(preset.apply(config)) }
                            .testTag("widget_preset_${preset.id}")
                    ) {
                        Column(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = preset.name,
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = preset.tagline,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }

        // 2. Theme, Accent & Transparency (Samsung One UI style)
        CustomizerSectionCard(
            eyebrow = "SURFACE & COLOR",
            title = "Theme, Palette & Transparency"
        ) {
            Text(
                text = "Surface Theme",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                WidgetThemeMode.entries.forEach { mode ->
                    FilterChip(
                        selected = config.themeMode == mode,
                        onClick = { onConfigChange(config.copy(themeMode = mode)) },
                        label = { Text(mode.label, maxLines = 1) },
                        modifier = Modifier.testTag("widget_theme_${mode.id}")
                    )
                }
            }

            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = "Accent Color",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                WidgetAccentPreset.entries.forEach { accent ->
                    val selected = config.accentPreset == accent
                    val isDarkSurface = MaterialTheme.colorScheme.background.red < 0.25f
                    val swatchArgb = if (isDarkSurface) accent.darkArgb else accent.lightArgb
                    val swatchColor = Color(swatchArgb)
                    val iconTint = if (androidx.core.graphics.ColorUtils.calculateLuminance(swatchArgb) > 0.45) {
                        Color(0xFF0A0A0E)
                    } else {
                        Color.White
                    }
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .clickable { onConfigChange(config.copy(accentPreset = accent)) }
                            .testTag("widget_accent_${accent.id}")
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(CircleShape)
                                .background(swatchColor)
                                .border(
                                    width = if (selected) 2.5.dp else 1.dp,
                                    color = if (selected) MaterialTheme.colorScheme.onSurface else Color.White.copy(alpha = 0.35f),
                                    shape = CircleShape
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            when {
                                selected -> Icon(
                                    imageVector = Icons.Outlined.Check,
                                    contentDescription = accent.label,
                                    tint = iconTint,
                                    modifier = Modifier.size(18.dp)
                                )
                                accent == WidgetAccentPreset.DYNAMIC -> Icon(
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = accent.label,
                                    tint = iconTint,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                        Text(
                            text = accent.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1
                        )
                    }
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

            // Background opacity slider (0% Transparent to 100% Solid)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Background Opacity",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = if (config.backgroundOpacity == 0) "0% (Transparent)" else "${config.backgroundOpacity}%",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold
                )
            }
            LiquidGlassSlider(
                value = config.backgroundOpacity.toFloat(),
                onValueChange = { onConfigChange(config.copy(backgroundOpacity = it.roundToInt().coerceIn(0, 100))) },
                valueRange = 0f..100f,
                valueLabel = "${config.backgroundOpacity}%",
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("widget_opacity_slider")
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf(0 to "Clear", 55 to "Glass", 88 to "One UI", 100 to "Solid").forEach { (pct, lbl) ->
                    FilterChip(
                        selected = config.backgroundOpacity == pct,
                        onClick = { onConfigChange(config.copy(backgroundOpacity = pct)) },
                        label = { Text("$lbl $pct%", maxLines = 1) },
                        modifier = Modifier.testTag("widget_opacity_quick_$pct")
                    )
                }
            }

            CustomizerToggleRow(
                title = "Match with Dark mode",
                subtitle = "Softly dim translucent widgets when One UI Dark mode is active",
                checked = config.matchDarkModeDim,
                onCheckedChange = { onConfigChange(config.copy(matchDarkModeDim = it)) },
                testTag = "widget_match_dark_dim_switch"
            )
        }

        // 3. Shape, Border & Layout Density
        CustomizerSectionCard(
            eyebrow = "ONE UI GEOMETRY",
            title = "Corners, Border & Density"
        ) {
            Text(
                text = "Corner Radius",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                WidgetCornerStyle.entries.forEach { corner ->
                    FilterChip(
                        selected = config.cornerStyle == corner,
                        onClick = { onConfigChange(config.copy(cornerStyle = corner)) },
                        label = { Text("${corner.label} (${corner.radiusDp}dp)", maxLines = 1) },
                        modifier = Modifier.testTag("widget_corner_${corner.id}")
                    )
                }
            }

            Text(
                text = "Border Style",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                WidgetBorderStyle.entries.forEach { border ->
                    FilterChip(
                        selected = config.borderStyle == border,
                        onClick = { onConfigChange(config.copy(borderStyle = border)) },
                        label = { Text(border.label, maxLines = 1) },
                        modifier = Modifier.testTag("widget_border_${border.id}")
                    )
                }
            }

            Text(
                text = "Spacing Density",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                WidgetDensity.entries.forEach { density ->
                    FilterChip(
                        selected = config.density == density,
                        onClick = { onConfigChange(config.copy(density = density)) },
                        label = { Text(density.label, maxLines = 1) },
                        modifier = Modifier.testTag("widget_density_${density.id}")
                    )
                }
            }

            Text(
                text = "Text Size",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                WidgetTextScale.entries.forEach { textScale ->
                    FilterChip(
                        selected = config.textScale == textScale,
                        onClick = { onConfigChange(config.copy(textScale = textScale)) },
                        label = { Text(textScale.label, maxLines = 1) },
                        modifier = Modifier.testTag("widget_text_scale_${textScale.id}")
                    )
                }
            }
        }

        // 4. Content & Widget-Specific Controls
        CustomizerSectionCard(
            eyebrow = "CONTENT & INTERACTION",
            title = "${config.kind.title} Options"
        ) {
            if (config.kind != DueTodayWidgetKind.FOCUS_TIMER) {
                CustomizerToggleRow(
                    title = "Show widget header",
                    subtitle = "Display title and date/category eyebrow at top",
                    checked = config.showHeader,
                    onCheckedChange = { onConfigChange(config.copy(showHeader = it)) },
                    testTag = "widget_show_header_switch"
                )
            }
            CustomizerToggleRow(
                title = "Show quick action icons",
                subtitle = "Keep refresh, add, reset, and gear shortcuts on the widget",
                checked = config.showQuickActions,
                onCheckedChange = { onConfigChange(config.copy(showQuickActions = it)) },
                testTag = "widget_show_actions_switch"
            )
            CustomizerToggleRow(
                title = "Show status & countdown badges",
                subtitle = "Highlight due countdowns, class live times, and pinned labels",
                checked = config.showBadges,
                onCheckedChange = { onConfigChange(config.copy(showBadges = it)) },
                testTag = "widget_show_badges_switch"
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
            val interactionTip = when (config.kind) {
                DueTodayWidgetKind.TODAY_OVERVIEW ->
                    "Scrollable task list · Tap any task row to check it off right on your Home screen."
                DueTodayWidgetKind.CLASS_SCHEDULE ->
                    "Scrollable daily timetable · Tap ◀ / ▶ on the widget to browse every day of the week."
                DueTodayWidgetKind.DEADLINES_LIST ->
                    "Scrollable deadlines list · Tap any row to check off, or tap the filter pill to switch views."
                DueTodayWidgetKind.FOCUS_TIMER ->
                    "Tap Play/Pause, Reset, Mode (Focus/Break), or +5m directly on your Home screen."
                DueTodayWidgetKind.PINNED_NOTES ->
                    "Scrollable notes list · Tap any note to mark done, or tap the top filter label to cycle views."
                DueTodayWidgetKind.GRADES_PULSE ->
                    "Scrollable Canvas grades · Tap the Avg pill on the widget to toggle percentages vs letter grades."
            }
            Text(
                text = interactionTip,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            when (config.kind) {
                DueTodayWidgetKind.DEADLINES_LIST -> {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                    Text(
                        text = "Deadlines Filter",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        DeadlinesWidgetFilter.entries.forEach { filter ->
                            FilterChip(
                                selected = config.deadlinesFilter == filter,
                                onClick = { onConfigChange(config.copy(deadlinesFilter = filter)) },
                                label = { Text(filter.label, maxLines = 1) },
                                modifier = Modifier.testTag("widget_deadlines_filter_${filter.id}")
                            )
                        }
                    }

                    if (courses.isNotEmpty()) {
                        Text(
                            text = "Filter by Course",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = config.selectedCourseId == null,
                                onClick = { onConfigChange(config.copy(selectedCourseId = null)) },
                                label = { Text("All Courses", maxLines = 1) }
                            )
                            courses.forEach { course ->
                                FilterChip(
                                    selected = config.selectedCourseId == course.id,
                                    onClick = { onConfigChange(config.copy(selectedCourseId = course.id)) },
                                    label = {
                                        Text(
                                            text = course.name,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                )
                            }
                        }
                    }
                }

                DueTodayWidgetKind.CLASS_SCHEDULE -> {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                    CustomizerToggleRow(
                        title = "Keep finished classes visible",
                        subtitle = "Show earlier periods even after they end today",
                        checked = config.showFinishedClasses,
                        onCheckedChange = { onConfigChange(config.copy(showFinishedClasses = it)) },
                        testTag = "widget_show_finished_classes_switch"
                    )
                    CustomizerToggleRow(
                        title = "Preview tomorrow when done",
                        subtitle = "Automatically show tomorrow's classes after today finishes",
                        checked = config.previewTomorrowWhenDone,
                        onCheckedChange = { onConfigChange(config.copy(previewTomorrowWhenDone = it)) },
                        testTag = "widget_preview_tomorrow_switch"
                    )
                }

                DueTodayWidgetKind.PINNED_NOTES -> {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                    Text(
                        text = "Notes Filter",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        NotesWidgetFilter.entries.forEach { filter ->
                            FilterChip(
                                selected = config.notesFilter == filter,
                                onClick = { onConfigChange(config.copy(notesFilter = filter)) },
                                label = { Text(filter.label, maxLines = 1) },
                                modifier = Modifier.testTag("widget_notes_filter_${filter.id}")
                            )
                        }
                    }
                }

                DueTodayWidgetKind.GRADES_PULSE -> {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                    CustomizerToggleRow(
                        title = "Show overall average pill",
                        subtitle = "Display average percentage across graded courses",
                        checked = config.showOverallAverage,
                        onCheckedChange = { onConfigChange(config.copy(showOverallAverage = it)) },
                        testTag = "widget_grades_avg_switch"
                    )
                    CustomizerToggleRow(
                        title = "Show percentage scores",
                        subtitle = "Turn off for minimal letter-grade badges only",
                        checked = config.showGradePercentages,
                        onCheckedChange = { onConfigChange(config.copy(showGradePercentages = it)) },
                        testTag = "widget_grades_pct_switch"
                    )

                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Counted Classes",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = "Turn off non-graded classes like Chapel or Homeroom so they aren't counted as 0% in your widget or average.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (courses.isEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Link Canvas in Account to choose which classes count toward your grades.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    } else {
                        val sortedCourses = courses.sortedBy { it.name.lowercase() }
                        val includedCount = sortedCourses.count { !config.excludedGradeCourseIds.contains(it.id) }
                        val hasExcluded = includedCount < sortedCourses.size

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "$includedCount of ${sortedCourses.size} classes counted",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            TextButton(
                                onClick = {
                                    onConfigChange(config.copy(excludedGradeCourseIds = emptySet()))
                                },
                                enabled = hasExcluded,
                                modifier = Modifier.testTag("widget_grades_include_all_button")
                            ) {
                                Text("Include All")
                            }
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            sortedCourses.forEach { course ->
                                val isCounted = !config.excludedGradeCourseIds.contains(course.id)
                                val gradeDisplay = GradeFormatter.formatCourseGrade(course)
                                val accent = courseAccentColor(course.colorIndex)
                                val toggleCourse: (Boolean) -> Unit = { counted ->
                                    val nextExcluded = if (counted) {
                                        config.excludedGradeCourseIds - course.id
                                    } else {
                                        config.excludedGradeCourseIds + course.id
                                    }
                                    onConfigChange(config.copy(excludedGradeCourseIds = nextExcluded))
                                }

                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (isCounted) {
                                        MaterialTheme.colorScheme.surface
                                    } else {
                                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f)
                                    },
                                    border = BorderStroke(
                                        width = 1.dp,
                                        color = if (isCounted) {
                                            MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)
                                        } else {
                                            MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)
                                        }
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable { toggleCourse(!isCounted) }
                                        .minimumInteractiveComponentSize()
                                        .testTag("widget_grade_course_row_${course.id}")
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(if (isCounted) accent else accent.copy(alpha = 0.35f))
                                        )
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text(
                                                text = course.name,
                                                style = MaterialTheme.typography.titleSmall,
                                                color = if (isCounted) {
                                                    MaterialTheme.colorScheme.onSurface
                                                } else {
                                                    MaterialTheme.colorScheme.onSurfaceVariant
                                                },
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Text(
                                                text = if (!isCounted) {
                                                    "Grades turned off · excluded from avg"
                                                } else if (gradeDisplay != null) {
                                                    "Current: ${gradeDisplay.label}"
                                                } else {
                                                    "No grade posted"
                                                },
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                        LiquidGlassToggle(
                                            checked = isCounted,
                                            onCheckedChange = toggleCourse,
                                            modifier = Modifier.testTag("widget_grade_course_switch_${course.id}")
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                else -> Unit
            }
        }
    }
}

@Composable
private fun CustomizerSectionCard(
    eyebrow: String,
    title: String,
    content: @Composable () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(24.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 24.dp,
                elevation = 6.dp
            )
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                Text(
                    text = eyebrow,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.secondary
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
            content()
        }
    }
}

@Composable
private fun CustomizerToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    testTag: String
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(end = 12.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        LiquidGlassToggle(
            checked = checked,
            onCheckedChange = onCheckedChange,
            modifier = Modifier.testTag(testTag)
        )
    }
}
