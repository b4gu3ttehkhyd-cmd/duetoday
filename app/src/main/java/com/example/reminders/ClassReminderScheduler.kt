package com.example.reminders

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.R
import com.example.data.local.AcademicItemEntity
import com.example.data.local.ClassSessionEntity
import com.example.data.local.PersonalNoteEntity
import com.example.data.security.AccountMetadata
import com.example.ui.util.DueDateFormatter
import java.util.Calendar
import java.util.concurrent.TimeUnit
import kotlin.math.abs

/**
 * Schedules Play-Policy compliant reminders using AlarmManager.setAndAllowWhileIdle
 * (requires no restricted exact-alarm special permissions) for:
 *  - Recurring weekly classes + daily morning class summary
 *  - Upcoming Canvas assignments / tasks before they are due
 *  - Personal Notes / To-Dos at custom reminder timestamps
 */
object ClassReminderScheduler {

    const val CHANNEL_ID = "duetoday_class_reminders"
    const val ACTION_CLASS_REMINDER = "com.example.action.CLASS_REMINDER"
    const val ACTION_MORNING_SUMMARY = "com.example.action.MORNING_SUMMARY"
    const val ACTION_ASSIGNMENT_REMINDER = "com.example.action.ASSIGNMENT_REMINDER"
    const val ACTION_NOTE_REMINDER = "com.example.action.NOTE_REMINDER"
    const val ACTION_FOCUS_TIMER_END = "com.example.action.FOCUS_TIMER_END"

    const val EXTRA_SESSION_ID = "extra_session_id"
    const val EXTRA_CLASS_NAME = "extra_class_name"
    const val EXTRA_LOCATION = "extra_location"
    const val EXTRA_START_MINUTE = "extra_start_minute"
    const val EXTRA_LEAD_MINUTES = "extra_lead_minutes"

    const val EXTRA_ITEM_ID = "extra_item_id"
    const val EXTRA_ITEM_TITLE = "extra_item_title"
    const val EXTRA_ITEM_COURSE = "extra_item_course"
    const val EXTRA_ITEM_DUE_MILLIS = "extra_item_due_millis"

    const val EXTRA_NOTE_ID = "extra_note_id"
    const val EXTRA_NOTE_TITLE = "extra_note_title"
    const val EXTRA_NOTE_BODY = "extra_note_body"

    const val EXTRA_FOCUS_MODE = "extra_focus_mode"
    const val EXTRA_FOCUS_TASK_TITLE = "extra_focus_task_title"

    private const val MORNING_SUMMARY_REQUEST_CODE = 900_001
    private const val FOCUS_TIMER_REQUEST_CODE = 900_002
    private const val CLASS_SESSION_REQUEST_BASE = 200_000
    private const val ASSIGNMENT_REQUEST_BASE = 400_000
    private const val NOTE_REQUEST_BASE = 600_000

