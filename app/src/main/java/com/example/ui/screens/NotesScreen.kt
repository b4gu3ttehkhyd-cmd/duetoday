package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.EventRepeat
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.StickyNote2
import com.example.reminders.NoteReminderSchedule
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.PersonalNoteEntity
import com.example.ui.MainUiState
import com.example.ui.NotesFilter
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material3.ripple
import com.example.ui.theme.AnimatedCheckCircle
import com.example.ui.theme.CrossfadeIcon
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import androidx.compose.foundation.lazy.itemsIndexed
import com.example.ui.theme.LocalCardOriginRegistry
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.registerCardOrigin
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.util.DueDateFormatter

@Composable
fun NotesScreen(
    uiState: MainUiState,
    onSelectFilter: (NotesFilter) -> Unit,
    onAddNoteClick: () -> Unit,
    onNoteClick: (PersonalNoteEntity) -> Unit,
    onToggleComplete: (PersonalNoteEntity) -> Unit,
    onTogglePin: (PersonalNoteEntity) -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val now = remember(uiState.notesFilter, uiState.filteredNotes.size) {
        System.currentTimeMillis()
    }

    LazyColumn(
        state = listState,
        modifier = modifier
            .fillMaxSize()
            .dueTodayRubberBandOverscroll(androidx.compose.foundation.gestures.Orientation.Vertical),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item(key = "notes_header", contentType = "header") {
            Column(
                modifier = Modifier.tabStaggeredEntrance(0),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = stringResource(R.string.notes_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.semantics { heading() }
                )
                Text(
                    text = stringResource(
                        R.string.notes_subtitle,
                        uiState.activeNotesCount,
                        uiState.activeNotesRemindersCount
                    ),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Filter Chips
        item(key = "notes_filter_row", contentType = "filter_row") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(1)
                    .dueTodayRubberBandOverscroll(androidx.compose.foundation.gestures.Orientation.Horizontal)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = uiState.notesFilter == NotesFilter.ACTIVE,
                    onClick = { onSelectFilter(NotesFilter.ACTIVE) },
                    label = { Text(stringResource(R.string.notes_filter_active)) },
                    modifier = Modifier.testTag("notes_filter_active")
                )
                FilterChip(
                    selected = uiState.notesFilter == NotesFilter.REMINDERS,
                    onClick = { onSelectFilter(NotesFilter.REMINDERS) },
                    label = { Text(stringResource(R.string.notes_filter_reminders)) },
                    modifier = Modifier.testTag("notes_filter_reminders")
                )
                FilterChip(
                    selected = uiState.notesFilter == NotesFilter.PINNED,
                    onClick = { onSelectFilter(NotesFilter.PINNED) },
                    label = { Text(stringResource(R.string.notes_filter_pinned)) },
                    modifier = Modifier.testTag("notes_filter_pinned")
                )
                FilterChip(
                    selected = uiState.notesFilter == NotesFilter.DONE,
                    onClick = { onSelectFilter(NotesFilter.DONE) },
                    label = { Text(stringResource(R.string.notes_filter_done)) },
                    modifier = Modifier.testTag("notes_filter_done")
                )
            }
        }

        if (uiState.filteredNotes.isEmpty()) {
            item(key = "notes_empty_card", contentType = "empty_card") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(2)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 26.dp,
                            elevation = 2.dp
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.secondaryContainer,
                            modifier = Modifier.size(54.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Outlined.StickyNote2,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                    modifier = Modifier.size(26.dp)
                                )
                            }
                        }
                        Text(
                            text = when (uiState.notesFilter) {
                                NotesFilter.ACTIVE -> stringResource(R.string.notes_empty_active_title)
                                NotesFilter.REMINDERS -> stringResource(R.string.notes_empty_reminders_title)
                                NotesFilter.PINNED -> stringResource(R.string.notes_empty_pinned_title)
                                NotesFilter.DONE -> stringResource(R.string.notes_empty_done_title)
                            },
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.notes_empty_body),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        LiquidGlassButton(
                            onClick = onAddNoteClick,
                            modifier = Modifier.testTag("notes_empty_add_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(stringResource(R.string.notes_add_fab))
                        }
                    }
                }
            }
        } else {
            itemsIndexed(
                items = uiState.filteredNotes,
                key = { _, note -> "note_${note.id}" },
                contentType = { _, _ -> "note_card" }
            ) { idx, note ->
                Box(modifier = Modifier.tabStaggeredEntrance(2 + idx)) {
                    PersonalNoteCard(
                        note = note,
                        nowMillis = now,
                        onClick = { onNoteClick(note) },
                        onToggleComplete = { onToggleComplete(note) },
                        onTogglePin = { onTogglePin(note) }
                    )
                }
            }
        }

        item(key = "notes_bottom_spacer", contentType = "spacer") {
            Spacer(modifier = Modifier.height(84.dp))
        }
    }
}

