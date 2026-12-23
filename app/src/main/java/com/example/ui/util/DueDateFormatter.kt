package com.example.ui.util

import com.example.data.local.AcademicItemEntity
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

    private val localCalendar = ThreadLocal.withInitial { Calendar.getInstance() }
    private val headerDateFormat = ThreadLocal.withInitial { SimpleDateFormat("EEEE, MMM d", Locale.getDefault()) }
    private val timeFormat = ThreadLocal.withInitial { SimpleDateFormat("h:mm a", Locale.getDefault()) }
    private val fullDateFormat = ThreadLocal.withInitial { SimpleDateFormat("EEE, MMM d", Locale.getDefault()) }
    private val shortMonthDayFormat = ThreadLocal.withInitial { SimpleDateFormat("MMM d", Locale.getDefault()) }

    private data class DayBounds(
        val timeZoneId: String,
        val startOfToday: Long,
        val startOfTomorrow: Long,
        val startOfDayAfterTomorrow: Long,
        val endOfThisWeek: Long,
        val endOfNextWeek: Long
    )

    @Volatile
    private var cachedDayBounds: DayBounds? = null

    private fun getDayBounds(nowMillis: Long): DayBounds {
        val tzId = java.util.TimeZone.getDefault().id
        val existing = cachedDayBounds
        if (existing != null &&
            existing.timeZoneId == tzId &&
            nowMillis >= existing.startOfToday &&
            nowMillis < existing.startOfTomorrow
        ) {
            return existing
        }
        val startOfToday = startOfDayMillis(nowMillis)
        val computed = DayBounds(
            timeZoneId = tzId,
            startOfToday = startOfToday,
            startOfTomorrow = addDaysMillis(startOfToday, 1),
            startOfDayAfterTomorrow = addDaysMillis(startOfToday, 2),
            endOfThisWeek = addDaysMillis(startOfToday, 7),
            endOfNextWeek = addDaysMillis(startOfToday, 14)
        )
        cachedDayBounds = computed
        return computed
    }

    fun currentIsoDayOfWeek(nowMillis: Long = System.currentTimeMillis()): Int {
        val cal = localCalendar.get()!!
        cal.timeInMillis = nowMillis
        return calendarDayToIso(cal.get(Calendar.DAY_OF_WEEK))
    }

    fun currentMinuteOfDay(nowMillis: Long = System.currentTimeMillis()): Int {
        val cal = localCalendar.get()!!
        cal.timeInMillis = nowMillis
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
                ClassLiveStatus.HAPPENING_NOW to "Now, ${formatMinutesShort(minsLeft)} left"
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
        return headerDateFormat.get()!!.format(Date(nowMillis))
    }

    fun formatTime(epochMillis: Long, isAllDay: Boolean): String {
        if (isAllDay) return "All day"
        return timeFormat.get()!!.format(Date(epochMillis))
    }

    fun formatFullDueDateTime(epochMillis: Long, isAllDay: Boolean): String {
        val date = Date(epochMillis)
        val datePart = fullDateFormat.get()!!.format(date)
        return if (isAllDay) {
            "$datePart, All day"
        } else {
            val timePart = timeFormat.get()!!.format(date)
            "$datePart, $timePart"
        }
    }

    fun isItemPastDue(item: AcademicItemEntity, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (item.isDone) return false
        if (item.itemType == "EVENT") return false
        val dueAtMillis = item.dueAtMillis ?: return false
        return if (item.isAllDay) {
            dueAtMillis < getDayBounds(nowMillis).startOfToday
        } else {
            dueAtMillis < nowMillis
        }
    }

    fun isItemMissingOnly(item: AcademicItemEntity): Boolean =
        item.canvasMissing && !item.canvasGraded && !item.isDone

    fun isItemGradedMissing(item: AcademicItemEntity): Boolean =
        item.canvasMissing && item.canvasGraded && !item.isDone

    fun isItemLate(item: AcademicItemEntity, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (item.isDone) {
            return item.canvasLate && !item.canvasMissing
        }
        if (item.canvasMissing) return false
        return item.canvasLate || isItemPastDue(item, nowMillis)
    }

    fun classifyBucket(
        dueAtMillis: Long?,
        isDone: Boolean,
        canvasMissing: Boolean,
        nowMillis: Long = System.currentTimeMillis(),
        isAllDay: Boolean = false,
        itemType: String? = null
    ): DueBucket {
        if (dueAtMillis == null) {
            return if (!isDone && canvasMissing) DueBucket.OVERDUE else DueBucket.UNDATED
        }

        val bounds = getDayBounds(nowMillis)
        if (!isDone && canvasMissing) return DueBucket.OVERDUE
        if (!isDone && itemType != "EVENT") {
            if (if (isAllDay) dueAtMillis < bounds.startOfToday else dueAtMillis < nowMillis) {
                return DueBucket.OVERDUE
            }
        }

        return when {
            dueAtMillis < bounds.startOfToday -> if (itemType == "EVENT" && !canvasMissing) DueBucket.TODAY else DueBucket.OVERDUE
            dueAtMillis < bounds.startOfTomorrow -> DueBucket.TODAY
            dueAtMillis < bounds.startOfDayAfterTomorrow -> DueBucket.TOMORROW
            dueAtMillis < bounds.endOfThisWeek -> DueBucket.THIS_WEEK
            dueAtMillis < bounds.endOfNextWeek -> DueBucket.NEXT_WEEK
            else -> DueBucket.LATER
        }
    }

    fun isDueTodayCalendarDay(dueAtMillis: Long?, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (dueAtMillis == null) return false
        val bounds = getDayBounds(nowMillis)
        return dueAtMillis in bounds.startOfToday until bounds.startOfTomorrow
    }

    fun isWithinNextDays(
        dueAtMillis: Long?,
        daysAhead: Int,
        nowMillis: Long = System.currentTimeMillis()
    ): Boolean {
        if (dueAtMillis == null) return false
        val bounds = getDayBounds(nowMillis)
        val limit = addDaysMillis(bounds.startOfTomorrow, daysAhead)
        return dueAtMillis in bounds.startOfTomorrow until limit
    }

    fun isWithinThisWeek(dueAtMillis: Long?, nowMillis: Long = System.currentTimeMillis()): Boolean {
        if (dueAtMillis == null) return false
        val bounds = getDayBounds(nowMillis)
        return dueAtMillis in nowMillis until bounds.endOfThisWeek
    }

    fun formatCountdownBadge(
        dueAtMillis: Long?,
        isAllDay: Boolean,
        isDone: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        if (dueAtMillis == null || dueAtMillis <= 0L) return "No due date"
        if (isDone) return formatTime(dueAtMillis, isAllDay)
        if (isAllDay && isDueTodayCalendarDay(dueAtMillis, nowMillis)) return "Due today"

        val diffMillis = dueAtMillis - nowMillis
        val safeAbsDiff = if (diffMillis == Long.MIN_VALUE) Long.MAX_VALUE else abs(diffMillis)
        val absMinutes = safeAbsDiff / 60_000L
        val absHours = absMinutes / 60L
        val absDays = absHours / 24L

        return when {
            diffMillis < 0 -> when {
                absMinutes < 60 -> "Late ${absMinutes.coerceAtLeast(1)}m"
                absHours < 24 -> "Late ${absHours}h"
                else -> "Late ${absDays}d"
            }
            absMinutes < 60 -> "In ${absMinutes.coerceAtLeast(1)}m"
            absHours < 24 -> {
                val remMin = absMinutes % 60
                if (remMin == 0L) "In ${absHours}h" else "In ${absHours}h ${remMin}m"
            }
            absDays == 1L -> "Tomorrow"
            absDays < 7L -> "In ${absDays}d"
            else -> shortMonthDayFormat.get()!!.format(Date(dueAtMillis))
        }
    }

    fun formatRelativeSyncTime(syncEpochMillis: Long, nowMillis: Long = System.currentTimeMillis()): String {
        if (syncEpochMillis <= 0L) return "never"
        val diffMinutes = ((nowMillis - syncEpochMillis).coerceAtLeast(0L)) / 60_000L
        return when {
            diffMinutes < 1L -> "just now"
            diffMinutes == 1L -> "1 min ago"
            diffMinutes < 60L -> "$diffMinutes min ago"
            diffMinutes < 1440L -> "${diffMinutes / 60L}h ago"
            else -> shortMonthDayFormat.get()!!.format(Date(syncEpochMillis))
        }
    }

    fun formatUpdatedAgoLabel(syncEpochMillis: Long, nowMillis: Long = System.currentTimeMillis()): String {
        if (syncEpochMillis <= 0L) return "Not synced yet"
        return "Updated ${formatRelativeSyncTime(syncEpochMillis, nowMillis)}"
    }

    fun formatRelativeDuePhrase(
        dueAtMillis: Long?,
        isAllDay: Boolean,
        isDone: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        if (dueAtMillis == null || dueAtMillis <= 0L) return "No due date"
        val bounds = getDayBounds(nowMillis)
        val timeText = formatTime(dueAtMillis, isAllDay)
        if (isDone) {
            return when {
                dueAtMillis in bounds.startOfToday until bounds.startOfTomorrow ->
                    if (isAllDay) "today" else "today $timeText"
                dueAtMillis in bounds.startOfTomorrow until bounds.startOfDayAfterTomorrow ->
                    if (isAllDay) "tomorrow" else "tomorrow $timeText"
                else -> shortMonthDayFormat.get()!!.format(Date(dueAtMillis))
            }
        }
        val diffMillis = dueAtMillis - nowMillis
        if (diffMillis < 0L) {
            if (isAllDay && dueAtMillis >= bounds.startOfToday) return "due today"
            val absMins = (abs(diffMillis) / 60_000L).coerceAtLeast(1L)
            val absHrs = absMins / 60L
            val absDays = absHrs / 24L
            return when {
                absMins < 60L -> "overdue by ${absMins}m"
                absHrs < 24L -> if (absHrs == 1L) "overdue by 1 hour" else "overdue by $absHrs hours"
                absDays == 1L -> "overdue by 1 day"
                else -> "overdue by $absDays days"
            }
        }
        if (dueAtMillis in bounds.startOfTomorrow until bounds.startOfDayAfterTomorrow) {
            return if (isAllDay) "due tomorrow" else "due tomorrow $timeText"
        }
        val mins = (diffMillis / 60_000L).coerceAtLeast(1L)
        val hrs = mins / 60L
        val days = hrs / 24L
        return when {
            mins < 60L -> "due in ${mins}m"
            hrs < 24L -> if (hrs == 1L) "due in 1 hour" else "due in $hrs hours"
            days < 7L -> if (days == 1L) "due in 1 day" else "due in $days days"
            else -> "due ${shortMonthDayFormat.get()!!.format(Date(dueAtMillis))}"
        }
    }

    fun formatDueDateWithRelative(
        dueAtMillis: Long?,
        isAllDay: Boolean,
        isDone: Boolean,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        if (dueAtMillis == null || dueAtMillis <= 0L) return "No due date"
        val base = formatFullDueDateTime(dueAtMillis, isAllDay)
        val rel = formatRelativeDuePhrase(dueAtMillis, isAllDay, isDone, nowMillis)
        return if (isDone || rel.isBlank()) base else "$base · $rel"
    }

    fun formatFileSize(bytes: Long?): String {
        if (bytes == null || bytes <= 0L) return ""
        return when {
            bytes < 1024L -> "$bytes B"
            bytes < 1024L * 1024L -> String.format(Locale.US, "%.0f KB", bytes / 1024.0)
            else -> String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
        }
    }

    fun formatPoints(pointsPossible: Double?): String? {
        if (pointsPossible == null || pointsPossible.isNaN() || pointsPossible.isInfinite() || pointsPossible <= 0.0 || pointsPossible > 100_000.0) {
            return null
        }
        return if (pointsPossible % 1.0 == 0.0) {
            "${pointsPossible.toInt()} pts"
        } else {
            String.format(Locale.US, "%.1f pts", pointsPossible)
        }
    }

    data class AssignmentGradeDisplay(
        val primaryText: String,
        val secondaryText: String?,
        val compactBadge: String
    )

    private fun formatNumberCompact(value: Double): String {
        val rounded = kotlin.math.round(value * 100.0) / 100.0
        return if (rounded % 1.0 == 0.0) {
            rounded.toLong().toString()
        } else if ((rounded * 10.0) % 1.0 == 0.0) {
            String.format(Locale.US, "%.1f", rounded)
        } else {
            String.format(Locale.US, "%.2f", rounded)
        }
    }

    private fun normalizeGradeLabel(raw: String?): String? {
        val trimmed = raw?.trim().orEmpty()
        if (trimmed.isEmpty()) return null
        return when (trimmed.lowercase(Locale.US)) {
            "complete" -> "Complete"
            "incomplete" -> "Incomplete"
            "ex" -> "Excused"
            else -> trimmed
        }
    }

    fun formatAssignmentGrade(
        score: Double?,
        pointsPossible: Double?,
        grade: String?
    ): AssignmentGradeDisplay? {
        val validScore = score?.takeIf { !it.isNaN() && !it.isInfinite() && it >= 0.0 }
        val validPossible = pointsPossible?.takeIf { !it.isNaN() && !it.isInfinite() && it > 0.0 }
        val cleanGrade = normalizeGradeLabel(grade)

        if (validScore != null && validPossible != null) {
            val scoreStr = formatNumberCompact(validScore)
            val possibleStr = formatNumberCompact(validPossible)
            val fraction = "$scoreStr / $possibleStr"
            val compactFraction = "$scoreStr/$possibleStr"
            val pctVal = (validScore / validPossible) * 100.0
            val pctStr = "${formatNumberCompact(kotlin.math.round(pctVal * 10.0) / 10.0)}%"
            val gradeDuplicatesScore = cleanGrade != null &&
                (cleanGrade == scoreStr || cleanGrade.toDoubleOrNull()?.let { abs(it - validScore) < 0.005 } == true)
            val gradeDuplicatesPct = cleanGrade != null &&
                cleanGrade.removeSuffix("%").trim().toDoubleOrNull()?.let { abs(it - pctVal) < 0.2 } == true

            val secondary = when {
                cleanGrade != null && !gradeDuplicatesScore && !gradeDuplicatesPct -> "$cleanGrade ($pctStr)"
                cleanGrade != null && gradeDuplicatesPct -> cleanGrade
                else -> pctStr
            }
            val compact = when {
                cleanGrade != null && !gradeDuplicatesScore && !gradeDuplicatesPct -> "$compactFraction ($cleanGrade)"
                validScore > 0.0 -> "$compactFraction ($pctStr)"
                else -> compactFraction
            }
            return AssignmentGradeDisplay(
                primaryText = fraction,
                secondaryText = secondary,
                compactBadge = compact
            )
        }

        if (validScore != null) {
            val scoreStr = formatNumberCompact(validScore)
            val gradeDuplicatesScore = cleanGrade != null &&
                (cleanGrade == scoreStr || cleanGrade.toDoubleOrNull()?.let { abs(it - validScore) < 0.005 } == true)
            val primary = if (cleanGrade != null && !gradeDuplicatesScore) cleanGrade else "$scoreStr pts"
            val secondary = if (cleanGrade != null && !gradeDuplicatesScore) "$scoreStr pts" else null
            return AssignmentGradeDisplay(
                primaryText = primary,
                secondaryText = secondary,
                compactBadge = primary
            )
        }

        if (cleanGrade != null) {
            return AssignmentGradeDisplay(
                primaryText = cleanGrade,
                secondaryText = null,
                compactBadge = cleanGrade
            )
        }

        return null
    }

    fun formatShortDateTime(epochMillis: Long): String {
        val date = Date(epochMillis)
        val datePart = shortMonthDayFormat.get()!!.format(date)
        val timePart = timeFormat.get()!!.format(date)
        return "$datePart, $timePart"
    }

    fun startOfDayMillis(epochMillis: Long): Long {
        val cal = localCalendar.get()!!
        cal.timeInMillis = epochMillis
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    fun addDaysMillis(startMillis: Long, days: Int): Long {
        val cal = localCalendar.get()!!
        cal.timeInMillis = startMillis
        cal.add(Calendar.DAY_OF_YEAR, days)
        return cal.timeInMillis
    }
}
