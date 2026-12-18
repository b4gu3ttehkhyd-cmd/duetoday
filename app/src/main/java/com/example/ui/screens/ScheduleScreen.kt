package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.ui.unit.IntOffset
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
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
import androidx.compose.material.icons.outlined.SwapVert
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
import com.example.ui.DueSortOrder
import com.example.ui.MainUiState
import com.example.ui.ScheduleStatusFilter
import com.example.ui.components.AssignmentCard
import com.example.ui.components.AsyncButtonContent
import com.example.ui.components.LiquidGlassSegmentedSlider
import com.example.ui.components.rememberAsyncButtonPhase
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.DueTodaySkeletonList
import com.example.ui.theme.ExpandableSearchField
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LocalAppThemeConfig
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.SkeletonHandoffHost
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.dueTodayRubberBandOverscroll
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.theme.rememberReducedMotionEnabled
import com.example.ui.theme.resolveSkeletonHandoffMode
import com.example.ui.theme.tabStaggeredEntrance
import com.example.ui.util.DueBucket

@Composable
fun ScheduleScreen(
    uiState: MainUiState,
    onSearchChange: (String) -> Unit,
    onSelectCourse: (String?) -> Unit,
    onSelectStatus: (ScheduleStatusFilter) -> Unit,
    onSelectAttention: (DueAttentionFilter) -> Unit,
    onSelectSortOrder: (DueSortOrder) -> Unit = {},
    onOpenCourseVisibility: () -> Unit = {},
    onToggleCourseVisibleInAll: (String) -> Unit = {},
    onItemClick: (AcademicItemEntity) -> Unit,
    onToggleComplete: (AcademicItemEntity) -> Unit,
    onOpenConnect: () -> Unit,
    onSyncNow: () -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    val reducedMotion = rememberReducedMotionEnabled()
    val nowMillis = remember(uiState.account.lastSyncEpochMillis, uiState.allItems.size) {
        System.currentTimeMillis()
    }
    LazyColumn(
        state = listState,
        modifier = modifier
            .fillMaxSize()
            .dueTodayRubberBandOverscroll(Orientation.Vertical),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // iOS-aligned Header: Eyebrow + When Stuff Is Due + compact Sync / Link Canvas pill
        item(key = "schedule_header", contentType = "header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .tabStaggeredEntrance(0),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(R.string.schedule_title),
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )

                Spacer(modifier = Modifier.width(10.dp))

                if (uiState.account.isConnected) {
                    val syncPhase = rememberAsyncButtonPhase(
                        isBusy = uiState.isSyncing,
                        hasError = !uiState.syncError.isNullOrBlank() || !uiState.connectError.isNullOrBlank()
                    )
                    FilledTonalButton(
                        onClick = { if (syncPhase.isInteractive) onSyncNow() },
                        enabled = syncPhase.isInteractive,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        modifier = Modifier.testTag("schedule_sync_button")
                    ) {
                        AsyncButtonContent(
                            phase = syncPhase,
                            idleLabel = stringResource(R.string.due_sync_short),
                            busyLabel = stringResource(R.string.today_syncing),
                            successLabel = "Synced",
                            idleIcon = Icons.Outlined.Refresh,
                            idleIconDescription = stringResource(R.string.cd_sync_button),
                            iconSize = 16.dp
                        )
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

        // Expandable search input preserving focus across expand/clear/collapse
        item(key = "schedule_search", contentType = "search") {
            ExpandableSearchField(
                query = uiState.searchQuery,
                onQueryChange = onSearchChange,
                placeholderText = stringResource(R.string.schedule_search_placeholder),
                clearContentDescription = stringResource(R.string.cd_clear_search),
                inputTestTag = "schedule_search_input",
                clearTestTag = "schedule_clear_search",
                modifier = Modifier.tabStaggeredEntrance(1)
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
                    .dueTodayRubberBandOverscroll(Orientation.Horizontal)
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
                        .dueTodayRubberBandOverscroll(Orientation.Horizontal)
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
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlassSurface(
                                shape = MaterialTheme.shapes.medium,
                                style = GlassSurfaceStyle.SUBTLE_CARD,
                                cornerRadiusDp = 16.dp,
                                elevation = 0.dp
                            )
                            .clickable(onClick = onOpenCourseVisibility)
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
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .liquidGlassSurface(
                                shape = MaterialTheme.shapes.medium,
                                style = GlassSurfaceStyle.SUBTLE_CARD,
                                cornerRadiusDp = 16.dp,
                                elevation = 0.dp
                            )
                            .clickable(onClick = { onToggleCourseVisibleInAll(selectedId) })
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

        // Sort order controls (smooth animated glide via LazyColumn animateItem)
        if (uiState.filteredDueGroups.isNotEmpty()) {
            item(key = "schedule_sort_chips", contentType = "sort_chips") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .dueTodayRubberBandOverscroll(Orientation.Horizontal)
                        .horizontalScroll(rememberScrollState()),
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
                        selected = uiState.dueSortOrder == DueSortOrder.DUE_DATE,
                        onClick = { onSelectSortOrder(DueSortOrder.DUE_DATE) },
                        label = { Text(stringResource(R.string.sort_due_date), maxLines = 1, softWrap = false) },
                        modifier = Modifier.testTag("due_sort_due_date")
                    )
                    FilterChip(
                        selected = uiState.dueSortOrder == DueSortOrder.NAME,
                        onClick = { onSelectSortOrder(DueSortOrder.NAME) },
                        label = { Text(stringResource(R.string.sort_name), maxLines = 1, softWrap = false) },
                        modifier = Modifier.testTag("due_sort_name")
                    )
                    FilterChip(
                        selected = uiState.dueSortOrder == DueSortOrder.STATUS,
                        onClick = { onSelectSortOrder(DueSortOrder.STATUS) },
                        label = { Text(stringResource(R.string.sort_status), maxLines = 1, softWrap = false) },
                        modifier = Modifier.testTag("due_sort_status")
                    )
                }
            }
        }

        // Grouped Deadline Buckets (in-place skeleton handoff while syncing with no loaded items yet)
        if (uiState.filteredDueGroups.isEmpty()) {
            item(key = "schedule_empty", contentType = "empty_card") {
                val skeletonMode = resolveSkeletonHandoffMode(
                    isLoading = uiState.isSyncing && uiState.allItems.isEmpty() && uiState.searchQuery.isBlank(),
                    hasData = false,
                    hasError = !uiState.syncError.isNullOrBlank() || !uiState.connectError.isNullOrBlank()
                )
                SkeletonHandoffHost(
                    mode = skeletonMode,
                    modifier = Modifier.tabStaggeredEntrance(5),
                    skeletonContent = {
                        DueTodaySkeletonList(
                            count = 4,
                            compact = false,
                            contentDescriptionLabel = stringResource(R.string.today_syncing)
                        )
                    },
                    emptyContent = {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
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
                                    .padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.EventNote,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(36.dp)
                                )
                                Text(
                                    text = stringResource(R.string.schedule_empty_title),
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.schedule_empty_body),
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    },
                    content = {}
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
                        modifier = Modifier
                            .animateItem(
                                placementSpec = if (reducedMotion) null else spring(
                                    dampingRatio = 0.86f,
                                    stiffness = 360f,
                                    visibilityThreshold = IntOffset(1, 1)
                                )
                            )
                            .tabStaggeredEntrance(groupStartSlot + idx)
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

