package com.example.ui.components

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.PersonalNoteEntity
import com.example.reminders.ClassReminderScheduler
import com.example.reminders.NoteReminderSchedule
import com.example.ui.theme.CourseAccentPalette
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.DueDateFormatter
import java.util.Calendar
import java.util.TimeZone

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddEditNoteSheet(
    editingNote: PersonalNoteEntity?,
    onDismiss: () -> Unit,
    onSave: (
        editingNoteId: Long?,
        title: String,
        body: String,
        remindAtMillis: Long?,
        remindEndAtMillis: Long?,
        remindRepeatDaily: Boolean,
        isPinned: Boolean,
        colorIndex: Int
    ) -> Unit,
    onDelete: (PersonalNoteEntity) -> Unit
) {
    val context = LocalContext.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var title by remember(editingNote) { mutableStateOf(editingNote?.title.orEmpty()) }
    var body by remember(editingNote) { mutableStateOf(editingNote?.body.orEmpty()) }
    var isPinned by remember(editingNote) { mutableStateOf(editingNote?.isPinned ?: false) }
    var colorIndex by remember(editingNote) { mutableIntStateOf(editingNote?.colorIndex ?: 1) }

    val defaultReminderMillis = remember {
        System.currentTimeMillis() + 60 * 60 * 1000L
    }
    var reminderEnabled by remember(editingNote) { mutableStateOf(editingNote?.remindAtMillis != null) }
    var remindAtMillis by remember(editingNote) {
        mutableLongStateOf(editingNote?.remindAtMillis ?: defaultReminderMillis)
    }
    var repeatDaily by remember(editingNote) {
        mutableStateOf(editingNote?.let { NoteReminderSchedule.isDailyRange(it) } ?: false)
    }
    var remindEndAtMillis by remember(editingNote) {
        val initialStart = editingNote?.remindAtMillis ?: defaultReminderMillis
        val initialEnd = editingNote?.remindEndAtMillis
            ?: addDaysPreservingTime(initialStart, daysToAdd = 6)
        mutableLongStateOf(initialEnd)
    }

    var showStartDatePicker by remember { mutableStateOf(false) }
    var showEndDatePicker by remember { mutableStateOf(false) }
    var showTimePicker by remember { mutableStateOf(false) }
    var permissionWarning by remember { mutableStateOf(false) }
    var validationError by remember { mutableStateOf<String?>(null) }

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        permissionWarning = !granted
        if (granted) {
            reminderEnabled = true
        }
    }

    fun enableReminderWithPermissionCheck() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !ClassReminderScheduler.hasNotificationPermission(context)
        ) {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            permissionWarning = false
            reminderEnabled = true
        }
    }

    val reminderCal = remember(remindAtMillis) {
        Calendar.getInstance().apply { timeInMillis = remindAtMillis }
    }
    val reminderMinuteOfDay = reminderCal.get(Calendar.HOUR_OF_DAY) * 60 + reminderCal.get(Calendar.MINUTE)
    val startDateLabel = remember(remindAtMillis) {
        NoteReminderSchedule.formatPickerDateLabel(remindAtMillis)
    }
    val endDateLabel = remember(remindEndAtMillis) {
        NoteReminderSchedule.formatPickerDateLabel(remindEndAtMillis)
    }
    val isEndBeforeStart = remember(remindAtMillis, remindEndAtMillis, repeatDaily) {
        repeatDaily && DueDateFormatter.startOfDayMillis(remindEndAtMillis) <
            DueDateFormatter.startOfDayMillis(remindAtMillis)
    }
    val currentRangeDays = remember(remindAtMillis, remindEndAtMillis, isEndBeforeStart) {
        if (isEndBeforeStart) 0 else NoteReminderSchedule.totalDaysInRange(remindAtMillis, remindEndAtMillis)
    }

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
                text = if (editingNote == null) {
                    stringResource(R.string.note_sheet_add_title)
                } else {
                    stringResource(R.string.note_sheet_edit_title)
                },
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface
            )

            OutlinedTextField(
                value = title,
                onValueChange = {
                    title = it
                    validationError = null
                },
                label = { Text(stringResource(R.string.note_sheet_title_label)) },
                placeholder = { Text(stringResource(R.string.note_sheet_title_placeholder)) },
                singleLine = true,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("note_title_input")
            )

            OutlinedTextField(
                value = body,
                onValueChange = { body = it },
                label = { Text(stringResource(R.string.note_sheet_body_label)) },
                placeholder = { Text(stringResource(R.string.note_sheet_body_placeholder)) },
                minLines = 3,
                maxLines = 6,
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("note_body_input")
            )

            // Pin to top toggle
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.PushPin,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = stringResource(R.string.note_sheet_pin_toggle),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                LiquidGlassToggle(
                    checked = isPinned,
                    onCheckedChange = { isPinned = it },
                    modifier = Modifier.testTag("note_pin_switch")
                )
            }

            // Reminder card supporting One-Time and Daily Date-Range schedules
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .liquidGlassSurface(
                        shape = RoundedCornerShape(22.dp),
                        style = GlassSurfaceStyle.SUBTLE_CARD,
                        cornerRadiusDp = 22.dp
                    )
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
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
                            Icon(
                                imageVector = if (reminderEnabled && repeatDaily) {
                                    Icons.Outlined.Repeat
                                } else {
                                    Icons.Outlined.NotificationsActive
                                },
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.secondary,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = stringResource(R.string.note_sheet_reminder_toggle),
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.note_sheet_reminder_sub),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        LiquidGlassToggle(
                            checked = reminderEnabled,
                            onCheckedChange = { wantOn ->
                                if (wantOn) {
                                    enableReminderWithPermissionCheck()
                                } else {
                                    reminderEnabled = false
                                    validationError = null
                                }
                            },
                            accentColor = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.testTag("note_reminder_switch")
                        )
                    }

                    if (permissionWarning) {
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

                    if (reminderEnabled) {
                        // Mode selector: Once vs Daily range
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = !repeatDaily,
                                onClick = {
                                    repeatDaily = false
                                    validationError = null
                                },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Outlined.Event,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp)
                                    )
                                },
                                label = { Text(stringResource(R.string.note_sheet_reminder_mode_once)) },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("note_reminder_mode_once")
                            )
                            FilterChip(
                                selected = repeatDaily,
                                onClick = {
                                    repeatDaily = true
                                    validationError = null
                                    if (DueDateFormatter.startOfDayMillis(remindEndAtMillis) <
                                        DueDateFormatter.startOfDayMillis(remindAtMillis)
                                    ) {
                                        remindEndAtMillis = addDaysPreservingTime(remindAtMillis, daysToAdd = 6)
                                    } else {
                                        remindEndAtMillis = NoteReminderSchedule.alignEndDateWithStartTime(
                                            remindAtMillis,
                                            remindEndAtMillis
                                        )
                                    }
                                },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Outlined.Repeat,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp)
                                    )
                                },
                                label = { Text(stringResource(R.string.note_sheet_reminder_mode_daily)) },
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("note_reminder_mode_daily")
                            )
                        }

                        if (!repeatDaily) {
                            // One-time quick preset chips
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        remindAtMillis = System.currentTimeMillis() + 60 * 60 * 1000L
                                    },
                                    label = { Text(stringResource(R.string.note_preset_1h)) },
                                    modifier = Modifier.testTag("note_preset_1h_chip")
                                )
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        remindAtMillis = computePresetTime(daysAhead = 0, hour = 19, minute = 0)
                                    },
                                    label = { Text(stringResource(R.string.note_preset_tonight)) },
                                    modifier = Modifier.testTag("note_preset_tonight_chip")
                                )
                                FilterChip(
                                    selected = false,
                                    onClick = {
                                        remindAtMillis = computePresetTime(daysAhead = 1, hour = 8, minute = 0)
                                    },
                                    label = { Text(stringResource(R.string.note_preset_tomorrow_morning)) },
                                    modifier = Modifier.testTag("note_preset_tomorrow_chip")
                                )
                            }

                            // Date & Time pickers (one-time)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                ReminderPickerButton(
                                    icon = Icons.Outlined.CalendarToday,
                                    label = stringResource(R.string.note_sheet_date_label),
                                    value = startDateLabel,
                                    onClick = { showStartDatePicker = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("note_reminder_date_button")
                                )
                                ReminderPickerButton(
                                    icon = Icons.Outlined.AccessTime,
                                    label = stringResource(R.string.note_sheet_time_label),
                                    value = DueDateFormatter.formatMinuteOfDay(reminderMinuteOfDay),
                                    onClick = { showTimePicker = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("note_reminder_time_button")
                                )
                            }
                        } else {
                            // Daily range quick duration presets
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                listOf(
                                    3 to R.string.note_preset_3_days,
                                    7 to R.string.note_preset_7_days,
                                    10 to R.string.note_preset_10_days,
                                    14 to R.string.note_preset_14_days
                                ).forEach { (days, labelRes) ->
                                    FilterChip(
                                        selected = currentRangeDays == days,
                                        onClick = {
                                            remindEndAtMillis = addDaysPreservingTime(
                                                remindAtMillis,
                                                daysToAdd = days - 1
                                            )
                                            validationError = null
                                        },
                                        label = { Text(stringResource(labelRes)) },
                                        modifier = Modifier.testTag("note_preset_${days}_days_chip")
                                    )
                                }
                            }

                            // From & To date pickers
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                ReminderPickerButton(
                                    icon = Icons.Outlined.CalendarToday,
                                    label = stringResource(R.string.note_sheet_start_date_label),
                                    value = startDateLabel,
                                    onClick = { showStartDatePicker = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("note_reminder_start_date_button")
                                )
                                ReminderPickerButton(
                                    icon = Icons.Outlined.CalendarToday,
                                    label = stringResource(R.string.note_sheet_end_date_label),
                                    value = endDateLabel,
                                    isError = isEndBeforeStart,
                                    onClick = { showEndDatePicker = true },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("note_reminder_end_date_button")
                                )
                            }

                            // Daily reminder time button
                            ReminderPickerButton(
                                icon = Icons.Outlined.AccessTime,
                                label = stringResource(R.string.note_sheet_daily_time_label),
                                value = DueDateFormatter.formatMinuteOfDay(reminderMinuteOfDay),
                                onClick = { showTimePicker = true },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .testTag("note_reminder_time_button")
                            )

                            // Live human-readable schedule summary
                            if (!isEndBeforeStart) {
                                val rangeSummary = NoteReminderSchedule.formatDateRange(
                                    startMillis = remindAtMillis,
                                    endMillis = remindEndAtMillis,
                                    includeYearIfNeeded = true
                                )
                                val timeSummary = DueDateFormatter.formatMinuteOfDay(reminderMinuteOfDay)
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.85f),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .testTag("note_daily_range_summary")
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.Repeat,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Text(
                                            text = if (currentRangeDays <= 1) {
                                                stringResource(
                                                    R.string.note_sheet_daily_summary_single,
                                                    rangeSummary,
                                                    timeSummary
                                                )
                                            } else {
                                                stringResource(
                                                    R.string.note_sheet_daily_summary_multi,
                                                    currentRangeDays,
                                                    rangeSummary,
                                                    timeSummary
                                                )
                                            },
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSecondaryContainer
                                        )
                                    }
                                }
                            } else {
                                Text(
                                    text = stringResource(R.string.note_sheet_validation_end_before_start),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.error
                                )
                            }
                        }
                    }
                }
            }

            // Color Tag Swatches
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = stringResource(R.string.note_sheet_color_label),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    CourseAccentPalette.forEachIndexed { idx, swatch ->
                        val selected = idx == colorIndex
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
                                )
                                .clickable { colorIndex = idx }
                                .testTag("note_color_swatch_$idx"),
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

            if (validationError != null) {
                Text(
                    text = validationError.orEmpty(),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (editingNote != null) {
                    OutlinedButton(
                        onClick = { onDelete(editingNote) },
                        colors = ButtonDefaults.outlinedButtonColors(
                            contentColor = MaterialTheme.colorScheme.error
                        ),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
                        modifier = Modifier
                            .height(50.dp)
                            .testTag("note_delete_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Delete,
                            contentDescription = stringResource(R.string.cd_delete_note),
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(stringResource(R.string.note_sheet_delete))
                    }
                }

                Button(
                    onClick = {
                        val trimmed = title.trim()
                        if (trimmed.isEmpty()) {
                            validationError = context.getString(R.string.note_sheet_validation_title)
                        } else if (reminderEnabled && isEndBeforeStart) {
                            validationError = context.getString(R.string.note_sheet_validation_end_before_start)
                        } else {
                            val effectiveRemindAt = if (reminderEnabled) remindAtMillis else null
                            val effectiveRepeatDaily = reminderEnabled && repeatDaily
                            val effectiveEndAt = if (effectiveRepeatDaily && effectiveRemindAt != null) {
                                NoteReminderSchedule.alignEndDateWithStartTime(
                                    effectiveRemindAt,
                                    remindEndAtMillis
                                )
                            } else {
                                null
                            }
                            onSave(
                                editingNote?.id,
                                trimmed,
                                body.trim(),
                                effectiveRemindAt,
                                effectiveEndAt,
                                effectiveRepeatDaily,
                                isPinned,
                                colorIndex
                            )
                        }
                    },
                    modifier = Modifier
                        .weight(1f)
                        .height(50.dp)
                        .testTag("note_save_button")
                ) {
                    Text(stringResource(R.string.note_sheet_save))
                }
            }
        }
    }

    if (showStartDatePicker) {
        val datePickerState = rememberDatePickerState(
            initialSelectedDateMillis = localMillisToUtcDatePickerMillis(remindAtMillis)
        )
        DatePickerDialog(
            onDismissRequest = { showStartDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        val pickedUtc = datePickerState.selectedDateMillis
                        if (pickedUtc != null) {
                            val previousSpanDays = if (repeatDaily && !isEndBeforeStart) {
                                (NoteReminderSchedule.totalDaysInRange(remindAtMillis, remindEndAtMillis) - 1)
                                    .coerceAtLeast(0)
                            } else {
                                6
                            }
                            val newStart = mergeUtcDateWithLocalTime(pickedUtc, remindAtMillis)
                            remindAtMillis = newStart
                            if (repeatDaily) {
                                val startDay = DueDateFormatter.startOfDayMillis(newStart)
                                val endDay = DueDateFormatter.startOfDayMillis(remindEndAtMillis)
                                remindEndAtMillis = if (endDay < startDay) {
                                    addDaysPreservingTime(newStart, daysToAdd = previousSpanDays)
                                } else {
                                    NoteReminderSchedule.alignEndDateWithStartTime(newStart, remindEndAtMillis)
                                }
                            }
                            validationError = null
                        }
                        showStartDatePicker = false
                    }
                ) {
                    Text(stringResource(R.string.note_sheet_ok))
                }
            },
            dismissButton = {
                TextButton(onClick = { showStartDatePicker = false }) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        ) {
            DatePicker(state = datePickerState)
        }
    }

    if (showEndDatePicker) {
        val endDatePickerState = rememberDatePickerState(
            initialSelectedDateMillis = localMillisToUtcDatePickerMillis(remindEndAtMillis)
        )
        DatePickerDialog(
            onDismissRequest = { showEndDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        val pickedUtc = endDatePickerState.selectedDateMillis
                        if (pickedUtc != null) {
                            remindEndAtMillis = mergeUtcDateWithLocalTime(pickedUtc, remindAtMillis)
                            validationError = null
                        }
                        showEndDatePicker = false
                    }
                ) {
                    Text(stringResource(R.string.note_sheet_ok))
                }
            },
            dismissButton = {
                TextButton(onClick = { showEndDatePicker = false }) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        ) {
            DatePicker(state = endDatePickerState)
        }
    }

    if (showTimePicker) {
        ClassTimePickerDialog(
            initialMinuteOfDay = reminderMinuteOfDay,
            title = if (repeatDaily) {
                stringResource(R.string.note_sheet_daily_time_label)
            } else {
                stringResource(R.string.note_sheet_time_label)
            },
            onDismiss = { showTimePicker = false },
            onConfirm = { newMinuteOfDay ->
                val newStart = updateWallClockTime(remindAtMillis, newMinuteOfDay)
                remindAtMillis = newStart
                if (repeatDaily) {
                    remindEndAtMillis = updateWallClockTime(remindEndAtMillis, newMinuteOfDay)
                }
                showTimePicker = false
            }
        )
    }
}

