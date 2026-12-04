package com.example.data.focus

import android.content.Context
import android.content.SharedPreferences
import com.example.ui.focus.FocusMode
import com.example.ui.focus.FocusSessionEntry
import com.example.ui.focus.FocusTimerUiState
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

/**
 * Local persistence for Focus Timer configuration, live countdown anchor (`endAtEpochMillis`),
 * and daily session history. Resets daily totals cleanly at midnight.
 */
class FocusTimerStore(context: Context) {

    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Synchronized
    fun clearForAccountSwitch() {
        prefs.edit().clear().commit()
    }

    @Synchronized
    fun loadState(nowMillis: Long = System.currentTimeMillis()): FocusTimerUiState {
        ensureTodayBucket(nowMillis)
        val mode = runCatching {
            FocusMode.valueOf(prefs.getString(KEY_MODE, FocusMode.FOCUS.name) ?: FocusMode.FOCUS.name)
        }.getOrDefault(FocusMode.FOCUS)

        val focusMinutes = prefs.getInt(KEY_FOCUS_MINUTES, 25).coerceIn(5, 120)
        val shortBreakMinutes = prefs.getInt(KEY_SHORT_BREAK_MINUTES, 5).coerceIn(1, 30)
        val longBreakMinutes = prefs.getInt(KEY_LONG_BREAK_MINUTES, 15).coerceIn(5, 60)

        val configuredMinutes = when (mode) {
            FocusMode.FOCUS -> focusMinutes
            FocusMode.SHORT_BREAK -> shortBreakMinutes
            FocusMode.LONG_BREAK -> longBreakMinutes
        }
        val defaultTotal = configuredMinutes * 60_000L
        val totalDurationMillis = prefs.getLong(KEY_TOTAL_DURATION_MS, defaultTotal).coerceAtLeast(60_000L)
        val storedRemaining = prefs.getLong(KEY_REMAINING_MS, totalDurationMillis).coerceIn(0L, totalDurationMillis)
        val isRunning = prefs.getBoolean(KEY_IS_RUNNING, false)
        val endAtEpochMillis = if (prefs.contains(KEY_END_AT_MS)) prefs.getLong(KEY_END_AT_MS, 0L) else null

        val effectiveRemaining = if (isRunning && endAtEpochMillis != null) {
            (endAtEpochMillis - nowMillis).coerceAtLeast(0L)
        } else {
            storedRemaining
        }

        return FocusTimerUiState(
            mode = mode,
            focusMinutes = focusMinutes,
            shortBreakMinutes = shortBreakMinutes,
            longBreakMinutes = longBreakMinutes,
            totalDurationMillis = totalDurationMillis,
            remainingMillis = effectiveRemaining,
            endAtEpochMillis = endAtEpochMillis,
            isRunning = isRunning,
            linkedTaskId = prefs.getString(KEY_LINKED_TASK_ID, null),
            linkedTaskTitle = prefs.getString(KEY_LINKED_TASK_TITLE, "") ?: "",
            linkedCourseName = prefs.getString(KEY_LINKED_COURSE_NAME, "") ?: "",
            completedFocusSessionsToday = prefs.getInt(KEY_COMPLETED_COUNT_TODAY, 0).coerceAtLeast(0),
            focusedMinutesToday = prefs.getInt(KEY_FOCUSED_MINUTES_TODAY, 0).coerceAtLeast(0),
            cyclePosition = prefs.getInt(KEY_CYCLE_POSITION, 0).coerceIn(0, 3),
            recentSessions = readRecentSessions(),
            soundEnabled = prefs.getBoolean(KEY_SOUND_ENABLED, true),
            autoStartBreak = prefs.getBoolean(KEY_AUTO_START_BREAK, false)
        )
    }

