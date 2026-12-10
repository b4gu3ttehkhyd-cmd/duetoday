package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.DueDateFormatter

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AssignmentCard(
    item: AcademicItemEntity,
    onClick: () -> Unit,
    onToggleComplete: () -> Unit,
    modifier: Modifier = Modifier,
    showFullDate: Boolean = false,
    nowMillis: Long = 0L
) {
    val now = remember(item.id, item.dueAtMillis, item.isDone, item.canvasMissing, nowMillis) {
        if (nowMillis > 0L) nowMillis else System.currentTimeMillis()
    }
    val accent = courseAccentColor(item.courseColorIndex)
    val isOverdue = !item.isDone && (item.canvasMissing || (item.dueAtMillis != null && item.dueAtMillis < now))
    val isDueToday = remember(item.isDone, isOverdue, item.dueAtMillis, now) {
        !item.isDone && !isOverdue && DueDateFormatter.isDueTodayCalendarDay(item.dueAtMillis, now)
    }

    val countdownText = remember(item.dueAtMillis, item.isAllDay, item.isDone, now) {
        DueDateFormatter.formatCountdownBadge(
            dueAtMillis = item.dueAtMillis,
            isAllDay = item.isAllDay,
            isDone = item.isDone,
            nowMillis = now
        )
    }

    val noDueDateText = stringResource(R.string.detail_no_due_date)
    val timeLineText = remember(item.dueAtMillis, item.isAllDay, showFullDate, noDueDateText) {
        item.dueAtMillis?.let {
            if (showFullDate) DueDateFormatter.formatFullDueDateTime(it, item.isAllDay)
            else DueDateFormatter.formatTime(it, item.isAllDay)
        } ?: noDueDateText
    }

    val pointsText = remember(item.pointsPossible) {
        DueDateFormatter.formatPoints(item.pointsPossible)
    }

    val badgeContainer = when {
        item.isDone -> MaterialTheme.colorScheme.tertiaryContainer
        isOverdue -> MaterialTheme.colorScheme.errorContainer
        isDueToday -> MaterialTheme.colorScheme.secondaryContainer
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    val badgeContent = when {
        item.isDone -> MaterialTheme.colorScheme.onTertiaryContainer
        isOverdue -> MaterialTheme.colorScheme.onErrorContainer
        isDueToday -> MaterialTheme.colorScheme.onSecondaryContainer
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    val borderColor = if (isOverdue) {
        MaterialTheme.colorScheme.error.copy(alpha = 0.35f)
    } else {
        MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
    }
    val titleColor = if (item.isDone) {
        MaterialTheme.colorScheme.onSurfaceVariant
    } else {
        MaterialTheme.colorScheme.onSurface
    }
    val accentStripeColor = if (item.isDone) accent.copy(alpha = 0.35f) else accent

    val typeIcon = when (item.itemType) {
        "QUIZ" -> Icons.Outlined.Quiz
        "DISCUSSION" -> Icons.Outlined.Forum
        "EVENT" -> Icons.Outlined.Event
        else -> Icons.Outlined.Assignment
    }

    Surface(
        onClick = onClick,
        modifier = modifier
            .fillMaxWidth()
            .testTag("assignment_card_${item.id}"),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(width = 1.dp, color = borderColor),
        tonalElevation = if (item.isDone) 0.dp else 1.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .drawBehind {
                    drawRect(
                        color = accentStripeColor,
                        size = Size(width = 5.dp.toPx(), height = size.height)
                    )
                }
                .padding(start = 5.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Completion checkbox with 48dp touch target
            IconButton(
                onClick = onToggleComplete,
                modifier = Modifier
                    .padding(start = 4.dp)
                    .minimumInteractiveComponentSize()
                    .testTag("toggle_done_${item.id}")
            ) {
                if (item.isDone) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = stringResource(R.string.cd_mark_item_due),
                        tint = MaterialTheme.colorScheme.tertiary,
                        modifier = Modifier.size(24.dp)
                    )
                } else {
                    Icon(
                        imageVector = Icons.Outlined.RadioButtonUnchecked,
                        contentDescription = stringResource(R.string.cd_mark_item_done),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                        modifier = Modifier.size(24.dp)
                    )
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(top = 12.dp, bottom = 12.dp, end = 14.dp)
            ) {
                // Course label + urgency badge row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f, fill = false)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(accent)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = item.courseName,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Spacer(modifier = Modifier.width(8.dp))

                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = badgeContainer
                    ) {
                        Text(
                            text = when {
                                item.canvasMissing && !item.isDone ->
                                    stringResource(R.string.detail_status_missing)
                                item.canvasSubmitted || (item.canvasGraded && !item.canvasMissing) ->
                                    stringResource(R.string.detail_status_submitted)
                                else -> countdownText
                            },
                            style = MonoBadgeStyle,
                            color = badgeContent,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                }

                Spacer(modifier = Modifier.height(6.dp))

                Text(
                    text = item.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = titleColor,
                    textDecoration = if (item.isDone) TextDecoration.LineThrough else TextDecoration.None,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )

                Spacer(modifier = Modifier.height(8.dp))

                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Row(
                        modifier = Modifier.align(Alignment.CenterVertically),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = typeIcon,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = timeLineText,
                            style = MonoBadgeStyle,
                            maxLines = 1,
                            softWrap = false,
                            color = if (isOverdue) {
                                MaterialTheme.colorScheme.error
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            }
                        )
                    }

                    if (pointsText != null) {
                        Row(
                            modifier = Modifier.align(Alignment.CenterVertically),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "•",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
                            )
                            Text(
                                text = pointsText,
                                style = MonoBadgeStyle,
                                maxLines = 1,
                                softWrap = false,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    if (item.canvasGraded) {
                        val gradedWhileMissing = item.canvasMissing && !item.isDone
                        val chipTint = if (gradedWhileMissing) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.tertiary
                        }
                        Row(
                            modifier = Modifier.align(Alignment.CenterVertically),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.CheckCircle,
                                contentDescription = null,
                                tint = chipTint,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = stringResource(
                                    if (gradedWhileMissing) R.string.detail_status_graded_missing
                                    else R.string.detail_status_graded
                                ),
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1,
                                softWrap = false,
                                color = chipTint
                            )
                        }
                    }
                }
            }
        }
    }
}
