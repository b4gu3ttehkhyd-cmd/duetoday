package com.example.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.example.data.local.DueTodayDatabase
import com.example.data.security.SecureCredentialsStore
import com.example.ui.util.DueDateFormatter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Receives scheduled class reminder and morning class summary alarms, posts the notification,
 * and schedules the next recurring alarm.
 */
class ClassReminderReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val pendingResult = goAsync()

        CoroutineScope(Dispatchers.IO).launch {
            try {
                val appContext = context.applicationContext
                val db = DueTodayDatabase.getInstance(appContext)
                val store = SecureCredentialsStore(appContext)
                val metadata = store.metadata.value

                when (action) {
                    ClassReminderScheduler.ACTION_CLASS_REMINDER -> {
                        val sessionId = intent.getLongExtra(ClassReminderScheduler.EXTRA_SESSION_ID, -1L)
                        val className = intent.getStringExtra(ClassReminderScheduler.EXTRA_CLASS_NAME).orEmpty()
                        val location = intent.getStringExtra(ClassReminderScheduler.EXTRA_LOCATION).orEmpty()
                        val startMinute = intent.getIntExtra(ClassReminderScheduler.EXTRA_START_MINUTE, 0)
                        val leadMinutes = intent.getIntExtra(ClassReminderScheduler.EXTRA_LEAD_MINUTES, 15)

                        if (className.isNotBlank() && metadata.classRemindersEnabled) {
                            ClassReminderScheduler.postUpcomingClassNotification(
                                context = appContext,
                                sessionId = sessionId,
                                className = className,
                                location = location,
                                startMinuteOfDay = startMinute,
                                minutesBefore = leadMinutes
                            )
                        }
                    }

                    ClassReminderScheduler.ACTION_MORNING_SUMMARY -> {
                        if (metadata.classRemindersEnabled && metadata.morningSummaryEnabled) {
                            val todayIso = DueDateFormatter.currentIsoDayOfWeek()
                            val todaySessions = db.classScheduleDao().getSessionsForDayOnce(todayIso)
                            if (todaySessions.isNotEmpty()) {
                                ClassReminderScheduler.postTodayClassesSummaryNotification(
                                    context = appContext,
                                    todaySessions = todaySessions
                                )
                            }
                        }
                    }
                }

                // Re-schedule future recurring alarms
                val allSessions = db.classScheduleDao().getAllSessionsOnce()
                ClassReminderScheduler.rescheduleAll(appContext, allSessions, metadata)
            } finally {
                pendingResult.finish()
            }
        }
    }
}
