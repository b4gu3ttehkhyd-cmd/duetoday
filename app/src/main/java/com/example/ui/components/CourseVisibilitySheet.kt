package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Tune
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.CourseVisibilityOption
import com.example.ui.CourseVisibilityTab
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassButton
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.liquidGlassSurface

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CourseVisibilitySheet(
    options: List<CourseVisibilityOption>,
    selectedTab: CourseVisibilityTab,
    onSelectTab: (CourseVisibilityTab) -> Unit,
    onToggleCourse: (String) -> Unit,
    onShowAll: () -> Unit,
    onToggleCourseGrade: (String) -> Unit,
    onIncludeAllGrades: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val isGradesTab = selectedTab == CourseVisibilityTab.GRADES
    val shownCount = options.count { it.isShownInAll }
    val countedGradesCount = options.count { it.isCountedInGrades }
    val hasHiddenDue = shownCount < options.size
    val hasExcludedGrades = countedGradesCount < options.size

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        modifier = Modifier.statusBarsPadding()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .navigationBarsPadding()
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
                    Icon(
                        imageVector = Icons.Outlined.Tune,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = stringResource(
                            if (isGradesTab) R.string.course_grades_title else R.string.course_visibility_title
                        ),
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }

                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier.testTag("course_visibility_close_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Close,
                        contentDescription = stringResource(R.string.detail_close_cd)
                    )
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = !isGradesTab,
                    onClick = { onSelectTab(CourseVisibilityTab.DUE_DATES) },
                    label = { Text(stringResource(R.string.course_visibility_tab_due)) },
                    modifier = Modifier.testTag("course_visibility_tab_due")
                )
                FilterChip(
                    selected = isGradesTab,
                    onClick = { onSelectTab(CourseVisibilityTab.GRADES) },
                    label = { Text(stringResource(R.string.course_visibility_tab_grades)) },
                    modifier = Modifier.testTag("course_visibility_tab_grades")
                )
            }

            Text(
                text = stringResource(
                    if (isGradesTab) R.string.course_grades_subtitle else R.string.course_visibility_subtitle
                ),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 6.dp)
            )

            Spacer(modifier = Modifier.height(10.dp))

            if (options.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (isGradesTab) {
                            stringResource(R.string.course_grades_summary, countedGradesCount, options.size)
                        } else {
                            stringResource(R.string.course_visibility_summary, shownCount, options.size)
                        },
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    TextButton(
                        onClick = if (isGradesTab) onIncludeAllGrades else onShowAll,
                        enabled = if (isGradesTab) hasExcludedGrades else hasHiddenDue,
                        modifier = Modifier.testTag("course_visibility_show_all_button")
                    ) {
                        Text(
                            stringResource(
                                if (isGradesTab) R.string.course_grades_include_all else R.string.course_visibility_show_all
                            )
                        )
                    }
                }
                DisabledReasonHelper(
                    visible = if (isGradesTab) !hasExcludedGrades else !hasHiddenDue,
                    reason = if (isGradesTab) {
                        "All courses are already counted in Grades."
                    } else {
                        "All courses are already shown."
                    }
                )
            }

            Spacer(modifier = Modifier.height(6.dp))

            if (options.isEmpty()) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = stringResource(R.string.course_visibility_empty),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(18.dp)
                    )
                }
            } else {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.42f),
                    border = BorderStroke(
                        1.dp,
                        MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.65f)
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = 380.dp)
                    ) {
                        itemsIndexed(
                            items = options,
                            key = { _, it -> "vis_${it.courseId}" }
                        ) { index, option ->
                            val isActive = if (isGradesTab) option.isCountedInGrades else option.isShownInAll
                            val accent = courseAccentColor(option.colorIndex)
                            Column(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .minimumInteractiveComponentSize()
                                        .clickable {
                                            if (isGradesTab) {
                                                onToggleCourseGrade(option.courseId)
                                            } else {
                                                onToggleCourse(option.courseId)
                                            }
                                        }
                                        .padding(horizontal = 14.dp, vertical = 10.dp)
                                        .testTag("course_visibility_row_${option.courseId}"),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .clip(CircleShape)
                                            .background(
                                                if (isActive) accent else accent.copy(alpha = 0.4f)
                                            )
                                    )

                                    Column(
                                        modifier = Modifier.weight(1f),
                                        verticalArrangement = Arrangement.spacedBy(2.dp)
                                    ) {
                                        Text(
                                            text = option.name,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = if (isActive) {
                                                MaterialTheme.colorScheme.onSurface
                                            } else {
                                                MaterialTheme.colorScheme.onSurfaceVariant
                                            },
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        if (isGradesTab) {
                                            val gradeSub = when {
                                                !option.isCountedInGrades -> stringResource(R.string.course_grades_excluded_sub)
                                                !option.gradeLabel.isNullOrBlank() -> option.gradeLabel
                                                else -> stringResource(R.string.course_grades_none_sub)
                                            }
                                            Text(
                                                text = gradeSub,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        } else {
                                            val subParts = buildList {
                                                if (option.courseCode.isNotBlank() && option.courseCode != option.name) {
                                                    add(option.courseCode)
                                                }
                                                if (option.itemCount > 0) {
                                                    add(
                                                        stringResource(
                                                            R.string.course_visibility_assignments_count,
                                                            option.itemCount
                                                        )
                                                    )
                                                }
                                            }
                                            if (subParts.isNotEmpty()) {
                                                Text(
                                                    text = subParts.joinToString(", "),
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }

                                    if (isGradesTab) {
                                        LiquidGlassToggle(
                                            checked = option.isCountedInGrades,
                                            onCheckedChange = { onToggleCourseGrade(option.courseId) },
                                            accentColor = accent,
                                            modifier = Modifier.testTag("course_grade_switch_${option.courseId}")
                                        )
                                    } else {
                                        Checkbox(
                                            checked = option.isShownInAll,
                                            onCheckedChange = { onToggleCourse(option.courseId) },
                                            modifier = Modifier.testTag("course_visibility_checkbox_${option.courseId}")
                                        )
                                    }
                                }
                                if (index < options.lastIndex) {
                                    HorizontalDivider(
                                        color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.55f),
                                        modifier = Modifier.padding(horizontal = 14.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            LiquidGlassButton(
                onClick = onDismiss,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 16.dp)
                    .testTag("course_visibility_done_button")
            ) {
                Text(stringResource(R.string.course_visibility_done))
            }
        }
    }
}
