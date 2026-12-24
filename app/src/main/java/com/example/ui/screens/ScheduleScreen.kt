package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.ui.DueAttentionFilter
import com.example.ui.MainUiState
import com.example.ui.ScheduleStatusFilter
import com.example.ui.components.AssignmentCard
import com.example.ui.components.HelpfulEmptyStateCard
import com.example.ui.components.LiquidGlassSegmentedSlider
import com.example.ui.components.SkeletonTaskCard
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.staggerListFadeIn
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.util.DueBucket
import com.example.ui.util.DueDateFormatter

@Composable
fun ScheduleScreen(
    uiState: MainUiState,
    onSearchChange: (String) -> Unit,
    onSelectCourse: (String?) -> Unit,
    onSelectStatus: (ScheduleStatusFilter) -> Unit,
    onSelectAttention: (DueAttentionFilter) -> Unit,
    onOpenCourseVisibility: () -> Unit = {},
    onToggleCourseVisibleInAll: (String) -> Unit = {},
    onItemClick: (AcademicItemEntity) -> Unit,
    onToggleComplete: (AcademicItemEntity) -> Unit,
    onOpenConnect: () -> Unit,
    onSyncNow: () -> Unit,
    onOpenSearch: () -> Unit = {},
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val nowMillis = remember(uiState.account.lastSyncEpochMillis, uiState.allItems.size) {
        System.currentTimeMillis()
    }
    LazyColumn(
        state = listState,
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // iOS-aligned Header: Eyebrow + When Stuff Is Due + Updated X min ago + Search + Sync
        item(key = "schedule_header", contentType = "header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(0),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = stringResource(R.string.schedule_title),
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (uiState.account.isConnected) {
                        Text(
                            text = DueDateFormatter.formatUpdatedAgoLabel(
                                uiState.account.lastSyncEpochMillis,
                                nowMillis
                            ),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Spacer(modifier = Modifier.width(6.dp))

                IconButton(
                    onClick = onOpenSearch,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("schedule_global_search_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Search,
                        contentDescription = stringResource(R.string.workspace_search_open_cd),
                        tint = MaterialTheme.colorScheme.primary
                    )
                }

                if (uiState.account.isConnected) {
                    FilledTonalButton(
                        onClick = onSyncNow,
                        enabled = !uiState.isSyncing,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("schedule_sync_button")
                    ) {
                        if (uiState.isSyncing) {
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
                                text = stringResource(R.string.due_sync_short),
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                } else {
                    Button(
                        onClick = onOpenConnect,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("schedule_top_link_canvas_button")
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

        if (!uiState.account.isConnected && uiState.allItems.isEmpty()) {
            item(key = "schedule_not_linked", contentType = "empty_card") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tabStaggeredEntrance(1)
                        .liquidGlassSurface(
                            shape = RoundedCornerShape(26.dp),
                            style = GlassSurfaceStyle.CARD,
                            cornerRadiusDp = 26.dp,
                            elevation = 2.dp
                        )
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.EventNote,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(38.dp)
                        )
                        Text(
                            text = stringResource(R.string.today_link_canvas_banner_title),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = stringResource(R.string.today_link_canvas_banner_body),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        LiquidGlassButton(
                            onClick = onOpenConnect,
                            modifier = Modifier.testTag("schedule_link_canvas_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Link,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(stringResource(R.string.today_link_canvas_cta))
                        }
                    }
                }
            }
            return@LazyColumn
        }

        // Search input
        item(key = "schedule_search", contentType = "search") {
            OutlinedTextField(
                value = uiState.searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text(stringResource(R.string.schedule_search_placeholder)) },
                leadingIcon = {
                    Icon(imageVector = Icons.Outlined.Search, contentDescription = null)
                },
                trailingIcon = {
                    AnimatedVisibility(
                        visible = uiState.searchQuery.isNotEmpty(),
                        enter = fadeIn(DueTodayMotion.fastFadeTween(140)) + scaleIn(
                            initialScale = 0.8f,
                            animationSpec = DueTodayMotion.expressiveSpring()
                        ),
                        exit = fadeOut(DueTodayMotion.fastFadeTween(120)) + scaleOut(targetScale = 0.8f)
                    ) {
                        IconButton(
                            onClick = { onSearchChange("") },
                            modifier = Modifier.testTag("schedule_clear_search")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Close,
                                contentDescription = stringResource(R.string.cd_clear_search)
                            )
                        }
                    }
                },
                singleLine = true,
                shape = MaterialTheme.shapes.medium,
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(1)
                    .testTag("schedule_search_input")
            )
        }

        // Status filter draggable Liquid Glass slider
        item(key = "schedule_status_filter", contentType = "status_filter") {
            val options = listOf(
                ScheduleStatusFilter.PENDING to stringResource(R.string.schedule_filter_pending),
                ScheduleStatusFilter.ALL to stringResource(R.string.schedule_filter_all),
                ScheduleStatusFilter.DONE to stringResource(R.string.schedule_filter_done)
            )
            val selectedIndex = options.indexOfFirst { it.first == uiState.statusFilter }.coerceAtLeast(0)
            val themeConfig = LocalAppThemeConfig.current

            LiquidGlassSegmentedSlider(
                items = options,
                selectedIndex = selectedIndex,
                onSelectIndex = { idx -> onSelectStatus(options[idx].first) },
                modifier = Modifier.tabStaggeredEntrance(2),
                height = 48.dp,
                itemTestTag = { _, (filter, _) -> "schedule_filter_${filter.name.lowercase()}" }
            ) { (_, label), _, isHighlighted ->
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (isHighlighted) FontWeight.Bold else FontWeight.Medium,
                    color = if (isHighlighted) {
                        themeConfig.readableAccentOnSurface
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        // Missing, Graded · Missing, and Late status filter chips
        item(key = "schedule_attention_chips", contentType = "attention_chips") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(3)
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = uiState.dueAttentionFilter == DueAttentionFilter.ALL,
                    onClick = { onSelectAttention(DueAttentionFilter.ALL) },
                    label = {
                        Text(
                            text = stringResource(R.string.due_filter_all_statuses),
                            maxLines = 1,
                            softWrap = false
                        )
                    },
                    modifier = Modifier.testTag("due_attention_chip_all")
                )

                FilterChip(
                    selected = uiState.dueAttentionFilter == DueAttentionFilter.MISSING,
                    onClick = {
                        onSelectAttention(
                            if (uiState.dueAttentionFilter == DueAttentionFilter.MISSING) {
                                DueAttentionFilter.ALL
                            } else {
                                DueAttentionFilter.MISSING
                            }
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Outlined.ErrorOutline,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                    },
                    label = {
                        Text(
                            text = stringResource(R.string.due_filter_missing_count, uiState.dueMissingCount),
                            maxLines = 1,
                            softWrap = false
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.errorContainer,
                        selectedLabelColor = MaterialTheme.colorScheme.onErrorContainer,
                        selectedLeadingIconColor = MaterialTheme.colorScheme.onErrorContainer,
                        iconColor = if (uiState.dueMissingCount > 0) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        }
                    ),
                    modifier = Modifier.testTag("due_attention_chip_missing")
                )

                FilterChip(
                    selected = uiState.dueAttentionFilter == DueAttentionFilter.GRADED_MISSING,
                    onClick = {
                        onSelectAttention(
                            if (uiState.dueAttentionFilter == DueAttentionFilter.GRADED_MISSING) {
                                DueAttentionFilter.ALL
                            } else {
                                DueAttentionFilter.GRADED_MISSING
                            }
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Outlined.ErrorOutline,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                    },
                    label = {
                        Text(
                            text = stringResource(
                                R.string.due_filter_graded_missing_count,
                                uiState.dueGradedMissingCount
                            ),
                            maxLines = 1,
                            softWrap = false
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.errorContainer,
                        selectedLabelColor = MaterialTheme.colorScheme.onErrorContainer,
                        selectedLeadingIconColor = MaterialTheme.colorScheme.onErrorContainer,
                        iconColor = if (uiState.dueGradedMissingCount > 0) {
                            MaterialTheme.colorScheme.error
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        }
                    ),
                    modifier = Modifier.testTag("due_attention_chip_graded_missing")
                )

                FilterChip(
                    selected = uiState.dueAttentionFilter == DueAttentionFilter.LATE,
                    onClick = {
                        onSelectAttention(
                            if (uiState.dueAttentionFilter == DueAttentionFilter.LATE) {
                                DueAttentionFilter.ALL
                            } else {
                                DueAttentionFilter.LATE
                            }
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Outlined.Schedule,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                    },
                    label = {
                        Text(
                            text = stringResource(R.string.due_filter_late_count, uiState.dueLateCount),
                            maxLines = 1,
                            softWrap = false
                        )
                    },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = MaterialTheme.colorScheme.secondaryContainer,
                        selectedLabelColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        selectedLeadingIconColor = MaterialTheme.colorScheme.onSecondaryContainer,
                        iconColor = if (uiState.dueLateCount > 0) {
                            MaterialTheme.colorScheme.secondary
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        }
                    ),
                    modifier = Modifier.testTag("due_attention_chip_late")
                )
            }
        }

        // Course Filter Chips & Show/Hide Classes button
        if (uiState.courses.isNotEmpty() || uiState.courseVisibilityOptions.isNotEmpty()) {
            val hiddenIds = uiState.hiddenDueCourseIds
            val hiddenOptions = uiState.courseVisibilityOptions.filter { !it.isShownInAll }
            val visibleChips = uiState.courses.filter {
                !hiddenIds.contains(it.id) || uiState.selectedCourseId == it.id
            }

            item(key = "schedule_course_chips", contentType = "course_chips") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .tabStaggeredEntrance(4),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = hiddenOptions.isNotEmpty(),
                        onClick = onOpenCourseVisibility,
                        leadingIcon = {
                            Icon(
                                imageVector = if (hiddenOptions.isNotEmpty()) {
                                    Icons.Outlined.VisibilityOff
                                } else {
                                    Icons.Outlined.Tune
                                },
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        },
                        label = {
                            Text(
                                text = if (hiddenOptions.isNotEmpty()) {
                                    stringResource(R.string.due_manage_classes_hidden_count, hiddenOptions.size)
                                } else {
                                    stringResource(R.string.due_manage_classes)
                                },
                                maxLines = 1,
                                softWrap = false
                            )
                        },
                        modifier = Modifier.testTag("due_manage_classes_chip")
                    )

                    FilterChip(
                        selected = uiState.selectedCourseId == null,
                        onClick = { onSelectCourse(null) },
                        label = { Text(stringResource(R.string.schedule_filter_all_courses)) },
                        modifier = Modifier.testTag("course_chip_all")
                    )

                    visibleChips.forEach { course ->
                        val accent = courseAccentColor(course.colorIndex)
                        FilterChip(
                            selected = uiState.selectedCourseId == course.id,
                            onClick = {
                                onSelectCourse(if (uiState.selectedCourseId == course.id) null else course.id)
                            },
                            leadingIcon = {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(accent)
                                )
                            },
                            label = { Text(course.courseCode.ifBlank { course.name }, maxLines = 1) },
                            modifier = Modifier.testTag("course_chip_${course.id}")
                        )
                    }
                }
            }

            if (uiState.selectedCourseId == null && hiddenOptions.isNotEmpty()) {
                val hiddenNames = hiddenOptions.joinToString(", ") {
                    it.courseCode.ifBlank { it.name }
                }
                item(key = "schedule_hidden_classes_banner", contentType = "hidden_classes_banner") {
                    Surface(
                        onClick = onOpenCourseVisibility,
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("due_hidden_classes_banner")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.VisibilityOff,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = stringResource(R.string.due_hidden_classes_banner, hiddenNames),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = stringResource(R.string.due_hidden_classes_edit),
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
            } else if (uiState.selectedCourseId != null && hiddenIds.contains(uiState.selectedCourseId)) {
                val selectedId = uiState.selectedCourseId
                item(key = "schedule_single_hidden_banner", contentType = "hidden_classes_banner") {
                    Surface(
                        onClick = { onToggleCourseVisibleInAll(selectedId) },
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("due_single_hidden_banner")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.VisibilityOff,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = stringResource(R.string.due_single_hidden_banner),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f)
                            )
                            Text(
                                text = stringResource(R.string.due_single_show_in_all),
                                style = MaterialTheme.typography.labelLarge,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }
            }
        }

        // Grouped Deadline Buckets
        if (uiState.isSyncing && uiState.allItems.isEmpty()) {
            items(count = 4, key = { idx -> "schedule_skeleton_$idx" }, contentType = { "skeleton" }) {
                SkeletonTaskCard()
            }
        } else if (uiState.filteredDueGroups.isEmpty()) {
            item(key = "schedule_empty", contentType = "empty_card") {
                val hasActiveFilters = uiState.searchQuery.isNotBlank() ||
                    uiState.selectedCourseId != null ||
                    uiState.dueAttentionFilter != DueAttentionFilter.ALL ||
                    uiState.statusFilter != ScheduleStatusFilter.ALL
                HelpfulEmptyStateCard(
                    icon = Icons.Outlined.EventNote,
                    title = stringResource(R.string.schedule_empty_title),
                    body = stringResource(R.string.schedule_empty_body),
                    primaryActionLabel = when {
                        hasActiveFilters -> stringResource(R.string.schedule_empty_clear_filters)
                        uiState.account.isConnected -> stringResource(R.string.today_sync_now)
                        else -> stringResource(R.string.today_link_canvas_cta)
                    },
                    primaryActionIcon = when {
                        hasActiveFilters -> Icons.Outlined.Close
                        uiState.account.isConnected -> Icons.Outlined.Refresh
                        else -> Icons.Outlined.Link
                    },
                    onPrimaryAction = {
                        when {
                            hasActiveFilters -> {
                                onSearchChange("")
                                onSelectCourse(null)
                                onSelectAttention(DueAttentionFilter.ALL)
                                onSelectStatus(ScheduleStatusFilter.ALL)
                            }
                            uiState.account.isConnected -> onSyncNow()
                            else -> onOpenConnect()
                        }
                    },
                    primaryActionTestTag = "schedule_empty_action_button",
                    modifier = Modifier.tabStaggeredEntrance(5)
                )
            }
        } else {
            var staggerSlot = 5
            uiState.filteredDueGroups.forEach { group ->
                val headerSlot = staggerSlot++
                item(
                    key = "bucket_header_${group.bucket.name}",
                    contentType = "bucket_header"
                ) {
                    val bucketTitle = when (group.bucket) {
                        DueBucket.OVERDUE -> stringResource(R.string.schedule_bucket_overdue)
                        DueBucket.TODAY -> stringResource(R.string.schedule_bucket_today)
                        DueBucket.TOMORROW -> stringResource(R.string.schedule_bucket_tomorrow)
                        DueBucket.THIS_WEEK -> stringResource(R.string.schedule_bucket_this_week)
                        DueBucket.NEXT_WEEK -> stringResource(R.string.schedule_bucket_next_week)
                        DueBucket.LATER -> stringResource(R.string.schedule_bucket_later)
                        DueBucket.UNDATED -> stringResource(R.string.schedule_bucket_undated)
                    }

                    val headerColor = when (group.bucket) {
                        DueBucket.OVERDUE -> MaterialTheme.colorScheme.error
                        DueBucket.TODAY -> MaterialTheme.colorScheme.secondary
                        else -> MaterialTheme.colorScheme.onBackground
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 8.dp)
                            .tabStaggeredEntrance(headerSlot),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = bucketTitle,
                            style = MaterialTheme.typography.titleMedium,
                            color = headerColor
                        )
                        Text(
                            text = "${group.items.size}",
                            style = MonoBadgeStyle,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                val groupStartSlot = staggerSlot
                staggerSlot += group.items.size
                itemsIndexed(
                    items = group.items,
                    key = { _, it -> "due_${group.bucket.name}_${it.id}" },
                    contentType = { _, _ -> "assignment_card" }
                ) { idx, item ->
                    Box(
                        modifier = Modifier.staggerListFadeIn(
                            index1Based = idx + 1,
                            itemKey = "due_item_${item.id}"
                        )
                    ) {
                        AssignmentCard(
                            item = item,
                            onClick = { onItemClick(item) },
                            onToggleComplete = { onToggleComplete(item) },
                            showFullDate = group.bucket != DueBucket.TODAY,
                            nowMillis = nowMillis
                        )
                    }
                }
            }
        }

        item(key = "schedule_bottom_spacer", contentType = "spacer") {
            Spacer(modifier = Modifier.height(84.dp))
        }
    }
}

