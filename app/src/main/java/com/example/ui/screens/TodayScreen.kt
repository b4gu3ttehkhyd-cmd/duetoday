package com.example.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material.icons.outlined.Widgets
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.AnnouncementEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.data.local.PersonalNoteEntity
import com.example.ui.AppUpdateUiState
import com.example.ui.MainUiState
import com.example.ui.components.AnnouncementRowCard
import com.example.ui.components.AssignmentCard
import com.example.ui.components.GradeBadge
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material3.ripple
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.MonoStatStyle
import com.example.ui.theme.SoftCrimson
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.theme.tickerContentTransform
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
    onAnnouncementClick: (AnnouncementEntity) -> Unit = {},
    onOpenAllAnnouncements: () -> Unit = {},
    onOpenWidgetStudio: () -> Unit = {},
    onToggleClassesExpanded: () -> Unit = {},
    onToggleAnnouncementsExpanded: () -> Unit = {},
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val nowMillis = remember(
        uiState.account.lastSyncEpochMillis,
        uiState.allItems.size,
        uiState.todayClasses.size
    ) {
        System.currentTimeMillis()
    }
    val todayIso = remember(nowMillis) { DueDateFormatter.currentIsoDayOfWeek(nowMillis) }
    val nowMinute = remember(nowMillis) { DueDateFormatter.currentMinuteOfDay(nowMillis) }
    val headerDateLabel = remember(nowMillis) { DueDateFormatter.formatHeaderDate(nowMillis).uppercase() }
    val totalTodayTasks = uiState.dueTodayPendingItems.size + uiState.dueTodayCompletedItems.size
    val doneTodayTasks = uiState.dueTodayCompletedItems.size
    val progress = if (totalTodayTasks > 0) doneTodayTasks.toFloat() / totalTodayTasks.toFloat() else 1f
    val animatedProgress by animateFloatAsState(
        targetValue = progress,
        animationSpec = DueTodayMotion.spatialSpring(),
        label = "today_pulse_progress"
    )
    val eligibleGradeCourses = remember(uiState.courses, uiState.excludedGradeCourseIds) {
        uiState.courses.filter { !uiState.excludedGradeCourseIds.contains(it.id) }
    }
    val gradedCourses = remember(eligibleGradeCourses) {
        eligibleGradeCourses.mapNotNull { course ->
            GradeFormatter.formatCourseGrade(course)?.let { course to it }
        }
    }
    val gradeRows = remember(gradedCourses) { gradedCourses.chunked(2) }
    val sessionGrades = remember(uiState.todayClasses, eligibleGradeCourses) {
        uiState.todayClasses.associate { session ->
            session.id to GradeFormatter.findMatchingCourseForSession(session, eligibleGradeCourses)
                ?.let { GradeFormatter.formatCourseGrade(it) }
        }
    }
    val effectiveName = uiState.account.studentName.ifBlank { uiState.signedInDisplayName }.trim()

    LazyColumn(
        state = listState,
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // 1. Editorial Date Header + Sync Pill (matches iOS renderTodayTab)
        item(key = "today_header", contentType = "header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(0),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = headerDateLabel,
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
                    Spacer(modifier = Modifier.height(4.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(
                                    when {
                                        uiState.isSyncing -> MaterialTheme.colorScheme.secondary
                                        uiState.account.isConnected || uiState.allItems.isNotEmpty() -> MaterialTheme.colorScheme.tertiary
                                        else -> MaterialTheme.colorScheme.outline
                                    }
                                )
                        )
                        Text(
                            text = when {
                                uiState.account.isConnected -> stringResource(
                                    R.string.today_last_synced,
                                    DueDateFormatter.formatRelativeSyncTime(uiState.account.lastSyncEpochMillis, nowMillis)
                                )
                                uiState.allItems.isNotEmpty() -> stringResource(R.string.account_google_sync_active)
                                else -> stringResource(R.string.today_not_synced)
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Spacer(modifier = Modifier.width(8.dp))

                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .liquidGlassSurface(
                            shape = CircleShape,
                            style = GlassSurfaceStyle.BUTTON,
                            cornerRadiusDp = 22.dp,
                            elevation = 4.dp
                        ),
                    contentAlignment = Alignment.Center
                ) {
                    IconButton(
                        onClick = onOpenWidgetStudio,
                        modifier = Modifier.testTag("today_widgets_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Widgets,
                            contentDescription = stringResource(R.string.today_widgets_button_cd),
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }

                Spacer(modifier = Modifier.width(8.dp))

                if (uiState.account.isConnected) {
                    FilledTonalButton(
                        onClick = onSyncNow,
                        enabled = !uiState.isSyncing,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("today_sync_button")
                    ) {
                        AnimatedContent(
                            targetState = uiState.isSyncing,
                            transitionSpec = { tickerContentTransform() },
                            label = "today_sync_label"
                        ) { syncing ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (syncing) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = stringResource(R.string.today_syncing),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Outlined.Refresh,
                                        contentDescription = stringResource(R.string.cd_sync_button),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = stringResource(R.string.today_sync_now),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }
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
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = stringResource(R.string.today_link_canvas_cta),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }

        // App Update Available Banner (Android APK release update prompt)
        val availableUpdate = appUpdateState.availableUpdate
        if (availableUpdate != null && !appUpdateState.isBannerDismissed) {
            item(key = "today_app_update_banner", contentType = "banner") {
                val versionBadge = remember(availableUpdate) {
                    buildString {
                        append("v").append(availableUpdate.versionName)
                        if (availableUpdate.shortSha.isNotBlank()) {
                            append(" • ").append(availableUpdate.shortSha)
                        }
                        if (availableUpdate.formattedSize.isNotBlank()) {
                            append(" • ").append(availableUpdate.formattedSize)
                        }
                    }
                }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(24.dp),
                            style = GlassSurfaceStyle.ACCENT_CARD,
                            cornerRadiusDp = 24.dp,
                            accentColor = MaterialTheme.colorScheme.secondary,
                            elevation = 8.dp
                        )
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

        // 2. Atmospheric Pulse Card (gradient indigo + terracotta glow, 4 metrics + animated progress bar)
        item(key = "today_pulse_card", contentType = "pulse") {
            val primaryColor = MaterialTheme.colorScheme.primary
            val onPrimary = Color.White
            val pulseGradient = remember {
                Brush.linearGradient(
                    colors = listOf(
                        Color(0xFF141419),
                        Color(0xFF1A1A22),
                        Color(0xFF0E0E13)
                    )
                )
            }

            Surface(
                shape = MaterialTheme.shapes.large,
                color = Color.Transparent,
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.20f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(1)
                    .clip(MaterialTheme.shapes.large)
                    .background(pulseGradient)
                    .drawBehind {
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(
                                    Color.White.copy(alpha = 0.14f),
                                    Color.Transparent
                                ),
                                center = Offset(size.width * 0.88f, size.height * 0.18f),
                                radius = size.height * 0.95f
                            ),
                            radius = size.height * 0.95f,
                            center = Offset(size.width * 0.88f, size.height * 0.18f)
                        )
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(
                                    Color.White.copy(alpha = 0.08f),
                                    Color.Transparent
                                ),
                                center = Offset(size.width * 0.14f, size.height * 0.92f),
                                radius = size.height * 0.75f
                            ),
                            radius = size.height * 0.75f,
                            center = Offset(size.width * 0.14f, size.height * 0.92f)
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
                            labelColor = onPrimary.copy(alpha = 0.8f)
                        )
                        PulseMetric(
                            count = uiState.dueTodayPendingItems.size,
                            label = stringResource(R.string.today_stat_due_today),
                            valueColor = onPrimary,
                            labelColor = onPrimary.copy(alpha = 0.8f)
                        )
                        val hasOverdue = uiState.overdueItems.isNotEmpty()
                        PulseMetric(
                            count = uiState.overdueItems.size,
                            label = stringResource(R.string.today_stat_overdue),
                            valueColor = if (hasOverdue) SoftCrimson else onPrimary,
                            labelColor = if (hasOverdue) {
                                Color(0xFFFF8A9C)
                            } else {
                                onPrimary.copy(alpha = 0.8f)
                            },
                            glowColor = if (hasOverdue) SoftCrimson.copy(alpha = 0.62f) else null
                        )
                        PulseMetric(
                            count = uiState.thisWeekPendingCount,
                            label = stringResource(R.string.today_stat_this_week),
                            valueColor = onPrimary,
                            labelColor = onPrimary.copy(alpha = 0.8f)
                        )
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = if (totalTodayTasks > 0) {
                                    stringResource(R.string.today_progress_label, doneTodayTasks, totalTodayTasks)
                                } else {
                                    stringResource(R.string.today_all_clear_bar)
                                },
                                style = MaterialTheme.typography.labelMedium,
                                color = onPrimary.copy(alpha = 0.88f)
                            )
                            Text(
                                text = "${(animatedProgress * 100).toInt()}%",
                                style = MonoBadgeStyle,
                                color = onPrimary
                            )
                        }
                        LinearProgressIndicator(
                            progress = { animatedProgress },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(7.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = primaryColor,
                            trackColor = onPrimary.copy(alpha = 0.24f),
                            strokeCap = StrokeCap.Round
                        )
                    }
                }
            }
        }

        // 3. Ask Gemini Promo Card (matches iOS .ai-promo-card with Open pill badge)
        item(key = "today_gemini_sync_card", contentType = "promo") {
            val promoInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(2)
                    .pressScale(promoInteraction, pressedScale = 0.985f)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(26.dp),
                        style = GlassSurfaceStyle.ACCENT_CARD,
                        cornerRadiusDp = 26.dp,
                        accentColor = MaterialTheme.colorScheme.primary,
                        elevation = 8.dp
                    )
                    .clickable(
                        interactionSource = promoInteraction,
                        indication = ripple(),
                        onClick = onOpenGemini
                    )
                    .testTag("today_gemini_sync_card")
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.AutoAwesome,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer,
                            modifier = Modifier.size(22.dp)
                        )
                    }

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.gemini_banner_title),
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.gemini_promo_sub_ios),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.testTag("today_open_gemini_button")
                    ) {
                        Text(
                            text = stringResource(R.string.gemini_promo_open),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            maxLines = 1,
                            softWrap = false,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                }
            }
        }

        // 4. Today's Classes (<Weekday>) — Collapsible & collapsed by default
        item(key = "section_today_classes_collapsible", contentType = "collapsible_section") {
            val classSummary = when (uiState.todayClasses.size) {
                0 -> stringResource(R.string.today_classes_summary_empty)
                1 -> stringResource(R.string.classes_count_single)
                else -> stringResource(R.string.classes_count_plural, uiState.todayClasses.size)
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(3),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                CollapsibleSectionHeaderCard(
                    title = stringResource(
                        R.string.today_section_classes_day,
                        DueDateFormatter.fullDayLabel(todayIso)
                    ),
                    summaryLabel = classSummary,
                    isSummaryHighlighted = uiState.todayClasses.isNotEmpty(),
                    expanded = uiState.todayClassesExpanded,
                    onToggle = onToggleClassesExpanded,
                    toggleTestTag = "today_classes_collapse_toggle",
                    actionLabel = stringResource(R.string.today_manage_classes),
                    onAction = onOpenClassesTab,
                    actionTestTag = "today_manage_classes_button"
                )

                AnimatedVisibility(
                    visible = uiState.todayClassesExpanded,
                    enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                    exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                ) {
                    if (uiState.todayClasses.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .liquidGlassSurface(
                                    shape = RoundedCornerShape(22.dp),
                                    style = GlassSurfaceStyle.SUBTLE_CARD,
                                    cornerRadiusDp = 22.dp,
                                    elevation = 3.dp
                                )
                                .testTag("today_no_classes_card")
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(16.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.today_no_classes_short),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.weight(1f)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    FilledTonalButton(
                                        onClick = onImportScheduleScreenshotClick,
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
                                        modifier = Modifier.testTag("today_import_screenshot_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.DocumentScanner,
                                            contentDescription = stringResource(R.string.classes_scan_cta),
                                            modifier = Modifier.size(16.dp)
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
                                        Text(
                                            text = stringResource(R.string.today_add_class_cta),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            uiState.todayClasses.forEach { session ->
                                IosStyleClassCard(
                                    session = session,
                                    matchedGrade = sessionGrades[session.id],
                                    showLiveStatus = true,
                                    remindersGloballyOn = uiState.account.classRemindersEnabled,
                                    onClick = { onEditClassClick(session) },
                                    nowMinute = nowMinute,
                                    modifier = Modifier.testTag("today_class_card_${session.id}")
                                )
                            }
                        }
                    }
                }
            }
        }

        // 4b. Canvas Announcements (when synced) — Collapsible & collapsed by default
        if (uiState.announcements.isNotEmpty()) {
            item(key = "section_today_announcements_collapsible", contentType = "collapsible_section") {
                val annSummary = if (uiState.unreadAnnouncementsCount > 0) {
                    stringResource(
                        R.string.today_announcements_summary_unread,
                        uiState.unreadAnnouncementsCount
                    )
                } else {
                    stringResource(
                        R.string.today_announcements_summary_total,
                        uiState.announcements.size
                    )
                }
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(4),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CollapsibleSectionHeaderCard(
                        title = stringResource(R.string.today_section_announcements),
                        summaryLabel = annSummary,
                        isSummaryHighlighted = uiState.unreadAnnouncementsCount > 0,
                        expanded = uiState.todayAnnouncementsExpanded,
                        onToggle = onToggleAnnouncementsExpanded,
                        toggleTestTag = "today_announcements_collapse_toggle",
                        actionLabel = stringResource(
                            R.string.today_announcements_see_all,
                            uiState.announcements.size
                        ),
                        onAction = onOpenAllAnnouncements,
                        actionTestTag = "today_see_all_announcements_button"
                    )

                    AnimatedVisibility(
                        visible = uiState.todayAnnouncementsExpanded,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            uiState.announcements.take(3).forEach { announcement ->
                                AnnouncementRowCard(
                                    announcement = announcement,
                                    nowMillis = nowMillis,
                                    onClick = { onAnnouncementClick(announcement) }
                                )
                            }
                        }
                    }
                }
            }
        }

        // 5. Needs Attention (Overdue)
        if (uiState.overdueItems.isNotEmpty()) {
            item(key = "section_overdue_header", contentType = "section_header") {
                Box(modifier = Modifier.tabStaggeredEntrance(6)) {
                    IosSectionHeader(
                        title = stringResource(R.string.today_needs_attention_count, uiState.overdueItems.size),
                        actionLabel = stringResource(R.string.today_needs_attention_see_all),
                        onAction = onOpenScheduleTab,
                        actionTestTag = "today_see_all_overdue_button"
                    )
                }
            }

            itemsIndexed(
                items = uiState.overdueItems.take(6),
                key = { _, it -> "overdue_${it.id}" },
                contentType = { _, _ -> "assignment_card" }
            ) { idx, item ->
                Box(modifier = Modifier.tabStaggeredEntrance(7 + idx)) {
                    AssignmentCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onToggleComplete = { onToggleComplete(item) },
                        showFullDate = true,
                        nowMillis = nowMillis
                    )
                }
            }
        }

        // 6. Due Today
        item(key = "section_due_today_header", contentType = "section_header") {
            Box(modifier = Modifier.tabStaggeredEntrance(7)) {
                IosSectionHeader(
                    title = stringResource(R.string.today_section_due_today),
                    actionLabel = stringResource(R.string.today_due_all_deadlines),
                    onAction = onOpenScheduleTab,
                    actionTestTag = "today_view_schedule_button"
                )
            }
        }

        if (uiState.dueTodayPendingItems.isEmpty()) {
            item(key = "all_caught_up_card", contentType = "empty_card") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(8)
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
                            .padding(horizontal = 20.dp, vertical = 26.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.today_all_caught_up_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = if (uiState.allItems.isNotEmpty()) {
                                stringResource(R.string.today_nothing_else_due_connected)
                            } else {
                                stringResource(R.string.today_nothing_else_due_unconnected)
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        } else {
            itemsIndexed(
                items = uiState.dueTodayPendingItems,
                key = { _, it -> "today_${it.id}" },
                contentType = { _, _ -> "assignment_card" }
            ) { idx, item ->
                Box(modifier = Modifier.tabStaggeredEntrance(7 + idx)) {
                    AssignmentCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onToggleComplete = { onToggleComplete(item) },
                        nowMillis = nowMillis
                    )
                }
            }
        }

        // 6b. Due Tomorrow (prioritized right after Due Today)
        if (uiState.dueTomorrowItems.isNotEmpty()) {
            item(key = "section_due_tomorrow_header", contentType = "section_header") {
                Box(modifier = Modifier.tabStaggeredEntrance(8)) {
                    IosSectionHeader(
                        title = stringResource(R.string.today_section_due_tomorrow),
                        actionLabel = stringResource(R.string.today_due_all_deadlines),
                        onAction = onOpenScheduleTab,
                        actionTestTag = "today_due_tomorrow_schedule_button"
                    )
                }
            }

            itemsIndexed(
                items = uiState.dueTomorrowItems,
                key = { _, it -> "tomorrow_${it.id}" },
                contentType = { _, _ -> "assignment_card" }
            ) { idx, item ->
                Box(modifier = Modifier.tabStaggeredEntrance(8 + idx)) {
                    AssignmentCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onToggleComplete = { onToggleComplete(item) },
                        showFullDate = true,
                        nowMillis = nowMillis
                    )
                }
            }
        }

        // 7. Up Next (Days 2-3)
        if (uiState.comingUpItems.isNotEmpty()) {
            item(key = "section_coming_up_header", contentType = "section_header") {
                IosSectionHeader(
                    title = stringResource(R.string.today_section_coming_up)
                )
            }

            items(
                items = uiState.comingUpItems.take(6),
                key = { "upcoming_${it.id}" },
                contentType = { "assignment_card" }
            ) { item ->
                AssignmentCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onToggleComplete = { onToggleComplete(item) },
                    showFullDate = true,
                    nowMillis = nowMillis
                )
            }
        }

        // 8. Completed Today
        if (uiState.account.showCompletedInToday && uiState.dueTodayCompletedItems.isNotEmpty()) {
            item(key = "section_completed_header", contentType = "section_header") {
                IosSectionHeader(
                    title = stringResource(R.string.today_completed_count, uiState.dueTodayCompletedItems.size)
                )
            }

            items(
                items = uiState.dueTodayCompletedItems,
                key = { "done_${it.id}" },
                contentType = { "assignment_card" }
            ) { item ->
                AssignmentCard(
                    item = item,
                    onClick = { onItemClick(item) },
                    onToggleComplete = { onToggleComplete(item) },
                    nowMillis = nowMillis
                )
            }
        }

        // 9. Class Grades 2-Column Grid (matches iOS .grade-strip grid)
        if (gradedCourses.isNotEmpty()) {
            item(key = "section_today_grades_header", contentType = "section_header") {
                IosSectionHeader(
                    title = stringResource(R.string.today_section_grades),
                    actionLabel = stringResource(R.string.today_view_all_grades),
                    onAction = onOpenAccountTab,
                    actionTestTag = "today_all_grades_button"
                )
            }

            items(
                items = gradeRows,
                key = { row -> "grade_row_${row.first().first.id}" },
                contentType = { "grade_row" }
            ) { rowPair ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    rowPair.forEach { (course, gradeDisplay) ->
                        IosGradeGridCard(
                            course = course,
                            gradeDisplay = gradeDisplay,
                            onClick = { onCourseClick(course.id) },
                            modifier = Modifier
                                .weight(1f)
                                .testTag("today_grade_card_${course.id}")
                        )
                    }
                    if (rowPair.size == 1) {
                        Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }
        }

        // 10. Notes & Reminders Preview
        item(key = "section_today_notes_header", contentType = "section_header") {
            IosSectionHeader(
                title = stringResource(R.string.today_notes_title_ios),
                actionLabel = stringResource(R.string.today_notes_view_all),
                onAction = onOpenNotesTab,
                actionTestTag = "today_all_notes_button"
            )
        }

        if (uiState.todayPreviewNotes.isEmpty()) {
            item(key = "today_no_notes_card", contentType = "empty_card") {
                val notesEmptyInteraction = remember { MutableInteractionSource() }
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .pressScale(notesEmptyInteraction, pressedScale = 0.985f)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(22.dp),
                            style = GlassSurfaceStyle.SUBTLE_CARD,
                            cornerRadiusDp = 22.dp,
                            elevation = 3.dp
                        )
                        .clickable(
                            interactionSource = notesEmptyInteraction,
                            indication = ripple(),
                            onClick = onAddNoteClick
                        )
                        .testTag("today_empty_notes_card")
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = stringResource(R.string.today_notes_empty_short),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.weight(1f)
                        )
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
                            Text(
                                text = stringResource(R.string.today_add_note_cta),
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
            }
        } else {
            items(
                items = uiState.todayPreviewNotes,
                key = { "today_note_${it.id}" },
                contentType = { "note_card" }
            ) { note ->
                PersonalNoteCard(
                    note = note,
                    nowMillis = nowMillis,
                    onClick = { onEditNoteClick(note) },
                    onToggleComplete = { onToggleNoteComplete(note) },
                    onTogglePin = { onToggleNotePin(note) }
                )
            }
        }

        item(key = "today_bottom_spacer", contentType = "spacer") {
            Spacer(modifier = Modifier.height(84.dp))
        }
    }
}