@Composable
fun PersonalNoteCard(
    note: PersonalNoteEntity,
    nowMillis: Long,
    onClick: () -> Unit,
    onToggleComplete: () -> Unit,
    onTogglePin: () -> Unit,
    modifier: Modifier = Modifier
) {
    val accent = courseAccentColor(note.colorIndex)
    val isDaily = NoteReminderSchedule.isDailyRecurring(note)
    val isReminderPast = NoteReminderSchedule.isReminderPast(note, nowMillis)
    val reminderTimeFormatted = remember(
        note.remindAtMillis,
        note.reminderRecurrence,
        note.reminderStartMillis,
        note.reminderEndMillis,
        note.reminderMinuteOfDay,
        nowMillis
    ) {
        NoteReminderSchedule.formatNoteScheduleSummary(note, nowMillis)
    }

    val containerColor = if (note.isCompleted) {
        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
    } else {
        MaterialTheme.colorScheme.surface
    }
    val borderColor = if (isReminderPast) {
        MaterialTheme.colorScheme.error.copy(alpha = 0.55f)
    } else {
        MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)
    }
    val titleColor = if (note.isCompleted) {
        MaterialTheme.colorScheme.onSurfaceVariant
    } else {
        MaterialTheme.colorScheme.onSurface
    }
    val accentStripeColor = if (note.isCompleted) accent.copy(alpha = 0.35f) else accent
    val pinTint = if (note.isPinned) {
        MaterialTheme.colorScheme.secondary
    } else {
        MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
    }

    val cardInteraction = remember { MutableInteractionSource() }
    val cardOriginRegistry = LocalCardOriginRegistry.current
    val cardKey = "note:${note.id}"
    Box(
        modifier = modifier
            .fillMaxWidth()
            .registerCardOrigin(cardKey)
            .pressScale(cardInteraction, pressedScale = 0.985f)
            .liquidGlassSurface(
                shape = RoundedCornerShape(22.dp),
                style = if (note.isCompleted) GlassSurfaceStyle.SUBTLE_CARD else GlassSurfaceStyle.CARD,
                cornerRadiusDp = 22.dp,
                accentColor = if (isReminderPast) MaterialTheme.colorScheme.error else accent,
                elevation = if (note.isCompleted) 0.dp else 2.dp
            )
            .clickable(
                interactionSource = cardInteraction,
                indication = ripple(),
                onClick = {
                    cardOriginRegistry?.capture(cardKey)
                    onClick()
                }
            )
            .testTag("personal_note_card_${note.id}")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .drawBehind {
                    drawRect(
                        color = accentStripeColor,
                        size = Size(width = 4.dp.toPx(), height = size.height)
                    )
                }
                .padding(start = 4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(
                onClick = onToggleComplete,
                modifier = Modifier
                    .padding(start = 2.dp)
                    .testTag("note_check_${note.id}")
            ) {
                AnimatedCheckCircle(
                    checked = note.isCompleted,
                    contentDescription = stringResource(R.string.cd_mark_note_done),
                    checkedTint = MaterialTheme.colorScheme.tertiary,
                    uncheckedTint = MaterialTheme.colorScheme.onSurfaceVariant,
                    checkMarkColor = MaterialTheme.colorScheme.onTertiary,
                    size = 24.dp
                )
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = 12.dp, horizontal = 4.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = note.title,
                    style = MaterialTheme.typography.titleMedium.copy(
                        textDecoration = if (note.isCompleted) TextDecoration.LineThrough else TextDecoration.None
                    ),
                    color = titleColor,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )

                if (note.body.isNotBlank()) {
                    Text(
                        text = note.body,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                if (reminderTimeFormatted != null) {
                    Spacer(modifier = Modifier.height(2.dp))
                    if (isReminderPast && !note.isCompleted) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.errorContainer
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = if (isDaily) Icons.Outlined.EventRepeat else Icons.Outlined.NotificationsActive,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onErrorContainer,
                                    modifier = Modifier.size(13.dp)
                                )
                                Text(
                                    text = reminderTimeFormatted,
                                    style = MonoBadgeStyle,
                                    color = MaterialTheme.colorScheme.onErrorContainer
                                )
                            }
                        }
                    } else {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = if (isDaily) Icons.Outlined.EventRepeat else Icons.Outlined.NotificationsActive,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = reminderTimeFormatted,
                                style = MonoBadgeStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            IconButton(
                onClick = onTogglePin,
                modifier = Modifier.testTag("note_pin_${note.id}")
            ) {
                CrossfadeIcon(
                    imageVector = if (note.isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                    contentDescription = stringResource(R.string.cd_pin_note),
                    tint = pinTint,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}