    @Synchronized
    fun saveState(state: FocusTimerUiState, nowMillis: Long = System.currentTimeMillis()) {
        ensureTodayBucket(nowMillis)
        val editor = prefs.edit()
            .putString(KEY_MODE, state.mode.name)
            .putInt(KEY_FOCUS_MINUTES, state.focusMinutes)
            .putInt(KEY_SHORT_BREAK_MINUTES, state.shortBreakMinutes)
            .putInt(KEY_LONG_BREAK_MINUTES, state.longBreakMinutes)
            .putLong(KEY_TOTAL_DURATION_MS, state.totalDurationMillis)
            .putLong(KEY_REMAINING_MS, state.remainingMillis)
            .putBoolean(KEY_IS_RUNNING, state.isRunning)
            .putString(KEY_LINKED_TASK_TITLE, state.linkedTaskTitle)
            .putString(KEY_LINKED_COURSE_NAME, state.linkedCourseName)
            .putInt(KEY_COMPLETED_COUNT_TODAY, state.completedFocusSessionsToday)
            .putInt(KEY_FOCUSED_MINUTES_TODAY, state.focusedMinutesToday)
            .putInt(KEY_CYCLE_POSITION, state.cyclePosition)
            .putBoolean(KEY_SOUND_ENABLED, state.soundEnabled)
            .putBoolean(KEY_AUTO_START_BREAK, state.autoStartBreak)
            .putString(KEY_RECENT_SESSIONS_JSON, encodeRecentSessions(state.recentSessions))

        if (state.endAtEpochMillis != null) {
            editor.putLong(KEY_END_AT_MS, state.endAtEpochMillis)
        } else {
            editor.remove(KEY_END_AT_MS)
        }
        if (state.linkedTaskId != null) {
            editor.putString(KEY_LINKED_TASK_ID, state.linkedTaskId)
        } else {
            editor.remove(KEY_LINKED_TASK_ID)
        }
        editor.apply()
    }

    /**
     * Atomically completes the running phase if it has reached or passed `endAtEpochMillis`
     * (guarded by `KEY_LAST_COMPLETED_END_MS` so AlarmReceiver and ViewModel never double-count).
     */
    @Synchronized
    fun completeRunningSessionIfDue(
        nowMillis: Long = System.currentTimeMillis(),
        forceComplete: Boolean = false
    ): CompletionResult? {
        val current = loadState(nowMillis)
        val anchorEnd = current.endAtEpochMillis
        if (!forceComplete) {
            if (!current.isRunning || anchorEnd == null || anchorEnd > nowMillis + 1_000L) {
                return null
            }
            val lastHandledEnd = prefs.getLong(KEY_LAST_COMPLETED_END_MS, 0L)
            if (lastHandledEnd == anchorEnd) {
                return null
            }
            prefs.edit().putLong(KEY_LAST_COMPLETED_END_MS, anchorEnd).apply()
        }

        val completedMode = current.mode
        val durationMins = ((current.totalDurationMillis + 30_000L) / 60_000L).toInt().coerceAtLeast(1)

        var newCompletedToday = current.completedFocusSessionsToday
        var newFocusedMinutes = current.focusedMinutesToday
        var newCycle = current.cyclePosition
        var newRecent = current.recentSessions

        if (completedMode == FocusMode.FOCUS) {
            newCompletedToday += 1
            newFocusedMinutes += durationMins
            newCycle = (current.cyclePosition + 1) % 4
            val entry = FocusSessionEntry(
                id = UUID.randomUUID().toString(),
                mode = FocusMode.FOCUS,
                durationMinutes = durationMins,
                taskTitle = current.linkedTaskTitle.ifBlank { "Focus Session" },
                courseName = current.linkedCourseName,
                completedAtMillis = nowMillis
            )
            newRecent = (listOf(entry) + current.recentSessions).take(12)
        }

        val nextMode = when (completedMode) {
            FocusMode.FOCUS -> if (newCompletedToday % 4 == 0) FocusMode.LONG_BREAK else FocusMode.SHORT_BREAK
            FocusMode.SHORT_BREAK, FocusMode.LONG_BREAK -> FocusMode.FOCUS
        }

        val nextMinutes = when (nextMode) {
            FocusMode.FOCUS -> current.focusMinutes
            FocusMode.SHORT_BREAK -> current.shortBreakMinutes
            FocusMode.LONG_BREAK -> current.longBreakMinutes
        }
        val nextDurationMs = nextMinutes * 60_000L
        val autoStartNext = current.autoStartBreak && nextMode != FocusMode.FOCUS && !forceComplete
        val nextEndAt = if (autoStartNext) nowMillis + nextDurationMs else null

        val updated = current.copy(
            mode = nextMode,
            totalDurationMillis = nextDurationMs,
            remainingMillis = nextDurationMs,
            endAtEpochMillis = nextEndAt,
            isRunning = autoStartNext,
            completedFocusSessionsToday = newCompletedToday,
            focusedMinutesToday = newFocusedMinutes,
            cyclePosition = newCycle,
            recentSessions = newRecent
        )
        saveState(updated, nowMillis)
        return CompletionResult(
            completedMode = completedMode,
            completedMinutes = durationMins,
            taskTitle = current.linkedTaskTitle,
            nextState = updated
        )
    }