    fun ensureNotificationChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = manager.getNotificationChannel(CHANNEL_ID)
            if (existing == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    context.getString(R.string.notif_channel_name),
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = context.getString(R.string.notif_channel_desc)
                }
                manager.createNotificationChannel(channel)
            }
        }
    }

    fun hasNotificationPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun rescheduleAll(
        context: Context,
        sessions: List<ClassSessionEntity>,
        metadata: AccountMetadata,
        items: List<AcademicItemEntity> = emptyList(),
        notes: List<PersonalNoteEntity> = emptyList()
    ) {
        ensureNotificationChannel(context)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

        // 1. Morning class summary
        cancelMorningSummary(context, alarmManager)

        // 2. Weekly class reminders
        sessions.forEach { session ->
            cancelSessionReminder(context, alarmManager, session.id)
            if (metadata.classRemindersEnabled && session.reminderEnabled) {
                scheduleSessionReminder(context, alarmManager, session)
            }
        }

        if (metadata.classRemindersEnabled && metadata.morningSummaryEnabled && sessions.isNotEmpty()) {
            scheduleMorningSummary(
                context = context,
                alarmManager = alarmManager,
                hour = metadata.morningSummaryHour,
                minute = metadata.morningSummaryMinute
            )
        }

        // 3. Upcoming Canvas assignment / task due-date reminders (next 14 days, capped to 25 soonest)
        val now = System.currentTimeMillis()
        val leadMillis = TimeUnit.HOURS.toMillis(metadata.assignmentReminderLeadHours.coerceIn(1, 48).toLong())
        val horizonMillis = now + TimeUnit.DAYS.toMillis(14)

        items.forEach { item ->
            cancelAssignmentReminder(context, alarmManager, item.id)
        }

        if (metadata.assignmentRemindersEnabled) {
            items
                .filter { item ->
                    val due = item.dueAtMillis
                    !item.isDone && due != null && due in (now + 60_000L)..horizonMillis
                }
                .sortedBy { it.dueAtMillis }
                .take(25)
                .forEach { item ->
                    val due = item.dueAtMillis ?: return@forEach
                    val triggerAt = due - leadMillis
                    if (triggerAt > now + 5_000L) {
                        scheduleAssignmentReminder(context, alarmManager, item, triggerAt)
                    }
                }
        }

        // 4. Personal Notes / To-Do reminders (one-time and daily date-range)
        notes.forEach { note ->
            cancelNoteReminder(context, alarmManager, note.id)
            val nextTrigger = NoteReminderSchedule.computeNextTriggerMillis(note, now)
            if (nextTrigger != null) {
                scheduleNoteReminder(context, alarmManager, note, nextTrigger)
            }
        }
    }

    fun cancelSessionReminder(context: Context, sessionId: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelSessionReminder(context, alarmManager, sessionId)
    }

    fun cancelNoteReminder(context: Context, noteId: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelNoteReminder(context, alarmManager, noteId)
    }

    fun scheduleFocusTimerEnd(
        context: Context,
        endAtMillis: Long,
        modeName: String,
        taskTitle: String
    ) {
        if (endAtMillis <= System.currentTimeMillis() + 1_000L) return
        ensureNotificationChannel(context)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_FOCUS_TIMER_END
            putExtra(EXTRA_FOCUS_MODE, modeName)
            putExtra(EXTRA_FOCUS_TASK_TITLE, taskTitle)
        }
        val pi = PendingIntent.getBroadcast(
            context,
            FOCUS_TIMER_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAtMillis, pi)
    }

    fun cancelFocusTimerEnd(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_FOCUS_TIMER_END
        }
        val pi = PendingIntent.getBroadcast(
            context,
            FOCUS_TIMER_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            alarmManager.cancel(pi)
            pi.cancel()
        }
    }

    private fun cancelSessionReminder(context: Context, alarmManager: AlarmManager, sessionId: Long) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_CLASS_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            sessionRequestCode(sessionId),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            alarmManager.cancel(pi)
            pi.cancel()
        }
    }

    private fun cancelAssignmentReminder(context: Context, alarmManager: AlarmManager, itemId: String) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_ASSIGNMENT_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            assignmentRequestCode(itemId),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            alarmManager.cancel(pi)
            pi.cancel()
        }
    }

    private fun cancelNoteReminder(context: Context, alarmManager: AlarmManager, noteId: Long) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_NOTE_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            noteRequestCode(noteId),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            alarmManager.cancel(pi)
            pi.cancel()
        }
    }

    private fun cancelMorningSummary(context: Context, alarmManager: AlarmManager) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_MORNING_SUMMARY
        }
        val pi = PendingIntent.getBroadcast(
            context,
            MORNING_SUMMARY_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            alarmManager.cancel(pi)
            pi.cancel()
        }
    }

    private fun scheduleSessionReminder(
        context: Context,
        alarmManager: AlarmManager,
        session: ClassSessionEntity
    ) {
        val triggerAtMillis = computeNextWeeklyTriggerMillis(
            isoDayOfWeek = session.dayOfWeek,
            startMinuteOfDay = session.startMinuteOfDay,
            minutesBefore = session.reminderMinutesBefore
        )

        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_CLASS_REMINDER
            putExtra(EXTRA_SESSION_ID, session.id)
            putExtra(EXTRA_CLASS_NAME, session.className)
            putExtra(EXTRA_LOCATION, session.location)
            putExtra(EXTRA_START_MINUTE, session.startMinuteOfDay)
            putExtra(EXTRA_LEAD_MINUTES, session.reminderMinutesBefore)
        }

        val pi = PendingIntent.getBroadcast(
            context,
            sessionRequestCode(session.id),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }

    private fun scheduleAssignmentReminder(
        context: Context,
        alarmManager: AlarmManager,
        item: AcademicItemEntity,
        triggerAtMillis: Long
    ) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_ASSIGNMENT_REMINDER
            putExtra(EXTRA_ITEM_ID, item.id)
            putExtra(EXTRA_ITEM_TITLE, item.title)
            putExtra(EXTRA_ITEM_COURSE, item.courseName)
            putExtra(EXTRA_ITEM_DUE_MILLIS, item.dueAtMillis ?: 0L)
        }

        val pi = PendingIntent.getBroadcast(
            context,
            assignmentRequestCode(item.id),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }

    private fun scheduleNoteReminder(
        context: Context,
        alarmManager: AlarmManager,
        note: PersonalNoteEntity,
        triggerAtMillis: Long
    ) {
        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_NOTE_REMINDER
            putExtra(EXTRA_NOTE_ID, note.id)
            putExtra(EXTRA_NOTE_TITLE, note.title)
            putExtra(EXTRA_NOTE_BODY, note.body)
        }

        val pi = PendingIntent.getBroadcast(
            context,
            noteRequestCode(note.id),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }

    private fun scheduleMorningSummary(
        context: Context,
        alarmManager: AlarmManager,
        hour: Int,
        minute: Int
    ) {
        val now = System.currentTimeMillis()
        val cal = Calendar.getInstance().apply {
            timeInMillis = now
            set(Calendar.HOUR_OF_DAY, hour.coerceIn(0, 23))
            set(Calendar.MINUTE, minute.coerceIn(0, 59))
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= now + 5_000L) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }

        val intent = Intent(context, ClassReminderReceiver::class.java).apply {
            action = ACTION_MORNING_SUMMARY
        }

        val pi = PendingIntent.getBroadcast(
            context,
            MORNING_SUMMARY_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
    }

    fun computeNextWeeklyTriggerMillis(
        isoDayOfWeek: Int,
        startMinuteOfDay: Int,
        minutesBefore: Int,
        nowMillis: Long = System.currentTimeMillis()
    ): Long {
        val targetCalendarDay = DueDateFormatter.isoDayToCalendar(isoDayOfWeek)
        val classCal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val currentDay = classCal.get(Calendar.DAY_OF_WEEK)
        val daysUntil = (targetCalendarDay - currentDay + 7) % 7
        classCal.add(Calendar.DAY_OF_YEAR, daysUntil)
        classCal.set(Calendar.HOUR_OF_DAY, startMinuteOfDay / 60)
        classCal.set(Calendar.MINUTE, startMinuteOfDay % 60)
        classCal.add(Calendar.MINUTE, -minutesBefore.coerceAtLeast(0))

        if (classCal.timeInMillis <= nowMillis + 5_000L) {
            classCal.add(Calendar.DAY_OF_YEAR, 7)
        }
        return classCal.timeInMillis
    }

    fun postTodayClassesSummaryNotification(
        context: Context,
        todaySessions: List<ClassSessionEntity>
    ): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureNotificationChannel(context)

        val title = if (todaySessions.isEmpty()) {
            "No classes scheduled today"
        } else if (todaySessions.size == 1) {
            "1 class on your schedule today"
        } else {
            "${todaySessions.size} classes on your schedule today"
        }

        val summaryLines = if (todaySessions.isEmpty()) {
            "Enjoy your open day — check DueToday for Canvas assignments."
        } else {
            todaySessions.joinToString("\n") { session ->
                val time = DueDateFormatter.formatMinuteOfDay(session.startMinuteOfDay)
                val loc = if (session.location.isNotBlank()) " • ${session.location}" else ""
                "$time — ${session.className}$loc"
            }
        }

        val compactText = if (todaySessions.isEmpty()) {
            summaryLines
        } else {
            val first = todaySessions.first()
            val firstTime = DueDateFormatter.formatMinuteOfDay(first.startMinuteOfDay)
            if (todaySessions.size == 1) {
                "${first.className} at $firstTime"
            } else {
                "First up: ${first.className} at $firstTime (+${todaySessions.size - 1} more)"
            }
        }

        val contentPi = buildOpenAppPendingIntent(context, 900_010)

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(compactText)
            .setStyle(NotificationCompat.BigTextStyle().bigText(summaryLines))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPi)
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(MORNING_SUMMARY_REQUEST_CODE, notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun postUpcomingClassNotification(
        context: Context,
        sessionId: Long,
        className: String,
        location: String,
        startMinuteOfDay: Int,
        minutesBefore: Int
    ): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureNotificationChannel(context)

        val startText = DueDateFormatter.formatMinuteOfDay(startMinuteOfDay)
        val title = if (minutesBefore > 0) {
            "$className starts in $minutesBefore min"
        } else {
            "$className is starting now"
        }
        val body = buildString {
            append("Starts at $startText")
            if (location.isNotBlank()) {
                append(" • $location")
            }
        }

        val notifId = sessionRequestCode(sessionId)
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(buildOpenAppPendingIntent(context, notifId))
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(notifId, notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun postAssignmentDueNotification(
        context: Context,
        itemId: String,
        title: String,
        courseName: String,
        dueAtMillis: Long
    ): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureNotificationChannel(context)

        val dueFormatted = if (dueAtMillis > 0L) {
            DueDateFormatter.formatFullDueDateTime(dueAtMillis, isAllDay = false)
        } else {
            "Due soon"
        }
        val body = buildString {
            if (courseName.isNotBlank()) {
                append(courseName).append(" • ")
            }
            append("Due ").append(dueFormatted)
        }

        val notifId = assignmentRequestCode(itemId)
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Due soon: $title")
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(buildOpenAppPendingIntent(context, notifId))
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(notifId, notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun postPersonalNoteNotification(
        context: Context,
        noteId: Long,
        title: String,
        body: String,
        subText: String? = null
    ): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureNotificationChannel(context)

        val contentText = body.trim().ifBlank { "Personal reminder from DueToday" }
        val notifId = noteRequestCode(noteId)
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(contentText)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(buildOpenAppPendingIntent(context, notifId))

        if (!subText.isNullOrBlank()) {
            builder.setSubText(subText)
        }

        if (body.trim().length > 50) {
            builder.setStyle(NotificationCompat.BigTextStyle().bigText(body.trim()))
        }

        return try {
            NotificationManagerCompat.from(context).notify(notifId, builder.build())
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun postFocusTimerCompleteNotification(
        context: Context,
        wasFocusSession: Boolean,
        durationMinutes: Int,
        taskTitle: String
    ): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureNotificationChannel(context)

        val title = if (wasFocusSession) {
            "Focus session complete ($durationMinutes min)"
        } else {
            "Break finished — ready to focus"
        }
        val body = if (wasFocusSession) {
            if (taskTitle.isNotBlank()) {
                "Finished block for \"$taskTitle\". Time for a short break."
            } else {
                "Nice work! Take a quick breather before your next session."
            }
        } else {
            "Jump back into DueToday Focus when you're ready for the next block."
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(buildOpenAppPendingIntent(context, FOCUS_TIMER_REQUEST_CODE))
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(FOCUS_TIMER_REQUEST_CODE, notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    private fun buildOpenAppPendingIntent(context: Context, requestCode: Int): PendingIntent {
        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun sessionRequestCode(sessionId: Long): Int {
        return CLASS_SESSION_REQUEST_BASE + (abs(sessionId) % 50_000L).toInt()
    }

    private fun assignmentRequestCode(itemId: String): Int {
        return ASSIGNMENT_REQUEST_BASE + (abs(itemId.hashCode()) % 50_000)
    }

    private fun noteRequestCode(noteId: Long): Int {
        return NOTE_REQUEST_BASE + (abs(noteId) % 50_000L).toInt()
    }
}
