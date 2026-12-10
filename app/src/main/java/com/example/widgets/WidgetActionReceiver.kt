package com.example.widgets

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.example.data.focus.FocusTimerStore
import com.example.data.local.DueTodayDatabase
import com.example.reminders.ClassReminderScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Handles interactive taps directly from DueToday home screen widgets:
 * checking off Canvas assignments, completing personal notes, starting/pausing/resetting
 * the Focus Timer, and manual widget refreshes — all without needing to open the app.
 */
class WidgetActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val pendingResult = goAsync()
        val appContext = context.applicationContext

        CoroutineScope(Dispatchers.IO).launch {
            try {
                when (action) {
                    ACTION_TOGGLE_ITEM -> {
                        val itemId = intent.getStringExtra(EXTRA_ITEM_ID).orEmpty()
                        if (itemId.isNotBlank()) {
                            val dao = DueTodayDatabase.getInstance(appContext).canvasDao()
                            val current = dao.getItemById(itemId)
                            if (current != null) {
                                val nextDone = !current.isDone
                                if (nextDone) {
                                    dao.setLocalCompleted(itemId, true)
                                } else {
                                    dao.setCompletionStatus(
                                        itemId = itemId,
                                        localCompleted = false,
                                        canvasSubmitted = false,
                                        canvasGraded = false
                                    )
                                }
                            }
                        }
                    }

                    ACTION_TOGGLE_NOTE -> {
                        val noteId = intent.getLongExtra(EXTRA_NOTE_ID, -1L)
                        if (noteId > 0L) {
                            val dao = DueTodayDatabase.getInstance(appContext).personalNoteDao()
                            val current = dao.getNoteById(noteId)
                            if (current != null) {
                                dao.setCompleted(
                                    id = noteId,
                                    completed = !current.isCompleted,
                                    updatedAtMillis = System.currentTimeMillis()
                                )
                            }
                        }
                    }

                    ACTION_FOCUS_TOGGLE -> {
                        val now = System.currentTimeMillis()
                        val store = FocusTimerStore(appContext)
                        store.completeRunningSessionIfDue(now)
                        val current = store.loadState(now)
                        if (current.isRunning) {
                            val remaining = current.endAtEpochMillis
                                ?.let { (it - now).coerceAtLeast(0L) }
                                ?: current.remainingMillis
                            val paused = current.copy(
                                remainingMillis = remaining,
                                endAtEpochMillis = null,
                                isRunning = false
                            )
                            store.saveState(paused, now)
                            ClassReminderScheduler.cancelFocusTimerEnd(appContext)
                        } else {
                            val remaining = if (current.remainingMillis >= 1_000L) {
                                current.remainingMillis
                            } else {
                                current.currentConfiguredMinutes * 60_000L
                            }
                            val total = if (current.remainingMillis >= 1_000L && current.totalDurationMillis >= remaining) {
                                current.totalDurationMillis
                            } else {
                                current.currentConfiguredMinutes * 60_000L
                            }
                            val endAt = now + remaining
                            val started = current.copy(
                                totalDurationMillis = total,
                                remainingMillis = remaining,
                                endAtEpochMillis = endAt,
                                isRunning = true
                            )
                            store.saveState(started, now)
                            ClassReminderScheduler.scheduleFocusTimerEnd(
                                context = appContext,
                                endAtMillis = endAt,
                                modeName = started.mode.name,
                                taskTitle = started.linkedTaskTitle
                            )
                        }
                    }

                    ACTION_FOCUS_RESET -> {
                        val now = System.currentTimeMillis()
                        val store = FocusTimerStore(appContext)
                        val current = store.loadState(now)
                        val freshMs = current.currentConfiguredMinutes * 60_000L
                        val reset = current.copy(
                            totalDurationMillis = freshMs,
                            remainingMillis = freshMs,
                            endAtEpochMillis = null,
                            isRunning = false
                        )
                        store.saveState(reset, now)
                        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
                    }

                    ACTION_REFRESH_ALL -> Unit
                }

                DueTodayWidgetUpdater.refreshAllNow(appContext)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_TOGGLE_ITEM = "com.example.widgets.ACTION_TOGGLE_ITEM"
        const val ACTION_TOGGLE_NOTE = "com.example.widgets.ACTION_TOGGLE_NOTE"
        const val ACTION_FOCUS_TOGGLE = "com.example.widgets.ACTION_FOCUS_TOGGLE"
        const val ACTION_FOCUS_RESET = "com.example.widgets.ACTION_FOCUS_RESET"
        const val ACTION_REFRESH_ALL = "com.example.widgets.ACTION_REFRESH_ALL"

        const val EXTRA_ITEM_ID = "extra_item_id"
        const val EXTRA_NOTE_ID = "extra_note_id"
    }
}
