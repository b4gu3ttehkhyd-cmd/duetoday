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
import com.example.data.local.ClassSessionEntity
import com.example.data.security.AccountMetadata
import com.example.ui.util.DueDateFormatter
import java.util.Calendar

/**
 * Schedules Play-Policy compliant class schedule reminders using AlarmManager.setAndAllowWhileIdle
 * (requires no restricted exact-alarm special permissions) and posts rich notifications.
 */
object ClassReminderScheduler {

    const val CHANNEL_ID = "duetoday_class_reminders"
    const val ACTION_CLASS_REMINDER = "com.example.action.CLASS_REMINDER"
    const val ACTION_MORNING_SUMMARY = "com.example.action.MORNING_SUMMARY"

    const val EXTRA_SESSION_ID = "extra_session_id"
    const val EXTRA_CLASS_NAME = "extra_class_name"
    const val EXTRA_LOCATION = "extra_location"
    const val EXTRA_START_MINUTE = "extra_start_minute"
    const val EXTRA_LEAD_MINUTES = "extra_lead_minutes"

    private const val MORNING_SUMMARY_REQUEST_CODE = 900_001
    private const val CLASS_SESSION_REQUEST_BASE = 200_000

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
        metadata: AccountMetadata
    ) {
        ensureNotificationChannel(context)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

        // Cancel morning summary first
        cancelMorningSummary(context, alarmManager)

        // Schedule or cancel each class session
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
    }

    fun cancelSessionReminder(context: Context, sessionId: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelSessionReminder(context, alarmManager, sessionId)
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
        var daysUntil = (targetCalendarDay - currentDay + 7) % 7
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

        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentPi = PendingIntent.getActivity(
            context,
            900_010,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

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

        val openAppIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentPi = PendingIntent.getActivity(
            context,
            sessionRequestCode(sessionId),
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(contentPi)
            .build()

        return try {
            NotificationManagerCompat.from(context).notify(sessionRequestCode(sessionId), notification)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    private fun sessionRequestCode(sessionId: Long): Int {
        return CLASS_SESSION_REQUEST_BASE + (sessionId % 50_000L).toInt()
    }
}
