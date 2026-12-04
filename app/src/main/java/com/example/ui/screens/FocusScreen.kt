package com.example.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import com.example.ui.focus.FocusMode
import com.example.ui.focus.FocusSessionEntry
import com.example.ui.focus.FocusTimerUiState
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.MonoStatStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.pressScale
import com.example.ui.theme.staggeredEntrance
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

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
            .testTag("focus_screen"),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Header
        item(key = "focus_header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .staggeredEntrance(0, key = "focus_header"),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = stringResource(R.string.focus_eyebrow),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Text(
                        text = stringResource(R.string.focus_title),
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }

                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = accentColor.copy(alpha = 0.14f)
                ) {
                    Text(
                        text = focusState.mode.label,
                        style = MonoBadgeStyle,
                        color = accentColor,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        }

        // Mode Segmented Switcher
        item(key = "focus_modes") {
            FocusModeSwitcher(
                selectedMode = focusState.mode,
                onSelectMode = onSelectMode,
                modifier = Modifier.staggeredEntrance(1, key = "focus_modes")
            )
        }

        // Hero Countdown Dial & Controls
        item(key = "focus_dial") {
            FocusDialCard(
                focusState = focusState,
                accentColor = accentColor,
                onStartOrResume = onStartOrResume,
                onPause = onPause,
                onReset = onReset,
                onSkipPhase = onSkipPhase,
                onSelectPresetMinutes = onSelectPresetMinutes,
                onAdjustMinutes = onAdjustMinutes,
                modifier = Modifier.staggeredEntrance(2, key = "focus_dial")
            )
        }

        // Coursework & Note Goal Linker
        item(key = "focus_task_linker") {
            FocusTaskLinkerCard(
                focusState = focusState,
                openTasks = openTasks,
                activeNotes = activeNotes,
                onLinkItem = onLinkItem,
                onLinkNote = onLinkNote,
                onSetCustomGoal = onSetCustomGoal,
                onClearGoal = onClearGoal,
                modifier = Modifier.staggeredEntrance(3, key = "focus_task_linker")
            )
        }

        // Daily Stats & Preferences
        item(key = "focus_stats") {
            FocusStatsCard(
                focusState = focusState,
                accentColor = accentColor,
                onToggleSound = onToggleSound,
                onToggleAutoBreak = onToggleAutoBreak,
                modifier = Modifier.staggeredEntrance(4, key = "focus_stats")
            )
        }

        // Completed Sessions Today
        if (focusState.recentSessions.isNotEmpty()) {
            item(key = "focus_recent_header") {
                Text(
                    text = stringResource(R.string.focus_recent_title),
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
            items(
                items = focusState.recentSessions,
                key = { "focus_entry_${it.id}" }
            ) { entry ->
                FocusHistoryRow(entry = entry)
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
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = modifier
            .fillMaxWidth()
            .testTag("focus_mode_switcher")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            FocusMode.entries.forEach { mode ->
                val selected = mode == selectedMode
                val label = when (mode) {
                    FocusMode.FOCUS -> stringResource(R.string.focus_mode_focus)
                    FocusMode.SHORT_BREAK -> stringResource(R.string.focus_mode_short_break)
                    FocusMode.LONG_BREAK -> stringResource(R.string.focus_mode_long_break)
                }
                val tag = when (mode) {
                    FocusMode.FOCUS -> "focus_mode_focus"
                    FocusMode.SHORT_BREAK -> "focus_mode_short_break"
                    FocusMode.LONG_BREAK -> "focus_mode_long_break"
                }
                val bgColor by animateColorAsState(
                    targetValue = if (selected) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceVariant,
                    animationSpec = tween(180),
                    label = "mode_pill_bg_${mode.name}"
                )
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(44.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(bgColor)
                        .clickable { onSelectMode(mode) }
                        .testTag(tag),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelLarge,
                        color = if (selected) {
                            MaterialTheme.colorScheme.onSurface
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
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
    val animatedProgress by animateFloatAsState(
        targetValue = focusState.progressFraction,
        animationSpec = tween(durationMillis = 220, easing = LinearEasing),
        label = "focus_ring_progress"
    )
    val trackColor = MaterialTheme.colorScheme.surfaceVariant

    val formattedTime = remember(focusState.remainingMillis) {
        formatCountdownClock(focusState.remainingMillis)
    }

    val isMidSession = focusState.remainingMillis in 1_000L until focusState.totalDurationMillis
    val statusLabel = when {
        focusState.isRunning && focusState.endAtEpochMillis != null -> {
            val endText = SimpleDateFormat("h:mm a", Locale.getDefault())
                .format(Date(focusState.endAtEpochMillis))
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

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = modifier
            .fillMaxWidth()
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

                val toggleInteraction = remember { MutableInteractionSource() }
                Button(
                    onClick = { if (focusState.isRunning) onPause() else onStartOrResume() },
                    interactionSource = toggleInteraction,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = accentColor,
                        contentColor = MaterialTheme.colorScheme.onPrimary
                    ),
                    shape = RoundedCornerShape(999.dp),
                    modifier = Modifier
                        .height(52.dp)
                        .widthIn(min = 152.dp)
                        .pressScale(toggleInteraction, pressedScale = 0.96f)
                        .testTag("focus_toggle_button")
                ) {
                    Icon(
                        imageVector = if (focusState.isRunning) Icons.Outlined.Pause else Icons.Outlined.PlayArrow,
                        contentDescription = null,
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

    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = modifier
            .fillMaxWidth()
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
    Surface(
        shape = MaterialTheme.shapes.large,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = modifier
            .fillMaxWidth()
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
                    Text(
                        text = "${focusState.completedFocusSessionsToday}",
                        style = MonoStatStyle.copy(fontFeatureSettings = "tnum"),
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = stringResource(R.string.focus_stats_sessions),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "${focusState.focusedMinutesToday}m",
                        style = MonoStatStyle.copy(fontFeatureSettings = "tnum"),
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
                Switch(
                    checked = focusState.soundEnabled,
                    onCheckedChange = onToggleSound,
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
                Switch(
                    checked = focusState.autoStartBreak,
                    onCheckedChange = onToggleAutoBreak,
                    modifier = Modifier.testTag("focus_autobreak_switch")
                )
            }
        }
    }
}

@Composable
private fun FocusHistoryRow(entry: FocusSessionEntry) {
    val timeText = remember(entry.completedAtMillis) {
        SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date(entry.completedAtMillis))
    }
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth()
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
                        "${entry.courseName} • $timeText"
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

            Surface(
                shape = RoundedCornerShape(8.dp),
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Text(
                    text = stringResource(R.string.focus_minutes_chip, entry.durationMinutes),
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                )
            }
        }
    }
}

private fun formatCountdownClock(remainingMillis: Long): String {
    val totalSeconds = ((remainingMillis + 999L) / 1000L).coerceAtLeast(0L)
    val minutes = totalSeconds / 60L
    val seconds = totalSeconds % 60L
    return String.format(Locale.US, "%02d:%02d", minutes, seconds)
}
