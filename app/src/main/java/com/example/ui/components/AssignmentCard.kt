package com.example.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.getValue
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
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.pressScale
import com.example.ui.theme.tickerContentTransform
import com.example.ui.util.DueDateFormatter

@Composable
fun AssignmentCard(
    item: AcademicItemEntity,
    onClick: () -> Unit,
    onToggleComplete: () -> Unit,
    modifier: Modifier = Modifier,
    showFullDate: Boolean = false
) {
    val now = remember(item.id, item.dueAtMillis, item.isDone, item.canvasMissing) {
        System.currentTimeMillis()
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

    val targetBadgeContainer = when {
        item.isDone -> MaterialTheme.colorScheme.tertiaryContainer
        isOverdue -> MaterialTheme.colorScheme.errorContainer
        isDueToday -> MaterialTheme.colorScheme.secondaryContainer
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    val targetBadgeContent = when {
        item.isDone -> MaterialTheme.colorScheme.onTertiaryContainer
        isOverdue -> MaterialTheme.colorScheme.onErrorContainer
        isDueToday -> MaterialTheme.colorScheme.onSecondaryContainer
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    val badgeContainer by animateColorAsState(
        targetValue = targetBadgeContainer,
        animationSpec = DueTodayMotion.fastFadeTween(),
        label = "badge_container"
    )
    val badgeContent by animateColorAsState(
        targetValue = targetBadgeContent,
        animationSpec = DueTodayMotion.fastFadeTween(),
        label = "badge_content"
    )
    val borderColor by animateColorAsState(
        targetValue = if (isOverdue) {
            MaterialTheme.colorScheme.error.copy(alpha = 0.35f)
        } else {
            MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)
        },
        animationSpec = DueTodayMotion.fastFadeTween(),
        label = "card_border"
    )
    val titleColor by animateColorAsState(
        targetValue = if (item.isDone) {
            MaterialTheme.colorScheme.onSurfaceVariant
        } else {
            MaterialTheme.colorScheme.onSurface
        },
        animationSpec = DueTodayMotion.fastFadeTween(),
        label = "title_color"
    )
    val accentAlpha by animateFloatAsState(
        targetValue = if (item.isDone) 0.35f else 1f,
        animationSpec = DueTodayMotion.fastFadeTween(),
        label = "accent_alpha"
    )

    val typeIcon = when (item.itemType) {
        "QUIZ" -> Icons.Outlined.Quiz
        "DISCUSSION" -> Icons.Outlined.Forum
        "EVENT" -> Icons.Outlined.Event
        else -> Icons.Outlined.Assignment
    }

    val interactionSource = remember { MutableInteractionSource() }

    Surface(
        onClick = onClick,
        interactionSource = interactionSource,
        modifier = modifier
            .fillMaxWidth()
            .pressScale(interactionSource)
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
                        color = accent.copy(alpha = accentAlpha),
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
                AnimatedContent(
                    targetState = item.isDone,
                    transitionSpec = { tickerContentTransform() },
                    label = "assignment_check"
                ) { done ->
                    if (done) {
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
                            text = if (item.canvasSubmitted || item.canvasGraded) {
                                stringResource(R.string.detail_status_submitted)
                            } else {
                                countdownText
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

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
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
                            color = if (isOverdue) {
                                MaterialTheme.colorScheme.error
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            }
                        )
                    }

                    if (pointsText != null) {
                        Text(
                            text = "•",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.5f)
                        )
                        Text(
                            text = pointsText,
                            style = MonoBadgeStyle,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (item.canvasGraded) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Outlined.CheckCircle,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(modifier = Modifier.width(3.dp))
                            Text(
                                text = stringResource(R.string.detail_status_graded),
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

