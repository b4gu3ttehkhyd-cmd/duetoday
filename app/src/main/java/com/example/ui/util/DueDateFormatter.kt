package com.example.ui.util

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs

enum class DueBucket {
    OVERDUE,
    TODAY,
    TOMORROW,
    THIS_WEEK,
    NEXT_WEEK,
    LATER,
    UNDATED
}

enum class ClassLiveStatus {
    HAPPENING_NOW,
    STARTING_SOON,
    UPCOMING,
    FINISHED
}

/**
 * API 24-compatible date, time, countdown, and class-schedule formatting utilities.
 */
object DueDateFormatter {

    fun currentIsoDayOfWeek(nowMillis: Long = System.currentTimeMillis()): Int {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        return calendarDayToIso(cal.get(Calendar.DAY_OF_WEEK))
    }

    fun currentMinuteOfDay(nowMillis: Long = System.currentTimeMillis()): Int {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    }

    fun calendarDayToIso(calendarDayOfWeek: Int): Int = when (calendarDayOfWeek) {
        Calendar.MONDAY -> 1
        Calendar.TUESDAY -> 2
        Calendar.WEDNESDAY -> 3
        Calendar.THURSDAY -> 4
        Calendar.FRIDAY -> 5
        Calendar.SATURDAY -> 6
        Calendar.SUNDAY -> 7
        else -> 1
    }

    fun isoDayToCalendar(isoDayOfWeek: Int): Int = when (isoDayOfWeek) {
        1 -> Calendar.MONDAY
        2 -> Calendar.TUESDAY
        3 -> Calendar.WEDNESDAY
        4 -> Calendar.THURSDAY
        5 -> Calendar.FRIDAY
        6 -> Calendar.SATURDAY
        7 -> Calendar.SUNDAY
        else -> Calendar.MONDAY
    }

    fun shortDayLabel(isoDayOfWeek: Int): String = when (isoDayOfWeek) {
        1 -> "Mon"
        2 -> "Tue"
        3 -> "Wed"
        4 -> "Thu"
        5 -> "Fri"
        6 -> "Sat"
        7 -> "Sun"
        else -> "Mon"
    }

    fun fullDayLabel(isoDayOfWeek: Int): String = when (isoDayOfWeek) {
        1 -> "Monday"
        2 -> "Tuesday"
        3 -> "Wednesday"
        4 -> "Thursday"
        5 -> "Friday"
        6 -> "Saturday"
        7 -> "Sunday"
        else -> "Monday"
    }

    fun formatMinuteOfDay(minuteOfDay: Int): String {
        val clamped = minuteOfDay.coerceIn(0, 1439)
        val hour24 = clamped / 60
        val minute = clamped % 60
        val amPm = if (hour24 < 12) "AM" else "PM"
        val hour12 = when {
            hour24 == 0 -> 12
            hour24 > 12 -> hour24 - 12
            else -> hour24
        }
        return String.format(Locale.US, "%d:%02d %s", hour12, minute, amPm)
    }

    fun formatTimeRange(startMinute: Int, endMinute: Int): String {
        return "${formatMinuteOfDay(startMinute)} – ${formatMinuteOfDay(endMinute)}"
    }

    fun evaluateClassStatusToday(
        startMinute: Int,
        endMinute: Int,
        nowMinute: Int = currentMinuteOfDay()
    ): Pair<ClassLiveStatus, String> {
        return when {
            nowMinute in startMinute until endMinute -> {
                val minsLeft = endMinute - nowMinute
                ClassLiveStatus.HAPPENING_NOW to "Now • ${formatMinutesShort(minsLeft)} left"
            }
            nowMinute < startMinute -> {
                val minsUntil = startMinute - nowMinute
                if (minsUntil <= 45) {
                    ClassLiveStatus.STARTING_SOON to "In ${formatMinutesShort(minsUntil)}"
                } else {
                    ClassLiveStatus.UPCOMING to "In ${formatMinutesShort(minsUntil)}"
                }
            }
            else -> ClassLiveStatus.FINISHED to "Done"
        }
    }

    private fun formatMinutesShort(totalMinutes: Int): String {
        val safe = totalMinutes.coerceAtLeast(1)
        val hours = safe / 60
        val mins = safe % 60
        return when {
            hours == 0 -> "${mins}m"
            mins == 0 -> "${hours}h"
            else -> "${hours}h ${mins}m"
        }
    }

    fun formatHeaderDate(nowMillis: Long = System.currentTimeMillis()): String {
        return SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(Date(nowMillis))
    }