@Composable
private fun ReminderPickerButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    value: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    isError: Boolean = false
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = 1.dp,
            color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.outline
        )
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(16.dp)
            )
            Column {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (isError) {
                        MaterialTheme.colorScheme.error
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    }
                )
                Text(
                    text = value,
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
}

private fun updateWallClockTime(epochMillis: Long, minuteOfDay: Int): Long {
    val cal = Calendar.getInstance().apply {
        timeInMillis = epochMillis
        set(Calendar.HOUR_OF_DAY, minuteOfDay / 60)
        set(Calendar.MINUTE, minuteOfDay % 60)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return cal.timeInMillis
}

private fun addDaysPreservingTime(startMillis: Long, daysToAdd: Int): Long {
    val startCal = Calendar.getInstance().apply { timeInMillis = startMillis }
    val hour = startCal.get(Calendar.HOUR_OF_DAY)
    val minute = startCal.get(Calendar.MINUTE)
    startCal.add(Calendar.DAY_OF_YEAR, daysToAdd)
    startCal.set(Calendar.HOUR_OF_DAY, hour)
    startCal.set(Calendar.MINUTE, minute)
    startCal.set(Calendar.SECOND, 0)
    startCal.set(Calendar.MILLISECOND, 0)
    return startCal.timeInMillis
}

private fun computePresetTime(daysAhead: Int, hour: Int, minute: Int): Long {
    val now = System.currentTimeMillis()
    val cal = Calendar.getInstance().apply {
        timeInMillis = now
        add(Calendar.DAY_OF_YEAR, daysAhead)
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        if (timeInMillis <= now + 60_000L) {
            add(Calendar.DAY_OF_YEAR, 1)
        }
    }
    return cal.timeInMillis
}

private fun localMillisToUtcDatePickerMillis(localMillis: Long): Long {
    val local = Calendar.getInstance().apply { timeInMillis = localMillis }
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
        clear()
        set(
            local.get(Calendar.YEAR),
            local.get(Calendar.MONTH),
            local.get(Calendar.DAY_OF_MONTH)
        )
    }
    return utc.timeInMillis
}

private fun mergeUtcDateWithLocalTime(utcDateMillis: Long, existingLocalMillis: Long): Long {
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
        timeInMillis = utcDateMillis
    }
    val local = Calendar.getInstance().apply {
        timeInMillis = existingLocalMillis
        set(Calendar.YEAR, utc.get(Calendar.YEAR))
        set(Calendar.MONTH, utc.get(Calendar.MONTH))
        set(Calendar.DAY_OF_MONTH, utc.get(Calendar.DAY_OF_MONTH))
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return local.timeInMillis
}
