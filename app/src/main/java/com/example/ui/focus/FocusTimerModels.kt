package com.example.ui.focus

import androidx.compose.runtime.Immutable

enum class FocusMode(
    val label: String,
    val shortLabel: String,
    val defaultMinutes: Int,
    val presets: List<Int>
) {
    FOCUS("Focus Session", "Focus", 25, listOf(15, 25, 45, 60)),
    SHORT_BREAK("Short Break", "Short", 5, listOf(5, 10)),
    LONG_BREAK("Long Break", "Long", 15, listOf(15, 20, 30))
}

@Immutable
data class FocusSessionEntry(
    val id: String,
    val mode: FocusMode,
    val durationMinutes: Int,
    val taskTitle: String,
    val courseName: String,
    val completedAtMillis: Long
)

@Immutable
data class FocusTimerUiState(
    val mode: FocusMode = FocusMode.FOCUS,
    val focusMinutes: Int = 25,
    val shortBreakMinutes: Int = 5,
    val longBreakMinutes: Int = 15,
    val totalDurationMillis: Long = 25 * 60_000L,
    val remainingMillis: Long = 25 * 60_000L,
    val endAtEpochMillis: Long? = null,
    val isRunning: Boolean = false,
    val linkedTaskId: String? = null,
    val linkedTaskTitle: String = "",
    val linkedCourseName: String = "",
    val completedFocusSessionsToday: Int = 0,
    val focusedMinutesToday: Int = 0,
    val cyclePosition: Int = 0,
    val recentSessions: List<FocusSessionEntry> = emptyList(),
    val soundEnabled: Boolean = true,
    val autoStartBreak: Boolean = false
) {
    val progressFraction: Float
        get() {
            if (totalDurationMillis <= 0L) return 0f
            val elapsed = (totalDurationMillis - remainingMillis).coerceIn(0L, totalDurationMillis)
            return (elapsed.toFloat() / totalDurationMillis.toFloat()).coerceIn(0f, 1f)
        }

    val currentConfiguredMinutes: Int
        get() = when (mode) {
            FocusMode.FOCUS -> focusMinutes
            FocusMode.SHORT_BREAK -> shortBreakMinutes
            FocusMode.LONG_BREAK -> longBreakMinutes
        }
}
