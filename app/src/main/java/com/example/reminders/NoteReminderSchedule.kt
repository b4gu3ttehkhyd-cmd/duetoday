package com.example.reminders

import com.example.data.local.PersonalNoteEntity
import com.example.ui.util.DueDateFormatter
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * Pure scheduling and formatting helpers for personal note reminders,
 * supporting both one-time alerts and daily repeating date-range schedules
 * (e.g., Jan 1 to Jan 10 every day at 7:00 AM).
 */
object NoteReminderSchedule {

    private val shortMonthDayFormat = ThreadLocal.withInitial {
        SimpleDateFormat("MMM d", Locale.getDefault())
    }
    private val shortMonthDayYearFormat = ThreadLocal.withInitial {
        SimpleDateFormat("MMM d, yyyy", Locale.getDefault())
    }

    /**
     * Returns true when [note] is configured as a valid daily date-range reminder.
     */
    fun isDailyRange(note: PersonalNoteEntity): Boolean {
        return note.remindRepeatDaily &&
            note.remindAtMillis != null &&
            note.remindEndAtMillis != null
    }

    /**
     * Computes the next future local trigger epoch millis for [note], or null if
     * the note is completed, has no reminder, or all scheduled alerts have passed.
     */
    fun computeNextTriggerMillis(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Long? {
        if (note.isCompleted) return null
        val startMillis = note.remindAtMillis ?: return null

        if (!note.remindRepeatDaily || note.remindEndAtMillis == null) {
            return if (startMillis > nowMillis + 5_000L) startMillis else null
        }

        val startCal = Calendar.getInstance().apply { timeInMillis = startMillis }
        val hour = startCal.get(Calendar.HOUR_OF_DAY)
        val minute = startCal.get(Calendar.MINUTE)

        val startDayMillis = DueDateFormatter.startOfDayMillis(startMillis)
        val endDayMillis = DueDateFormatter.startOfDayMillis(maxOf(startMillis, note.remindEndAtMillis))
        val todayMillis = DueDateFormatter.startOfDayMillis(nowMillis)

        val baseDayMillis = maxOf(startDayMillis, todayMillis)
        if (baseDayMillis > endDayMillis) return null

        val candidate = Calendar.getInstance().apply {
            timeInMillis = baseDayMillis
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }

        if (candidate.timeInMillis <= nowMillis + 5_000L) {
            candidate.add(Calendar.DAY_OF_YEAR, 1)
            candidate.set(Calendar.HOUR_OF_DAY, hour)
            candidate.set(Calendar.MINUTE, minute)
            candidate.set(Calendar.SECOND, 0)
            candidate.set(Calendar.MILLISECOND, 0)
        }

        val candidateDayMillis = DueDateFormatter.startOfDayMillis(candidate.timeInMillis)
        return if (candidateDayMillis <= endDayMillis) candidate.timeInMillis else null
    }

    /**
     * Returns true when an incomplete note has a reminder whose final scheduled trigger has passed.
     */
    fun isReminderPast(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Boolean {
        if (note.isCompleted || note.remindAtMillis == null) return false
        return computeNextTriggerMillis(note, nowMillis) == null
    }

    /**
     * Inclusive number of days in a daily reminder range (at least 1).
     */
    fun totalDaysInRange(startMillis: Long, endMillis: Long): Int {
        val startDay = DueDateFormatter.startOfDayMillis(startMillis)
        val endDay = DueDateFormatter.startOfDayMillis(maxOf(startMillis, endMillis))
        val diffDays = TimeUnit.MILLISECONDS.toDays(endDay - startDay + TimeUnit.HOURS.toMillis(12))
        return (diffDays + 1L).coerceAtLeast(1L).toInt()
    }

    /**
     * Number of remaining scheduled notifications (including the next upcoming one) for a daily range.
     */
    fun remainingAlertsCount(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Int {
        val next = computeNextTriggerMillis(note, nowMillis) ?: return 0
        val endMillis = note.remindEndAtMillis ?: return 1
        if (!note.remindRepeatDaily) return 1
        return totalDaysInRange(next, endMillis)
    }

    /**
     * Compact label for note cards, widgets, and list rows.
     * Examples:
     * - One-time: "Fri, Jan 1 • 7:00 AM"
     * - Daily range: "Daily • Jan 1 – Jan 10 • 7:00 AM"
     */
    fun formatCompactBadge(note: PersonalNoteEntity): String? {
        val startMillis = note.remindAtMillis ?: return null
        if (!isDailyRange(note)) {
            return DueDateFormatter.formatFullDueDateTime(startMillis, isAllDay = false)
        }
        val endMillis = maxOf(startMillis, note.remindEndAtMillis ?: startMillis)
        val rangeText = formatDateRange(startMillis, endMillis, includeYearIfNeeded = false)
        val timeText = DueDateFormatter.formatTime(startMillis, isAllDay = false)
        return "Daily • $rangeText • $timeText"
    }

    /**
     * Human-readable date range label (e.g., "Jan 1 – Jan 10" or "Dec 28, 2026 – Jan 10, 2027").
     */
    fun formatDateRange(
        startMillis: Long,
        endMillis: Long,
        includeYearIfNeeded: Boolean = true
    ): String {
        val safeEnd = maxOf(startMillis, endMillis)
        val startCal = Calendar.getInstance().apply { timeInMillis = startMillis }
        val endCal = Calendar.getInstance().apply { timeInMillis = safeEnd }
        val nowCal = Calendar.getInstance()

        val sameDay = startCal.get(Calendar.YEAR) == endCal.get(Calendar.YEAR) &&
            startCal.get(Calendar.DAY_OF_YEAR) == endCal.get(Calendar.DAY_OF_YEAR)
        val showYear = includeYearIfNeeded && (
            startCal.get(Calendar.YEAR) != endCal.get(Calendar.YEAR) ||
                startCal.get(Calendar.YEAR) != nowCal.get(Calendar.YEAR)
            )
        val fmt = if (showYear) shortMonthDayYearFormat.get()!! else shortMonthDayFormat.get()!!
        val startLabel = fmt.format(Date(startMillis))
        if (sameDay) return startLabel
        val endLabel = fmt.format(Date(safeEnd))
        return "$startLabel – $endLabel"
    }

    /**
     * Formats a single date with year when it differs from the current year.
     */
    fun formatPickerDateLabel(epochMillis: Long): String {
        val cal = Calendar.getInstance().apply { timeInMillis = epochMillis }
        val nowCal = Calendar.getInstance()
        return if (cal.get(Calendar.YEAR) != nowCal.get(Calendar.YEAR)) {
            SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(Date(epochMillis))
        } else {
            SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(Date(epochMillis))
        }
    }

    /**
     * Aligns [endMillis] so its wall-clock time-of-day matches [startMillis] (preserving end's calendar date).
     */
    fun alignEndDateWithStartTime(startMillis: Long, endMillis: Long): Long {
        val startCal = Calendar.getInstance().apply { timeInMillis = startMillis }
        val endCal = Calendar.getInstance().apply {
            timeInMillis = endMillis
            set(Calendar.HOUR_OF_DAY, startCal.get(Calendar.HOUR_OF_DAY))
            set(Calendar.MINUTE, startCal.get(Calendar.MINUTE))
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return maxOf(startMillis, endCal.timeInMillis)
    }
}