    data class CompletionResult(
        val completedMode: FocusMode,
        val completedMinutes: Int,
        val taskTitle: String,
        val nextState: FocusTimerUiState
    )

    private fun ensureTodayBucket(nowMillis: Long) {
        val todayKey = dateKeyFormat(nowMillis)
        val savedKey = prefs.getString(KEY_DATE_KEY, null)
        if (savedKey != todayKey) {
            prefs.edit()
                .putString(KEY_DATE_KEY, todayKey)
                .putInt(KEY_COMPLETED_COUNT_TODAY, 0)
                .putInt(KEY_FOCUSED_MINUTES_TODAY, 0)
                .putInt(KEY_CYCLE_POSITION, 0)
                .remove(KEY_RECENT_SESSIONS_JSON)
                .apply()
        }
    }

    private fun dateKeyFormat(nowMillis: Long): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMillis))
    }

    private fun readRecentSessions(): List<FocusSessionEntry> {
        val raw = prefs.getString(KEY_RECENT_SESSIONS_JSON, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val mode = runCatching {
                        FocusMode.valueOf(obj.optString("mode", FocusMode.FOCUS.name))
                    }.getOrDefault(FocusMode.FOCUS)
                    add(
                        FocusSessionEntry(
                            id = obj.optString("id", UUID.randomUUID().toString()),
                            mode = mode,
                            durationMinutes = obj.optInt("durationMinutes", 25),
                            taskTitle = obj.optString("taskTitle", "Focus Session"),
                            courseName = obj.optString("courseName", ""),
                            completedAtMillis = obj.optLong("completedAtMillis", 0L)
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    private fun encodeRecentSessions(entries: List<FocusSessionEntry>): String {
        val arr = JSONArray()
        entries.take(12).forEach { entry ->
            arr.put(
                JSONObject().apply {
                    put("id", entry.id)
                    put("mode", entry.mode.name)
                    put("durationMinutes", entry.durationMinutes)
                    put("taskTitle", entry.taskTitle)
                    put("courseName", entry.courseName)
                    put("completedAtMillis", entry.completedAtMillis)
                }
            )
        }
        return arr.toString()
    }

    companion object {
        private const val PREFS_NAME = "duetoday_focus_timer"
        private const val KEY_DATE_KEY = "date_key"
        private const val KEY_MODE = "mode"
        private const val KEY_FOCUS_MINUTES = "focus_minutes"
        private const val KEY_SHORT_BREAK_MINUTES = "short_break_minutes"
        private const val KEY_LONG_BREAK_MINUTES = "long_break_minutes"
        private const val KEY_TOTAL_DURATION_MS = "total_duration_ms"
        private const val KEY_REMAINING_MS = "remaining_ms"
        private const val KEY_END_AT_MS = "end_at_ms"
        private const val KEY_IS_RUNNING = "is_running"
        private const val KEY_LINKED_TASK_ID = "linked_task_id"
        private const val KEY_LINKED_TASK_TITLE = "linked_task_title"
        private const val KEY_LINKED_COURSE_NAME = "linked_course_name"
        private const val KEY_COMPLETED_COUNT_TODAY = "completed_count_today"
        private const val KEY_FOCUSED_MINUTES_TODAY = "focused_minutes_today"
        private const val KEY_CYCLE_POSITION = "cycle_position"
        private const val KEY_RECENT_SESSIONS_JSON = "recent_sessions_json"
        private const val KEY_SOUND_ENABLED = "sound_enabled"
        private const val KEY_AUTO_START_BREAK = "auto_start_break"
        private const val KEY_LAST_COMPLETED_END_MS = "last_completed_end_ms"
    }
}
