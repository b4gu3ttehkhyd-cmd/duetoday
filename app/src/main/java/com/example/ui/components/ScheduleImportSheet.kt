package com.example.ui.components

import android.graphics.Bitmap
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PhotoLibrary
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ai.ExtractedClassDraft
import com.example.ui.ScreenshotImportUiState
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.courseAccentColor
import com.example.ui.theme.directionalSlideTransition
import com.example.ui.theme.rememberReducedMotionEnabled
import com.example.ui.util.DueDateFormatter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ScheduleImportSheet(
    state: ScreenshotImportUiState,
    hasExistingClasses: Boolean,
    onDismiss: () -> Unit,
    onPickOtherScreenshots: () -> Unit,
    onRetry: () -> Unit,
    onToggleDraftSelected: (String) -> Unit,
    onUpdateDraft: (ExtractedClassDraft) -> Unit,
    onSetReplaceExisting: (Boolean) -> Unit,
    onSetReminderSettings: (enabled: Boolean, minutesBefore: Int) -> Unit,
    onConfirmImport: () -> Unit
) {
    if (state is ScreenshotImportUiState.Idle) return

    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val reducedMotion = rememberReducedMotionEnabled()
    var editingDraft by remember { mutableStateOf<ExtractedClassDraft?>(null) }

    fun importStepRank(step: ScreenshotImportUiState): Int = when (step) {
        is ScreenshotImportUiState.Idle -> 0
        is ScreenshotImportUiState.Scanning -> 1
        is ScreenshotImportUiState.Error -> 1
        is ScreenshotImportUiState.Review -> 2
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = MaterialTheme.colorScheme.surface,
        modifier = Modifier.statusBarsPadding()
    ) {
        val currentStepRank = importStepRank(state)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(
                1 to stringResource(R.string.import_step_scan),
                2 to stringResource(R.string.import_step_review)
            ).forEach { (stepNum, label) ->
                val active = currentStepRank == stepNum
                val completed = currentStepRank > stepNum
                Surface(
                    shape = RoundedCornerShape(999.dp),
                    color = when {
                        active -> MaterialTheme.colorScheme.primaryContainer
                        completed -> MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f)
                        else -> MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f)
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelMedium,
                        color = when {
                            active -> MaterialTheme.colorScheme.onPrimaryContainer
                            completed -> MaterialTheme.colorScheme.onSecondaryContainer
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }
        }

        AnimatedContent(
            targetState = state,
            contentKey = { it::class },
            transitionSpec = directionalSlideTransition(reducedMotion = reducedMotion) { oldState, newState ->
                importStepRank(newState) >= importStepRank(oldState)
            },
            label = "schedule_import_step_slide"
        ) { currentState ->
            when (currentState) {
                is ScreenshotImportUiState.Idle -> Unit

                is ScreenshotImportUiState.Scanning -> {
                    ScanningContent(
                        imageCount = currentState.imageCount,
                        previewBitmaps = currentState.previewBitmaps,
                        onCancel = onDismiss
                    )
                }

                is ScreenshotImportUiState.Error -> {
                    ErrorContent(
                        message = currentState.message,
                        canRetry = currentState.canRetry,
                        previewBitmaps = currentState.previewBitmaps,
                        onRetry = onRetry,
                        onPickOther = onPickOtherScreenshots,
                        onDismiss = onDismiss
                    )
                }

                is ScreenshotImportUiState.Review -> {
                    ReviewContent(
                        state = currentState,
                        hasExistingClasses = hasExistingClasses,
                        onToggleDraft = onToggleDraftSelected,
                        onEditDraft = { editingDraft = it },
                        onSetReplaceExisting = onSetReplaceExisting,
                        onSetReminderSettings = onSetReminderSettings,
                        onPickOther = onPickOtherScreenshots,
                        onCancel = onDismiss,
                        onConfirmImport = onConfirmImport
                    )
                }
            }
        }
    }

    editingDraft?.let { draft ->
        EditExtractedDraftDialog(
            draft = draft,
            onDismiss = { editingDraft = null },
            onSave = { updated ->
                onUpdateDraft(updated)
                editingDraft = null
            }
        )
    }
}

