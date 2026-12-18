package com.example.ui.screens

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.ui.unit.IntOffset
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.NotificationsOff
import androidx.compose.material.icons.outlined.SwapVert
import androidx.compose.material.icons.outlined.WbSunny
import androidx.compose.material3.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.ClassSessionEntity
import com.example.reminders.ClassReminderScheduler
import com.example.ui.ClassesSortOrder
import com.example.ui.MainUiState
import com.example.ui.components.ClassTimePickerDialog
import com.example.ui.components.GradeBadge
import com.example.ui.components.LiquidGlassSegmentedSlider
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material3.ripple
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassCluster
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.directionalSlideTransition
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.pressScale
import com.example.ui.theme.rememberReducedMotionEnabled
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.theme.tickerContentTransform
import com.example.ui.util.ClassLiveStatus
import com.example.ui.util.CourseGradeDisplay
import com.example.ui.util.DueDateFormatter
import com.example.ui.util.GradeFormatter

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ClassScheduleScreen(
    uiState: MainUiState,
    onSelectDay: (Int) -> Unit,
    onSelectSortOrder: (ClassesSortOrder) -> Unit = {},
    onAddClassClick: () -> Unit,
    onImportFromScreenshotClick: () -> Unit,
    onClassClick: (ClassSessionEntity) -> Unit = {},
    onEditClassClick: (ClassSessionEntity) -> Unit,
    onToggleReminders: (Boolean) -> Unit,
    onUpdateMorningSummary: (enabled: Boolean, hour: Int, minute: Int) -> Unit,
    onSendTestReminder: () -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val context = LocalContext.current
    val reducedMotion = rememberReducedMotionEnabled()
    val todayIso = remember(uiState.selectedClassDayIso) { DueDateFormatter.currentIsoDayOfWeek() }
    val nowMinute = remember(uiState.selectedClassDayIso, uiState.selectedDayClasses.size) {
        DueDateFormatter.currentMinuteOfDay()
    }
    var permissionDeniedWarning by remember { mutableStateOf(false) }
    var showMorningTimePicker by remember { mutableStateOf(false) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            permissionDeniedWarning = false
            onToggleReminders(true)
        } else {
            permissionDeniedWarning = true
            onToggleReminders(false)
        }
    }

    val testReminderPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            permissionDeniedWarning = false
            onSendTestReminder()
        } else {
            permissionDeniedWarning = true
        }
    }

    fun requestEnableReminders() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !ClassReminderScheduler.hasNotificationPermission(context)
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            permissionDeniedWarning = false
            onToggleReminders(true)
        }
    }

    fun triggerTestReminder() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !ClassReminderScheduler.hasNotificationPermission(context)
        ) {
            testReminderPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            permissionDeniedWarning = false
            onSendTestReminder()
        }
    }

    val countsByDay = remember(uiState.allClassSessions) {
        uiState.allClassSessions.groupingBy { it.dayOfWeek }.eachCount()
    }
    val selectedDayIsToday = uiState.selectedClassDayIso == todayIso
    val classCount = uiState.selectedDayClasses.size
    val eligibleGradeCourses = remember(uiState.courses, uiState.excludedGradeCourseIds) {
        uiState.courses.filter { !uiState.excludedGradeCourseIds.contains(it.id) }
    }
    val sessionGrades = remember(uiState.selectedDayClasses, eligibleGradeCourses) {
        uiState.selectedDayClasses.associate { session ->
            val grade = GradeFormatter.findMatchingCourseForSession(session, eligibleGradeCourses)
                ?.let { GradeFormatter.formatCourseGrade(it) }
            session.id to grade
        }
    }

    LazyColumn(
        state = listState,
        modifier = modifier
            .fillMaxSize()
            .dueTodayRubberBandOverscroll(androidx.compose.foundation.gestures.Orientation.Vertical),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // iOS-aligned Header: Eyebrow + Class Schedule title + compact Scan Schedule tonal pill
        item(key = "classes_header", contentType = "header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(0),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.classes_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )

                Spacer(modifier = Modifier.width(10.dp))

                FilledTonalButton(
                    onClick = onImportFromScreenshotClick,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                    modifier = Modifier.testTag("classes_import_screenshot_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.DocumentScanner,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = stringResource(R.string.classes_scan_cta),
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        // 7-Day Draggable Liquid Glass Slider Strip
        item(key = "weekday_strip", contentType = "weekday_strip") {
            val isoDays = remember { (1..7).toList() }
            val selectedDayIdx = (uiState.selectedClassDayIso - 1).coerceIn(0, 6)
            val themeConfig = LocalAppThemeConfig.current

            LiquidGlassSegmentedSlider(
                items = isoDays,
                selectedIndex = selectedDayIdx,
                onSelectIndex = { idx -> onSelectDay(isoDays[idx]) },
                modifier = Modifier.tabStaggeredEntrance(1),
                height = 54.dp,
                itemTestTag = { _, isoDay -> "schedule_day_tab_$isoDay" }
            ) { isoDay, _, isHighlighted ->
                val isToday = isoDay == todayIso
                val count = countsByDay[isoDay] ?: 0
                val pillTextColor = when {
                    isHighlighted -> themeConfig.readableAccentOnSurface
                    isToday -> themeConfig.readableAccentOnSurface.copy(alpha = 0.82f)
                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                }
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = DueDateFormatter.shortDayLabel(isoDay),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = if (isHighlighted) FontWeight.Bold else FontWeight.Medium,
                        color = pillTextColor,
                        maxLines = 1,
                        softWrap = false
                    )
                    Box(
                        modifier = Modifier
                            .size(5.dp)
                            .clip(CircleShape)
                            .background(
                                when {
                                    count > 0 && isHighlighted -> themeConfig.readableAccentOnSurface
                                    count > 0 -> MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.55f)
                                    else -> Color.Transparent
                                }
                            )
                    )
                }
            }
        }

        // Day Subheader: Friday + Today badge (or Back to Today button) | 6 classes
        item(key = "day_subheader", contentType = "day_subheader") {
            AnimatedContent(
                targetState = uiState.selectedClassDayIso,
                transitionSpec = directionalSlideTransition(reducedMotion = reducedMotion) { oldDay, newDay -> newDay > oldDay },
                modifier = Modifier.tabStaggeredEntrance(2),
                label = "day_subheader_transition"
            ) { dayIso ->
                val dayIsToday = dayIso == todayIso
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = DueDateFormatter.fullDayLabel(dayIso),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        if (dayIsToday) {
                            Text(
                                text = stringResource(R.string.classes_today_badge),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary
                            )
                        } else {
                            TextButton(
                                onClick = { onSelectDay(todayIso) },
                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                                modifier = Modifier.testTag("classes_back_to_today_button")
                            ) {
                                Text(stringResource(R.string.classes_back_to_today))
                            }
                        }
                    }

                    AnimatedContent(
                        targetState = classCount,
                        transitionSpec = { tickerContentTransform() },
                        label = "day_class_count"
                    ) { count ->
                        Text(
                            text = if (count == 1) {
                                stringResource(R.string.classes_count_single)
                            } else {
                                stringResource(R.string.classes_count_plural, count)
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        // Day's Classes List or Empty State
        if (uiState.selectedDayClasses.isEmpty()) {
            item(key = "empty_day_card", contentType = "empty_card") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(3)
                        .liquidGlassSurface(
                            shape = MaterialTheme.shapes.large,
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 22.dp,
                            elevation = 2.dp
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = stringResource(
                                R.string.classes_empty_day_title,
                                DueDateFormatter.fullDayLabel(uiState.selectedClassDayIso)
                            ),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.classes_empty_day_body),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = onImportFromScreenshotClick,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier.testTag("classes_empty_import_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.DocumentScanner,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.import_banner_cta),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            FilledTonalButton(
                                onClick = onAddClassClick,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier.testTag("classes_empty_add_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.Add,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Text(
                                    text = stringResource(R.string.classes_add_fab),
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                    }
                }
            }
        } else {
            if (uiState.selectedDayClasses.size > 1) {
                item(key = "classes_sort_row", contentType = "sort_chips") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.SwapVert,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = stringResource(R.string.sort_label),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        FilterChip(
                            selected = uiState.classesSortOrder == ClassesSortOrder.TIME,
                            onClick = { onSelectSortOrder(ClassesSortOrder.TIME) },
                            label = { Text(stringResource(R.string.sort_time), maxLines = 1, softWrap = false) },
                            modifier = Modifier.testTag("classes_sort_time")
                        )
                        FilterChip(
                            selected = uiState.classesSortOrder == ClassesSortOrder.NAME,
                            onClick = { onSelectSortOrder(ClassesSortOrder.NAME) },
                            label = { Text(stringResource(R.string.sort_name), maxLines = 1, softWrap = false) },
                            modifier = Modifier.testTag("classes_sort_name")
                        )
                    }
                }
            }
            itemsIndexed(
                items = uiState.selectedDayClasses,
                key = { _, it -> "session_${it.id}" },
                contentType = { _, _ -> "class_card" }
            ) { idx, session ->
                IosStyleClassCard(
                    session = session,
                    matchedGrade = sessionGrades[session.id],
                    showLiveStatus = selectedDayIsToday,
                    remindersGloballyOn = uiState.account.classRemindersEnabled,
                    onClick = { onClassClick(session) },
                    onEditClick = { onEditClassClick(session) },
                    nowMinute = nowMinute,
                    modifier = Modifier
                        .animateItem(
                            placementSpec = if (reducedMotion) null else spring(
                                dampingRatio = 0.86f,
                                stiffness = 360f,
                                visibilityThreshold = IntOffset(1, 1)
                            )
                        )
                        .tabStaggeredEntrance(3 + idx)
                        .testTag("class_session_card_${session.id}")
                )
            }
        }

        // HKAA Alma quick link + Class Reminders placed below the timetable (matching clean iOS top layout)
        item(key = "alma_portal_card", contentType = "alma_portal_card") {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp)
                    .tabStaggeredEntrance(5)
                    .liquidGlassSurface(
                        shape = MaterialTheme.shapes.large,
                        style = GlassSurfaceStyle.SUBTLE_CARD,
                        cornerRadiusDp = 22.dp,
                        accentColor = MaterialTheme.colorScheme.secondary,
                        elevation = 1.dp
                    )
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = stringResource(R.string.import_banner_title),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSecondaryContainer
                    )
                    Text(
                        text = stringResource(R.string.import_banner_body),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.85f)
                    )
                    OutlinedButton(
                        onClick = {
                            runCatching {
                                val almaIntent = Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse("https://hkaa.getalma.com")
                                )
                                context.startActivity(almaIntent)
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                            .testTag("classes_open_alma_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Outlined.OpenInNew,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = stringResource(R.string.classes_open_alma_full),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // Class Reminder Controls Card (full Android functionality cleanly tucked below classes)
        item(key = "class_reminders_card", contentType = "class_reminders_card") {
            val reminderBorderColor = if (uiState.account.classRemindersEnabled) {
                MaterialTheme.colorScheme.tertiary.copy(alpha = 0.5f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(6)
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(24.dp),
                        style = GlassSurfaceStyle.CARD,
                        cornerRadiusDp = 24.dp,
                        accentColor = if (uiState.account.classRemindersEnabled) MaterialTheme.colorScheme.tertiary else null,
                        elevation = 2.dp
                    )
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
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = if (uiState.account.classRemindersEnabled) {
                                    MaterialTheme.colorScheme.tertiaryContainer
                                } else {
                                    MaterialTheme.colorScheme.surfaceVariant
                                },
                                modifier = Modifier.size(40.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = if (uiState.account.classRemindersEnabled) {
                                            Icons.Outlined.NotificationsActive
                                        } else {
                                            Icons.Outlined.NotificationsOff
                                        },
                                        contentDescription = null,
                                        tint = if (uiState.account.classRemindersEnabled) {
                                            MaterialTheme.colorScheme.onTertiaryContainer
                                        } else {
                                            MaterialTheme.colorScheme.onSurfaceVariant
                                        },
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column {
                                Text(
                                    text = stringResource(R.string.classes_reminders_title),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.classes_reminders_sub),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        LiquidGlassToggle(
                            checked = uiState.account.classRemindersEnabled,
                            onCheckedChange = { wantEnabled ->
                                if (wantEnabled) requestEnableReminders() else onToggleReminders(false)
                            },
                            accentColor = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.testTag("master_class_reminders_switch")
                        )
                    }

                    AnimatedVisibility(
                        visible = permissionDeniedWarning,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Surface(
                            shape = MaterialTheme.shapes.small,
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = stringResource(R.string.classes_reminders_permission_denied),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(10.dp)
                            )
                        }
                    }

                    AnimatedVisibility(
                        visible = uiState.account.classRemindersEnabled,
                        enter = expandVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeIn(),
                        exit = shrinkVertically(animationSpec = DueTodayMotion.spatialSpring()) + fadeOut()
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.WbSunny,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Column {
                                        Text(
                                            text = stringResource(R.string.classes_morning_summary_title),
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        val timeFormatted = DueDateFormatter.formatMinuteOfDay(
                                            uiState.account.morningSummaryHour * 60 + uiState.account.morningSummaryMinute
                                        )
                                        TextButton(
                                            onClick = { showMorningTimePicker = true },
                                            contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp),
                                            modifier = Modifier.testTag("morning_summary_time_button")
                                        ) {
                                            Text(
                                                text = stringResource(R.string.classes_morning_summary_time, timeFormatted),
                                                style = MonoBadgeStyle
                                            )
                                        }
                                    }
                                }

                                LiquidGlassToggle(
                                    checked = uiState.account.morningSummaryEnabled,
                                    onCheckedChange = { enabled ->
                                        onUpdateMorningSummary(
                                            enabled,
                                            uiState.account.morningSummaryHour,
                                            uiState.account.morningSummaryMinute
                                        )
                                    },
                                    accentColor = MaterialTheme.colorScheme.secondary,
                                    modifier = Modifier.testTag("morning_summary_switch")
                                )
                            }

                            OutlinedButton(
                                onClick = { triggerTestReminder() },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .testTag("send_test_class_reminder_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.NotificationsActive,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(stringResource(R.string.classes_send_test_reminder))
                            }
                        }
                    }
                }
            }
        }

        item(key = "classes_bottom_spacer", contentType = "spacer") {
            Spacer(modifier = Modifier.height(84.dp))
        }
    }

    if (showMorningTimePicker) {
        ClassTimePickerDialog(
            initialMinuteOfDay = uiState.account.morningSummaryHour * 60 + uiState.account.morningSummaryMinute,
            title = stringResource(R.string.classes_morning_summary_title),
            onDismiss = { showMorningTimePicker = false },
            onConfirm = { totalMins ->
                onUpdateMorningSummary(true, totalMins / 60, totalMins % 60)
                showMorningTimePicker = false
            }
        )
    }
}