@Composable
private fun CollapsibleSectionHeaderCard(
    title: String,
    summaryLabel: String,
    isSummaryHighlighted: Boolean,
    expanded: Boolean,
    onToggle: () -> Unit,
    toggleTestTag: String,
    actionLabel: String,
    onAction: () -> Unit,
    actionTestTag: String,
    modifier: Modifier = Modifier
) {
    val chevronRotation by animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = DueTodayMotion.spatialSpring(),
        label = "collapsible_section_chevron"
    )
    val interactionSource = remember { MutableInteractionSource() }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 54.dp)
            .pressScale(interactionSource, pressedScale = 0.985f)
            .liquidGlassSurface(
                shape = RoundedCornerShape(20.dp),
                style = GlassSurfaceStyle.SUBTLE_CARD,
                cornerRadiusDp = 20.dp,
                elevation = 3.dp
            )
            .clickable(
                interactionSource = interactionSource,
                indication = ripple(),
                onClick = onToggle
            )
            .testTag(toggleTestTag)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 10.dp, top = 8.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = if (isSummaryHighlighted) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.72f)
                    }
                ) {
                    Text(
                        text = summaryLabel,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (isSummaryHighlighted) {
                            MaterialTheme.colorScheme.onPrimaryContainer
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        softWrap = false,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }

            TextButton(
                onClick = onAction,
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                modifier = Modifier.testTag(actionTestTag)
            ) {
                Text(
                    text = actionLabel,
                    maxLines = 1,
                    softWrap = false
                )
            }

            Icon(
                imageVector = Icons.Outlined.KeyboardArrowDown,
                contentDescription = stringResource(
                    if (expanded) R.string.today_cd_collapse_section else R.string.today_cd_expand_section
                ),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier
                    .size(22.dp)
                    .rotate(chevronRotation)
            )
        }
    }
}

