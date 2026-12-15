package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.EventRepeat
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material.icons.outlined.Update
import com.example.reminders.NoteReminderSchedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.PersonalNoteEntity
import com.example.ui.theme.CourseAccentPalette
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.DueDateFormatter
import kotlinx.coroutines.delay

private val NoteColorTagNames = listOf(
    "Pure White",
    "Brushed Silver",
    "Glacial Mint",
    "Ice Blue",
    "Soft Quartz",
    "Clear Cyan",
    "Champagne Gold",
    "Cool Graphite"
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NoteDetailScreen(
    note: PersonalNoteEntity,
    onBack: () -> Unit,
    onEdit: () -> Unit,
    onToggleComplete: () -> Unit,
    onTogglePin: () -> Unit,
    onDelete: () -> Unit,
    onStartFocus: () -> Unit,
    onAskGemini: () -> Unit,
    modifier: Modifier = Modifier
) {
    val clipboardManager = LocalClipboardManager.current
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var copiedJustNow by remember { mutableStateOf(false) }

    LaunchedEffect(copiedJustNow) {
        if (copiedJustNow) {
            delay(1800)
            copiedJustNow = false
        }
    }

    val nowMillis = remember(
        note.id,
        note.updatedAtMillis,
        note.remindAtMillis,
        note.reminderRecurrence,
        note.reminderStartMillis,
        note.reminderEndMillis,
        note.reminderMinuteOfDay,
        note.isCompleted
    ) {
        System.currentTimeMillis()
    }
    val accent = courseAccentColor(note.colorIndex)
    val safeColorIndex = ((note.colorIndex % CourseAccentPalette.size) + CourseAccentPalette.size) % CourseAccentPalette.size
    val colorLabel = NoteColorTagNames.getOrElse(safeColorIndex) { "Accent" }
    val isDaily = NoteReminderSchedule.isDailyRecurring(note)
    val isReminderPast = NoteReminderSchedule.isReminderPast(note, nowMillis)
    val reminderFormatted = remember(
        note.remindAtMillis,
        note.reminderRecurrence,
        note.reminderStartMillis,
        note.reminderEndMillis,
        note.reminderMinuteOfDay,
        nowMillis
    ) {
        NoteReminderSchedule.formatNoteScheduleSummary(note, nowMillis)
    }
    val nextAlertFormatted = remember(
        isDaily,
        note.remindAtMillis,
        note.reminderRecurrence,
        note.reminderStartMillis,
        note.reminderEndMillis,
        note.reminderMinuteOfDay,
        note.isCompleted,
        nowMillis
    ) {
        if (!isDaily || note.isCompleted) null
        else NoteReminderSchedule.computeNextTriggerMillis(note, nowMillis)
            ?.let { DueDateFormatter.formatFullDueDateTime(it, isAllDay = false) }
    }
    val createdFormatted = remember(note.createdAtMillis) {
        DueDateFormatter.formatFullDueDateTime(note.createdAtMillis, isAllDay = false)
    }
    val updatedFormatted = remember(note.updatedAtMillis) {
        DueDateFormatter.formatFullDueDateTime(note.updatedAtMillis, isAllDay = false)
    }

    LiquidGlassBackdrop(modifier = modifier.fillMaxSize()) {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            containerColor = Color.Transparent,
            contentWindowInsets = WindowInsets.safeDrawing
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
                contentAlignment = Alignment.TopCenter
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .widthIn(max = 780.dp)
                ) {
                    // Top Bar
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            IconButton(
                                onClick = onBack,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("note_detail_back_button")
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                    contentDescription = stringResource(R.string.note_detail_back_cd),
                                    tint = MaterialTheme.colorScheme.onBackground
                                )
                            }
                            Spacer(modifier = Modifier.width(4.dp))
                            Column {
                                Text(
                                    text = stringResource(R.string.note_detail_eyebrow),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.secondary
                                )
                                Text(
                                    text = stringResource(R.string.note_detail_screen_title),
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.onBackground
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            IconButton(
                                onClick = onTogglePin,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("note_detail_pin_button")
                            ) {
                                Icon(
                                    imageVector = if (note.isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                                    contentDescription = stringResource(R.string.cd_pin_note),
                                    tint = if (note.isPinned) {
                                        MaterialTheme.colorScheme.secondary
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )
                            }

                            IconButton(
                                onClick = { showDeleteConfirm = true },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("note_detail_delete_icon_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Delete,
                                    contentDescription = stringResource(R.string.cd_delete_note),
                                    tint = MaterialTheme.colorScheme.error
                                )
                            }

                            FilledTonalButton(
                                onClick = onEdit,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("note_detail_top_edit_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Edit,
                                    contentDescription = stringResource(R.string.note_detail_edit_cd),
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.note_detail_edit))
                            }
                        }
                    }

                    // Scrollable Content
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(horizontal = 20.dp)
                            .padding(top = 4.dp, bottom = 28.dp)
                            .navigationBarsPadding(),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        // Hero Title & Status Card
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .liquidGlassSurface(
                                    shape = RoundedCornerShape(26.dp),
                                    style = GlassSurfaceStyle.CARD,
                                    cornerRadiusDp = 26.dp,
                                    accentColor = if (isReminderPast) MaterialTheme.colorScheme.error else accent,
                                    elevation = 8.dp
                                )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .drawBehind {
                                        drawRect(
                                            color = if (note.isCompleted) accent.copy(alpha = 0.4f) else accent,
                                            size = Size(width = 6.dp.toPx(), height = size.height)
                                        )
                                    }
                                    .padding(start = 22.dp, end = 18.dp, top = 18.dp, bottom = 20.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    // Completion badge
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (note.isCompleted) {
                                            MaterialTheme.colorScheme.tertiaryContainer
                                        } else {
                                            MaterialTheme.colorScheme.primaryContainer
                                        }
                                    ) {
                                        Text(
                                            text = if (note.isCompleted) {
                                                stringResource(R.string.note_detail_status_done)
                                            } else {
                                                stringResource(R.string.note_detail_status_todo)
                                            },
                                            style = MonoBadgeStyle,
                                            color = if (note.isCompleted) {
                                                MaterialTheme.colorScheme.onTertiaryContainer
                                            } else {
                                                MaterialTheme.colorScheme.onPrimaryContainer
                                            },
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }

                                    if (note.isPinned) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.secondaryContainer
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.PushPin,
                                                    contentDescription = null,
                                                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                                    modifier = Modifier.size(12.dp)
                                                )
                                                Text(
                                                    text = stringResource(R.string.note_detail_status_pinned),
                                                    style = MonoBadgeStyle,
                                                    color = MaterialTheme.colorScheme.onSecondaryContainer
                                                )
                                            }
                                        }
                                    }

                                    if (reminderFormatted != null) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = when {
                                                note.isCompleted -> MaterialTheme.colorScheme.surfaceVariant
                                                isReminderPast -> MaterialTheme.colorScheme.errorContainer
                                                else -> MaterialTheme.colorScheme.secondaryContainer
                                            }
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                Icon(
                                                    imageVector = if (isDaily) Icons.Outlined.EventRepeat else Icons.Outlined.NotificationsActive,
                                                    contentDescription = null,
                                                    tint = when {
                                                        note.isCompleted -> MaterialTheme.colorScheme.onSurfaceVariant
                                                        isReminderPast -> MaterialTheme.colorScheme.onErrorContainer
                                                        else -> MaterialTheme.colorScheme.onSecondaryContainer
                                                    },
                                                    modifier = Modifier.size(13.dp)
                                                )
                                                Text(
                                                    text = when {
                                                        isReminderPast -> stringResource(R.string.note_detail_status_reminder_overdue)
                                                        isDaily -> stringResource(R.string.note_detail_status_reminder_daily)
                                                        else -> stringResource(R.string.note_detail_status_reminder_scheduled)
                                                    },
                                                    style = MonoBadgeStyle,
                                                    color = when {
                                                        note.isCompleted -> MaterialTheme.colorScheme.onSurfaceVariant
                                                        isReminderPast -> MaterialTheme.colorScheme.onErrorContainer
                                                        else -> MaterialTheme.colorScheme.onSecondaryContainer
                                                    }
                                                )
                                            }
                                        }
                                    }
                                }

                                SelectionContainer {
                                    Text(
                                        text = note.title,
                                        style = MaterialTheme.typography.headlineSmall.copy(
                                            fontWeight = FontWeight.Bold,
                                            textDecoration = if (note.isCompleted) {
                                                TextDecoration.LineThrough
                                            } else {
                                                TextDecoration.None
                                            }
                                        ),
                                        color = if (note.isCompleted) {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        } else {
                                            MaterialTheme.colorScheme.onSurface
                                        },
                                        modifier = Modifier.testTag("note_detail_title")
                                    )
                                }
                            }
                        }

                        // Full Note Details / Body Card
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
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = stringResource(R.string.note_detail_body_heading),
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )

                                    TextButton(
                                        onClick = {
                                            val textToCopy = buildString {
                                                append(note.title.trim())
                                                if (note.body.isNotBlank()) {
                                                    append("\n\n")
                                                    append(note.body.trim())
                                                }
                                            }
                                            clipboardManager.setText(AnnotatedString(textToCopy))
                                            copiedJustNow = true
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        modifier = Modifier.testTag("note_detail_copy_button")
                                    ) {
                                        Icon(
                                            imageVector = if (copiedJustNow) Icons.Outlined.Check else Icons.Outlined.ContentCopy,
                                            contentDescription = null,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = if (copiedJustNow) {
                                                stringResource(R.string.gemini_copied)
                                            } else {
                                                stringResource(R.string.note_detail_copy)
                                            }
                                        )
                                    }
                                }

                                if (note.body.isNotBlank()) {
                                    SelectionContainer {
                                        Text(
                                            text = note.body,
                                            style = MaterialTheme.typography.bodyLarge,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.testTag("note_detail_body")
                                        )
                                    }
                                } else {
                                    Text(
                                        text = stringResource(R.string.note_detail_body_empty),
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.testTag("note_detail_body_empty")
                                    )
                                }
                            }
                        }

                        // Complete Note Metadata Card
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .liquidGlassSurface(
                                    shape = RoundedCornerShape(24.dp),
                                    style = GlassSurfaceStyle.SUBTLE_CARD,
                                    cornerRadiusDp = 24.dp,
                                    elevation = 4.dp
                                )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(18.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Text(
                                    text = stringResource(R.string.note_detail_info_heading),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )

                                NoteMetadataRow(
                                    icon = if (isDaily) Icons.Outlined.EventRepeat else Icons.Outlined.NotificationsActive,
                                    iconTint = if (isReminderPast) {
                                        MaterialTheme.colorScheme.error
                                    } else {
                                        MaterialTheme.colorScheme.secondary
                                    },
                                    label = stringResource(R.string.note_detail_reminder_label),
                                    value = reminderFormatted ?: stringResource(R.string.note_detail_reminder_none),
                                    valueColor = if (isReminderPast) {
                                        MaterialTheme.colorScheme.error
                                    } else if (reminderFormatted != null) {
                                        MaterialTheme.colorScheme.onSurface
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )

                                if (nextAlertFormatted != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    NoteMetadataRow(
                                        icon = Icons.Outlined.Event,
                                        iconTint = MaterialTheme.colorScheme.primary,
                                        label = stringResource(R.string.note_detail_next_reminder_label),
                                        value = nextAlertFormatted
                                    )
                                }

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                NoteMetadataRow(
                                    icon = Icons.Outlined.PushPin,
                                    iconTint = MaterialTheme.colorScheme.primary,
                                    label = stringResource(R.string.note_detail_pinned_label),
                                    value = if (note.isPinned) {
                                        stringResource(R.string.note_detail_pinned_yes)
                                    } else {
                                        stringResource(R.string.note_detail_pinned_no)
                                    },
                                    valueColor = if (note.isPinned) {
                                        MaterialTheme.colorScheme.onSurface
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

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
                                            imageVector = Icons.Outlined.Palette,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text(
                                            text = stringResource(R.string.note_detail_color_label),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(12.dp)
                                                .clip(CircleShape)
                                                .background(accent)
                                        )
                                        Text(
                                            text = colorLabel,
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                }

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                NoteMetadataRow(
                                    icon = Icons.Outlined.Schedule,
                                    iconTint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    label = stringResource(R.string.note_detail_created_label),
                                    value = createdFormatted
                                )

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                NoteMetadataRow(
                                    icon = Icons.Outlined.Update,
                                    iconTint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    label = stringResource(R.string.note_detail_updated_label),
                                    value = updatedFormatted
                                )
                            }
                        }

                        // Primary Action Row: Mark Done / Due + Edit Note
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Button(
                                onClick = onToggleComplete,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(50.dp)
                                    .testTag("note_detail_toggle_done_button"),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (note.isCompleted) {
                                        MaterialTheme.colorScheme.surfaceVariant
                                    } else {
                                        MaterialTheme.colorScheme.tertiary
                                    },
                                    contentColor = if (note.isCompleted) {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    } else {
                                        MaterialTheme.colorScheme.onTertiary
                                    }
                                )
                            ) {
                                Icon(
                                    imageVector = if (note.isCompleted) Icons.Outlined.Undo else Icons.Outlined.CheckCircle,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (note.isCompleted) {
                                        stringResource(R.string.detail_mark_undone)
                                    } else {
                                        stringResource(R.string.detail_mark_done)
                                    },
                                    maxLines = 1
                                )
                            }

                            OutlinedButton(
                                onClick = onEdit,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(50.dp)
                                    .testTag("note_detail_edit_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Edit,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = stringResource(R.string.note_detail_edit),
                                    maxLines = 1
                                )
                            }
                        }

                        // Secondary Integration Row: Focus + Ask Gemini
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            FilledTonalButton(
                                onClick = onStartFocus,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("note_detail_focus_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Timer,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.detail_start_focus),
                                    maxLines = 1
                                )
                            }

                            FilledTonalButton(
                                onClick = onAskGemini,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .testTag("note_detail_ask_gemini_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.note_detail_ask_gemini),
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text(stringResource(R.string.note_detail_delete_confirm_title)) },
            text = {
                Text(
                    stringResource(
                        R.string.note_detail_delete_confirm_body,
                        note.title.ifBlank { "this note" }
                    )
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDeleteConfirm = false
                        onDelete()
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError
                    ),
                    modifier = Modifier.testTag("note_detail_confirm_delete_button")
                ) {
                    Text(stringResource(R.string.note_sheet_delete))
                }
            },
            dismissButton = {
                TextButton(
                    onClick = { showDeleteConfirm = false },
                    modifier = Modifier.testTag("note_detail_cancel_delete_button")
                ) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        )
    }
}

@Composable
private fun NoteMetadataRow(
    icon: ImageVector,
    iconTint: Color,
    label: String,
    value: String,
    valueColor: Color = MaterialTheme.colorScheme.onSurface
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
                imageVector = icon,
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(18.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Spacer(modifier = Modifier.width(12.dp))
        Text(
            text = value,
            style = MonoBadgeStyle,
            color = valueColor
        )
    }
}