/**
 * Clean iOS-aligned class card matching `.item-card` in web/js/app.js (`renderClassCard`):
 * - 4dp left accent bar
 * - Full-width title + status badge / grade badge on the first line (no vertical time gutter truncating titles)
 * - Optional monospace course code
 * - Compact single metadata line: `8:00 AM – 8:10 AM • C209 • Joy Kuttappan (Joy) • 🔔 15m`
 */
@Composable
fun IosStyleClassCard(
    session: ClassSessionEntity,
    matchedGrade: CourseGradeDisplay?,
    showLiveStatus: Boolean,
    remindersGloballyOn: Boolean,
    onClick: () -> Unit,
    onEditClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
    nowMinute: Int = -1
) {
    val accent = courseAccentColor(session.colorIndex)
    val liveStatus = remember(showLiveStatus, session.startMinuteOfDay, session.endMinuteOfDay, nowMinute) {
        if (showLiveStatus) {
            val minute = if (nowMinute >= 0) nowMinute else DueDateFormatter.currentMinuteOfDay()
            DueDateFormatter.evaluateClassStatusToday(session.startMinuteOfDay, session.endMinuteOfDay, minute)
        } else {
            null
        }
    }

    val metaParts = remember(session.startMinuteOfDay, session.endMinuteOfDay, session.location, session.instructor) {
        buildList {
            add(DueDateFormatter.formatTimeRange(session.startMinuteOfDay, session.endMinuteOfDay))
            if (session.location.isNotBlank()) add(session.location)
            if (session.instructor.isNotBlank()) add(session.instructor)
        }.joinToString(", ")
    }

    val borderColor = if (liveStatus?.first == ClassLiveStatus.HAPPENING_NOW) {
        MaterialTheme.colorScheme.tertiary
    } else {
        MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
    }

    val classInteraction = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .fillMaxWidth()
            .pressScale(classInteraction, pressedScale = 0.985f)
            .liquidGlassSurface(
                shape = RoundedCornerShape(22.dp),
                style = GlassSurfaceStyle.CARD,
                cornerRadiusDp = 22.dp,
                accentColor = if (liveStatus?.first == ClassLiveStatus.HAPPENING_NOW) MaterialTheme.colorScheme.tertiary else accent,
                elevation = 2.dp
            )
            .clickable(
                interactionSource = classInteraction,
                indication = ripple(),
                onClick = onClick
            )
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 14.dp)
                .drawBehind {
                    val barWidth = 4.dp.toPx()
                    drawRoundRect(
                        color = accent,
                        topLeft = Offset.Zero,
                        size = Size(barWidth, size.height),
                        cornerRadius = CornerRadius(barWidth, barWidth)
                    )
                }
                .padding(start = 16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Text(
                    text = session.className,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )

                if (matchedGrade != null || liveStatus != null) {
                    Spacer(modifier = Modifier.width(8.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (matchedGrade != null) {
                            GradeBadge(grade = matchedGrade, compact = true)
                        }
                        if (liveStatus != null) {
                            if (liveStatus.first == ClassLiveStatus.HAPPENING_NOW) {
                                Surface(
                                    shape = RoundedCornerShape(999.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer
                                ) {
                                    Text(
                                        text = liveStatus.second,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                                        maxLines = 1,
                                        softWrap = false,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            } else {
                                Text(
                                    text = liveStatus.second,
                                    style = MonoBadgeStyle,
                                    color = if (liveStatus.first == ClassLiveStatus.STARTING_SOON) {
                                        MaterialTheme.colorScheme.primary
                                    } else {
                                        MaterialTheme.colorScheme.onSurfaceVariant
                                    },
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                    }
                }
            }

            if (session.courseCode.isNotBlank()) {
                Text(
                    text = session.courseCode,
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = metaParts,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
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
                                color = MaterialTheme.colorScheme.tertiary,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }
                if (onEditClick != null) {
                    TextButton(
                        onClick = onEditClick,
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                        modifier = Modifier.testTag("edit_class_button_${session.id}")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Edit,
                            contentDescription = stringResource(R.string.cd_edit_class_named, session.className),
                            modifier = Modifier.size(15.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = stringResource(R.string.classes_edit_cta),
                            style = MaterialTheme.typography.labelMedium,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }
        }
    }
}
