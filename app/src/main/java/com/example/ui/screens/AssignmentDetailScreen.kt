package com.example.ui.screens

import android.content.Intent
import android.net.Uri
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
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Grade
import androidx.compose.material.icons.outlined.HourglassBottom
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material.icons.outlined.Timer
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.CourseEntity
import com.example.data.local.SubmissionComment
import com.example.data.local.SubmissionCommentCodec
import com.example.data.security.UrlSecurityValidator
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassBackdrop
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LiquidGlassIconButton
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.detailSectionEntrance
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.DueDateFormatter
import kotlinx.coroutines.delay
import java.util.Locale

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AssignmentDetailScreen(
    item: AcademicItemEntity,
    course: CourseEntity?,
    onBack: () -> Unit,
    onToggleComplete: () -> Unit,
    onAskGemini: () -> Unit,
    onStartFocus: () -> Unit,
    isRefreshingSubmission: Boolean = false,
    canRefreshSubmission: Boolean = false,
    onRefreshSubmission: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current
    var copiedJustNow by remember { mutableStateOf(false) }

    LaunchedEffect(copiedJustNow) {
        if (copiedJustNow) {
            delay(1800)
            copiedJustNow = false
        }
    }

    val accent = courseAccentColor(course?.colorIndex ?: item.courseColorIndex)
    val courseTitle = course?.name?.takeIf { it.isNotBlank() } ?: item.courseName
    val courseCode = course?.courseCode?.takeIf { it.isNotBlank() && !it.equals(courseTitle, ignoreCase = true) }
    val hasSafeUrl = UrlSecurityValidator.isSafeExternalWebUrl(item.htmlUrl)

    val isMissing = DueDateFormatter.isItemMissingOnly(item)
    val isGradedMissing = DueDateFormatter.isItemGradedMissing(item)
    val isLate = DueDateFormatter.isItemLate(item)
    val points = remember(item.pointsPossible) { DueDateFormatter.formatPoints(item.pointsPossible) }
    val gradeDisplay = remember(item.score, item.pointsPossible, item.grade) {
        DueDateFormatter.formatAssignmentGrade(item.score, item.pointsPossible, item.grade)
    }
    val teacherComments = remember(item.teacherCommentsJson) {
        SubmissionCommentCodec.decode(item.teacherCommentsJson)
    }
    val itemTypeLabel = remember(item.itemType) { formatAssignmentTypeLabel(item.itemType) }
    val countdownLabel = remember(item.dueAtMillis, item.isAllDay, item.isDone) {
        if (item.dueAtMillis == null) null
        else if (item.isDone) null
        else DueDateFormatter.formatCountdownBadge(item.dueAtMillis, item.isAllDay, isDone = false)
    }
    val dueFormatted = remember(item.dueAtMillis, item.isAllDay) {
        item.dueAtMillis?.let { DueDateFormatter.formatFullDueDateTime(it, item.isAllDay) }
    }
    val gradedAtFormatted = remember(item.gradedAtMillis) {
        item.gradedAtMillis?.let { DueDateFormatter.formatFullDueDateTime(it, isAllDay = false) }
    }
    val syncedFormatted = remember(item.syncedAtMillis) {
        if (item.syncedAtMillis > 0L) {
            "${DueDateFormatter.formatRelativeSyncTime(item.syncedAtMillis)} • ${DueDateFormatter.formatShortDateTime(item.syncedAtMillis)}"
        } else {
            null
        }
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

    val eyebrowText = remember(itemTypeLabel, courseCode) {
        if (courseCode != null) {
            "${itemTypeLabel.uppercase(Locale.US)} · $courseCode"
        } else {
            "CANVAS ${itemTypeLabel.uppercase(Locale.US)}"
        }
    }

    val openCanvasUrl: () -> Unit = {
        val safeUrl = item.htmlUrl
        if (!safeUrl.isNullOrBlank() && UrlSecurityValidator.isSafeExternalWebUrl(safeUrl)) {
            runCatching {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(safeUrl))
                context.startActivity(intent)
            }
        }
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
                    // Top Bar matching NoteDetailScreen
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .detailSectionEntrance(index = 0, key = item.id, offsetYDp = 14f)
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            LiquidGlassIconButton(
                                onClick = onBack,
                                modifier = Modifier.testTag("detail_close_button")
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                                    contentDescription = stringResource(R.string.assignment_detail_back_cd),
                                    tint = MaterialTheme.colorScheme.onBackground,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            Spacer(modifier = Modifier.width(8.dp))
                            Column(modifier = Modifier.weight(1f, fill = false)) {
                                Text(
                                    text = eyebrowText,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.secondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = stringResource(R.string.assignment_detail_screen_title),
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.onBackground,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            if (canRefreshSubmission) {
                                LiquidGlassIconButton(
                                    onClick = onRefreshSubmission,
                                    enabled = !isRefreshingSubmission,
                                    modifier = Modifier.testTag("detail_refresh_submission_button")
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

                            if (hasSafeUrl) {
                                LiquidGlassButton(
                                    onClick = openCanvasUrl,
                                    primary = false,
                                    minHeight = 48.dp,
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                    modifier = Modifier.testTag("assignment_detail_top_canvas_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                        contentDescription = stringResource(R.string.detail_open_in_canvas),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(stringResource(R.string.assignment_detail_top_canvas))
                                }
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
                        val instructionsSectionIndex = if (showGradeCard) 3 else 2
                        val commentsSectionIndex = instructionsSectionIndex + 1
                        val infoSectionIndex = if (showCommentsSection) instructionsSectionIndex + 2 else instructionsSectionIndex + 1

                        // Hero Title & Status Card (matches NoteDetailScreen hero style)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .detailSectionEntrance(index = 1, key = item.id)
                                .liquidGlassSurface(
                                    shape = RoundedCornerShape(26.dp),
                                    style = GlassSurfaceStyle.CARD,
                                    cornerRadiusDp = 26.dp,
                                    accentColor = if (isMissing || isGradedMissing) MaterialTheme.colorScheme.error else accent,
                                    elevation = 8.dp
                                )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .drawBehind {
                                        drawRect(
                                            color = if (isMissing || isGradedMissing) {
                                                Color(0xFFEF4444)
                                            } else if (item.isDone) {
                                                accent.copy(alpha = 0.55f)
                                            } else {
                                                accent
                                            },
                                            size = Size(width = 6.dp.toPx(), height = size.height)
                                        )
                                    }
                                    .padding(start = 22.dp, end = 18.dp, top = 18.dp, bottom = 20.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .clip(CircleShape)
                                            .background(accent)
                                    )
                                    Text(
                                        text = if (courseCode != null) "$courseTitle · $courseCode" else courseTitle,
                                        style = MaterialTheme.typography.labelLarge,
                                        color = MaterialTheme.colorScheme.primary,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }

                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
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

                                    if (countdownLabel != null) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant
                                        ) {
                                            Text(
                                                text = countdownLabel,
                                                style = MonoBadgeStyle,
                                                color = if (isMissing || isLate) {
                                                    MaterialTheme.colorScheme.error
                                                } else {
                                                    MaterialTheme.colorScheme.onSurfaceVariant
                                                },
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                            )
                                        }
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant
                                    ) {
                                        Text(
                                            text = itemTypeLabel,
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                        )
                                    }

                                    if (points != null) {
                                        Surface(
                                            shape = RoundedCornerShape(10.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant
                                        ) {
                                            Text(
                                                text = points,
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                            )
                                        }
                                    }
                                }

                                SelectionContainer {
                                    Text(
                                        text = item.title,
                                        style = MaterialTheme.typography.headlineSmall.copy(
                                            fontWeight = FontWeight.Bold
                                        ),
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.testTag("assignment_detail_title")
                                    )
                                }
                            }
                        }

                        // Prominent Grade Highlight Card (Liquid Glass with semantic accent strip)
                        if (showGradeCard) {
                            val gradeAccent = when {
                                isGradedMissing -> MaterialTheme.colorScheme.error
                                isLate -> MaterialTheme.colorScheme.secondary
                                else -> MaterialTheme.colorScheme.tertiary
                            }
                            val gradeIconTint = when {
                                isGradedMissing -> MaterialTheme.colorScheme.error
                                isLate -> MaterialTheme.colorScheme.secondary
                                else -> MaterialTheme.colorScheme.tertiary
                            }

                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .detailSectionEntrance(index = 2, key = item.id)
                                    .liquidGlassSurface(
                                        shape = RoundedCornerShape(24.dp),
                                        style = GlassSurfaceStyle.ACCENT_CARD,
                                        cornerRadiusDp = 24.dp,
                                        accentColor = gradeAccent,
                                        elevation = 8.dp
                                    )
                                    .testTag("detail_grade_card")
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .drawBehind {
                                            drawRect(color = gradeAccent.copy(alpha = 0.08f))
                                            drawRect(
                                                color = gradeAccent,
                                                size = Size(width = 6.dp.toPx(), height = size.height)
                                            )
                                        }
                                        .padding(start = 22.dp, end = 18.dp, top = 16.dp, bottom = 16.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(
                                        modifier = Modifier.weight(1f),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.Grade,
                                                contentDescription = null,
                                                tint = gradeIconTint,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = stringResource(R.string.detail_grade_label),
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }

                                        if (gradeDisplay != null) {
                                            Text(
                                                text = gradeDisplay.primaryText,
                                                style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                            item.gradedAtMillis?.let { gradedAt ->
                                                Text(
                                                    text = stringResource(
                                                        R.string.detail_grade_graded_on,
                                                        DueDateFormatter.formatShortDateTime(gradedAt)
                                                    ),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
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
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    }

                                    if (gradeDisplay?.secondaryText != null) {
                                        Spacer(modifier = Modifier.width(12.dp))
                                        Box(
                                            modifier = Modifier
                                                .liquidGlassSurface(
                                                    shape = RoundedCornerShape(12.dp),
                                                    style = GlassSurfaceStyle.SUBTLE_CARD,
                                                    cornerRadiusDp = 12.dp,
                                                    accentColor = gradeAccent,
                                                    elevation = 2.dp
                                                )
                                        ) {
                                            Text(
                                                text = gradeDisplay.secondaryText,
                                                style = MonoBadgeStyle.copy(fontWeight = FontWeight.SemiBold),
                                                color = MaterialTheme.colorScheme.onSurface,
                                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Instructions & Full Description Card (mirrors Note Details body card)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .detailSectionEntrance(index = instructionsSectionIndex, key = item.id)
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
                                        text = stringResource(R.string.assignment_detail_body_heading),
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )

                                    LiquidGlassButton(
                                        onClick = {
                                            val textToCopy = buildString {
                                                append(item.title.trim())
                                                append("\n")
                                                append(courseTitle)
                                                dueFormatted?.let {
                                                    append(" • Due ")
                                                    append(it)
                                                }
                                                if (item.descriptionPlain.isNotBlank()) {
                                                    append("\n\n")
                                                    append(item.descriptionPlain.trim())
                                                }
                                            }
                                            clipboardManager.setText(AnnotatedString(textToCopy))
                                            copiedJustNow = true
                                        },
                                        primary = false,
                                        minHeight = 48.dp,
                                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                                        modifier = Modifier.testTag("assignment_detail_copy_button")
                                    ) {
                                        Icon(
                                            imageVector = if (copiedJustNow) Icons.Outlined.Check else Icons.Outlined.ContentCopy,
                                            contentDescription = null,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        Text(
                                            text = if (copiedJustNow) {
                                                stringResource(R.string.gemini_copied)
                                            } else {
                                                stringResource(R.string.note_detail_copy)
                                            }
                                        )
                                    }
                                }

                                if (item.descriptionPlain.isNotBlank()) {
                                    SelectionContainer {
                                        Text(
                                            text = item.descriptionPlain.trim(),
                                            style = MaterialTheme.typography.bodyLarge,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.testTag("assignment_detail_description")
                                        )
                                    }
                                } else {
                                    Text(
                                        text = stringResource(R.string.assignment_detail_body_empty),
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.testTag("assignment_detail_description_empty")
                                    )
                                }
                            }
                        }

                        // Teacher Comments Card
                        if (showCommentsSection) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .detailSectionEntrance(index = commentsSectionIndex, key = item.id)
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
                                            LiquidGlassIconButton(
                                                onClick = onRefreshSubmission,
                                                enabled = !isRefreshingSubmission,
                                                modifier = Modifier.testTag("detail_comments_refresh_button")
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
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .liquidGlassSurface(
                                                    shape = RoundedCornerShape(18.dp),
                                                    style = GlassSurfaceStyle.SUBTLE_CARD,
                                                    cornerRadiusDp = 18.dp,
                                                    elevation = 2.dp
                                                )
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
                            }
                        }

                        // Complete Assignment Info Card (mirrors Note Info card)
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .detailSectionEntrance(index = infoSectionIndex, key = item.id)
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
                                    text = stringResource(R.string.assignment_detail_info_heading),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )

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
                                            imageVector = Icons.Outlined.School,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Text(
                                            text = stringResource(R.string.assignment_detail_course_label),
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.weight(1f, fill = false)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(accent)
                                        )
                                        Text(
                                            text = if (courseCode != null) "$courseTitle ($courseCode)" else courseTitle,
                                            style = MonoBadgeStyle,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                AssignmentMetadataRow(
                                    icon = Icons.Outlined.Assignment,
                                    iconTint = MaterialTheme.colorScheme.secondary,
                                    label = stringResource(R.string.assignment_detail_type_label),
                                    value = itemTypeLabel
                                )

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                AssignmentMetadataRow(
                                    icon = Icons.Outlined.Event,
                                    iconTint = MaterialTheme.colorScheme.primary,
                                    label = stringResource(R.string.detail_due_label),
                                    value = dueFormatted ?: stringResource(R.string.detail_no_due_date),
                                    valueColor = if (dueFormatted != null) {
                                        MaterialTheme.colorScheme.onSurface
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    }
                                )

                                if (item.dueAtMillis != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    AssignmentMetadataRow(
                                        icon = Icons.Outlined.HourglassBottom,
                                        iconTint = if (isMissing || isLate) {
                                            MaterialTheme.colorScheme.error
                                        } else {
                                            MaterialTheme.colorScheme.secondary
                                        },
                                        label = stringResource(R.string.assignment_detail_time_left_label),
                                        value = if (item.isDone) {
                                            stringResource(R.string.assignment_detail_completed_label)
                                        } else {
                                            countdownLabel ?: ""
                                        },
                                        valueColor = when {
                                            item.isDone -> MaterialTheme.colorScheme.tertiary
                                            isMissing || isLate -> MaterialTheme.colorScheme.error
                                            else -> MaterialTheme.colorScheme.onSurface
                                        }
                                    )
                                }

                                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))

                                AssignmentMetadataRow(
                                    icon = Icons.Outlined.CheckCircle,
                                    iconTint = if (isMissing || isGradedMissing) {
                                        MaterialTheme.colorScheme.error
                                    } else {
                                        MaterialTheme.colorScheme.tertiary
                                    },
                                    label = stringResource(R.string.detail_status_label),
                                    value = statusText,
                                    valueColor = when {
                                        isMissing || isGradedMissing -> MaterialTheme.colorScheme.error
                                        isLate -> MaterialTheme.colorScheme.secondary
                                        item.isDone -> MaterialTheme.colorScheme.tertiary
                                        else -> MaterialTheme.colorScheme.onSurface
                                    }
                                )

                                if (points != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    AssignmentMetadataRow(
                                        icon = Icons.Outlined.Grade,
                                        iconTint = MaterialTheme.colorScheme.secondary,
                                        label = stringResource(R.string.detail_points_label),
                                        value = points
                                    )
                                }

                                if (gradeDisplay != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    val scoreSummary = if (gradeDisplay.secondaryText != null) {
                                        "${gradeDisplay.primaryText} (${gradeDisplay.secondaryText})"
                                    } else {
                                        gradeDisplay.primaryText
                                    }
                                    AssignmentMetadataRow(
                                        icon = Icons.Outlined.Grade,
                                        iconTint = MaterialTheme.colorScheme.tertiary,
                                        label = stringResource(R.string.assignment_detail_grade_row_label),
                                        value = scoreSummary
                                    )
                                }

                                if (gradedAtFormatted != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    AssignmentMetadataRow(
                                        icon = Icons.Outlined.Schedule,
                                        iconTint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        label = stringResource(R.string.assignment_detail_graded_at_label),
                                        value = gradedAtFormatted
                                    )
                                }

                                if (syncedFormatted != null) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.35f))
                                    AssignmentMetadataRow(
                                        icon = Icons.Outlined.Sync,
                                        iconTint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        label = stringResource(R.string.assignment_detail_synced_label),
                                        value = syncedFormatted,
                                        valueColor = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }

                        // Primary Action Row: Mark Done / Due + Open in Canvas
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .detailSectionEntrance(index = infoSectionIndex + 1, key = item.id),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            LiquidGlassButton(
                                onClick = onToggleComplete,
                                primary = !item.isDone,
                                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_toggle_done_button")
                            ) {
                                Icon(
                                    imageVector = if (item.isDone) Icons.Outlined.Undo else Icons.Outlined.CheckCircle,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (item.isDone) {
                                        stringResource(R.string.detail_mark_undone)
                                    } else {
                                        stringResource(R.string.detail_mark_done)
                                    },
                                    maxLines = 1
                                )
                            }

                            if (hasSafeUrl) {
                                LiquidGlassButton(
                                    onClick = openCanvasUrl,
                                    primary = false,
                                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("detail_open_canvas_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Text(
                                        text = stringResource(R.string.detail_open_in_canvas),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }

                        // Secondary Integration Row: Focus + Ask Gemini
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .detailSectionEntrance(index = infoSectionIndex + 2, key = item.id),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            LiquidGlassButton(
                                onClick = onStartFocus,
                                primary = false,
                                minHeight = 48.dp,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_start_focus_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Timer,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = stringResource(R.string.detail_start_focus),
                                    maxLines = 1
                                )
                            }

                            LiquidGlassButton(
                                onClick = onAskGemini,
                                primary = false,
                                minHeight = 48.dp,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_ask_gemini_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.AutoAwesome,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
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
}

@Composable
private fun AssignmentMetadataRow(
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
            color = valueColor,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun TeacherCommentCard(comment: SubmissionComment) {
    val initial = comment.authorName.trim().firstOrNull()?.uppercaseChar()?.toString() ?: "T"
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .liquidGlassSurface(
                shape = RoundedCornerShape(18.dp),
                style = GlassSurfaceStyle.SUBTLE_CARD,
                cornerRadiusDp = 18.dp,
                elevation = 2.dp
            )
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

            SelectionContainer {
                Text(
                    text = comment.comment,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
}

private fun formatAssignmentTypeLabel(rawType: String): String = when (rawType.uppercase(Locale.US)) {
    "ASSIGNMENT" -> "Assignment"
    "QUIZ" -> "Quiz"
    "DISCUSSION" -> "Discussion"
    "CALENDAR_EVENT", "EVENT" -> "Event"
    "PLANNER_NOTE" -> "Planner Note"
    "ANNOUNCEMENT" -> "Announcement"
    "TODO" -> "To-Do"
    else -> rawType.replace('_', ' ').lowercase(Locale.US)
        .replaceFirstChar { if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString() }
}
