package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.ui.MainUiState
import com.example.ui.components.AssignmentCard
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.MonoStatStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.DueDateFormatter

@Composable
fun TodayScreen(
    uiState: MainUiState,
    onSyncNow: () -> Unit,
    onOpenConnect: () -> Unit,
    onItemClick: (AcademicItemEntity) -> Unit,
    onToggleComplete: (AcademicItemEntity) -> Unit,
    onOpenScheduleTab: () -> Unit,
    onOpenClassesTab: () -> Unit,
    onAddClassClick: () -> Unit,
    onEditClassClick: (ClassSessionEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    val totalTodayTasks = uiState.dueTodayPendingItems.size + uiState.dueTodayCompletedItems.size
    val doneTodayTasks = uiState.dueTodayCompletedItems.size
    val progress = if (totalTodayTasks > 0) doneTodayTasks.toFloat() / totalTodayTasks.toFloat() else 1f

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Editorial Date Header + Sync Pill
        item(key = "today_header") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = DueDateFormatter.formatHeaderDate().uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = if (uiState.account.studentName.isNotBlank()) {
                            val firstName = uiState.account.studentName.substringBefore(" ")
                            stringResource(R.string.today_greeting_named, firstName)
                        } else {
                            stringResource(R.string.today_greeting_default)
                        },
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = if (uiState.account.isConnected) {
                            stringResource(
                                R.string.today_last_synced,
                                DueDateFormatter.formatRelativeSyncTime(uiState.account.lastSyncEpochMillis)
                            )
                        } else {
                            stringResource(R.string.today_not_synced)
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Spacer(modifier = Modifier.width(10.dp))

                if (uiState.account.isConnected) {
                    FilledTonalButton(
                        onClick = onSyncNow,
                        enabled = !uiState.isSyncing,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("today_sync_button")
                    ) {
                        if (uiState.isSyncing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.today_syncing))
                        } else {
                            Icon(
                                imageVector = Icons.Outlined.Refresh,
                                contentDescription = stringResource(R.string.cd_sync_button),
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(stringResource(R.string.today_sync_now))
                        }
                    }
                } else {
                    Button(
                        onClick = onOpenConnect,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("today_link_canvas_top_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Link,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(stringResource(R.string.today_link_canvas_cta))
                    }
                }
            }
        }

        // Today's Atmospheric Pulse Card
        item(key = "today_pulse_card") {
            val primaryColor = MaterialTheme.colorScheme.primary
            val secondaryColor = MaterialTheme.colorScheme.secondary
            val onPrimary = MaterialTheme.colorScheme.onPrimary

            Surface(
                shape = MaterialTheme.shapes.large,
                color = Color.Transparent,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(MaterialTheme.shapes.large)
                    .background(
                        Brush.linearGradient(
                            colors = listOf(
                                primaryColor,
                                primaryColor.copy(alpha = 0.86f)
                            )
                        )
                    )
                    .drawBehind {
                        drawCircle(
                            color = secondaryColor.copy(alpha = 0.22f),
                            radius = size.height * 0.72f,
                            center = Offset(size.width * 0.92f, size.height * 0.15f)
                        )
                        drawCircle(
                            color = Color.White.copy(alpha = 0.06f),
                            radius = size.height * 0.55f,
                            center = Offset(size.width * 0.12f, size.height * 0.95f)
                        )
                    }
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        PulseMetric(
                            count = uiState.todayClasses.size,
                            label = stringResource(R.string.today_stat_classes),
                            valueColor = onPrimary,
                            labelColor = onPrimary.copy(alpha = 0.78f)
                        )
                        PulseMetric(
                            count = uiState.dueTodayPendingItems.size,
                            label = stringResource(R.string.today_stat_due_today),
                            valueColor = if (uiState.dueTodayPendingItems.isNotEmpty()) {
                                MaterialTheme.colorScheme.secondaryContainer
                            } else {
                                onPrimary
                            },
                            labelColor = onPrimary.copy(alpha = 0.78f)
                        )
                        PulseMetric(
                            count = uiState.overdueItems.size,
                            label = stringResource(R.string.today_stat_overdue),
                            valueColor = if (uiState.overdueItems.isNotEmpty()) {
                                MaterialTheme.colorScheme.errorContainer
                            } else {
                                onPrimary
                            },
                            labelColor = onPrimary.copy(alpha = 0.78f)
                        )
                        PulseMetric(
                            count = uiState.thisWeekPendingCount,
                            label = stringResource(R.string.today_stat_this_week),
                            valueColor = onPrimary,
                            labelColor = onPrimary.copy(alpha = 0.78f)
                        )
                    }

                    if (totalTodayTasks > 0) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = stringResource(R.string.today_progress_label, doneTodayTasks, totalTodayTasks),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = onPrimary.copy(alpha = 0.9f)
                                )
                                Text(
                                    text = "${(progress * 100).toInt()}%",
                                    style = MonoBadgeStyle,
                                    color = onPrimary
                                )
                            }
                            LinearProgressIndicator(
                                progress = { progress },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(7.dp)
                                    .clip(RoundedCornerShape(4.dp)),
                                color = MaterialTheme.colorScheme.secondaryContainer,
                                trackColor = onPrimary.copy(alpha = 0.22f),
                                strokeCap = StrokeCap.Round
                            )
                        }
                    }
                }
            }
        }

        // TODAY'S CLASSES SECTION
        item(key = "section_today_classes_header") {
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
                        imageVector = Icons.Outlined.Schedule,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = stringResource(R.string.today_section_classes),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    if (uiState.account.classRemindersEnabled && uiState.todayClasses.isNotEmpty()) {
                        Icon(
                            imageVector = Icons.Outlined.NotificationsActive,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                }

                TextButton(
                    onClick = onOpenClassesTab,
                    modifier = Modifier.testTag("today_manage_classes_button")
                ) {
                    Text(stringResource(R.string.today_manage_classes))
                    Spacer(modifier = Modifier.width(2.dp))
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }

        if (uiState.todayClasses.isEmpty()) {
            item(key = "today_no_classes_card") {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.today_no_classes_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = stringResource(R.string.today_no_classes_body),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        FilledTonalButton(
                            onClick = onAddClassClick,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("today_add_class_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(stringResource(R.string.today_add_class_cta))
                        }
                    }
                }
            }
        } else {
            items(uiState.todayClasses, key = { "today_class_${it.id}" }) { session ->
                TodayClassRowCard(
                    session = session,
                    remindersGloballyOn = uiState.account.classRemindersEnabled,
                    onClick = { onEditClassClick(session) }
                )
            }
        }

        // If Canvas isn't linked yet, show an inviting banner card
        if (!uiState.account.isConnected) {
            item(key = "today_canvas_cta_banner") {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.65f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.today_link_canvas_banner_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                        Text(
                            text = stringResource(R.string.today_link_canvas_banner_body),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.85f)
                        )
                        Button(
                            onClick = onOpenConnect,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondary,
                                contentColor = MaterialTheme.colorScheme.onSecondary
                            ),
                            modifier = Modifier.testTag("today_banner_link_canvas_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Link,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.today_link_canvas_cta))
                        }
                    }
                }
            }
        }

        // OVERDUE / NEEDS ATTENTION
        if (uiState.overdueItems.isNotEmpty()) {
            item(key = "section_overdue_header") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(top = 4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.WarningAmber,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.error,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = stringResource(R.string.today_section_overdue),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.error
                    )
                    CountPill(
                        count = uiState.overdueItems.size,
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer
                    )
                }
            }

            items(uiState.overdueItems, key = { "overdue_${it.id}" }) { item ->
                AssignmentCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onToggleComplete = { onToggleComplete(item) },
                    showFullDate = true
                )
            }
        }

        // DUE TODAY SECTION (when Canvas connected)
        if (uiState.account.isConnected) {
            item(key = "section_due_today_header") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(top = 4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.CalendarToday,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.size(19.dp)
                    )
                    Text(
                        text = stringResource(R.string.today_section_due_today),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    CountPill(
                        count = uiState.dueTodayPendingItems.size,
                        containerColor = MaterialTheme.colorScheme.secondaryContainer,
                        contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                    )
                }
            }

            if (uiState.dueTodayPendingItems.isEmpty()) {
                item(key = "all_caught_up_card") {
                    Surface(
                        shape = MaterialTheme.shapes.large,
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Image(
                                painter = painterResource(id = R.drawable.img_all_caught_up_1795966534017),
                                contentDescription = stringResource(R.string.today_all_caught_up_cd),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(width = 180.dp, height = 132.dp)
                                    .clip(MaterialTheme.shapes.medium)
                            )
                            Text(
                                text = stringResource(R.string.today_all_caught_up_title),
                                style = MaterialTheme.typography.titleLarge,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.today_all_caught_up_body),
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            OutlinedButton(
                                onClick = onOpenScheduleTab,
                                modifier = Modifier.testTag("today_view_schedule_button")
                            ) {
                                Text(stringResource(R.string.today_view_schedule))
                                Spacer(modifier = Modifier.width(6.dp))
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                }
            } else {
                items(uiState.dueTodayPendingItems, key = { "today_${it.id}" }) { item ->
                    AssignmentCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onToggleComplete = { onToggleComplete(item) }
                    )
                }
            }
        }

        // COMING UP NEXT 3 DAYS
        if (uiState.comingUpItems.isNotEmpty()) {
            item(key = "section_coming_up_header") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = stringResource(R.string.today_section_coming_up),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    TextButton(
                        onClick = onOpenScheduleTab,
                        modifier = Modifier.testTag("today_see_all_upcoming")
                    ) {
                        Text(stringResource(R.string.today_view_schedule))
                    }
                }
            }

            items(uiState.comingUpItems.take(5), key = { "upcoming_${it.id}" }) { item ->
                AssignmentCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onToggleComplete = { onToggleComplete(item) },
                    showFullDate = true
                )
            }
        }

        // COMPLETED TODAY
        if (uiState.account.showCompletedInToday && uiState.dueTodayCompletedItems.isNotEmpty()) {
            item(key = "section_completed_header") {
                Text(
                    text = stringResource(R.string.today_section_completed),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 8.dp)
                )
            }

            items(uiState.dueTodayCompletedItems, key = { "done_${it.id}" }) { item ->
                AssignmentCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onToggleComplete = { onToggleComplete(item) }
                )
            }
        }

        item(key = "today_bottom_spacer") {
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun TodayClassRowCard(
    session: ClassSessionEntity,
    remindersGloballyOn: Boolean,
    onClick: () -> Unit
) {
    val accent = courseAccentColor(session.colorIndex)
    val (status, statusLabel) = DueDateFormatter.evaluateClassStatusToday(
        startMinute = session.startMinuteOfDay,
        endMinute = session.endMinuteOfDay
    )

    val pillContainer = when (status) {
        ClassLiveStatus.HAPPENING_NOW -> MaterialTheme.colorScheme.tertiaryContainer
        ClassLiveStatus.STARTING_SOON -> MaterialTheme.colorScheme.secondaryContainer
        ClassLiveStatus.UPCOMING -> MaterialTheme.colorScheme.surfaceVariant
        ClassLiveStatus.FINISHED -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
    }
    val pillContent = when (status) {
        ClassLiveStatus.HAPPENING_NOW -> MaterialTheme.colorScheme.onTertiaryContainer
        ClassLiveStatus.STARTING_SOON -> MaterialTheme.colorScheme.onSecondaryContainer
        ClassLiveStatus.UPCOMING -> MaterialTheme.colorScheme.onSurfaceVariant
        ClassLiveStatus.FINISHED -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f)
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .clickable(onClick = onClick)
            .testTag("today_class_card_${session.id}"),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = if (status == ClassLiveStatus.HAPPENING_NOW) 1.5.dp else 1.dp,
            color = if (status == ClassLiveStatus.HAPPENING_NOW) {
                MaterialTheme.colorScheme.tertiary
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)
            }
        )
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(IntrinsicSize.Min),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .width(5.dp)
                    .fillMaxHeight()
                    .background(
                        if (status == ClassLiveStatus.FINISHED) accent.copy(alpha = 0.35f) else accent
                    )
            )

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = DueDateFormatter.formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay),
                        style = MonoBadgeStyle,
                        color = MaterialTheme.colorScheme.primary
                    )

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = pillContainer
                    ) {
                        Text(
                            text = statusLabel,
                            style = MonoBadgeStyle,
                            color = pillContent,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }

                Text(
                    text = session.className,
                    style = MaterialTheme.typography.titleMedium,
                    color = if (status == ClassLiveStatus.FINISHED) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (session.location.isNotBlank()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Outlined.LocationOn,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(3.dp))
                            Text(
                                text = session.location,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    if (remindersGloballyOn && session.reminderEnabled) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Outlined.NotificationsActive,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(modifier = Modifier.width(3.dp))
                            Text(
                                text = stringResource(R.string.classes_reminder_before_chip, session.reminderMinutesBefore),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.tertiary
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PulseMetric(
    count: Int,
    label: String,
    valueColor: Color,
    labelColor: Color
) {
    Column(horizontalAlignment = Alignment.Start) {
        Text(
            text = count.toString(),
            style = MonoStatStyle,
            color = valueColor
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = labelColor
        )
    }
}

@Composable
private fun CountPill(
    count: Int,
    containerColor: Color,
    contentColor: Color
) {
    Surface(
        shape = CircleShape,
        color = containerColor
    ) {
        Text(
            text = count.toString(),
            style = MonoBadgeStyle,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
        )
    }
}