@Composable
private fun ScanningContent(
    imageCount: Int,
    previewBitmaps: List<Bitmap>,
    onCancel: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 24.dp)
            .padding(bottom = 28.dp)
            .navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (previewBitmaps.isNotEmpty()) {
            ScreenshotPreviewStrip(bitmaps = previewBitmaps)
        }

        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            modifier = Modifier.size(64.dp)
        ) {
            Box(contentAlignment = Alignment.Center) {
                CircularProgressIndicator(
                    modifier = Modifier.size(34.dp),
                    strokeWidth = 3.dp,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        Text(
            text = stringResource(R.string.import_scanning_title),
            style = MaterialTheme.typography.headlineSmall,
            color = MaterialTheme.colorScheme.onSurface
        )

        Text(
            text = stringResource(R.string.import_scanning_body, imageCount),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        TextButton(
            onClick = onCancel,
            modifier = Modifier.testTag("import_cancel_scanning_button")
        ) {
            Text(stringResource(R.string.courses_cancel))
        }
    }
}

@Composable
private fun ErrorContent(
    message: String,
    canRetry: Boolean,
    previewBitmaps: List<Bitmap>,
    onRetry: () -> Unit,
    onPickOther: () -> Unit,
    onDismiss: () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 24.dp)
            .padding(bottom = 28.dp)
            .navigationBarsPadding(),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.errorContainer,
                modifier = Modifier.size(44.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Outlined.ErrorOutline,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
            Text(
                text = stringResource(R.string.import_error_title),
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
        }

        if (previewBitmaps.isNotEmpty()) {
            ScreenshotPreviewStrip(bitmaps = previewBitmaps)
        }

        Surface(
            shape = MaterialTheme.shapes.medium,
            color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onErrorContainer,
                modifier = Modifier.padding(14.dp)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedButton(
                onClick = onPickOther,
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .testTag("import_error_pick_other_button")
            ) {
                Icon(
                    imageVector = Icons.Outlined.PhotoLibrary,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = stringResource(R.string.import_pick_other),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (canRetry) {
                Button(
                    onClick = onRetry,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .testTag("import_error_retry_button")
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Refresh,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(stringResource(R.string.import_retry))
                }
            }
        }

        TextButton(
            onClick = onDismiss,
            modifier = Modifier.align(Alignment.CenterHorizontally)
        ) {
            Text(stringResource(R.string.courses_cancel))
        }
    }
}

@Composable
private fun ReviewContent(
    state: ScreenshotImportUiState.Review,
    hasExistingClasses: Boolean,
    onToggleDraft: (String) -> Unit,
    onEditDraft: (ExtractedClassDraft) -> Unit,
    onSetReplaceExisting: (Boolean) -> Unit,
    onSetReminderSettings: (enabled: Boolean, minutesBefore: Int) -> Unit,
    onPickOther: () -> Unit,
    onCancel: () -> Unit,
    onConfirmImport: () -> Unit
) {
    val selectedDrafts = remember(state.drafts) { state.drafts.filter { it.selected } }
    val totalWeeklySessions = remember(selectedDrafts) {
        selectedDrafts.sumOf { it.daysOfWeek.size }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .navigationBarsPadding()
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 520.dp),
            contentPadding = PaddingValues(horizontal = 24.dp, vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "review_header") {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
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
                                imageVector = Icons.Outlined.DocumentScanner,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = stringResource(R.string.import_review_title),
                                style = MaterialTheme.typography.headlineSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        if (state.sourceHint.isNotBlank()) {
                            Text(
                                text = state.sourceHint,
                                style = MonoBadgeStyle,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    Text(
                        text = stringResource(
                            R.string.import_review_summary,
                            selectedDrafts.size,
                            state.drafts.size,
                            totalWeeklySessions
                        ),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            if (state.previewBitmaps.isNotEmpty()) {
                item(key = "preview_strip") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        ScreenshotPreviewStrip(
                            bitmaps = state.previewBitmaps,
                            modifier = Modifier.weight(1f)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        TextButton(
                            onClick = onPickOther,
                            modifier = Modifier.testTag("import_review_rescan_button")
                        ) {
                            Text(stringResource(R.string.import_pick_other))
                        }
                    }
                }
            }

            if (state.notes.isNotBlank()) {
                item(key = "notes_banner") {
                    Surface(
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Info,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = state.notes,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            if (hasExistingClasses) {
                item(key = "replace_mode") {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = stringResource(R.string.import_mode_label),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = !state.replaceExisting,
                                onClick = { onSetReplaceExisting(false) },
                                label = { Text(stringResource(R.string.import_mode_add)) },
                                modifier = Modifier.testTag("import_mode_add_chip")
                            )
                            FilterChip(
                                selected = state.replaceExisting,
                                onClick = { onSetReplaceExisting(true) },
                                label = { Text(stringResource(R.string.import_mode_replace)) },
                                modifier = Modifier.testTag("import_mode_replace_chip")
                            )
                        }
                    }
                }
            }

            item(key = "reminder_options") {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = stringResource(R.string.import_reminders_label),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        listOf(5, 10, 15, 30).forEach { mins ->
                            FilterChip(
                                selected = state.reminderEnabled && state.reminderMinutesBefore == mins,
                                onClick = { onSetReminderSettings(true, mins) },
                                label = { Text("${mins}m before") },
                                modifier = Modifier.testTag("import_reminder_${mins}_chip")
                            )
                        }
                        FilterChip(
                            selected = !state.reminderEnabled,
                            onClick = { onSetReminderSettings(false, state.reminderMinutesBefore) },
                            label = { Text(stringResource(R.string.import_reminders_off)) },
                            modifier = Modifier.testTag("import_reminder_off_chip")
                        )
                    }
                }
            }

            items(state.drafts, key = { "draft_${it.id}" }) { draft ->
                ExtractedDraftCard(
                    draft = draft,
                    onToggle = { onToggleDraft(draft.id) },
                    onEdit = { onEditDraft(draft) }
                )
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f))

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            OutlinedButton(
                onClick = onCancel,
                modifier = Modifier
                    .height(50.dp)
                    .testTag("import_review_cancel_button")
            ) {
                Text(stringResource(R.string.courses_cancel))
            }

            Button(
                onClick = onConfirmImport,
                enabled = selectedDrafts.isNotEmpty(),
                modifier = Modifier
                    .weight(1f)
                    .height(50.dp)
                    .testTag("import_confirm_button")
            ) {
                Icon(
                    imageVector = Icons.Outlined.CheckCircle,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = if (selectedDrafts.isNotEmpty()) {
                        stringResource(R.string.import_confirm_cta, selectedDrafts.size)
                    } else {
                        stringResource(R.string.import_confirm_empty)
                    }
                )
            }
        }

        DisabledReasonHelper(
            visible = selectedDrafts.isEmpty(),
            reason = "Select at least one class above to import.",
            modifier = Modifier
                .padding(horizontal = 24.dp)
                .padding(bottom = 12.dp)
        )
    }
}

@Composable
private fun ScreenshotPreviewStrip(
    bitmaps: List<Bitmap>,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        bitmaps.forEachIndexed { index, bitmap ->
            val imageBitmap = remember(bitmap) { bitmap.asImageBitmap() }
            Surface(
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f)),
                modifier = Modifier.size(width = 76.dp, height = 56.dp)
            ) {
                Image(
                    bitmap = imageBitmap,
                    contentDescription = "${stringResource(R.string.cd_screenshot_preview)} ${index + 1}",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
    }
}

@Composable
private fun ExtractedDraftCard(
    draft: ExtractedClassDraft,
    onToggle: () -> Unit,
    onEdit: () -> Unit
) {
    val accent = courseAccentColor(draft.colorIndex)

    Surface(
        shape = MaterialTheme.shapes.medium,
        color = if (draft.selected) {
            MaterialTheme.colorScheme.surface
        } else {
            MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)
        },
        border = BorderStroke(
            width = 1.dp,
            color = if (draft.selected) {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)
            }
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.medium)
            .clickable(onClick = onToggle)
            .testTag("extracted_draft_card_${draft.id}")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(IntrinsicSize.Min),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .width(4.dp)
                    .fillMaxHeight()
                    .background(if (draft.selected) accent else accent.copy(alpha = 0.3f))
            )

            Checkbox(
                checked = draft.selected,
                onCheckedChange = { onToggle() },
                modifier = Modifier.padding(start = 4.dp)
            )

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(vertical = 10.dp, horizontal = 4.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = draft.className,
                        style = MaterialTheme.typography.titleSmall,
                        color = if (draft.selected) {
                            MaterialTheme.colorScheme.onSurface
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (draft.courseCode.isNotBlank()) {
                        Text(
                            text = draft.courseCode,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1
                        )
                    }
                }

                Text(
                    text = DueDateFormatter.formatTimeRange(draft.startMinuteOfDay, draft.endMinuteOfDay),
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.primary
                )

                Text(
                    text = draft.daysOfWeek.sorted().joinToString(", ") {
                        DueDateFormatter.shortDayLabel(it)
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                if (draft.location.isNotBlank() || draft.instructor.isNotBlank()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        if (draft.location.isNotBlank()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Outlined.LocationOn,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(13.dp)
                                )
                                Spacer(modifier = Modifier.width(2.dp))
                                Text(
                                    text = draft.location,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        if (draft.instructor.isNotBlank()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(
                                    imageVector = Icons.Outlined.Person,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(13.dp)
                                )
                                Spacer(modifier = Modifier.width(2.dp))
                                Text(
                                    text = draft.instructor,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }

            IconButton(
                onClick = onEdit,
                modifier = Modifier.testTag("edit_draft_button_${draft.id}")
            ) {
                Icon(
                    imageVector = Icons.Outlined.Edit,
                    contentDescription = stringResource(R.string.cd_edit_extracted_class),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun EditExtractedDraftDialog(
    draft: ExtractedClassDraft,
    onDismiss: () -> Unit,
    onSave: (ExtractedClassDraft) -> Unit
) {
    var name by remember(draft) { mutableStateOf(draft.className) }
    var location by remember(draft) { mutableStateOf(draft.location) }
    var instructor by remember(draft) { mutableStateOf(draft.instructor) }
    var selectedDays by remember(draft) { mutableStateOf(draft.daysOfWeek) }
    var startMinute by remember(draft) { mutableIntStateOf(draft.startMinuteOfDay) }
    var endMinute by remember(draft) { mutableIntStateOf(draft.endMinuteOfDay) }
    var pickingStart by remember { mutableStateOf(false) }
    var pickingEnd by remember { mutableStateOf(false) }
    var draftError by remember { mutableStateOf<String?>(null) }
    var draftShakeTick by remember { mutableIntStateOf(0) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.import_edit_draft_title)) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedTextField(
                    value = name,
                    onValueChange = {
                        name = it
                        draftError = null
                    },
                    label = { Text(stringResource(R.string.class_sheet_name_label)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = location,
                    onValueChange = { location = it },
                    label = { Text(stringResource(R.string.class_sheet_location_label)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = instructor,
                    onValueChange = { instructor = it },
                    label = { Text(stringResource(R.string.class_sheet_instructor_label)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Text(
                    text = stringResource(R.string.class_sheet_days_label),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    for (isoDay in 1..7) {
                        val isSelected = selectedDays.contains(isoDay)
                        FilterChip(
                            selected = isSelected,
                            onClick = {
                                selectedDays = if (isSelected && selectedDays.size > 1) {
                                    selectedDays - isoDay
                                } else {
                                    selectedDays + isoDay
                                }
                            },
                            label = { Text(DueDateFormatter.shortDayLabel(isoDay)) }
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { pickingStart = true },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(DueDateFormatter.formatMinuteOfDay(startMinute), style = MonoBadgeStyle)
                    }
                    OutlinedButton(
                        onClick = { pickingEnd = true },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(DueDateFormatter.formatMinuteOfDay(endMinute), style = MonoBadgeStyle)
                    }
                }
                if (!draftError.isNullOrBlank()) {
                    Text(
                        text = draftError.orEmpty(),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.errorShake(draftShakeTick)
                    )
                }
            }
        },
        confirmButton = {
            Button(
                modifier = Modifier.errorShake(draftShakeTick),
                onClick = {
                    val trimmed = name.trim()
                    when {
                        trimmed.isEmpty() -> {
                            draftError = "Enter a class name."
                            draftShakeTick += 1
                        }
                        endMinute <= startMinute -> {
                            draftError = "End time must be after start time."
                            draftShakeTick += 1
                        }
                        selectedDays.isEmpty() -> {
                            draftError = "Select at least one day."
                            draftShakeTick += 1
                        }
                        else -> {
                            onSave(
                                draft.copy(
                                    className = trimmed,
                                    location = location.trim(),
                                    instructor = instructor.trim(),
                                    daysOfWeek = selectedDays.sorted().toSet(),
                                    startMinuteOfDay = startMinute,
                                    endMinuteOfDay = endMinute
                                )
                            )
                        }
                    }
                }
            ) {
                Text(stringResource(R.string.import_edit_save))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.courses_cancel))
            }
        }
    )

    if (pickingStart) {
        ClassTimePickerDialog(
            initialMinuteOfDay = startMinute,
            title = stringResource(R.string.class_sheet_start_time),
            onDismiss = { pickingStart = false },
            onConfirm = { newStart ->
                startMinute = newStart
                if (endMinute <= newStart) {
                    endMinute = (newStart + 50).coerceAtMost(23 * 60 + 55)
                }
                pickingStart = false
            }
        )
    }

    if (pickingEnd) {
        ClassTimePickerDialog(
            initialMinuteOfDay = endMinute,
            title = stringResource(R.string.class_sheet_end_time),
            onDismiss = { pickingEnd = false },
            onConfirm = { newEnd ->
                if (newEnd > startMinute) {
                    endMinute = newEnd
                }
                pickingEnd = false
            }
        )
    }
}
