package com.example.ui.widgets

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DarkMode
import androidx.compose.material.icons.outlined.LightMode
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Replay
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.focus.FocusMode
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.rememberReducedMotionEnabled
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeTier
import com.example.widgets.DueTodayWidgetKind
import com.example.widgets.ResolvedWidgetPalette
import com.example.widgets.WidgetDataSnapshot
import com.example.widgets.WidgetRenderer
import com.example.widgets.WidgetStyleConfig
import com.example.widgets.WidgetThemeMode
import com.example.widgets.WidgetThemeResolver
import java.util.Locale
import kotlin.math.roundToInt

enum class SamsungWallpaperBackdrop(
    val id: String,
    val label: String,
    val defaultDark: Boolean,
    val colors: List<Color>
) {
    OBSIDIAN_OPTICS(
        id = "obsidian_optics",
        label = "Obsidian",
        defaultDark = true,
        colors = listOf(Color(0xFF020204), Color(0xFF0A0A10), Color(0xFF030305))
    ),
    AMOLED_NIGHT(
        id = "amoled_night",
        label = "AMOLED",
        defaultDark = true,
        colors = listOf(Color(0xFF000000), Color(0xFF07070B), Color(0xFF0E0E14))
    ),
    ONE_UI_DAYLIGHT(
        id = "one_ui_daylight",
        label = "Daylight",
        defaultDark = false,
        colors = listOf(Color(0xFFECECF2), Color(0xFFF4F4F8), Color(0xFFE4E4EC))
    ),
    GALAXY_AURORA(
        id = "galaxy_aurora",
        label = "Galaxy",
        defaultDark = true,
        colors = listOf(Color(0xFF0A1633), Color(0xFF1A3A72), Color(0xFF3E2D6B))
    ),
    WARM_DUSK(
        id = "warm_dusk",
        label = "Dusk",
        defaultDark = true,
        colors = listOf(Color(0xFF1A1622), Color(0xFF332A3E), Color(0xFF1E1A26))
    )
}

enum class WidgetPreviewSize(
    val label: String,
    val widthDp: Dp,
    val heightDp: Dp
) {
    STRIP_4X1("4×1", 320.dp, 92.dp),
    COMPACT_2X2("2×2", 184.dp, 168.dp),
    STANDARD_4X2("4×2", 320.dp, 168.dp),
    TALL_4X3("4×3", 320.dp, 236.dp)
}

