package com.example.widgets

import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.example.MainActivity
import com.example.data.focus.FocusTimerStore
import com.example.data.local.DueTodayDatabase
import com.example.reminders.ClassReminderScheduler
import com.example.ui.AppTab
import com.example.ui.focus.FocusMode
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Handles all interactive taps directly from DueToday home screen widgets:
 * checking off Canvas assignments, completing personal notes, starting/pausing/resetting/switching
 * Focus Timer modes, adding +5m, switching Class Timetable days, cycling Deadlines/Notes filters,
 * toggling Grade percentages, and manual widget refreshes — all directly on the home screen.
 */
class WidgetActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val appContext = context.applicationContext

        val effectiveAction = if (action == ACTION_LIST_ITEM_CLICK) {
            intent.getStringExtra(EXTRA_LIST_ACTION).orEmpty()
        } else {
            action
        }
        if (effectiveAction.isBlank()) return

        val widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        )
        val providedToken = intent.getStringExtra(EXTRA_ACTION_TOKEN)

        // Verify widget is actually placed and get its authoritative DueTodayWidgetKind
        val placedWidgets = runCatching { DueTodayWidgetUpdater.getPlacedWidgets(appContext) }.getOrNull()
        val placedKind = placedWidgets?.get(widgetId) ?: return
        val declaredKindId = intent.getStringExtra(EXTRA_WIDGET_KIND).orEmpty()
        if (declaredKindId.isNotBlank() && declaredKindId != placedKind.id) return

        // Enforce that this action is permitted for this exact widget kind (prevents cross-widget abuse)
        if (!isActionAllowedForWidgetKind(effectiveAction, placedKind, isFromListTemplate = action == ACTION_LIST_ITEM_CLICK)) {
            return
        }

        // Handle list-row fill-in clicks that open an app tab (still requires valid owner + exact HMAC token)
        if (action == ACTION_LIST_ITEM_CLICK && effectiveAction == ACTION_OPEN_TAB) {
            val ownerUid = WidgetActionAuth.resolveVerifiedOwnerUid(appContext) ?: return
            val tabName = intent.getStringExtra(EXTRA_TARGET_TAB) ?: AppTab.TODAY.name
            val allowedTab = runCatching { AppTab.valueOf(tabName) }.getOrNull() ?: return
            if (!WidgetActionAuth.verifyAction(
                    context = appContext,
                    ownerUid = ownerUid,
                    appWidgetId = widgetId,
                    kindId = placedKind.id,
                    action = ACTION_OPEN_TAB,
                    targetId = allowedTab.name,
                    providedToken = providedToken
                )
            ) {
                return
            }
            val launchIntent = Intent(appContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra(WidgetRenderer.EXTRA_WIDGET_LAUNCH_TAB, allowedTab.name)
            }
            runCatching { appContext.startActivity(launchIntent) }
            return
        }

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val ownerUid = WidgetActionAuth.resolveVerifiedOwnerUid(appContext)
                if (ownerUid == null) {
                    // Fail closed when signed out: clear any stale widget surface back to signed-out empty state
                    if (effectiveAction == ACTION_REFRESH_ALL) {
                        DueTodayWidgetUpdater.refreshAllNow(appContext)
                    }
                    return@launch
                }

                val targetId = extractTargetIdForAction(effectiveAction, intent) ?: return@launch
                if (!WidgetActionAuth.verifyAction(
                        context = appContext,
                        ownerUid = ownerUid,
                        appWidgetId = widgetId,
                        kindId = placedKind.id,
                        action = effectiveAction,
                        targetId = targetId,
                        providedToken = providedToken
                    )
                ) {
                    return@launch
                }

                when (effectiveAction) {
                    ACTION_TOGGLE_ITEM -> {
                        val itemId = targetId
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

                    ACTION_TOGGLE_NOTE -> {
                        val noteId = targetId.toLongOrNull() ?: return@launch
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

                    ACTION_FOCUS_CYCLE_MODE -> {
                        val now = System.currentTimeMillis()
                        val store = FocusTimerStore(appContext)
                        val current = store.loadState(now)
                        val nextMode = when (current.mode) {
                            FocusMode.FOCUS -> FocusMode.SHORT_BREAK
                            FocusMode.SHORT_BREAK -> FocusMode.LONG_BREAK
                            FocusMode.LONG_BREAK -> FocusMode.FOCUS
                        }
                        val nextMinutes = when (nextMode) {
                            FocusMode.FOCUS -> current.focusMinutes
                            FocusMode.SHORT_BREAK -> current.shortBreakMinutes
                            FocusMode.LONG_BREAK -> current.longBreakMinutes
                        }
                        val nextMs = nextMinutes * 60_000L
                        val switched = current.copy(
                            mode = nextMode,
                            totalDurationMillis = nextMs,
                            remainingMillis = nextMs,
                            endAtEpochMillis = null,
                            isRunning = false
                        )
                        store.saveState(switched, now)
                        ClassReminderScheduler.cancelFocusTimerEnd(appContext)
                    }

                    ACTION_FOCUS_ADD_5M -> {
                        val now = System.currentTimeMillis()
                        val store = FocusTimerStore(appContext)
                        store.completeRunningSessionIfDue(now)
                        val current = store.loadState(now)
                        val deltaMs = 5 * 60_000L
                        val maxMs = 120 * 60_000L
                        if (current.isRunning && current.endAtEpochMillis != null) {
                            val currentRemaining = (current.endAtEpochMillis - now).coerceAtLeast(0L)
                            val nextRemaining = (currentRemaining + deltaMs).coerceAtMost(maxMs)
                            val nextTotal = maxOf(current.totalDurationMillis + deltaMs, nextRemaining).coerceAtMost(maxMs)
                            val nextEndAt = now + nextRemaining
                            val extended = current.copy(
                                totalDurationMillis = nextTotal,
                                remainingMillis = nextRemaining,
                                endAtEpochMillis = nextEndAt
                            )
                            store.saveState(extended, now)
                            ClassReminderScheduler.scheduleFocusTimerEnd(
                                context = appContext,
                                endAtMillis = nextEndAt,
                                modeName = extended.mode.name,
                                taskTitle = extended.linkedTaskTitle
                            )
                        } else {
                            val nextRemaining = (current.remainingMillis + deltaMs).coerceAtMost(maxMs)
                            val nextTotal = maxOf(current.totalDurationMillis + deltaMs, nextRemaining).coerceAtMost(maxMs)
                            val extended = current.copy(
                                totalDurationMillis = nextTotal,
                                remainingMillis = nextRemaining
                            )
                            store.saveState(extended, now)
                        }
                    }

                    ACTION_CLASS_DAY_SHIFT -> {
                        val delta = targetId.toIntOrNull() ?: return@launch
                        WidgetConfigStore.shiftClassDayOffset(
                            context = appContext,
                            appWidgetId = widgetId,
                            delta = delta,
                            nowMillis = System.currentTimeMillis()
                        )
                        DueTodayWidgetUpdater.refreshSingleNow(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.CLASS_SCHEDULE
                        )
                        return@launch
                    }

                    ACTION_CYCLE_DEADLINES_FILTER -> {
                        val current = WidgetConfigStore.loadForWidget(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.DEADLINES_LIST
                        )
                        val allFilters = DeadlinesWidgetFilter.entries
                        val nextIdx = (allFilters.indexOf(current.deadlinesFilter) + 1) % allFilters.size
                        val updated = current.copy(deadlinesFilter = allFilters[nextIdx])
                        WidgetConfigStore.saveForWidget(appContext, widgetId, updated)
                        DueTodayWidgetUpdater.refreshSingleNow(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.DEADLINES_LIST
                        )
                        return@launch
                    }

                    ACTION_CYCLE_NOTES_FILTER -> {
                        val current = WidgetConfigStore.loadForWidget(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.PINNED_NOTES
                        )
                        val allFilters = NotesWidgetFilter.entries
                        val nextIdx = (allFilters.indexOf(current.notesFilter) + 1) % allFilters.size
                        val updated = current.copy(notesFilter = allFilters[nextIdx])
                        WidgetConfigStore.saveForWidget(appContext, widgetId, updated)
                        DueTodayWidgetUpdater.refreshSingleNow(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.PINNED_NOTES
                        )
                        return@launch
                    }

                    ACTION_TOGGLE_GRADES_PCT -> {
                        val current = WidgetConfigStore.loadForWidget(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.GRADES_PULSE
                        )
                        val updated = current.copy(showGradePercentages = !current.showGradePercentages)
                        WidgetConfigStore.saveForWidget(appContext, widgetId, updated)
                        DueTodayWidgetUpdater.refreshSingleNow(
                            appContext,
                            widgetId,
                            DueTodayWidgetKind.GRADES_PULSE
                        )
                        return@launch
                    }

                    ACTION_REFRESH_ALL -> Unit
                    else -> return@launch
                }

                DueTodayWidgetUpdater.refreshAllNow(appContext)
            } finally {
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_LIST_ITEM_CLICK = "com.example.widgets.ACTION_LIST_ITEM_CLICK"
        const val ACTION_TOGGLE_ITEM = "com.example.widgets.ACTION_TOGGLE_ITEM"
        const val ACTION_TOGGLE_NOTE = "com.example.widgets.ACTION_TOGGLE_NOTE"
        const val ACTION_OPEN_TAB = "com.example.widgets.ACTION_OPEN_TAB"
        const val ACTION_FOCUS_TOGGLE = "com.example.widgets.ACTION_FOCUS_TOGGLE"
        const val ACTION_FOCUS_RESET = "com.example.widgets.ACTION_FOCUS_RESET"
        const val ACTION_FOCUS_CYCLE_MODE = "com.example.widgets.ACTION_FOCUS_CYCLE_MODE"
        const val ACTION_FOCUS_ADD_5M = "com.example.widgets.ACTION_FOCUS_ADD_5M"
        const val ACTION_CLASS_DAY_SHIFT = "com.example.widgets.ACTION_CLASS_DAY_SHIFT"
        const val ACTION_CYCLE_DEADLINES_FILTER = "com.example.widgets.ACTION_CYCLE_DEADLINES_FILTER"
        const val ACTION_CYCLE_NOTES_FILTER = "com.example.widgets.ACTION_CYCLE_NOTES_FILTER"
        const val ACTION_TOGGLE_GRADES_PCT = "com.example.widgets.ACTION_TOGGLE_GRADES_PCT"
        const val ACTION_REFRESH_ALL = "com.example.widgets.ACTION_REFRESH_ALL"

        const val EXTRA_LIST_ACTION = "extra_list_action"
        const val EXTRA_ITEM_ID = "extra_item_id"
        const val EXTRA_NOTE_ID = "extra_note_id"
        const val EXTRA_TARGET_TAB = "extra_target_tab"
        const val EXTRA_DAY_DELTA = "extra_day_delta"
        const val EXTRA_WIDGET_KIND = "extra_widget_kind"
        const val EXTRA_ACTION_TOKEN = "extra_action_token"

        internal fun isActionAllowedForWidgetKind(
            action: String,
            kind: DueTodayWidgetKind,
            isFromListTemplate: Boolean
        ): Boolean {
            if (isFromListTemplate) {
                return when (action) {
                    ACTION_TOGGLE_ITEM -> kind == DueTodayWidgetKind.TODAY_OVERVIEW || kind == DueTodayWidgetKind.DEADLINES_LIST
                    ACTION_TOGGLE_NOTE -> kind == DueTodayWidgetKind.PINNED_NOTES
                    ACTION_OPEN_TAB -> kind == DueTodayWidgetKind.CLASS_SCHEDULE || kind == DueTodayWidgetKind.GRADES_PULSE
                    else -> false
                }
            }
            return when (action) {
                ACTION_REFRESH_ALL -> true
                ACTION_FOCUS_TOGGLE, ACTION_FOCUS_RESET, ACTION_FOCUS_CYCLE_MODE, ACTION_FOCUS_ADD_5M ->
                    kind == DueTodayWidgetKind.FOCUS_TIMER
                ACTION_CLASS_DAY_SHIFT -> kind == DueTodayWidgetKind.CLASS_SCHEDULE
                ACTION_CYCLE_DEADLINES_FILTER -> kind == DueTodayWidgetKind.DEADLINES_LIST
                ACTION_CYCLE_NOTES_FILTER -> kind == DueTodayWidgetKind.PINNED_NOTES
                ACTION_TOGGLE_GRADES_PCT -> kind == DueTodayWidgetKind.GRADES_PULSE
                else -> false
            }
        }

        private fun extractTargetIdForAction(action: String, intent: Intent): String? = when (action) {
            ACTION_TOGGLE_ITEM -> intent.getStringExtra(EXTRA_ITEM_ID)?.trim()?.takeIf { it.isNotEmpty() }
            ACTION_TOGGLE_NOTE -> intent.getLongExtra(EXTRA_NOTE_ID, -1L).takeIf { it > 0L }?.toString()
            ACTION_CLASS_DAY_SHIFT -> {
                if (!intent.hasExtra(EXTRA_DAY_DELTA)) return null
                intent.getIntExtra(EXTRA_DAY_DELTA, 0).takeIf { it in -1..1 }?.toString()
            }
            ACTION_FOCUS_TOGGLE,
            ACTION_FOCUS_RESET,
            ACTION_FOCUS_CYCLE_MODE,
            ACTION_FOCUS_ADD_5M,
            ACTION_CYCLE_DEADLINES_FILTER,
            ACTION_CYCLE_NOTES_FILTER,
            ACTION_TOGGLE_GRADES_PCT,
            ACTION_REFRESH_ALL -> ""
            else -> null
        }
    }
}
