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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.EventNote
import androidx.compose.material.icons.outlined.Link
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.ui.MainUiState
import com.example.ui.ScheduleStatusFilter
import com.example.ui.components.AssignmentCard
import com.example.ui.theme.DueTodayMotion
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.util.DueBucket

@Composable
fun ScheduleScreen(
    uiState: MainUiState,
    onSearchChange: (String) -> Unit,
    onSelectCourse: (String?) -> Unit,
    onSelectStatus: (ScheduleStatusFilter) -> Unit,
    onItemClick: (AcademicItemEntity) -> Unit,
    onToggleComplete: (AcademicItemEntity) -> Unit,
    onOpenConnect: () -> Unit,
    onSyncNow: () -> Unit,
    modifier: Modifier = Modifier,
    listState: LazyListState = rememberLazyListState()
) {
    LazyColumn(
        state = listState,
        modifier = modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // iOS-aligned Header: Eyebrow + When Stuff Is Due + compact Sync / Link Canvas pill
        item(key = "schedule_header", contentType = "header") {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        text = stringResource(R.string.due_eyebrow),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.secondary
                    )
                    Text(
                        text = stringResource(R.string.schedule_title),
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Spacer(modifier = Modifier.width(10.dp))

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
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .animateItem()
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
                        Button(
                            onClick = onOpenConnect,
                            modifier = Modifier.testTag("schedule_link_canvas_button")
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
                    .testTag("schedule_search_input")
            )
        }

        // Status filter segmented control
        item(key = "schedule_status_filter", contentType = "status_filter") {
            SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                val options = listOf(
                    ScheduleStatusFilter.PENDING to stringResource(R.string.schedule_filter_pending),
                    ScheduleStatusFilter.ALL to stringResource(R.string.schedule_filter_all),
                    ScheduleStatusFilter.DONE to stringResource(R.string.schedule_filter_done)
                )
                options.forEachIndexed { index, (filter, label) ->
                    SegmentedButton(
                        selected = uiState.statusFilter == filter,
                        onClick = { onSelectStatus(filter) },
                        shape = SegmentedButtonDefaults.itemShape(index = index, count = options.size),
                        modifier = Modifier.testTag("schedule_filter_${filter.name.lowercase()}")
                    ) {
                        Text(label, maxLines = 1, softWrap = false)
                    }
                }
            }
        }

        // Course Filter Chips
        if (uiState.courses.isNotEmpty()) {
            item(key = "schedule_course_chips", contentType = "course_chips") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    FilterChip(
                        selected = uiState.selectedCourseId == null,
                        onClick = { onSelectCourse(null) },
                        label = { Text(stringResource(R.string.schedule_filter_all_courses)) },
                        modifier = Modifier.testTag("course_chip_all")
                    )

                    uiState.courses.forEach { course ->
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
        }

        // Grouped Deadline Buckets
        if (uiState.filteredDueGroups.isEmpty()) {
            item(key = "schedule_empty", contentType = "empty_card") {
                Surface(
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .animateItem()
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
            }
        } else {
            uiState.filteredDueGroups.forEach { group ->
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
                            .animateItem()
                            .padding(top = 8.dp),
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

                items(
                    items = group.items,
                    key = { "due_${group.bucket.name}_${it.id}" },
                    contentType = { "assignment_card" }
                ) { item ->
                    AssignmentCard(
                        item = item,
                        onClick = { onItemClick(item) },
                        onToggleComplete = { onToggleComplete(item) },
                        showFullDate = group.bucket != DueBucket.TODAY,
                        modifier = Modifier.animateItem()
                    )
                }
            }
        }

        item(key = "schedule_bottom_spacer", contentType = "spacer") {
            Spacer(modifier = Modifier.height(84.dp))
        }
    }
}