    fun formatTime(epochMillis: Long, isAllDay: Boolean): String {
        if (isAllDay) return "All day"
        return SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date(epochMillis))
    }

    fun formatFullDueDateTime(epochMillis: Long, isAllDay: Boolean): String {
        val datePart = SimpleDateFormat("EEE, MMM d", Locale.getDefault()).format(Date(epochMillis))
        return if (isAllDay) {
            "$datePart • All day"
        } else {
            val timePart = SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date(epochMillis))
            "$datePart • $timePart"
        }
    }

    fun classifyBucket(
        dueAtMillis: Long?,
        isDone: Boolean,
        canvasMissing: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): DueBucket {
        if (dueAtMillis == null) return DueBucket.UNDATED

        val startOfToday = startOfDayMillis(nowMillis)
        val startOfTomorrow = addDaysMillis(startOfToday, 1)
        val startOfDayAfterTomorrow = addDaysMillis(startOfToday, 2)
        val endOfThisWeek = addDaysMillis(startOfToday, 7)
        val endOfNextWeek = addDaysMillis(startOfToday, 14)

        if (!isDone && (canvasMissing || dueAtMillis < nowMillis)) {
            return if (dueAtMillis < startOfToday || dueAtMillis < nowMillis) {
                DueBucket.OVERDUE
            } else {
                DueBucket.TODAY
            }
        }

        return when {
            dueAtMillis < startOfToday -> DueBucket.OVERDUE
            dueAtMillis < startOfTomorrow -> DueBucket.TODAY
            dueAtMillis < startOfDayAfterTomorrow -> DueBucket.TOMORROW
            dueAtMillis < endOfThisWeek -> DueBucket.THIS_WEEK
            dueAtMillis < endOfNextWeek -> DueBucket.NEXT_WEEK
            else -> DueBucket.LATER
        }
    }

    fun isDueTodayCalendarDay(dueAtMillis: Long?, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (dueAtMillis == null) return false
        val startOfToday = startOfDayMillis(nowMillis)
        val startOfTomorrow = addDaysMillis(startOfToday, 1)
        return dueAtMillis in startOfToday until startOfTomorrow
    }

    fun isWithinNextDays(
        dueAtMillis: Long?,
        daysAhead: Int,
        nowMillis: Long = System.currentTimeMillis()
    ): Boolean {
        if (dueAtMillis == null) return false
        val startOfTomorrow = addDaysMillis(startOfDayMillis(nowMillis), 1)
        val limit = addDaysMillis(startOfTomorrow, daysAhead)
        return dueAtMillis in startOfTomorrow until limit
    }

    fun isWithinThisWeek(dueAtMillis: Long?, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (dueAtMillis == null) return false
        val startOfToday = startOfDayMillis(nowMillis)
        val endOfWeek = addDaysMillis(startOfToday, 7)
        return dueAtMillis in nowMillis until endOfWeek
    }

    fun formatCountdownBadge(
        dueAtMillis: Long?,
        isAllDay: Boolean,
        isDone: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        if (dueAtMillis == null) return "No due date"
        if (isDone) return formatTime(dueAtMillis, isAllDay)

        val diffMillis = dueAtMillis - nowMillis
        val absMinutes = abs(diffMillis) / 60_000L
        val absHours = absMinutes / 60L
        val absDays = absHours / 24L

        return when {
            diffMillis < 0 -> when {
                absMinutes < 60 -> "Late ${absMinutes.coerceAtLeast(1)}m"
                absHours < 24 -> "Late ${absHours}h"
                else -> "Late ${absDays}d"
            }
            isAllDay && isDueTodayCalendarDay(dueAtMillis, nowMillis) -> "Due today"
            absMinutes < 60 -> "In ${absMinutes.coerceAtLeast(1)}m"
            absHours < 24 -> {
                val remMin = absMinutes % 60
                if (remMin == 0L) "In ${absHours}h" else "In ${absHours}h ${remMin}m"
            }
            absDays == 1L -> "Tomorrow"
            absDays < 7L -> "In ${absDays}d"
            else -> SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(dueAtMillis))
        }
    }

    fun formatRelativeSyncTime(syncEpochMillis: Long, nowMillis: Long = System.currentTimeMillis()): String {
        if (syncEpochMillis <= 0L) return "never"
        val diffMinutes = ((nowMillis - syncEpochMillis).coerceAtLeast(0L)) / 60_000L
        return when {
            diffMinutes < 1L -> "just now"
            diffMinutes < 60L -> "${diffMinutes}m ago"
            diffMinutes < 1440L -> "${diffMinutes / 60L}h ago"
            else -> SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(syncEpochMillis))
        }
    }

    fun formatPoints(pointsPossible: Double?): String? {
        if (pointsPossible == null || pointsPossible <= 0.0) return null
        return if (pointsPossible % 1.0 == 0.0) {
            "${pointsPossible.toInt()} pts"
        } else {
            String.format(Locale.US, "%.1f pts", pointsPossible)
        }
    }

    fun startOfDayMillis(epochMillis: Long): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = epochMillis
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    fun addDaysMillis(startMillis: Long, days: Int): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = startMillis
            add(Calendar.DAY_OF_YEAR, days)
        }
        return cal.timeInMillis
    }
}