@Composable
private fun IosSectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    actionTestTag: String? = null
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.weight(1f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (actionLabel != null && onAction != null) {
            TextButton(
                onClick = onAction,
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                modifier = if (actionTestTag != null) Modifier.testTag(actionTestTag) else Modifier
            ) {
                Text(
                    text = actionLabel,
                    maxLines = 1,
                    softWrap = false
                )
            }
        }
    }
}

@Composable
private fun IosGradeGridCard(
    course: CourseEntity,
    gradeDisplay: CourseGradeDisplay,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val accent = courseAccentColor(course.colorIndex)
    val gradeInteraction = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .pressScale(gradeInteraction, pressedScale = 0.975f)
            .liquidGlassSurface(
                shape = RoundedCornerShape(22.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 22.dp,
                accentColor = accent,
                elevation = 6.dp
            )
            .clickable(
                interactionSource = gradeInteraction,
                indication = ripple(),
                onClick = onClick
            )
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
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
                    text = course.courseCode.ifBlank { "Course" },
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Text(
                text = course.name,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            GradeBadge(grade = gradeDisplay)
        }
    }
}

@Composable
private fun PulseMetric(
    count: Int,
    label: String,
    valueColor: Color,
    labelColor: Color,
    glowColor: Color? = null
) {
    Column(horizontalAlignment = Alignment.Start) {
        Text(
            text = count.toString(),
            style = if (glowColor != null) {
                MonoStatStyle.copy(
                    fontWeight = FontWeight.Bold,
                    shadow = Shadow(
                        color = glowColor,
                        offset = Offset.Zero,
                        blurRadius = 20f
                    )
                )
            } else {
                MonoStatStyle
            },
            color = valueColor
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall.copy(
                fontWeight = if (glowColor != null) FontWeight.SemiBold else FontWeight.Medium
            ),
            color = labelColor
        )
    }
}

