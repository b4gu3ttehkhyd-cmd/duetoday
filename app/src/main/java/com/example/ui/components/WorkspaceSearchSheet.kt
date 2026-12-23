package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.MainUiState
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.WorkspaceSearchCategory
import com.example.ui.util.WorkspaceSearchEngine
import com.example.ui.util.WorkspaceSearchEntry

@Composable
fun WorkspaceSearchOverlay(
    uiState: MainUiState,
    onDismiss: () -> Unit,
    onSelectAssignment: (AcademicItemEntity) -> Unit,
    onSelectClass: (ClassSessionEntity) -> Unit,
    onSelectAnnouncement: (AnnouncementEntity) -> Unit,
    onSelectNote: (PersonalNoteEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    var query by rememberSaveable { mutableStateOf("") }
    val focusRequester = remember { FocusRequester() }
    val listState = rememberLazyListState()
    val nowMillis = remember(query) { System.currentTimeMillis() }

    LaunchedEffect(Unit) {
        runCatching { focusRequester.requestFocus() }
    }

    val searchResult = remember(
        query,
        uiState.allItems,
        uiState.courses,
        uiState.allClassSessions,
        uiState.announcements,
        uiState.personalNotes
    ) {
        WorkspaceSearchEngine.search(
            query = query,
            items = uiState.allItems,
            courses = uiState.courses,
            classes = uiState.allClassSessions,
            announcements = uiState.announcements,
            notes = uiState.personalNotes
        )
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.56f))
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onDismiss
            )
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 14.dp, vertical = 14.dp),
        contentAlignment = Alignment.TopCenter
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 640.dp)
                .fillMaxHeight(0.86f)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = {}
                )
                .liquidGlassSurface(
                    shape = RoundedCornerShape(26.dp),
                    style = GlassSurfaceStyle.SHEET,
                    cornerRadiusDp = 26.dp,
                    elevation = 6.dp
                )
                .testTag("workspace_search_sheet")
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Fixed Search Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 14.dp, end = 8.dp, top = 12.dp, bottom = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = {
                            Text(
                                text = stringResource(R.string.workspace_search_placeholder),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Outlined.Search,
                                contentDescription = null,
                                modifier = Modifier.size(19.dp)
                            )
                        },
                        trailingIcon = {
                            if (query.isNotEmpty()) {
                                IconButton(
                                    onClick = { query = "" },
                                    modifier = Modifier
                                        .minimumInteractiveComponentSize()
                                        .testTag("workspace_search_clear")
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.Close,
                                        contentDescription = stringResource(R.string.cd_clear_search),
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .weight(1f)
                            .focusRequester(focusRequester)
                            .testTag("workspace_search_input")
                    )

                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("workspace_search_close")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Close,
                            contentDescription = stringResource(R.string.workspace_search_close_cd)
                        )
                    }
                }

                // Scrolling Results List (scroll position preserved)
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (searchResult.totalCount == 0) {
                        item(key = "search_empty") {
                            HelpfulEmptyStateCard(
                                icon = Icons.Outlined.Search,
                                title = if (query.isNotBlank()) {
                                    stringResource(R.string.workspace_search_no_matches, query.trim())
                                } else {
                                    stringResource(R.string.workspace_search_empty_title)
                                },
                                body = if (query.isNotBlank()) {
                                    stringResource(R.string.workspace_search_no_matches_body)
                                } else {
                                    stringResource(R.string.workspace_search_empty_body)
                                },
                                primaryActionLabel = if (query.isNotBlank()) {
                                    stringResource(R.string.workspace_search_clear_cta)
                                } else null,
                                onPrimaryAction = if (query.isNotBlank()) ({ query = "" }) else null
                            )
                        }
                    } else {
                        if (query.isBlank()) {
                            item(key = "search_hint") {
                                Text(
                                    text = stringResource(R.string.workspace_search_quick_jump),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp)
                                )
                            }
                        }

                        searchResult.groups.forEach { group ->
                            item(key = "group_head_${group.category.name}") {
                                val catIcon = when (group.category) {
                                    WorkspaceSearchCategory.ASSIGNMENTS -> Icons.Outlined.EventNote
                                    WorkspaceSearchCategory.CLASSES -> Icons.Outlined.CalendarMonth
                                    WorkspaceSearchCategory.ANNOUNCEMENTS -> Icons.Outlined.Campaign
                                    WorkspaceSearchCategory.NOTES -> Icons.Outlined.StickyNote2
                                }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(top = 6.dp, start = 4.dp, end = 4.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = catIcon,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = group.label.uppercase(),
                                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Text(
                                        text = "${group.entries.size}",
                                        style = MonoBadgeStyle,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }

                            items(
                                items = group.entries,
                                key = { entry ->
                                    when (entry) {
                                        is WorkspaceSearchEntry.Assignment -> "sr_a_${entry.item.id}"
                                        is WorkspaceSearchEntry.ClassSession -> "sr_c_${entry.session.id}"
                                        is WorkspaceSearchEntry.Announcement -> "sr_ann_${entry.announcement.id}"
                                        is WorkspaceSearchEntry.Note -> "sr_n_${entry.note.id}"
                                    }
                                }
                            ) { entry ->
                                WorkspaceSearchRow(
                                    entry = entry,
                                    nowMillis = nowMillis,
                                    onClick = {
                                        onDismiss()
                                        when (entry) {
                                            is WorkspaceSearchEntry.Assignment -> onSelectAssignment(entry.item)
                                            is WorkspaceSearchEntry.ClassSession -> onSelectClass(entry.session)
                                            is WorkspaceSearchEntry.Announcement -> onSelectAnnouncement(entry.announcement)
                                            is WorkspaceSearchEntry.Note -> onSelectNote(entry.note)
                                        }
                                    }
                                )
                            }
                        }

                        item(key = "search_bottom_pad") {
                            Spacer(modifier = Modifier.height(10.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WorkspaceSearchRow(
    entry: WorkspaceSearchEntry,
    nowMillis: Long,
    onClick: () -> Unit
) {
    val dotColor: Color
    val title: String
    val subtitle: String
    val badge: String

    when (entry) {
        is WorkspaceSearchEntry.Assignment -> {
            val it = entry.item
            dotColor = courseAccentColor(entry.course?.colorIndex ?: it.courseColorIndex)
            title = it.title.ifBlank { "Untitled assignment" }
            val courseLabel = entry.course?.courseCode?.takeIf { c -> c.isNotBlank() }
                ?: entry.course?.name
                ?: it.courseName
            val dueLine = it.dueAtMillis?.let { ms ->
                DueDateFormatter.formatDueDateWithRelative(ms, it.isAllDay, it.isDone, nowMillis)
            } ?: "No due date"
            subtitle = "$courseLabel · $dueLine"
            badge = if (it.isDone) "Done" else DueDateFormatter.formatCountdownBadge(it.dueAtMillis, it.isAllDay, it.isDone, nowMillis)
        }
        is WorkspaceSearchEntry.ClassSession -> {
            val s = entry.session
            dotColor = courseAccentColor(s.colorIndex)
            title = s.className.ifBlank { "Class session" }
            val day = DueDateFormatter.fullDayLabel(s.dayOfWeek)
            val time = DueDateFormatter.formatTimeRange(s.startMinuteOfDay, s.endMinuteOfDay)
            subtitle = listOf(day, time, s.location).filter { it.isNotBlank() }.joinToString(" · ")
            badge = s.location.ifBlank { DueDateFormatter.shortDayLabel(s.dayOfWeek) }
        }
        is WorkspaceSearchEntry.Announcement -> {
            val ann = entry.announcement
            dotColor = courseAccentColor(ann.courseColorIndex)
            title = ann.title.ifBlank { "Course announcement" }
            val preview = ann.messagePlain.trim().replace(Regex("\\s+"), " ").take(80)
            subtitle = listOf(ann.courseName.ifBlank { "Canvas" }, preview).filter { it.isNotBlank() }.joinToString(" · ")
            badge = if (ann.isRead) "Read" else "New"
        }
        is WorkspaceSearchEntry.Note -> {
            val n = entry.note
            dotColor = courseAccentColor(n.colorIndex)
            title = n.title.ifBlank { "Untitled note" }
            subtitle = n.body.trim().replace(Regex("\\s+"), " ").take(90).ifBlank { "Personal note" }
            badge = when {
                n.isCompleted -> "Done"
                n.isPinned -> "Pinned"
                else -> "Note"
            }
        }
    }

    val interaction = remember { MutableInteractionSource() }
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.52f),
        modifier = Modifier
            .fillMaxWidth()
            .pressScale(interaction, pressedScale = 0.985f)
            .clip(RoundedCornerShape(16.dp))
            .clickable(
                interactionSource = interaction,
                indication = ripple(),
                onClick = onClick
            )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(9.dp)
                    .clip(CircleShape)
                    .background(dotColor)
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (subtitle.isNotBlank()) {
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            if (badge.isNotBlank()) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surface.copy(alpha = 0.72f)
                ) {
                    Text(
                        text = badge,
                        style = MonoBadgeStyle,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
        }
    }
}
