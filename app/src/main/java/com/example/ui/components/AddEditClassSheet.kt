package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.DocumentScanner
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SuggestionChip
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.ClassSessionEntity
import com.example.data.local.CourseEntity
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.CourseAccentPalette
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.util.DueDateFormatter

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun AddEditClassSheet(
    editingSession: ClassSessionEntity?,
    defaultDayIso: Int,
    syncedCourses: List<CourseEntity>,
    onDismiss: () -> Unit,
    onSave: (
        editingSessionId: Long?,
        className: String,
        courseCode: String,
        location: String,
        instructor: String,
        daysOfWeek: Set<Int>,
        startMinuteOfDay: Int,
        endMinuteOfDay: Int,
        colorIndex: Int,
        reminderEnabled: Boolean,
        reminderMinutesBefore: Int
    ) -> Unit,
    onDelete: (ClassSessionEntity) -> Unit,
    onImportFromScreenshot: () -> Unit = {}
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var className by remember(editingSession) { mutableStateOf(editingSession?.className.orEmpty()) }
    var courseCode by remember(editingSession) { mutableStateOf(editingSession?.courseCode.orEmpty()) }
    var location by remember(editingSession) { mutableStateOf(editingSession?.location.orEmpty()) }
    var instructor by remember(editingSession) { mutableStateOf(editingSession?.instructor.orEmpty()) }
    var selectedDays by remember(editingSession, defaultDayIso) {
        mutableStateOf(setOf(editingSession?.dayOfWeek ?: defaultDayIso))
    }
    var startMinute by remember(editingSession) {
        mutableIntStateOf(editingSession?.startMinuteOfDay ?: (9 * 60))
    }
    var endMinute by remember(editingSession) {
        mutableIntStateOf(editingSession?.endMinuteOfDay ?: (10 * 60 + 15))
    }
    var colorIndex by remember(editingSession) {
        mutableIntStateOf(editingSession?.colorIndex ?: 0)
    }
    var reminderEnabled by remember(editingSession) {
        mutableStateOf(editingSession?.reminderEnabled ?: true)
    }
    var reminderLeadMinutes by remember(editingSession) {
        mutableIntStateOf(editingSession?.reminderMinutesBefore ?: 15)
    }

    var pickingStartTime by remember { mutableStateOf(false) }
    var pickingEndTime by remember { mutableStateOf(false) }
    var validationError by remember { mutableStateOf<String?>(null) }
    var errorShakeTick by remember { mutableIntStateOf(0) }

    val leadOptions = listOf(5, 10, 15, 30, 60)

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
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = if (editingSession == null) {
                    stringResource(R.string.class_sheet_add_title)
                } else {
                    stringResource(R.string.class_sheet_edit_title)
                },
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface
            )

            // Shortcut to import entire timetable from Alma / HKAA screenshot
            if (editingSession == null) {
                Surface(
                    shape = MaterialTheme.shapes.medium,
                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.65f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.secondary.copy(alpha = 0.4f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(MaterialTheme.shapes.medium)
                        .clickable(onClick = onImportFromScreenshot)
                        .testTag("add_class_sheet_import_screenshot_button")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.DocumentScanner,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.size(22.dp)
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = stringResource(R.string.import_sheet_shortcut_title),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                            Text(
                                text = stringResource(R.string.import_sheet_shortcut_sub),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.85f)
                            )
                        }
                    }
                }
            }

            // Quick-fill chips from synced Canvas courses
            if (syncedCourses.isNotEmpty() && editingSession == null) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = stringResource(R.string.class_sheet_from_canvas),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        syncedCourses.forEach { course ->
                            SuggestionChip(
                                onClick = {
                                    className = course.name
                                    courseCode = course.courseCode
                                    colorIndex = course.colorIndex
                                },
                                label = {
                                    Text(
                                        text = course.courseCode.ifBlank { course.name },
                                        maxLines = 1
                                    )
                                }
                            )
                        }
                    }
                }
            }

            OutlinedTextField(
                value = className,
                onValueChange = {
                    className = it
                    validationError = null
                },
                label = { Text(stringResource(R.string.class_sheet_name_label)) },
                placeholder = { Text(stringResource(R.string.class_sheet_name_placeholder)) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("class_name_input")
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedTextField(
                    value = location,
                    onValueChange = { location = it },
                    label = { Text(stringResource(R.string.class_sheet_location_label)) },
                    placeholder = { Text(stringResource(R.string.class_sheet_location_placeholder)) },
                    singleLine = true,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("class_location_input")
                )
            }

            OutlinedTextField(
                value = instructor,
                onValueChange = { instructor = it },
                label = { Text(stringResource(R.string.class_sheet_instructor_label)) },
                placeholder = { Text(stringResource(R.string.class_sheet_instructor_placeholder)) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("class_instructor_input")
            )

            // Days of week selector
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.class_sheet_days_label),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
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
                                validationError = null
                            },
                            label = { Text(DueDateFormatter.shortDayLabel(isoDay)) },
                            modifier = Modifier.testTag("day_chip_$isoDay")
                        )
                    }
                }
            }

            // Start & End Time selectors
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                TimeSelectCard(
                    label = stringResource(R.string.class_sheet_start_time),
                    value = DueDateFormatter.formatMinuteOfDay(startMinute),
                    onClick = { pickingStartTime = true },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("class_start_time_button")
                )
                TimeSelectCard(
                    label = stringResource(R.string.class_sheet_end_time),
                    value = DueDateFormatter.formatMinuteOfDay(endMinute),
                    onClick = { pickingEndTime = true },
                    modifier = Modifier
                        .weight(1f)
                        .testTag("class_end_time_button")
                )
            }

            // Color swatch selector
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.class_sheet_color_label),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    CourseAccentPalette.forEachIndexed { idx, swatch ->
                        val selected = idx == colorIndex
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .semantics {
                                    this.selected = selected
                                    role = Role.RadioButton
                                    contentDescription = "Color ${idx + 1}"
                                }
                                .clickable { colorIndex = idx }
                                .testTag("color_swatch_$idx"),
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(CircleShape)
                                    .background(swatch)
                                    .then(
                                        if (selected) {
                                            Modifier.border(
                                                width = 2.5.dp,
                                                color = MaterialTheme.colorScheme.onSurface,
                                                shape = CircleShape
                                            )
                                        } else {
                                            Modifier
                                        }
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                if (selected) {
                                    Icon(
                                        imageVector = Icons.Outlined.Check,
                                        contentDescription = null,
                                        tint = Color.White,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Per-class reminder toggle & lead time
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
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
                            Icon(
                                imageVector = Icons.Outlined.NotificationsActive,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = stringResource(R.string.class_sheet_reminder_toggle),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        LiquidGlassToggle(
                            checked = reminderEnabled,
                            onCheckedChange = { reminderEnabled = it },
                            modifier = Modifier.testTag("class_reminder_switch")
                        )
                    }

                    if (reminderEnabled) {
                        Text(
                            text = stringResource(R.string.class_sheet_lead_time_label),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            leadOptions.forEach { mins ->
                                FilterChip(
                                    selected = reminderLeadMinutes == mins,
                                    onClick = { reminderLeadMinutes = mins },
                                    label = { Text("${mins}m before") },
                                    modifier = Modifier.testTag("lead_chip_$mins")
                                )
                            }
                        }
                    }
                }
            }

            if (validationError != null) {
                Text(
                    text = validationError.orEmpty(),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.errorShake(errorShakeTick)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (editingSession != null) {
                    HoldToConfirmDestructiveButton(
                        label = "Hold to Delete",
                        holdingLabel = "Keep holding…",
                        holdDurationMs = 1000L,
                        icon = Icons.Outlined.Delete,
                        minHeight = 50.dp,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        onConfirm = { onDelete(editingSession) },
                        modifier = Modifier.testTag("class_delete_button")
                    )
                }

                Button(
                    onClick = {
                        when {
                            className.trim().isEmpty() -> {
                                validationError = "Enter a class name (e.g., Biology 101)."
                                errorShakeTick += 1
                            }
                            endMinute <= startMinute -> {
                                validationError = "End time must be after start time."
                                errorShakeTick += 1
                            }
                            else -> {
                                onSave(
                                    editingSession?.id,
                                    className.trim(),
                                    courseCode.trim(),
                                    location.trim(),
                                    instructor.trim(),
                                    selectedDays,
                                    startMinute,
                                    endMinute,
                                    colorIndex,
                                    reminderEnabled,
                                    reminderLeadMinutes
                                )
                            }
                        }
                    },
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .errorShake(errorShakeTick)
                        .testTag("class_save_button")
                ) {
                    Text(stringResource(R.string.class_sheet_save))
                }
            }

            if (editingSession != null) {
                Text(
                    text = "Press and hold Delete (or hold Space/Enter) to remove this class. Release early to cancel.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }

    if (pickingStartTime) {
        ClassTimePickerDialog(
            initialMinuteOfDay = startMinute,
            title = stringResource(R.string.class_sheet_start_time),
            onDismiss = { pickingStartTime = false },
            onConfirm = { newStart ->
                startMinute = newStart
                if (endMinute <= newStart) {
                    endMinute = (newStart + 60).coerceAtMost(23 * 60 + 55)
                }
                pickingStartTime = false
            }
        )
    }

    if (pickingEndTime) {
        ClassTimePickerDialog(
            initialMinuteOfDay = endMinute,
            title = stringResource(R.string.class_sheet_end_time),
            onDismiss = { pickingEndTime = false },
            onConfirm = { newEnd ->
                endMinute = newEnd
                pickingEndTime = false
            }
        )
    }
}

@Composable
private fun TimeSelectCard(
    label: String,
    value: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = Icons.Outlined.AccessTime,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(18.dp)
            )
            Column {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = value,
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClassTimePickerDialog(
    initialMinuteOfDay: Int,
    title: String,
    onDismiss: () -> Unit,
    onConfirm: (Int) -> Unit
) {
    val state = rememberTimePickerState(
        initialHour = (initialMinuteOfDay / 60).coerceIn(0, 23),
        initialMinute = (initialMinuteOfDay % 60).coerceIn(0, 59),
        is24Hour = false
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { TimePicker(state = state) },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(state.hour * 60 + state.minute) },
                modifier = Modifier.testTag("time_picker_confirm")
            ) {
                Text("OK")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.courses_cancel))
            }
        }
    )
}
