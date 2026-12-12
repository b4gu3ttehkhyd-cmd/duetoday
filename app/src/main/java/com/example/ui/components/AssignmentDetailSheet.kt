package com.example.ui.components

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Grade
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.SubmissionComment
import com.example.data.local.SubmissionCommentCodec
import com.example.data.security.UrlSecurityValidator
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.DueDateFormatter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssignmentDetailSheet(
    item: AcademicItemEntity,
    onDismiss: () -> Unit,
    onToggleComplete: () -> Unit,
    onAskGemini: () -> Unit,
    onStartFocus: () -> Unit,
    isRefreshingSubmission: Boolean = false,
    canRefreshSubmission: Boolean = false,
    onRefreshSubmission: () -> Unit = {}
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val context = LocalContext.current
    val accent = courseAccentColor(item.courseColorIndex)
    val hasSafeUrl = UrlSecurityValidator.isSafeExternalWebUrl(item.htmlUrl)

    val isMissing = DueDateFormatter.isItemMissingOnly(item)
    val isGradedMissing = DueDateFormatter.isItemGradedMissing(item)
    val isLate = DueDateFormatter.isItemLate(item)

    val gradeDisplay = remember(item.score, item.pointsPossible, item.grade) {
        DueDateFormatter.formatAssignmentGrade(item.score, item.pointsPossible, item.grade)
    }
    val teacherComments = remember(item.teacherCommentsJson) {
        SubmissionCommentCodec.decode(item.teacherCommentsJson)
    }
    val showGradeCard = gradeDisplay != null || item.canvasGraded
    val showCommentsSection = teacherComments.isNotEmpty() ||
        isRefreshingSubmission ||
        item.canvasGraded ||
        item.canvasSubmitted ||
        item.hasPostedGrade ||
        canRefreshSubmission

    val statusText = when {
        isGradedMissing -> stringResource(R.string.detail_status_graded_missing)
        isMissing -> stringResource(R.string.detail_status_missing)
        item.isDone && item.canvasLate && item.canvasGraded ->
            stringResource(R.string.detail_status_graded_late)
        item.isDone && item.canvasLate ->
            stringResource(R.string.detail_status_submitted_late)
        item.canvasSubmitted -> stringResource(R.string.detail_status_submitted)
        item.canvasGraded -> stringResource(R.string.detail_status_graded)
        item.localCompleted -> stringResource(R.string.detail_status_done_local)
        isLate -> stringResource(R.string.detail_status_late)
        else -> stringResource(R.string.detail_status_pending)
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        modifier = Modifier.statusBarsPadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp)
                .padding(bottom = 28.dp)
                .navigationBarsPadding()
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .clip(CircleShape)
                            .background(accent)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = item.courseName,
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("detail_close_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Close,
                        contentDescription = stringResource(R.string.detail_close_cd)
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = item.title,
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface
            )

            Spacer(modifier = Modifier.height(16.dp))

            // Prominent Grade Highlight Card (when graded or score/grade posted)
            if (showGradeCard) {
                val gradeContainer = when {
                    isGradedMissing -> MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.72f)
                    isLate -> MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f)
                    else -> MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.72f)
                }
                val gradeOnContainer = when {
                    isGradedMissing -> MaterialTheme.colorScheme.onErrorContainer
                    isLate -> MaterialTheme.colorScheme.onSecondaryContainer
                    else -> MaterialTheme.colorScheme.onTertiaryContainer
                }
                val gradeBorder = when {
                    isGradedMissing -> MaterialTheme.colorScheme.error.copy(alpha = 0.3f)
                    isLate -> MaterialTheme.colorScheme.secondary.copy(alpha = 0.3f)
                    else -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.3f)
                }

                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = gradeContainer,
                    border = BorderStroke(1.dp, gradeBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("detail_grade_card")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(3.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Grade,
                                    contentDescription = null,
                                    tint = gradeOnContainer,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = stringResource(R.string.detail_grade_label),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = gradeOnContainer.copy(alpha = 0.85f)
                                )
                            }

                            if (gradeDisplay != null) {
                                Text(
                                    text = gradeDisplay.primaryText,
                                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                                    color = gradeOnContainer
                                )
                                item.gradedAtMillis?.let { gradedAt ->
                                    Text(
                                        text = stringResource(
                                            R.string.detail_grade_graded_on,
                                            DueDateFormatter.formatShortDateTime(gradedAt)
                                        ),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = gradeOnContainer.copy(alpha = 0.78f)
                                    )
                                }
                            } else {
                                Text(
                                    text = if (isRefreshingSubmission) {
                                        stringResource(R.string.detail_comments_loading)
                                    } else {
                                        stringResource(R.string.detail_grade_not_posted)
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = gradeOnContainer
                                )
                            }
                        }

                        if (gradeDisplay?.secondaryText != null) {
                            Spacer(modifier = Modifier.width(12.dp))
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.surface.copy(alpha = 0.88f)
                            ) {
                                Text(
                                    text = gradeDisplay.secondaryText,
                                    style = MonoBadgeStyle.copy(fontWeight = FontWeight.SemiBold),
                                    color = gradeOnContainer,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
            }

            // Metadata cards row
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Outlined.Event,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = stringResource(R.string.detail_due_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Text(
                            text = item.dueAtMillis?.let {
                                DueDateFormatter.formatFullDueDateTime(it, item.isAllDay)
                            } ?: stringResource(R.string.detail_no_due_date),
                            style = MonoBadgeStyle,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }

                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Outlined.CheckCircle,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = stringResource(R.string.detail_status_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = when {
                                isMissing || isGradedMissing -> MaterialTheme.colorScheme.errorContainer
                                isLate -> MaterialTheme.colorScheme.secondaryContainer
                                item.isDone -> MaterialTheme.colorScheme.tertiaryContainer
                                else -> MaterialTheme.colorScheme.primaryContainer
                            }
                        ) {
                            Text(
                                text = statusText,
                                style = MonoBadgeStyle,
                                color = when {
                                    isMissing || isGradedMissing -> MaterialTheme.colorScheme.onErrorContainer
                                    isLate -> MaterialTheme.colorScheme.onSecondaryContainer
                                    item.isDone -> MaterialTheme.colorScheme.onTertiaryContainer
                                    else -> MaterialTheme.colorScheme.onPrimaryContainer
                                },
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }

                    val points = DueDateFormatter.formatPoints(item.pointsPossible)
                    if (points != null) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Outlined.Grade,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.secondary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = stringResource(R.string.detail_points_label),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Text(
                                text = points,
                                style = MonoBadgeStyle,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }

            // Teacher Comments section
            if (showCommentsSection) {
                Spacer(modifier = Modifier.height(18.dp))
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
                            imageVector = Icons.Outlined.ChatBubbleOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = stringResource(R.string.detail_comments_title),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (teacherComments.isNotEmpty()) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = MaterialTheme.colorScheme.primaryContainer
                            ) {
                                Text(
                                    text = teacherComments.size.toString(),
                                    style = MonoBadgeStyle,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }

                    if (canRefreshSubmission) {
                        IconButton(
                            onClick = onRefreshSubmission,
                            enabled = !isRefreshingSubmission,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("detail_refresh_submission_button")
                        ) {
                            if (isRefreshingSubmission) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.Outlined.Refresh,
                                    contentDescription = stringResource(R.string.detail_comments_refresh_cd),
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                if (teacherComments.isNotEmpty()) {
                    Column(
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("detail_comments_list")
                    ) {
                        teacherComments.forEach { comment ->
                            TeacherCommentCard(comment = comment)
                        }
                    }
                } else if (isRefreshingSubmission) {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = stringResource(R.string.detail_comments_loading),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    Text(
                        text = stringResource(R.string.detail_comments_empty),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.testTag("detail_comments_empty")
                    )
                }
            }

            if (item.descriptionPlain.isNotBlank()) {
                Spacer(modifier = Modifier.height(18.dp))
                Text(
                    text = stringResource(R.string.detail_notes_label),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = item.descriptionPlain,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Spacer(modifier = Modifier.height(24.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Button(
                    onClick = onToggleComplete,
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .testTag("detail_toggle_done_button"),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (item.isDone) {
                            MaterialTheme.colorScheme.surfaceVariant
                        } else {
                            MaterialTheme.colorScheme.tertiary
                        },
                        contentColor = if (item.isDone) {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        } else {
                            MaterialTheme.colorScheme.onTertiary
                        }
                    )
                ) {
                    Icon(
                        imageVector = if (item.isDone) Icons.Outlined.Undo else Icons.Outlined.CheckCircle,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (item.isDone) {
                            stringResource(R.string.detail_mark_undone)
                        } else {
                            stringResource(R.string.detail_mark_done)
                        }
                    )
                }

                if (hasSafeUrl) {
                    OutlinedButton(
                        onClick = {
                            val safeUrl = item.htmlUrl ?: return@OutlinedButton
                            if (UrlSecurityValidator.isSafeExternalWebUrl(safeUrl)) {
                                runCatching {
                                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl))
                                    context.startActivity(intent)
                                }
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(50.dp)
                            .testTag("detail_open_canvas_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(text = stringResource(R.string.detail_open_in_canvas))
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                FilledTonalButton(
                    onClick = onStartFocus,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("detail_start_focus_button")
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
                        .testTag("detail_ask_gemini_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = stringResource(R.string.detail_ask_gemini),
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
private fun TeacherCommentCard(comment: SubmissionComment) {
    val initial = comment.authorName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "T"
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.52f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.35f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(26.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = initial,
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                    Text(
                        text = comment.authorName,
                        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }

                comment.createdAtMillis?.let { ts ->
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = DueDateFormatter.formatShortDateTime(ts),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            Text(
                text = comment.comment,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
        }
    }
}
