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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccessTime
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.EventRepeat
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.local.PersonalNoteEntity
import com.example.reminders.ClassReminderScheduler
import com.example.reminders.NoteReminderSchedule
import com.example.reminders.ParsedNoteReminder
import com.example.ui.theme.CourseAccentPalette
import com.example.ui.theme.GlassSurfaceStyle
import com.example.ui.theme.LiquidGlassToggle
import com.example.ui.theme.MonoBadgeStyle
import com.example.ui.theme.liquidGlassSurface
import com.example.ui.util.DueDateFormatter
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private enum class NoteDateTarget {
    SINGLE_OR_START,
    END
}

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
        isPinned: Boolean,
        colorIndex: Int,
        reminderRecurrence: String?,
        reminderStartMillis: Long?,
        reminderEndMillis: Long?,
        reminderMinuteOfDay: Int?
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
    val initialRecurring = editingNote != null && NoteReminderSchedule.isDailyRecurring(editingNote)
    var reminderEnabled by remember(editingNote) {
        mutableStateOf(editingNote?.remindAtMillis != null || initialRecurring)
    }
    var repeatDaily by remember(editingNote) { mutableStateOf(initialRecurring) }
    var remindAtMillis by remember(editingNote) {
        mutableLongStateOf(
            editingNote?.reminderStartMillis
                ?: editingNote?.remindAtMillis
                ?: defaultReminderMillis
        )
    }
    var reminderEndMillis by remember(editingNote) {
        mutableStateOf(if (initialRecurring) editingNote?.reminderEndMillis else null)
    }

    var smartPhrase by remember(editingNote) { mutableStateOf("") }
    var smartPhraseError by remember { mutableStateOf(false) }
    var lastAppliedPhrase by remember { mutableStateOf("") }

    val parsedSmart: ParsedNoteReminder? = remember(smartPhrase) {
        if (smartPhrase.isBlank()) null else NoteReminderSchedule.parseNaturalReminderPhrase(smartPhrase)
    }

    var datePickerTarget by remember { mutableStateOf<NoteDateTarget?>(null) }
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

    fun applyParsedReminder(parsed: ParsedNoteReminder, sourcePhrase: String) {
        enableReminderWithPermissionCheck()
        val isDaily = NoteReminderSchedule.isDailyRecurrence(parsed.recurrence)
        repeatDaily = isDaily
        remindAtMillis = if (isDaily) {
            parsed.startMillis ?: parsed.remindAtMillis
        } else {
            parsed.remindAtMillis
        }
        reminderEndMillis = if (isDaily) parsed.endMillis else null
        smartPhraseError = false
        lastAppliedPhrase = sourcePhrase.trim()
    }

    fun tryApplySmartPhrase() {
        val parsed = parsedSmart
        if (parsed != null) {
            applyParsedReminder(parsed, smartPhrase)
        } else if (smartPhrase.isNotBlank()) {
            smartPhraseError = true
        }
    }

    val reminderCal = remember(remindAtMillis) {
        Calendar.getInstance().apply { timeInMillis = remindAtMillis }
    }
    val reminderMinuteOfDay = reminderCal.get(Calendar.HOUR_OF_DAY) * 60 + reminderCal.get(Calendar.MINUTE)
    val dateLabel = remember(remindAtMillis) {
        SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(Date(remindAtMillis))
    }
    val startDateLabel = remember(remindAtMillis) {
        NoteReminderSchedule.formatDateShort(remindAtMillis)
    }
    val endDateLabel = remember(reminderEndMillis) {
        reminderEndMillis?.let { NoteReminderSchedule.formatDateShort(it) }
    }
    val schedulePreviewSummary = remember(
        reminderEnabled,
        repeatDaily,
        remindAtMillis,
        reminderEndMillis,
        reminderMinuteOfDay
    ) {
        if (!reminderEnabled) null
        else NoteReminderSchedule.formatScheduleSummary(
            remindAtMillis = remindAtMillis,
            recurrence = if (repeatDaily) NoteReminderSchedule.RECURRENCE_DAILY else null,
            startMillis = if (repeatDaily) remindAtMillis else null,
            endMillis = if (repeatDaily) reminderEndMillis else null,
            minuteOfDay = reminderMinuteOfDay
        )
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

            // Reminder card with Smart Phrase Input + Daily Date-Range + Presets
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
                                imageVector = Icons.Outlined.NotificationsActive,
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
                                }
                            },
                            accentColor = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.testTag("note_reminder_switch")
                        )
                    }

                    // Natural-language quick reminder phrase box (works anytime and auto-enables reminder!)
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = smartPhrase,
                                onValueChange = {
                                    smartPhrase = it
                                    smartPhraseError = false
                                },
                                label = { Text(stringResource(R.string.note_smart_reminder_label)) },
                                placeholder = { Text(stringResource(R.string.note_smart_reminder_placeholder)) },
                                singleLine = true,
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Outlined.AutoAwesome,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.secondary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                },
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                keyboardActions = KeyboardActions(onDone = { tryApplySmartPhrase() }),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("note_smart_reminder_input")
                            )

                            val alreadyApplied = smartPhrase.trim().isNotEmpty() &&
                                smartPhrase.trim() == lastAppliedPhrase &&
                                reminderEnabled
                            FilledTonalButton(
                                onClick = { tryApplySmartPhrase() },
                                enabled = parsedSmart != null,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                                modifier = Modifier
                                    .height(52.dp)
                                    .testTag("note_smart_reminder_apply")
                            ) {
                                Text(
                                    text = if (alreadyApplied) {
                                        stringResource(R.string.note_smart_reminder_applied)
                                    } else {
                                        stringResource(R.string.note_smart_reminder_apply)
                                    }
                                )
                            }
                        }

                        if (smartPhrase.isBlank() && !reminderEnabled) {
                            FilterChip(
                                selected = false,
                                onClick = {
                                    val sample = "remind me at jan 1 to jan 12 every 7am"
                                    smartPhrase = sample
                                    NoteReminderSchedule.parseNaturalReminderPhrase(sample)?.let {
                                        applyParsedReminder(it, sample)
                                    }
                                },
                                label = { Text(stringResource(R.string.note_smart_reminder_example)) },
                                modifier = Modifier.testTag("note_smart_reminder_example_chip")
                            )
                        } else if (parsedSmart != null) {
                            Text(
                                text = stringResource(R.string.note_smart_reminder_ready, parsedSmart.previewLabel),
                                style = MonoBadgeStyle,
                                color = MaterialTheme.colorScheme.secondary
                            )
                        } else if (smartPhraseError || smartPhrase.trim().length >= 5) {
                            Text(
                                text = stringResource(R.string.note_smart_reminder_unrecognized),
                                style = MaterialTheme.typography.bodySmall,
                                color = if (smartPhraseError) {
                                    MaterialTheme.colorScheme.error
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                        }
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
                        // Quick preset chips
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            FilterChip(
                                selected = !repeatDaily && false,
                                onClick = {
                                    repeatDaily = false
                                    reminderEndMillis = null
                                    remindAtMillis = System.currentTimeMillis() + 60 * 60 * 1000L
                                },
                                label = { Text(stringResource(R.string.note_preset_1h)) },
                                modifier = Modifier.testTag("note_preset_1h_chip")
                            )
                            FilterChip(
                                selected = false,
                                onClick = {
                                    repeatDaily = false
                                    reminderEndMillis = null
                                    remindAtMillis = computePresetTime(daysAhead = 0, hour = 19, minute = 0)
                                },
                                label = { Text(stringResource(R.string.note_preset_tonight)) },
                                modifier = Modifier.testTag("note_preset_tonight_chip")
                            )
                            FilterChip(
                                selected = false,
                                onClick = {
                                    repeatDaily = false
                                    reminderEndMillis = null
                                    remindAtMillis = computePresetTime(daysAhead = 1, hour = 8, minute = 0)
                                },
                                label = { Text(stringResource(R.string.note_preset_tomorrow_morning)) },
                                modifier = Modifier.testTag("note_preset_tomorrow_chip")
                            )
                            FilterChip(
                                selected = repeatDaily && reminderMinuteOfDay == 7 * 60,
                                onClick = {
                                    repeatDaily = true
                                    remindAtMillis = NoteReminderSchedule.combineDateAndMinute(
                                        dateMillis = remindAtMillis,
                                        minuteOfDay = 7 * 60
                                    )
                                },
                                label = { Text(stringResource(R.string.note_preset_daily_7am)) },
                                modifier = Modifier.testTag("note_preset_daily_7am_chip")
                            )
                        }

                        // Repeat every day toggle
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
                                    imageVector = Icons.Outlined.EventRepeat,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Column {
                                    Text(
                                        text = stringResource(R.string.note_repeat_daily_toggle),
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = stringResource(R.string.note_repeat_daily_sub),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                            LiquidGlassToggle(
                                checked = repeatDaily,
                                onCheckedChange = { daily ->
                                    repeatDaily = daily
                                    if (!daily) {
                                        reminderEndMillis = null
                                    }
                                },
                                modifier = Modifier.testTag("note_repeat_daily_switch")
                            )
                        }

                        if (!repeatDaily) {
                            // One-time Date & Time pickers
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable { datePickerTarget = NoteDateTarget.SINGLE_OR_START }
                                        .testTag("note_reminder_date_button"),
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.CalendarToday,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Column {
                                            Text(
                                                text = stringResource(R.string.note_sheet_date_label),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            Text(
                                                text = dateLabel,
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    }
                                }

                                ReminderTimeButton(
                                    timeText = DueDateFormatter.formatMinuteOfDay(reminderMinuteOfDay),
                                    onClick = { showTimePicker = true },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        } else {
                            // Recurring Daily Start Date + Optional End Date + Time
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable { datePickerTarget = NoteDateTarget.SINGLE_OR_START }
                                        .testTag("note_reminder_start_date_button"),
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.CalendarToday,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Column {
                                            Text(
                                                text = stringResource(R.string.note_sheet_start_date_label),
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            Text(
                                                text = startDateLabel,
                                                style = MonoBadgeStyle,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    }
                                }

                                Surface(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable { datePickerTarget = NoteDateTarget.END }
                                        .testTag("note_reminder_end_date_button"),
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(start = 12.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Outlined.CalendarToday,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.secondary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Column {
                                                Text(
                                                    text = stringResource(R.string.note_sheet_end_date_label),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                                Text(
                                                    text = endDateLabel ?: stringResource(R.string.note_sheet_end_date_ongoing),
                                                    style = MonoBadgeStyle,
                                                    color = if (endDateLabel != null) {
                                                        MaterialTheme.colorScheme.onSurface
                                                    } else {
                                                        MaterialTheme.colorScheme.onSurfaceVariant
                                                    },
                                                    maxLines = 1
                                                )
                                            }
                                        }
                                        if (reminderEndMillis != null) {
                                            IconButton(
                                                onClick = { reminderEndMillis = null },
                                                modifier = Modifier
                                                    .size(32.dp)
                                                    .testTag("note_reminder_clear_end_button")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Outlined.Close,
                                                    contentDescription = stringResource(R.string.note_sheet_clear_end_date_cd),
                                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            ReminderTimeButton(
                                timeText = DueDateFormatter.formatMinuteOfDay(reminderMinuteOfDay),
                                onClick = { showTimePicker = true },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }

                        if (!schedulePreviewSummary.isNullOrBlank()) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.72f),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(
                                        imageVector = if (repeatDaily) Icons.Outlined.EventRepeat else Icons.Outlined.NotificationsActive,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = schedulePreviewSummary,
                                        style = MonoBadgeStyle,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer
                                    )
                                }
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
                            validationError = "Enter a title for your note or task."
                        } else {
                            // If user typed a smart phrase but tapped Save directly without tapping Apply,
                            // apply it automatically so their reminder isn't lost.
                            var effectiveEnabled = reminderEnabled
                            var effectiveDaily = repeatDaily
                            var effectiveRemind = remindAtMillis
                            var effectiveEnd = reminderEndMillis
                            val pendingSmart = parsedSmart
                            if (pendingSmart != null &&
                                smartPhrase.trim().isNotEmpty() &&
                                smartPhrase.trim() != lastAppliedPhrase &&
                                !reminderEnabled
                            ) {
                                effectiveEnabled = true
                                effectiveDaily = NoteReminderSchedule.isDailyRecurrence(pendingSmart.recurrence)
                                effectiveRemind = if (effectiveDaily) {
                                    pendingSmart.startMillis ?: pendingSmart.remindAtMillis
                                } else {
                                    pendingSmart.remindAtMillis
                                }
                                effectiveEnd = if (effectiveDaily) pendingSmart.endMillis else null
                            }

                            val finalCal = Calendar.getInstance().apply { timeInMillis = effectiveRemind }
                            val finalMinute = finalCal.get(Calendar.HOUR_OF_DAY) * 60 + finalCal.get(Calendar.MINUTE)
                            val finalStart = if (effectiveEnabled && effectiveDaily) effectiveRemind else null
                            val finalEnd = if (effectiveEnabled && effectiveDaily && effectiveEnd != null && finalStart != null) {
                                val alignedEnd = NoteReminderSchedule.combineDateAndMinute(effectiveEnd, finalMinute)
                                if (alignedEnd >= finalStart) alignedEnd else finalStart
                            } else {
                                null
                            }

                            onSave(
                                editingNote?.id,
                                trimmed,
                                body.trim(),
                                if (effectiveEnabled) effectiveRemind else null,
                                isPinned,
                                colorIndex,
                                if (effectiveEnabled && effectiveDaily) NoteReminderSchedule.RECURRENCE_DAILY else null,
                                finalStart,
                                finalEnd,
                                if (effectiveEnabled && effectiveDaily) finalMinute else null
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

    val currentPickerTarget = datePickerTarget
    if (currentPickerTarget != null) {
        val initialAnchor = when (currentPickerTarget) {
            NoteDateTarget.SINGLE_OR_START -> remindAtMillis
            NoteDateTarget.END -> reminderEndMillis ?: remindAtMillis
        }
        val datePickerState = rememberDatePickerState(
            initialSelectedDateMillis = localMillisToUtcDatePickerMillis(initialAnchor)
        )
        DatePickerDialog(
            onDismissRequest = { datePickerTarget = null },
            confirmButton = {
                TextButton(
                    onClick = {
                        val pickedUtc = datePickerState.selectedDateMillis
                        if (pickedUtc != null) {
                            when (currentPickerTarget) {
                                NoteDateTarget.SINGLE_OR_START -> {
                                    val updatedStart = mergeUtcDateWithLocalTime(pickedUtc, remindAtMillis)
                                    remindAtMillis = updatedStart
                                    val existingEnd = reminderEndMillis
                                    if (existingEnd != null && existingEnd < updatedStart) {
                                        reminderEndMillis = updatedStart
                                    }
                                }
                                NoteDateTarget.END -> {
                                    val pickedEnd = mergeUtcDateWithLocalTime(pickedUtc, remindAtMillis)
                                    reminderEndMillis = if (pickedEnd < remindAtMillis) remindAtMillis else pickedEnd
                                }
                            }
                        }
                        datePickerTarget = null
                    }
                ) {
                    Text("OK")
                }
            },
            dismissButton = {
                TextButton(onClick = { datePickerTarget = null }) {
                    Text(stringResource(R.string.courses_cancel))
                }
            }
        ) {
            DatePicker(state = datePickerState)
        }
    }

    if (showTimePicker) {
        ClassTimePickerDialog(
            initialMinuteOfDay = reminderMinuteOfDay,
            title = stringResource(R.string.note_sheet_time_label),
            onDismiss = { showTimePicker = false },
            onConfirm = { newMinuteOfDay ->
                remindAtMillis = NoteReminderSchedule.combineDateAndMinute(remindAtMillis, newMinuteOfDay)
                reminderEndMillis = reminderEndMillis?.let {
                    NoteReminderSchedule.combineDateAndMinute(it, newMinuteOfDay)
                }
                showTimePicker = false
            }
        )
    }
}

@Composable
private fun ReminderTimeButton(
    timeText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .testTag("note_reminder_time_button"),
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Outlined.AccessTime,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(16.dp)
            )
            Column {
                Text(
                    text = stringResource(R.string.note_sheet_time_label),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = timeText,
                    style = MonoBadgeStyle,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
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
