package com.example.reminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.example.data.focus.FocusTimerStore
import com.example.data.local.DueTodayDatabase
import com.example.data.security.SecureCredentialsStore
import com.example.ui.focus.FocusMode
import com.example.ui.util.DueDateFormatter
import com.example.widgets.DueTodayWidgetUpdater
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Receives scheduled class reminders, morning class summaries, Canvas due-date alerts,
 * and personal note reminders, posting notifications and re-scheduling recurring alarms.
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

                    ClassReminderScheduler.ACTION_ASSIGNMENT_REMINDER -> {
                        val itemId = intent.getStringExtra(ClassReminderScheduler.EXTRA_ITEM_ID).orEmpty()
                        if (itemId.isNotBlank() && metadata.assignmentRemindersEnabled) {
                            val currentItem = db.canvasDao().getItemById(itemId)
                            if (currentItem != null && !currentItem.isDone) {
                                ClassReminderScheduler.postAssignmentDueNotification(
                                    context = appContext,
                                    itemId = currentItem.id,
                                    title = currentItem.title,
                                    courseName = currentItem.courseName,
                                    dueAtMillis = currentItem.dueAtMillis ?: 0L
                                )
                            }
                        }
                    }

                    ClassReminderScheduler.ACTION_NOTE_REMINDER -> {
                        val noteId = intent.getLongExtra(ClassReminderScheduler.EXTRA_NOTE_ID, -1L)
                        if (noteId > 0L) {
                            val currentNote = db.personalNoteDao().getNoteById(noteId)
                            if (currentNote != null && !currentNote.isCompleted) {
                                val scheduleLine = if (NoteReminderSchedule.isDailyRecurring(currentNote)) {
                                    NoteReminderSchedule.formatNoteScheduleSummary(currentNote)
                                } else {
                                    null
                                }
                                val notifBody = when {
                                    currentNote.body.isNotBlank() && scheduleLine != null ->
                                        "$scheduleLine\n${currentNote.body.trim()}"
                                    currentNote.body.isNotBlank() -> currentNote.body
                                    scheduleLine != null -> scheduleLine
                                    else -> ""
                                }
                                ClassReminderScheduler.postPersonalNoteNotification(
                                    context = appContext,
                                    noteId = currentNote.id,
                                    title = currentNote.title,
                                    body = notifBody
                                )
                                if (NoteReminderSchedule.isDailyRecurring(currentNote)) {
                                    val nextTrigger = NoteReminderSchedule.computeNextTriggerMillis(
                                        note = currentNote,
                                        nowMillis = System.currentTimeMillis() + 5_000L
                                    )
                                    if (nextTrigger != null && nextTrigger != currentNote.remindAtMillis) {
                                        db.personalNoteDao().upsertNote(
                                            currentNote.copy(remindAtMillis = nextTrigger)
                                        )
                                    }
                                }
                            }
                        }
                    }

                    ClassReminderScheduler.ACTION_FOCUS_TIMER_END -> {
                        val focusStore = FocusTimerStore(appContext)
                        val result = focusStore.completeRunningSessionIfDue()
                        if (result != null) {
                            ClassReminderScheduler.postFocusTimerCompleteNotification(
                                context = appContext,
                                wasFocusSession = result.completedMode == FocusMode.FOCUS,
                                durationMinutes = result.completedMinutes,
                                taskTitle = result.taskTitle
                            )
                            val nextAnchor = result.nextState.endAtEpochMillis
                            if (result.nextState.isRunning && nextAnchor != null) {
                                ClassReminderScheduler.scheduleFocusTimerEnd(
                                    context = appContext,
                                    endAtMillis = nextAnchor,
                                    modeName = result.nextState.mode.name,
                                    taskTitle = result.nextState.linkedTaskTitle
                                )
                            }
                        }
                    }
                }

                // Re-schedule future recurring alarms
                val allSessions = db.classScheduleDao().getAllSessionsOnce()
                val allItems = db.canvasDao().getAllItemsOnce()
                val allNotes = db.personalNoteDao().getAllNotesOnce()
                ClassReminderScheduler.rescheduleAll(
                    context = appContext,
                    sessions = allSessions,
                    metadata = metadata,
                    items = allItems,
                    notes = allNotes
                )
                DueTodayWidgetUpdater.refreshAllNow(appContext)
            } finally {
                pendingResult.finish()
            }
        }
    }
}
