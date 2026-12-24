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
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Forum
import androidx.compose.material.icons.outlined.Grade
import androidx.compose.material.icons.outlined.Quiz
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.outlined.Schedule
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.SubmissionCommentCodec
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material3.ripple
import androidx.compose.ui.graphics.Color
import com.example.ui.theme.AnimatedCheckCircle
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.OdometerText
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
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
    val now = remember(item.id, item.dueAtMillis, item.isDone, item.canvasMissing, item.canvasLate, nowMillis) {
        if (nowMillis > 0L) nowMillis else System.currentTimeMillis()
    }
    val accent = courseAccentColor(item.courseColorIndex)
    val isMissingOnly = DueDateFormatter.isItemMissingOnly(item)
    val isGradedMissing = DueDateFormatter.isItemGradedMissing(item)
    val isMissing = isMissingOnly || isGradedMissing
    val isLate = DueDateFormatter.isItemLate(item, now)
    val isSubmittedLate = item.isDone && item.canvasLate && !item.canvasMissing
    val isUnsubmittedLate = !item.isDone && !item.canvasMissing && isLate
    val isOverdue = isMissing || isUnsubmittedLate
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
    val timeLineText = remember(item.dueAtMillis, item.isAllDay, item.isDone, showFullDate, now, noDueDateText) {
        item.dueAtMillis?.let { ms ->
            if (showFullDate) {
                DueDateFormatter.formatDueDateWithRelative(ms, item.isAllDay, item.isDone, now)
            } else {
                val baseTime = DueDateFormatter.formatTime(ms, item.isAllDay)
                if (item.isDone) {
                    baseTime
                } else {
                    val rel = DueDateFormatter.formatRelativeDuePhrase(ms, item.isAllDay, isDone = false, nowMillis = now)
                    "$baseTime · $rel"
                }
            }
        } ?: noDueDateText
    }

    val pointsText = remember(item.pointsPossible) {
        DueDateFormatter.formatPoints(item.pointsPossible)
    }
    val gradeDisplay = remember(item.score, item.pointsPossible, item.grade) {
        DueDateFormatter.formatAssignmentGrade(item.score, item.pointsPossible, item.grade)
    }
    val teacherCommentCount = remember(item.teacherCommentsJson) {
        SubmissionCommentCodec.count(item.teacherCommentsJson)
    }

    val badgeContainer = when {
        isMissing -> MaterialTheme.colorScheme.errorContainer
        isSubmittedLate -> MaterialTheme.colorScheme.secondaryContainer
        item.isDone -> MaterialTheme.colorScheme.tertiaryContainer
        isUnsubmittedLate -> MaterialTheme.colorScheme.secondaryContainer
        isDueToday -> MaterialTheme.colorScheme.secondaryContainer
        else -> MaterialTheme.colorScheme.surfaceVariant
    }
    val badgeContent = when {
        isMissing -> MaterialTheme.colorScheme.onErrorContainer
        isSubmittedLate -> MaterialTheme.colorScheme.onSecondaryContainer
        item.isDone -> MaterialTheme.colorScheme.onTertiaryContainer
        isUnsubmittedLate -> MaterialTheme.colorScheme.onSecondaryContainer
        isDueToday -> MaterialTheme.colorScheme.onSecondaryContainer
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
    val borderColor = when {
        isMissing -> MaterialTheme.colorScheme.error.copy(alpha = 0.38f)
        isUnsubmittedLate -> MaterialTheme.colorScheme.secondary.copy(alpha = 0.42f)
        else -> MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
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

    val cardInteraction = remember { MutableInteractionSource() }
    val cardAccent = when {
        isMissing -> MaterialTheme.colorScheme.error
        isUnsubmittedLate -> MaterialTheme.colorScheme.secondary
        else -> accent
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .pressScale(cardInteraction, pressedScale = 0.985f)
            .liquidGlassSurface(
                shape = RoundedCornerShape(22.dp),
                style = if (item.isDone) GlassSurfaceStyle.SUBTLE_CARD else GlassSurfaceStyle.CARD,
                cornerRadiusDp = 22.dp,
                accentColor = cardAccent,
                elevation = if (item.isDone) 0.dp else 2.dp
            )
            .clickable(
                interactionSource = cardInteraction,
                indication = ripple(),
                onClick = onClick
            )
            .testTag("assignment_card_${item.id}")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .drawBehind {
                    val barW = 4.dp.toPx()
                    val insetX = 10.dp.toPx()
                    val insetY = 12.dp.toPx()
                    val barH = (size.height - insetY * 2f).coerceAtLeast(24.dp.toPx())
                    val topY = ((size.height - barH) * 0.5f).coerceAtLeast(0f)
                    drawRoundRect(
                        color = accentStripeColor,
                        topLeft = Offset(insetX, topY),
                        size = Size(width = barW, height = barH),
                        cornerRadius = CornerRadius(barW * 0.5f, barW * 0.5f)
                    )
                }
                .padding(start = 14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Completion checkbox: keeps small 24dp visual circle inside an expanded 48x48dp hit target
            IconButton(
                onClick = onToggleComplete,
                modifier = Modifier
                    .size(48.dp)
                    .minimumInteractiveComponentSize()
                    .testTag("toggle_done_${item.id}")
            ) {
                AnimatedCheckCircle(
                    checked = item.isDone,
                    contentDescription = if (item.isDone) {
                        stringResource(R.string.cd_mark_item_due)
                    } else {
                        stringResource(R.string.cd_mark_item_done)
                    },
                    checkedTint = MaterialTheme.colorScheme.tertiary,
                    uncheckedTint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                    checkMarkColor = MaterialTheme.colorScheme.onTertiary,
                    size = 24.dp
                )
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
                    Text(
                        text = item.courseName,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )

                    Spacer(modifier = Modifier.width(8.dp))

                    val badgeLabel = when {
                        isMissing -> stringResource(R.string.detail_status_missing)
                        isSubmittedLate -> stringResource(R.string.detail_status_submitted_late)
                        item.canvasSubmitted || (item.canvasGraded && !item.canvasMissing) ->
                            stringResource(R.string.detail_status_submitted)
                        isUnsubmittedLate && !countdownText.startsWith("Late") ->
                            stringResource(R.string.detail_status_late)
                        else -> countdownText
                    }
                    val isUrgentBadge = isMissing || isUnsubmittedLate || isDueToday || isSubmittedLate

                    if (isUrgentBadge) {
                        Surface(
                            shape = CircleShape,
                            color = badgeContainer.copy(alpha = 0.86f)
                        ) {
                            Text(
                                text = badgeLabel,
                                style = MonoBadgeStyle,
                                color = badgeContent,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    } else {
                        Text(
                            text = badgeLabel,
                            style = MonoBadgeStyle,
                            color = if (item.isDone) {
                                MaterialTheme.colorScheme.tertiary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            maxLines = 1,
                            softWrap = false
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
                        verticalAlignment = Alignment.Top
                    ) {
                        Icon(
                            imageVector = typeIcon,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier
                                .padding(top = 2.dp)
                                .size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = timeLineText,
                            style = MonoBadgeStyle,
                            maxLines = 2,
                            softWrap = true,
                            overflow = TextOverflow.Ellipsis,
                            color = when {
                                isMissing -> MaterialTheme.colorScheme.error
                                isUnsubmittedLate -> MaterialTheme.colorScheme.secondary
                                else -> MaterialTheme.colorScheme.onSurfaceVariant
                            }
                        )
                    }

                    if (pointsText != null && gradeDisplay == null) {
                        Text(
                            text = pointsText,
                            style = MonoBadgeStyle,
                            maxLines = 1,
                            softWrap = false,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.align(Alignment.CenterVertically)
                        )
                    }

                    if (gradeDisplay != null) {
                        val gradeTint = when {
                            isGradedMissing -> MaterialTheme.colorScheme.error
                            isLate -> MaterialTheme.colorScheme.secondary
                            else -> MaterialTheme.colorScheme.tertiary
                        }
                        if (isGradedMissing || isLate) {
                            val gradeBg = if (isGradedMissing) {
                                MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.72f)
                            } else {
                                MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f)
                            }
                            Surface(
                                modifier = Modifier
                                    .align(Alignment.CenterVertically)
                                    .testTag("assignment_grade_pill_${item.id}"),
                                shape = CircleShape,
                                color = gradeBg
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.Grade,
                                        contentDescription = null,
                                        tint = gradeTint,
                                        modifier = Modifier.size(12.dp)
                                    )
                                    OdometerText(
                                        text = gradeDisplay.compactBadge,
                                        style = MonoBadgeStyle,
                                        color = gradeTint
                                    )
                                }
                            }
                        } else {
                            Row(
                                modifier = Modifier
                                    .align(Alignment.CenterVertically)
                                    .testTag("assignment_grade_pill_${item.id}"),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Grade,
                                    contentDescription = null,
                                    tint = gradeTint,
                                    modifier = Modifier.size(13.dp)
                                )
                                OdometerText(
                                    text = gradeDisplay.compactBadge,
                                    style = MonoBadgeStyle,
                                    color = gradeTint
                                )
                            }
                        }
                    }

                    val horizontalStatus: Triple<androidx.compose.ui.graphics.vector.ImageVector, androidx.compose.ui.graphics.Color, String>? =
                        when {
                            isGradedMissing -> Triple(
                                Icons.Outlined.ErrorOutline,
                                MaterialTheme.colorScheme.error,
                                stringResource(R.string.detail_status_graded_missing)
                            )
                            isMissingOnly -> Triple(
                                Icons.Outlined.ErrorOutline,
                                MaterialTheme.colorScheme.error,
                                stringResource(R.string.detail_status_missing)
                            )
                            isLate -> Triple(
                                Icons.Outlined.Schedule,
                                MaterialTheme.colorScheme.secondary,
                                if (item.isDone && item.canvasGraded) {
                                    stringResource(R.string.detail_status_graded_late)
                                } else {
                                    stringResource(R.string.detail_status_late)
                                }
                            )
                            item.canvasGraded && !item.canvasMissing && gradeDisplay == null -> Triple(
                                Icons.Outlined.CheckCircle,
                                MaterialTheme.colorScheme.tertiary,
                                stringResource(R.string.detail_status_graded)
                            )
                            else -> null
                        }

                    if (horizontalStatus != null) {
                        val (statusIcon, statusTint, statusLabel) = horizontalStatus
                        Row(
                            modifier = Modifier.align(Alignment.CenterVertically),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = statusIcon,
                                contentDescription = null,
                                tint = statusTint,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = statusLabel,
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1,
                                softWrap = false,
                                color = statusTint
                            )
                        }
                    }

                    if (teacherCommentCount > 0) {
                        Row(
                            modifier = Modifier
                                .align(Alignment.CenterVertically)
                                .testTag("assignment_comments_indicator_${item.id}"),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.ChatBubbleOutline,
                                contentDescription = stringResource(
                                    R.string.detail_comments_count_cd,
                                    teacherCommentCount
                                ),
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = teacherCommentCount.toString(),
                                style = MonoBadgeStyle,
                                maxLines = 1,
                                softWrap = false,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
            }
        }
    }
}