@Composable
fun WidgetLivePreviewCanvas(
    config: WidgetStyleConfig,
    snapshot: WidgetDataSnapshot,
    wallpaper: SamsungWallpaperBackdrop,
    onSelectWallpaper: (SamsungWallpaperBackdrop) -> Unit,
    previewDarkMode: Boolean,
    onTogglePreviewDarkMode: (Boolean) -> Unit,
    previewSize: WidgetPreviewSize,
    onSelectPreviewSize: (WidgetPreviewSize) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val palette = remember(config, previewDarkMode) {
        WidgetThemeResolver.resolve(
            context = context,
            config = config,
            overrideDarkMode = previewDarkMode
        )
    }

    Surface(
        shape = RoundedCornerShape(26.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("widget_live_preview_canvas")
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(Brush.linearGradient(wallpaper.colors))
        ) {
            // Subtle optical ambient light orbs
            Canvas(modifier = Modifier.matchParentSize()) {
                val glow1 = when {
                    wallpaper == SamsungWallpaperBackdrop.OBSIDIAN_OPTICS ||
                        wallpaper == SamsungWallpaperBackdrop.AMOLED_NIGHT -> Color(0x1CFFFFFF)
                    wallpaper.defaultDark -> Color(0x22FFFFFF)
                    else -> Color(0x55FFFFFF)
                }
                val glow2 = when {
                    wallpaper == SamsungWallpaperBackdrop.OBSIDIAN_OPTICS ||
                        wallpaper == SamsungWallpaperBackdrop.AMOLED_NIGHT -> Color(0x14FFFFFF)
                    wallpaper.defaultDark -> Color(0x18FFFFFF)
                    else -> Color(0x30C8C8D4)
                }
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(glow1, Color.Transparent),
                        center = Offset(size.width * 0.22f, size.height * 0.2f),
                        radius = size.width * 0.55f
                    ),
                    radius = size.width * 0.55f,
                    center = Offset(size.width * 0.22f, size.height * 0.2f)
                )
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(glow2, Color.Transparent),
                        center = Offset(size.width * 0.82f, size.height * 0.88f),
                        radius = size.width * 0.52f
                    ),
                    radius = size.width * 0.52f,
                    center = Offset(size.width * 0.82f, size.height * 0.88f)
                )
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Top preview controls (Wallpaper selector + Light/Dark toggle)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        SamsungWallpaperBackdrop.entries.forEach { bg ->
                            val selected = wallpaper == bg
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = if (selected) Color.White.copy(alpha = 0.26f) else Color.Black.copy(alpha = 0.22f),
                                border = BorderStroke(
                                    width = if (selected) 1.2.dp else 0.7.dp,
                                    color = if (selected) Color.White.copy(alpha = 0.85f) else Color.White.copy(alpha = 0.22f)
                                ),
                                modifier = Modifier
                                    .clickable {
                                        onSelectWallpaper(bg)
                                        onTogglePreviewDarkMode(bg.defaultDark)
                                    }
                                    .testTag("preview_wallpaper_${bg.id}")
                            ) {
                                Text(
                                    text = bg.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = Color.White,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.width(8.dp))

                    Surface(
                        shape = CircleShape,
                        color = Color.Black.copy(alpha = 0.28f),
                        border = BorderStroke(0.8.dp, Color.White.copy(alpha = 0.28f)),
                        modifier = Modifier
                            .size(34.dp)
                            .clickable { onTogglePreviewDarkMode(!previewDarkMode) }
                            .testTag("preview_dark_mode_toggle")
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = if (previewDarkMode) Icons.Outlined.DarkMode else Icons.Outlined.LightMode,
                                contentDescription = "Toggle preview dark mode",
                                tint = Color.White,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // Live simulated Samsung One UI widget card
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp),
                    contentAlignment = Alignment.Center
                ) {
                    SimulatedWidgetFrame(
                        config = config,
                        palette = palette,
                        snapshot = snapshot,
                        previewSize = previewSize
                    )
                }

                // Size switcher (Samsung grid sizes)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    WidgetPreviewSize.entries.forEach { sizeOption ->
                        val selected = previewSize == sizeOption
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = if (selected) Color.White.copy(alpha = 0.26f) else Color.Black.copy(alpha = 0.20f),
                            border = BorderStroke(
                                width = if (selected) 1.dp else 0.6.dp,
                                color = if (selected) Color.White.copy(alpha = 0.85f) else Color.White.copy(alpha = 0.22f)
                            ),
                            modifier = Modifier
                                .clickable { onSelectPreviewSize(sizeOption) }
                                .testTag("preview_size_${sizeOption.name}")
                        ) {
                            Text(
                                text = sizeOption.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = Color.White,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SimulatedWidgetFrame(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    previewSize: WidgetPreviewSize
) {
    val shape = RoundedCornerShape(config.cornerStyle.radiusDp.dp)
    val bgColor = Color(palette.backgroundBaseColor)
    val borderColor = Color(palette.borderColor)
    val showSheen = palette.isLiquidOptics || config.themeMode == WidgetThemeMode.ONE_UI_DYNAMIC
    val opticalRimBrush = if (palette.isLiquidOptics && config.borderStyle.id == "hairline") {
        if (palette.isDark) {
            Brush.verticalGradient(
                0.0f to Color.White.copy(alpha = 0.29f),
                0.35f to Color.White.copy(alpha = 0.10f),
                0.78f to Color.White.copy(alpha = 0.15f),
                1.0f to Color.White.copy(alpha = 0.38f)
            )
        } else {
            Brush.verticalGradient(
                0.0f to Color.White.copy(alpha = 0.80f),
                0.5f to Color(0xFF121218).copy(alpha = 0.14f),
                1.0f to Color(0xFF121218).copy(alpha = 0.22f)
            )
        }
    } else null

    Box(
        modifier = Modifier
            .widthIn(max = previewSize.widthDp)
            .fillMaxWidth(if (previewSize == WidgetPreviewSize.COMPACT_2X2) 0.64f else 1f)
            .height(previewSize.heightDp)
            .clip(shape)
            .background(bgColor)
            .then(
                if (showSheen && palette.effectiveAlpha > 0.05f) {
                    Modifier.background(
                        Brush.verticalGradient(
                            colors = listOf(
                                Color(palette.backgroundTopHighlightColor).copy(
                                    alpha = (Color(palette.backgroundTopHighlightColor).alpha * palette.effectiveAlpha).coerceIn(0f, 0.45f)
                                ),
                                Color.Transparent
                            )
                        )
                    )
                } else {
                    Modifier
                }
            )
            .then(
                if (palette.borderStrokeDp > 0f && borderColor.alpha > 0f) {
                    if (opticalRimBrush != null) {
                        Modifier.border(palette.borderStrokeDp.dp, opticalRimBrush, shape)
                    } else {
                        Modifier.border(palette.borderStrokeDp.dp, borderColor, shape)
                    }
                } else {
                    Modifier
                }
            )
    ) {
        // Signature Liquid Optics bottom-rim white caustic bloom matching real RemoteViews bitmap
        if (palette.isLiquidOptics && palette.isDark && palette.effectiveAlpha > 0.05f) {
            Canvas(modifier = Modifier.matchParentSize()) {
                val bloomIntensity = if (config.themeMode == WidgetThemeMode.AMOLED_BLACK) 0.55f else 1f
                val radius = maxOf(size.width * 0.58f, size.height * 0.85f)
                val center = Offset(size.width * 0.52f, size.height * 1.06f)
                drawRect(
                    brush = Brush.radialGradient(
                        0f to Color.White.copy(alpha = 0.17f * bloomIntensity),
                        0.45f to Color.White.copy(alpha = 0.055f * bloomIntensity),
                        1f to Color.Transparent,
                        center = center,
                        radius = radius
                    )
                )
            }
        }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(config.density.paddingDp.dp)
        ) {
            when (config.kind) {
                DueTodayWidgetKind.TODAY_OVERVIEW -> PreviewTodayOverview(config, palette, snapshot, previewSize)
                DueTodayWidgetKind.CLASS_SCHEDULE -> PreviewClassSchedule(config, palette, snapshot, previewSize)
                DueTodayWidgetKind.DEADLINES_LIST -> PreviewDeadlines(config, palette, snapshot, previewSize)
                DueTodayWidgetKind.FOCUS_TIMER -> PreviewFocusTimer(config, palette, snapshot, previewSize)
                DueTodayWidgetKind.PINNED_NOTES -> PreviewNotes(config, palette, snapshot, previewSize)
                DueTodayWidgetKind.GRADES_PULSE -> PreviewGrades(config, palette, snapshot, previewSize)
            }
        }
    }
}

@Composable
private fun PreviewWidgetHeader(
    eyebrow: String,
    title: String,
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    trailingBadge: String? = null,
    trailingBadgeColor: Color = Color(palette.accentColor),
    actionIcon: androidx.compose.ui.graphics.vector.ImageVector? = Icons.Outlined.Refresh
) {
    if (!config.showHeader) return
    val scale = config.textScale.multiplier
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = eyebrow,
                color = Color(palette.accentColor),
                fontSize = (9.5f * scale).sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = title,
                color = Color(palette.primaryTextColor),
                fontSize = (14f * scale).sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (trailingBadge != null && config.showBadges) {
            Text(
                text = trailingBadge,
                color = trailingBadgeColor,
                fontSize = (10.5f * scale).sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                modifier = Modifier.padding(end = 6.dp)
            )
        }
        if (config.showQuickActions) {
            if (actionIcon != null) {
                Icon(
                    imageVector = actionIcon,
                    contentDescription = null,
                    tint = Color(palette.secondaryTextColor),
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
            }
            Icon(
                imageVector = Icons.Outlined.Settings,
                contentDescription = null,
                tint = Color(palette.secondaryTextColor),
                modifier = Modifier.size(15.dp)
            )
        }
    }
}

@Composable
private fun PreviewTodayOverview(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val isNarrow = size == WidgetPreviewSize.COMPACT_2X2
    val isShort = size == WidgetPreviewSize.STRIP_4X1
    val reducedMotion = rememberReducedMotionEnabled()
    val progress = snapshot.todayCompletionProgress
    val animatedProgress by animateFloatAsState(
        targetValue = progress,
        animationSpec = if (reducedMotion) snap() else DueTodayMotion.ringSpring(visibilityThreshold = 0.001f),
        label = "widget_preview_today_ring"
    )
    val pct = (progress * 100f).roundToInt()

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(config.density.itemSpacingDp.dp)
    ) {
        if (!isShort) {
            PreviewWidgetHeader(
                eyebrow = DueDateFormatter.formatHeaderDate(snapshot.nowMillis).uppercase(),
                title = "Today's Pulse",
                config = config,
                palette = palette
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(modifier = Modifier.size(42.dp), contentAlignment = Alignment.Center) {
                val active = Color(if (snapshot.overdueItems.isNotEmpty()) palette.urgentColor else palette.accentColor)
                val track = Color(palette.dividerColor)
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val stroke = Stroke(width = 4.5.dp.toPx(), cap = StrokeCap.Round)
                    drawArc(track, 0f, 360f, false, style = stroke)
                    drawArc(active, -90f, (animatedProgress * 360f).coerceAtLeast(12f), false, style = stroke)
                }
                Text(
                    text = "$pct%",
                    color = Color(palette.primaryTextColor),
                    fontSize = (10f * scale).sp,
                    fontWeight = FontWeight.Bold
                )
            }

            PreviewStatCol(snapshot.todayClasses.size.toString(), "Classes", Color(palette.primaryTextColor), Color(palette.secondaryTextColor), scale, Modifier.weight(1f))
            PreviewStatCol(snapshot.dueTodayPendingItems.size.toString(), "Due Today", Color(palette.accentColor), Color(palette.secondaryTextColor), scale, Modifier.weight(1f))
            if (!isNarrow) {
                val overdue = snapshot.overdueItems.size
                PreviewStatCol(
                    value = overdue.toString(),
                    label = "Overdue",
                    valueColor = Color(if (overdue > 0) palette.urgentColor else palette.successColor),
                    labelColor = Color(palette.secondaryTextColor),
                    scale = scale,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        if (!isShort) {
            val urgent = (snapshot.overdueItems + snapshot.dueTodayPendingItems)
                .distinctBy { it.id }
                .ifEmpty { snapshot.allItems.filter { !it.isDone } }
                .take(config.maxItems.coerceIn(1, 3))

            if (urgent.isEmpty()) {
                Text(
                    text = "All clear for today — tap to plan ahead",
                    color = Color(palette.secondaryTextColor),
                    fontSize = (11f * scale).sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            } else {
                urgent.forEach { item ->
                    val isLate = DueDateFormatter.classifyBucket(
                        item.dueAtMillis, false, item.canvasMissing, snapshot.nowMillis, item.isAllDay, item.itemType
                    ) == DueBucket.OVERDUE
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(13.dp)
                                .border(
                                    1.5.dp,
                                    Color(if (isLate) palette.urgentColor else palette.secondaryTextColor),
                                    CircleShape
                                )
                        )
                        Text(
                            text = item.title,
                            color = Color(palette.primaryTextColor),
                            fontSize = (11.5f * scale).sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        if (config.showBadges) {
                            val badgeLabel = if (item.canvasMissing && !item.isDone) {
                                "Missing"
                            } else {
                                DueDateFormatter.formatCountdownBadge(
                                    item.dueAtMillis, item.isAllDay, item.isDone, snapshot.nowMillis
                                )
                            }
                            Text(
                                text = badgeLabel,
                                color = Color(if (isLate) palette.urgentColor else palette.accentColor),
                                fontSize = (9.5f * scale).sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PreviewStatCol(
    value: String,
    label: String,
    valueColor: Color,
    labelColor: Color,
    scale: Float,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Text(text = value, color = valueColor, fontSize = (15f * scale).sp, fontWeight = FontWeight.Bold)
        Text(text = label, color = labelColor, fontSize = (9.5f * scale).sp, maxLines = 1)
    }
}

@Composable
private fun PreviewClassSchedule(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val (dayLabel, classes) = snapshot.visibleClasses(config)
    val isShort = size == WidgetPreviewSize.STRIP_4X1
    val isTomorrow = dayLabel.startsWith("Tomorrow")

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(config.density.itemSpacingDp.dp)
    ) {
        if (!isShort) {
            PreviewWidgetHeader(
                eyebrow = dayLabel.uppercase(),
                title = "Class Timetable",
                config = config,
                palette = palette
            )
        }

        if (classes.isEmpty()) {
            Text(
                text = "No classes left today — tap to view weekly timetable",
                color = Color(palette.secondaryTextColor),
                fontSize = (11f * scale).sp
            )
            return
        }

        val first = classes.first()
        val (status, statusLabel) = if (isTomorrow) {
            ClassLiveStatus.UPCOMING to "Tomorrow"
        } else {
            DueDateFormatter.evaluateClassStatusToday(first.startMinuteOfDay, first.endMinuteOfDay, snapshot.nowMinute)
        }

        Surface(
            shape = RoundedCornerShape((config.cornerStyle.radiusDp - 8).coerceAtLeast(10).dp),
            color = Color(palette.cardSurfaceColor),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(9.dp)
                        .clip(CircleShape)
                        .background(courseAccentColor(first.colorIndex))
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (first.location.isNotBlank()) "${first.className} · ${first.location}" else first.className,
                        color = Color(palette.primaryTextColor),
                        fontSize = (12f * scale).sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = DueDateFormatter.formatTimeRange(first.startMinuteOfDay, first.endMinuteOfDay),
                        color = Color(palette.secondaryTextColor),
                        fontSize = (10f * scale).sp,
                        maxLines = 1
                    )
                }
                if (config.showBadges) {
                    Text(
                        text = statusLabel,
                        color = when (status) {
                            ClassLiveStatus.HAPPENING_NOW -> Color(palette.successColor)
                            ClassLiveStatus.STARTING_SOON -> Color(palette.urgentColor)
                            else -> Color(palette.accentColor)
                        },
                        fontSize = (10f * scale).sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1
                    )
                }
            }
        }

        if (!isShort) {
            classes.drop(1).take((config.maxItems - 1).coerceIn(0, 4)).forEach { session ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(courseAccentColor(session.colorIndex))
                    )
                    Text(
                        text = session.className,
                        color = Color(palette.primaryTextColor),
                        fontSize = (11f * scale).sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = DueDateFormatter.formatMinuteOfDay(session.startMinuteOfDay),
                        color = Color(palette.secondaryTextColor),
                        fontSize = (10f * scale).sp,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
private fun PreviewDeadlines(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val items = snapshot.filteredDeadlines(config)
    val maxCap = when (size) {
        WidgetPreviewSize.STRIP_4X1 -> 1
        WidgetPreviewSize.COMPACT_2X2, WidgetPreviewSize.STANDARD_4X2 -> 3
        WidgetPreviewSize.TALL_4X3 -> 5
    }
    val courseLabel = config.selectedCourseId?.let { cid ->
        snapshot.courses.firstOrNull { it.id == cid }?.name
    }

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(config.density.itemSpacingDp.dp)
    ) {
        if (size != WidgetPreviewSize.STRIP_4X1) {
            PreviewWidgetHeader(
                eyebrow = (courseLabel ?: config.deadlinesFilter.label).uppercase(),
                title = "Deadlines",
                config = config,
                palette = palette,
                trailingBadge = "${items.size} due"
            )
        }

        if (items.isEmpty()) {
            Text(
                text = "All caught up for ${config.deadlinesFilter.label.lowercase()}!",
                color = Color(palette.secondaryTextColor),
                fontSize = (11f * scale).sp
            )
        } else {
            items.take(config.maxItems.coerceAtMost(maxCap)).forEach { item ->
                val isLate = DueDateFormatter.classifyBucket(
                    item.dueAtMillis, false, item.canvasMissing, snapshot.nowMillis, item.isAllDay, item.itemType
                ) == DueBucket.OVERDUE
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(15.dp)
                            .border(
                                1.6.dp,
                                if (isLate) Color(palette.urgentColor) else courseAccentColor(item.courseColorIndex),
                                CircleShape
                            )
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = item.title,
                            color = Color(palette.primaryTextColor),
                            fontSize = (11.5f * scale).sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val isPastDueLate = DueDateFormatter.isItemLate(item, snapshot.nowMillis)
                        val subLabel = buildString {
                            append(item.courseName.ifBlank { "Canvas" })
                            when {
                                item.canvasMissing && item.canvasGraded && !item.isDone ->
                                    append(" · Graded · Missing")
                                item.canvasMissing && !item.isDone ->
                                    append(" · Missing")
                                isPastDueLate ->
                                    append(" · Late")
                            }
                        }
                        Text(
                            text = subLabel,
                            color = Color(
                                if ((item.canvasMissing && !item.isDone) || isPastDueLate) {
                                    palette.urgentColor
                                } else {
                                    palette.secondaryTextColor
                                }
                            ),
                            fontSize = (9.5f * scale).sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (config.showBadges) {
                        val badgeLabel = if (item.canvasMissing && !item.isDone) {
                            "Missing"
                        } else {
                            DueDateFormatter.formatCountdownBadge(
                                item.dueAtMillis, item.isAllDay, item.isDone, snapshot.nowMillis
                            )
                        }
                        Text(
                            text = badgeLabel,
                            color = Color(if (isLate) palette.urgentColor else palette.accentColor),
                            fontSize = (10f * scale).sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun PreviewFocusTimer(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val focus = snapshot.focusState
    val isNarrow = size == WidgetPreviewSize.COMPACT_2X2
    val ringColor = Color(
        when (focus.mode) {
            FocusMode.FOCUS -> palette.accentColor
            FocusMode.SHORT_BREAK, FocusMode.LONG_BREAK -> palette.successColor
        }
    )

    Row(
        modifier = Modifier.fillMaxSize(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (!isNarrow) {
            val reducedMotion = rememberReducedMotionEnabled()
            val animatedFocusProgress by animateFloatAsState(
                targetValue = focus.progressFraction,
                animationSpec = if (reducedMotion) snap() else DueTodayMotion.ringSpring(visibilityThreshold = 0.001f),
                label = "widget_preview_focus_ring"
            )
            Box(modifier = Modifier.size(44.dp), contentAlignment = Alignment.Center) {
                val track = Color(palette.dividerColor)
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val stroke = Stroke(width = 4.5.dp.toPx(), cap = StrokeCap.Round)
                    drawArc(track, 0f, 360f, false, style = stroke)
                    drawArc(ringColor, -90f, (animatedFocusProgress * 360f).coerceAtLeast(24f), false, style = stroke)
                }
                Text(
                    text = "${focus.completedFocusSessionsToday}",
                    color = Color(palette.primaryTextColor),
                    fontSize = (12f * scale).sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = buildString {
                    append(focus.mode.shortLabel.uppercase())
                    if (config.showBadges) append(" · ${focus.focusedMinutesToday}m today")
                },
                color = ringColor,
                fontSize = (9.5f * scale).sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1
            )
            Text(
                text = WidgetRenderer.formatTimerMmSs(focus.remainingMillis),
                color = Color(palette.primaryTextColor),
                fontSize = (20f * scale).sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1
            )
            Text(
                text = focus.linkedTaskTitle.ifBlank { "${focus.completedFocusSessionsToday} sessions focused today" },
                color = Color(palette.secondaryTextColor),
                fontSize = (10f * scale).sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        Surface(
            shape = CircleShape,
            color = ringColor,
            modifier = Modifier.size(36.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    imageVector = if (focus.isRunning) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                    contentDescription = null,
                    tint = Color(palette.onAccentColor),
                    modifier = Modifier.size(20.dp)
                )
            }
        }

        if (config.showQuickActions && !isNarrow) {
            Icon(
                imageVector = Icons.Outlined.Replay,
                contentDescription = null,
                tint = Color(palette.secondaryTextColor),
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

@Composable
private fun PreviewNotes(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val notes = snapshot.filteredNotes(config)
    val maxCap = when (size) {
        WidgetPreviewSize.STRIP_4X1 -> 1
        WidgetPreviewSize.COMPACT_2X2, WidgetPreviewSize.STANDARD_4X2 -> 3
        WidgetPreviewSize.TALL_4X3 -> 5
    }

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(config.density.itemSpacingDp.dp)
    ) {
        if (size != WidgetPreviewSize.STRIP_4X1) {
            PreviewWidgetHeader(
                eyebrow = config.notesFilter.label.uppercase(),
                title = "Notes",
                config = config,
                palette = palette,
                actionIcon = Icons.Outlined.Add
            )
        }

        if (notes.isEmpty()) {
            Text(
                text = "No notes yet — tap + to jot a quick reminder",
                color = Color(palette.secondaryTextColor),
                fontSize = (11f * scale).sp
            )
        } else {
            notes.take(config.maxItems.coerceAtMost(maxCap)).forEach { note ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(14.dp)
                            .border(1.5.dp, courseAccentColor(note.colorIndex), CircleShape)
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = note.title,
                            color = Color(palette.primaryTextColor),
                            fontSize = (11.5f * scale).sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val sub = buildString {
                            if (note.isPinned) append("Pinned")
                            if (note.remindAtMillis != null) {
                                if (isNotEmpty()) append(" · ")
                                append(DueDateFormatter.formatFullDueDateTime(note.remindAtMillis, false))
                            }
                        }
                        if (config.showBadges && sub.isNotBlank()) {
                            Text(
                                text = sub,
                                color = Color(palette.secondaryTextColor),
                                fontSize = (9.5f * scale).sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PreviewGrades(
    config: WidgetStyleConfig,
    palette: ResolvedWidgetPalette,
    snapshot: WidgetDataSnapshot,
    size: WidgetPreviewSize
) {
    val scale = config.textScale.multiplier
    val graded = snapshot.gradedCourses(config)
    val avg = snapshot.overallAverageScore(config)
    val maxCap = when (size) {
        WidgetPreviewSize.STRIP_4X1 -> 2
        WidgetPreviewSize.COMPACT_2X2, WidgetPreviewSize.STANDARD_4X2 -> 4
        WidgetPreviewSize.TALL_4X3 -> 6
    }

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(config.density.itemSpacingDp.dp)
    ) {
        if (size != WidgetPreviewSize.STRIP_4X1) {
            PreviewWidgetHeader(
                eyebrow = "CANVAS GRADES",
                title = "Class Grades",
                config = config,
                palette = palette,
                trailingBadge = if (config.showOverallAverage && avg != null) {
                    String.format(Locale.US, "Avg %.1f%%", avg)
                } else null,
                trailingBadgeColor = Color(palette.successColor),
                actionIcon = null
            )
        }

        if (graded.isEmpty()) {
            Text(
                text = if (snapshot.courses.isNotEmpty()) {
                    "No counted classes — toggle classes on below"
                } else {
                    "Link Canvas to display live course grades"
                },
                color = Color(palette.secondaryTextColor),
                fontSize = (11f * scale).sp
            )
        } else {
            graded.take(config.maxItems.coerceAtMost(maxCap)).forEach { (course, grade) ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(courseAccentColor(course.colorIndex))
                    )
                    Text(
                        text = course.name,
                        color = Color(palette.primaryTextColor),
                        fontSize = (11.5f * scale).sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    val scoreLabel = if (config.showGradePercentages) {
                        grade.label
                    } else {
                        grade.letterGrade ?: grade.label
                    }
                    val tierColor = when (grade.tier) {
                        GradeTier.HIGH -> Color(palette.successColor)
                        GradeTier.GOOD -> Color(palette.accentColor)
                        GradeTier.MODERATE -> if (palette.isDark) Color(0xFFF3C35F) else Color(0xFFB8760B)
                        GradeTier.NEEDS_WORK -> Color(palette.urgentColor)
                    }
                    Text(
                        text = scoreLabel,
                        color = tierColor,
                        fontSize = (11f * scale).sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1
                    )
                }
            }
        }
    }
}
