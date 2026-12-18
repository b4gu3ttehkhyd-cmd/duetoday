package com.example.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.borderBeam
import com.example.ui.theme.rememberReducedMotionEnabled
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Pause
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.SkipNext
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.MainUiState
import com.example.ui.components.DisabledReasonHelper
import com.example.ui.components.LiquidGlassSegmentedSlider
import com.example.ui.focus.FocusMode
import com.example.ui.focus.FocusSessionEntry
import com.example.ui.focus.FocusTimerUiState
import com.example.ui.theme.AnimatedCounterText
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassCluster
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.MonoStatStyle
import com.example.ui.theme.MorphingPlayPauseIcon
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.DueDateFormatter
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun FocusScreen(
    uiState: MainUiState,
    focusState: FocusTimerUiState,
    onSelectMode: (FocusMode) -> Unit,
    onStartOrResume: () -> Unit,
    onPause: () -> Unit,
    onReset: () -> Unit,
    onSkipPhase: () -> Unit,
    onSelectPresetMinutes: (Int) -> Unit,
    onAdjustMinutes: (Int) -> Unit,
    onLinkItem: (AcademicItemEntity) -> Unit,
    onLinkNote: (PersonalNoteEntity) -> Unit,
    onSetCustomGoal: (String) -> Unit,
    onClearGoal: () -> Unit,
    onToggleSound: (Boolean) -> Unit,
    onToggleAutoBreak: (Boolean) -> Unit,
    listState: LazyListState = rememberLazyListState()
) {
    val openTasks = remember(uiState.allItems) {
        uiState.allItems
            .filter { !it.isDone }
            .sortedBy { it.dueAtMillis ?: Long.MAX_VALUE }
            .take(10)
    }
    val activeNotes = remember(uiState.personalNotes) {
        uiState.personalNotes.filter { !it.isCompleted }.take(6)
    }

    val accentColor by animateColorAsState(
        targetValue = when (focusState.mode) {
            FocusMode.FOCUS -> MaterialTheme.colorScheme.primary
            FocusMode.SHORT_BREAK -> MaterialTheme.colorScheme.tertiary
            FocusMode.LONG_BREAK -> MaterialTheme.colorScheme.secondary
        },
        animationSpec = tween(260),
        label = "focus_accent_color"
    )

    LazyColumn(
        state = listState,
        modifier = Modifier
            .fillMaxSize()
            .dueTodayRubberBandOverscroll(androidx.compose.foundation.gestures.Orientation.Vertical)
            .testTag("focus_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Header
        item(key = "focus_header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(0),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.focus_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )

                Text(
                    text = focusState.mode.label,
                    style = MonoBadgeStyle,
                    color = if (focusState.isRunning) accentColor else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Mode Segmented Switcher
        item(key = "focus_modes") {
            Box(modifier = Modifier.tabStaggeredEntrance(1)) {
                FocusModeSwitcher(
                    selectedMode = focusState.mode,
                    onSelectMode = onSelectMode
                )
            }
        }

        // Hero Countdown Dial & Controls
        item(key = "focus_dial") {
            Box(modifier = Modifier.tabStaggeredEntrance(2)) {
                FocusDialCard(
                    focusState = focusState,
                    accentColor = accentColor,
                    onStartOrResume = onStartOrResume,
                    onPause = onPause,
                    onReset = onReset,
                    onSkipPhase = onSkipPhase,
                    onSelectPresetMinutes = onSelectPresetMinutes,
                    onAdjustMinutes = onAdjustMinutes
                )
            }
        }

        // Coursework & Note Goal Linker
        item(key = "focus_task_linker") {
            Box(modifier = Modifier.tabStaggeredEntrance(3)) {
                FocusTaskLinkerCard(
                    focusState = focusState,
                    openTasks = openTasks,
                    activeNotes = activeNotes,
                    onLinkItem = onLinkItem,
                    onLinkNote = onLinkNote,
                    onSetCustomGoal = onSetCustomGoal,
                    onClearGoal = onClearGoal
                )
            }
        }

        // Daily Stats & Preferences
        item(key = "focus_stats") {
            Box(modifier = Modifier.tabStaggeredEntrance(4)) {
                FocusStatsCard(
                    focusState = focusState,
                    accentColor = accentColor,
                    onToggleSound = onToggleSound,
                    onToggleAutoBreak = onToggleAutoBreak
                )
            }
        }

        // Completed Sessions Today
        if (focusState.recentSessions.isNotEmpty()) {
            item(key = "focus_recent_header") {
                Text(
                    text = stringResource(R.string.focus_recent_title),
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .tabStaggeredEntrance(5)
                )
            }
            itemsIndexed(
                items = focusState.recentSessions,
                key = { _, it -> "focus_entry_${it.id}" }
            ) { idx, entry ->
                Box(modifier = Modifier.tabStaggeredEntrance(6 + idx)) {
                    FocusHistoryRow(entry = entry)
                }
            }
        }
    }
}

@Composable
private fun FocusModeSwitcher(
    selectedMode: FocusMode,
    onSelectMode: (FocusMode) -> Unit,
    modifier: Modifier = Modifier
) {
    val modes = FocusMode.entries
    val selectedIndex = modes.indexOf(selectedMode).coerceAtLeast(0)
    val themeConfig = LocalAppThemeConfig.current

    LiquidGlassSegmentedSlider(
        items = modes,
        selectedIndex = selectedIndex,
        onSelectIndex = { idx -> onSelectMode(modes[idx]) },
        modifier = modifier.testTag("focus_mode_switcher"),
        height = 48.dp,
        itemTestTag = { _, mode ->
            when (mode) {
                FocusMode.FOCUS -> "focus_mode_focus"
                FocusMode.SHORT_BREAK -> "focus_mode_short_break"
                FocusMode.LONG_BREAK -> "focus_mode_long_break"
            }
        }
    ) { mode, _, isHighlighted ->
        val label = when (mode) {
            FocusMode.FOCUS -> stringResource(R.string.focus_mode_focus)
            FocusMode.SHORT_BREAK -> stringResource(R.string.focus_mode_short_break)
            FocusMode.LONG_BREAK -> stringResource(R.string.focus_mode_long_break)
        }
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = if (isHighlighted) FontWeight.Bold else FontWeight.Medium,
            color = if (isHighlighted) {
                themeConfig.readableAccentOnSurface
            } else {
                MaterialTheme.colorScheme.onSurfaceVariant
            },
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun FocusDialCard(
    focusState: FocusTimerUiState,
    accentColor: androidx.compose.ui.graphics.Color,
    onStartOrResume: () -> Unit,
    onPause: () -> Unit,
    onReset: () -> Unit,
    onSkipPhase: () -> Unit,
    onSelectPresetMinutes: (Int) -> Unit,
    onAdjustMinutes: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val animatedProgress by animateFloatAsState(
        targetValue = focusState.progressFraction,
        animationSpec = if (reducedMotion) snap() else DueTodayMotion.ringSpring(visibilityThreshold = 0.001f),
        label = "focus_ring_progress"
    )
    val trackColor = MaterialTheme.colorScheme.surfaceVariant

    val formattedTime = remember(focusState.remainingMillis) {
        formatCountdownClock(focusState.remainingMillis)
    }

    val isMidSession = focusState.remainingMillis in 1_000L until focusState.totalDurationMillis
    val statusLabel = when {
        focusState.isRunning && focusState.endAtEpochMillis != null -> {
            val endText = remember(focusState.endAtEpochMillis) {
                DueDateFormatter.formatTime(focusState.endAtEpochMillis, isAllDay = false)
            }
            stringResource(R.string.focus_ends_at, endText)
        }
        isMidSession -> stringResource(R.string.focus_paused_label)
        else -> stringResource(R.string.focus_ready_label)
    }

    val primaryButtonText = when {
        focusState.isRunning -> stringResource(R.string.focus_pause)
        isMidSession -> stringResource(R.string.focus_resume)
        else -> stringResource(R.string.focus_start)
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(28.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 28.dp,
                accentColor = accentColor,
                elevation = 3.dp
            )
            .borderBeam(
                cornerRadiusDp = 28.dp,
                accentColor = accentColor
            )
            .testTag("focus_dial_card")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Box(
                modifier = Modifier.size(226.dp),
                contentAlignment = Alignment.Center
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val strokePx = 12.dp.toPx()
                    val diameter = size.minDimension - strokePx
                    val topLeft = Offset((size.width - diameter) / 2f, (size.height - diameter) / 2f)
                    val arcSize = Size(diameter, diameter)

                    drawArc(
                        color = trackColor,
                        startAngle = 0f,
                        sweepAngle = 360f,
                        useCenter = false,
                        topLeft = topLeft,
                        size = arcSize,
                        style = Stroke(width = strokePx, cap = StrokeCap.Round)
                    )

                    val sweep = (animatedProgress * 360f).coerceIn(0f, 360f)
                    if (sweep > 0.5f) {
                        drawArc(
                            color = accentColor,
                            startAngle = -90f,
                            sweepAngle = sweep,
                            useCenter = false,
                            topLeft = topLeft,
                            size = arcSize,
                            style = Stroke(width = strokePx, cap = StrokeCap.Round)
                        )
                    }
                }

                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = formattedTime,
                        style = MonoStatStyle.copy(
                            fontSize = 46.sp,
                            lineHeight = 50.sp,
                            fontWeight = FontWeight.Bold,
                            fontFeatureSettings = "tnum"
                        ),
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.testTag("focus_countdown_text")
                    )
                    Text(
                        text = statusLabel,
                        style = MaterialTheme.typography.bodySmall,
                        color = if (focusState.isRunning) accentColor else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Primary Controls: Reset - Play/Pause - Skip
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                FilledTonalIconButton(
                    onClick = onReset,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("focus_reset_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Refresh,
                        contentDescription = stringResource(R.string.focus_reset_cd)
                    )
                }

                Button(
                    onClick = { if (focusState.isRunning) onPause() else onStartOrResume() },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = accentColor,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    shape = RoundedCornerShape(999.dp),
                    modifier = Modifier
                        .height(52.dp)
                        .widthIn(min = 152.dp)
                        .testTag("focus_toggle_button")
                ) {
                    MorphingPlayPauseIcon(
                        isRunning = focusState.isRunning,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = primaryButtonText,
                        style = MaterialTheme.typography.labelLarge
                    )
                }

                FilledTonalIconButton(
                    onClick = onSkipPhase,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("focus_skip_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.SkipNext,
                        contentDescription = stringResource(R.string.focus_skip_cd)
                    )
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f))

            // Duration Presets & +/-5m Stepper
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.focus_duration_label),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = stringResource(R.string.focus_minutes_chip, focusState.currentConfiguredMinutes),
                        style = MonoBadgeStyle,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    FilledTonalButton(
                        onClick = { onAdjustMinutes(-5) },
                        enabled = !focusState.isRunning,
                        contentPadding = PaddingValues(horizontal = 10.dp),
                        modifier = Modifier
                            .height(48.dp)
                            .testTag("focus_minus_5_button")
                    ) {
                        Text(text = "-5m", style = MonoBadgeStyle)
                    }

                    Row(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        focusState.mode.presets.forEach { preset ->
                            val selected = focusState.currentConfiguredMinutes == preset
                            FilterChip(
                                selected = selected,
                                enabled = !focusState.isRunning,
                                onClick = { onSelectPresetMinutes(preset) },
                                label = {
                                    Text(
                                        text = stringResource(R.string.focus_minutes_chip, preset),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("focus_preset_chip_$preset")
                            )
                        }
                    }

                    FilledTonalButton(
                        onClick = { onAdjustMinutes(5) },
                        enabled = !focusState.isRunning,
                        contentPadding = PaddingValues(horizontal = 10.dp),
                        modifier = Modifier
                            .height(48.dp)
                            .testTag("focus_plus_5_button")
                    ) {
                        Text(text = "+5m", style = MonoBadgeStyle)
                    }
                }

                DisabledReasonHelper(
                    visible = focusState.isRunning,
                    reason = "Pause timer to adjust duration."
                )
            }
        }
    }
}

@Composable
private fun FocusTaskLinkerCard(
    focusState: FocusTimerUiState,
    openTasks: List<AcademicItemEntity>,
    activeNotes: List<PersonalNoteEntity>,
    onLinkItem: (AcademicItemEntity) -> Unit,
    onLinkNote: (PersonalNoteEntity) -> Unit,
    onSetCustomGoal: (String) -> Unit,
    onClearGoal: () -> Unit,
    modifier: Modifier = Modifier
) {
    var customDraft by rememberSaveable { mutableStateOf("") }
    val focusManager = LocalFocusManager.current

    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(24.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 24.dp,
                elevation = 2.dp
            )
            .testTag("focus_task_card")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Timer,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = stringResource(R.string.focus_task_section),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                if (focusState.linkedTaskTitle.isNotBlank()) {
                    IconButton(
                        onClick = onClearGoal,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("focus_clear_goal_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = stringResource(R.string.focus_task_clear_cd)
                        )
                    }
                }
            }

            if (focusState.linkedTaskTitle.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        if (focusState.linkedCourseName.isNotBlank()) {
                            Text(
                                text = focusState.linkedCourseName,
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        Text(
                            text = focusState.linkedTaskTitle,
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            } else {
                Text(
                    text = stringResource(R.string.focus_task_pick_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (openTasks.isNotEmpty() || activeNotes.isNotEmpty()) {
                LazyRow(
                    modifier = Modifier.dueTodayRubberBandOverscroll(androidx.compose.foundation.gestures.Orientation.Horizontal),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(
                        items = openTasks,
                        key = { "focus_pick_item_${it.id}" }
                    ) { item ->
                        val selected = focusState.linkedTaskId == "item:${item.id}"
                        FilterChip(
                            selected = selected,
                            onClick = { if (selected) onClearGoal() else onLinkItem(item) },
                            leadingIcon = {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(courseAccentColor(item.courseColorIndex))
                                )
                            },
                            label = {
                                Text(
                                    text = item.title,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.widthIn(max = 180.dp)
                                )
                            },
                            modifier = Modifier
                                .height(48.dp)
                                .testTag("focus_task_chip_${item.id}")
                        )
                    }
                    items(
                        items = activeNotes,
                        key = { "focus_pick_note_${it.id}" }
                    ) { note ->
                        val selected = focusState.linkedTaskId == "note:${note.id}"
                        FilterChip(
                            selected = selected,
                            onClick = { if (selected) onClearGoal() else onLinkNote(note) },
                            leadingIcon = {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(courseAccentColor(note.colorIndex))
                                )
                            },
                            label = {
                                Text(
                                    text = note.title,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.widthIn(max = 180.dp)
                                )
                            },
                            modifier = Modifier
                                .height(48.dp)
                                .testTag("focus_note_chip_${note.id}")
                        )
                    }
                }
            } else {
                Text(
                    text = stringResource(R.string.focus_task_none_due),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = customDraft,
                    onValueChange = { customDraft = it },
                    placeholder = { Text(stringResource(R.string.focus_custom_topic_placeholder)) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(
                        onDone = {
                            if (customDraft.isNotBlank()) {
                                onSetCustomGoal(customDraft)
                                customDraft = ""
                                focusManager.clearFocus()
                            }
                        }
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .testTag("focus_custom_goal_input")
                )
                FilledTonalButton(
                    onClick = {
                        if (customDraft.isNotBlank()) {
                            onSetCustomGoal(customDraft)
                            customDraft = ""
                            focusManager.clearFocus()
                        }
                    },
                    enabled = customDraft.isNotBlank(),
                    modifier = Modifier
                        .height(52.dp)
                        .testTag("focus_custom_goal_submit")
                ) {
                    Text(stringResource(R.string.focus_custom_topic_set))
                }
            }

            DisabledReasonHelper(
                visible = customDraft.isBlank(),
                reason = "Enter a focus goal above to enable Set."
            )
        }
    }
}

@Composable
private fun FocusStatsCard(
    focusState: FocusTimerUiState,
    accentColor: androidx.compose.ui.graphics.Color,
    onToggleSound: (Boolean) -> Unit,
    onToggleAutoBreak: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(24.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 24.dp,
                accentColor = accentColor,
                elevation = 2.dp
            )
            .testTag("focus_stats_card")
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                text = stringResource(R.string.focus_stats_title),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    AnimatedCounterText(
                        targetValue = focusState.completedFocusSessionsToday.toFloat(),
                        format = { "${it.roundToInt()}" },
                        style = MonoStatStyle,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = stringResource(R.string.focus_stats_sessions),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    AnimatedCounterText(
                        targetValue = focusState.focusedMinutesToday.toFloat(),
                        format = { "${it.roundToInt()}m" },
                        style = MonoStatStyle,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = stringResource(R.string.focus_stats_minutes),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(top = 6.dp)
                    ) {
                        repeat(4) { index ->
                            val filled = index < focusState.cyclePosition
                            Box(
                                modifier = Modifier
                                    .size(11.dp)
                                    .clip(CircleShape)
                                    .background(
                                        if (filled) accentColor else MaterialTheme.colorScheme.surfaceVariant
                                    )
                            )
                        }
                    }
                    Text(
                        text = "${stringResource(R.string.focus_stats_cycle)} (${focusState.cyclePosition}/4)",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.6f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.NotificationsActive,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = stringResource(R.string.focus_sound_toggle),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                LiquidGlassToggle(
                    checked = focusState.soundEnabled,
                    onCheckedChange = onToggleSound,
                    accentColor = accentColor,
                    modifier = Modifier.testTag("focus_sound_switch")
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.focus_autobreak_toggle),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
                LiquidGlassToggle(
                    checked = focusState.autoStartBreak,
                    onCheckedChange = onToggleAutoBreak,
                    accentColor = accentColor,
                    modifier = Modifier.testTag("focus_autobreak_switch")
                )
            }
        }
    }
}

@Composable
private fun FocusHistoryRow(entry: FocusSessionEntry) {
    val timeText = remember(entry.completedAtMillis) {
        DueDateFormatter.formatTime(entry.completedAtMillis, isAllDay = false)
    }
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(20.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 20.dp,
                elevation = 1.dp
            )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.weight(1f)
            ) {
                Icon(
                    imageVector = Icons.Outlined.CheckCircle,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.tertiary,
                    modifier = Modifier.size(18.dp)
                )
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = entry.taskTitle,
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val meta = if (entry.courseName.isNotBlank()) {
                        "${entry.courseName}, $timeText"
                    } else {
                        timeText
                    }
                    Text(
                        text = meta,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Spacer(modifier = Modifier.width(8.dp))

            Text(
                text = stringResource(R.string.focus_minutes_chip, entry.durationMinutes),
                style = MonoBadgeStyle,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

private fun formatCountdownClock(remainingMillis: Long): String {
    val totalSeconds = ((remainingMillis + 999L) / 1000L).coerceAtLeast(0L)
    val minutes = totalSeconds / 60L
    val seconds = totalSeconds % 60L
    return String.format(Locale.US, "%02d:%02d", minutes, seconds)
}
