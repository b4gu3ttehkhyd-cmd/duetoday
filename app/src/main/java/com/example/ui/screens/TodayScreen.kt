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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Grade
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import com.example.ai.StudyContextBuilder
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.AppUpdateUiState
import com.example.ui.MainUiState
import com.example.ui.components.AssignmentCard
import com.example.ui.components.GradeBadge
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.MonoStatStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.CourseGradeDisplay
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter

@Composable
fun TodayScreen(
    uiState: MainUiState,
    appUpdateState: AppUpdateUiState,
    onOpenUpdateDownload: (String) -> Unit,
    onDismissUpdateBanner: () -> Unit,
    onSyncNow: () -> Unit,
    onOpenConnect: () -> Unit,
    onItemClick: (AcademicItemEntity) -> Unit,
    onToggleComplete: (AcademicItemEntity) -> Unit,
    onOpenScheduleTab: () -> Unit,
    onOpenClassesTab: () -> Unit,
    onAddClassClick: () -> Unit,
    onImportScheduleScreenshotClick: () -> Unit,
    onEditClassClick: (ClassSessionEntity) -> Unit,
    onOpenNotesTab: () -> Unit,
    onAddNoteClick: () -> Unit,
    onEditNoteClick: (PersonalNoteEntity) -> Unit,
    onToggleNoteComplete: (PersonalNoteEntity) -> Unit,
    onToggleNotePin: (PersonalNoteEntity) -> Unit,
    onCourseClick: (String) -> Unit,
    onOpenAccountTab: () -> Unit,
    onOpenGemini: () -> Unit,
    modifier: Modifier = Modifier
) {
    val nowMillis = System.currentTimeMillis()
    val totalTodayTasks = uiState.dueTodayPendingItems.size + uiState.dueTodayCompletedItems.size
    val doneTodayTasks = uiState.dueTodayCompletedItems.size
    val progress = if (totalTodayTasks > 0) doneTodayTasks.toFloat() / totalTodayTasks.toFloat() else 1f
    val gradedCourses = uiState.courses.mapNotNull { course ->
        GradeFormatter.formatCourseGrade(course)?.let { course to it }
    }
    val effectiveName = uiState.account.studentName.ifBlank { uiState.signedInDisplayName }.trim()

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
                        text = if (effectiveName.isNotBlank()) {
                            val firstName = if (effectiveName.contains(",")) {
                                effectiveName.substringAfter(",").trim().substringBefore(" ")
                                    .ifBlank { effectiveName.substringBefore(",").trim() }
                            } else {
                                effectiveName.substringBefore(" ").trimEnd(',')
                            }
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

        // App Update Available Banner
        val availableUpdate = appUpdateState.availableUpdate
        if (availableUpdate != null && !appUpdateState.isBannerDismissed) {
            item(key = "today_app_update_banner") {
                val versionBadge = buildString {
                    append("v").append(availableUpdate.versionName)
                    if (availableUpdate.shortSha.isNotBlank()) {
                        append(" • ").append(availableUpdate.shortSha)
                    }
                    if (availableUpdate.formattedSize.isNotBlank()) {
                        append(" • ").append(availableUpdate.formattedSize)
                    }
                }
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.35f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.45f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("today_update_banner")
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.secondaryContainer),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.SystemUpdate,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = stringResource(R.string.app_update_banner_eyebrow),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.secondary
                                )
                                Text(
                                    text = stringResource(R.string.app_update_banner_title, versionBadge),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.app_update_banner_body),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(
                                onClick = onDismissUpdateBanner,
                                modifier = Modifier.testTag("today_update_dismiss_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Close,
                                    contentDescription = stringResource(R.string.app_update_dismiss_cd),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        Button(
                            onClick = { onOpenUpdateDownload(availableUpdate.downloadUrl) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp)
                                .testTag("today_update_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.SystemUpdate,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.app_update_cta))
                        }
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

        // GEMINI LIVE WORK-SYNCED STUDY HELPER CARD
        item(key = "today_gemini_sync_card") {
            val digest = StudyContextBuilder.buildDigest(uiState)
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(MaterialTheme.shapes.medium)
                    .clickable(onClick = onOpenGemini)
                    .testTag("today_gemini_sync_card")
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AutoAwesome,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.gemini_banner_eyebrow),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.tertiary
                        )
                        Text(
                            text = stringResource(R.string.gemini_banner_title),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (digest.hasAnyWork) {
                                stringResource(
                                    R.string.gemini_banner_body_counts,
                                    digest.dueTodayCount,
                                    digest.overdueCount,
                                    digest.classesTodayCount,
                                    digest.courseCount
                                )
                            } else {
                                stringResource(R.string.gemini_banner_body_empty)
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    FilledTonalButton(
                        onClick = onOpenGemini,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        modifier = Modifier.testTag("today_open_gemini_button")
                    ) {
                        Text(stringResource(R.string.gemini_banner_cta))
                    }
                }
            }
        }

        // LIVE CANVAS CLASS GRADES STRIP
        if (gradedCourses.isNotEmpty()) {
            item(key = "section_today_grades") {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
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
                                imageVector = Icons.Outlined.Grade,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = stringResource(R.string.today_section_grades),
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                        }
                        TextButton(
                            onClick = onOpenAccountTab,
                            modifier = Modifier.testTag("today_all_grades_button")
                        ) {
                            Text(stringResource(R.string.today_view_all_grades))
                            Spacer(modifier = Modifier.width(2.dp))
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        items(gradedCourses, key = { "today_grade_${it.first.id}" }) { (course, gradeDisplay) ->
                            val accent = courseAccentColor(course.colorIndex)
                            Surface(
                                shape = MaterialTheme.shapes.medium,
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)),
                                modifier = Modifier
                                    .width(156.dp)
                                    .clip(MaterialTheme.shapes.medium)
                                    .clickable { onCourseClick(course.id) }
                                    .testTag("today_grade_card_${course.id}")
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(8.dp)
                                                .clip(CircleShape)
                                                .background(accent)
                                        )
                                        Text(
                                            text = course.courseCode.ifBlank { course.name },
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    GradeBadge(grade = gradeDisplay)
                                }
                            }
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
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = stringResource(R.string.today_no_classes_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.today_no_classes_body),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            FilledTonalButton(
                                onClick = onImportScheduleScreenshotClick,
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                modifier = Modifier.testTag("today_import_screenshot_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DocumentScanner,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(stringResource(R.string.import_today_cta))
                            }
                            OutlinedButton(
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
            }
        } else {
            items(uiState.todayClasses, key = { "today_class_${it.id}" }) { session ->
                val matchedGrade = GradeFormatter.findMatchingCourseForSession(session, uiState.courses)
                    ?.let { GradeFormatter.formatCourseGrade(it) }
                TodayClassRowCard(
                    session = session,
                    matchedGrade = matchedGrade,
                    remindersGloballyOn = uiState.account.classRemindersEnabled,
                    onClick = { onEditClassClick(session) }
                )
            }
        }

        // NOTES & PERSONAL TO-DOS PREVIEW SECTION
        item(key = "section_today_notes_header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.StickyNote2,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.secondary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = stringResource(R.string.today_section_notes),
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    if (uiState.activeNotesCount > 0) {
                        CountPill(
                            count = uiState.activeNotesCount,
                            containerColor = MaterialTheme.colorScheme.secondaryContainer,
                            contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(
                        onClick = onAddNoteClick,
                        modifier = Modifier.testTag("today_quick_add_note_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Add,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(2.dp))
                        Text(stringResource(R.string.today_add_note_cta))
                    }
                    if (uiState.personalNotes.isNotEmpty()) {
                        TextButton(
                            onClick = onOpenNotesTab,
                            modifier = Modifier.testTag("today_all_notes_button")
                        ) {
                            Text(stringResource(R.string.today_view_all_notes))
                            Spacer(modifier = Modifier.width(2.dp))
                            Icon(
                                imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }
                }
            }
        }

        if (uiState.todayPreviewNotes.isEmpty()) {
            item(key = "today_no_notes_card") {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(MaterialTheme.shapes.medium)
                        .clickable(onClick = onAddNoteClick)
                        .testTag("today_empty_notes_card")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = stringResource(R.string.today_no_notes_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = stringResource(R.string.today_no_notes_body),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        FilledTonalButton(
                            onClick = onAddNoteClick,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            modifier = Modifier.testTag("today_add_note_cta_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Add,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(stringResource(R.string.today_add_note_cta))
                        }
                    }
                }
            }
        } else {
            items(uiState.todayPreviewNotes, key = { "today_note_${it.id}" }) { note ->
                PersonalNoteCard(
                    note = note,
                    nowMillis = nowMillis,
                    onClick = { onEditNoteClick(note) },
                    onToggleComplete = { onToggleNoteComplete(note) },
                    onTogglePin = { onToggleNotePin(note) }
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
    matchedGrade: CourseGradeDisplay?,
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

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (matchedGrade != null) {
                            GradeBadge(grade = matchedGrade, compact = true)
                        }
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
