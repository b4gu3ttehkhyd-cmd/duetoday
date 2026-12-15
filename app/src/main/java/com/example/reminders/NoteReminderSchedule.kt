package com.example.reminders

import com.example.data.local.PersonalNoteEntity
import com.example.ui.util.DueDateFormatter
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.regex.Pattern

data class ParsedNoteReminder(
    val remindAtMillis: Long,
    val recurrence: String?,
    val startMillis: Long?,
    val endMillis: Long?,
    val minuteOfDay: Int,
    val previewLabel: String
)

object NoteReminderSchedule {
    const val RECURRENCE_NONE = "NONE"
    const val RECURRENCE_DAILY = "DAILY"

    private val MONTH_MAP = mapOf(
        "jan" to Calendar.JANUARY, "january" to Calendar.JANUARY,
        "feb" to Calendar.FEBRUARY, "february" to Calendar.FEBRUARY,
        "mar" to Calendar.MARCH, "march" to Calendar.MARCH,
        "apr" to Calendar.APRIL, "april" to Calendar.APRIL,
        "may" to Calendar.MAY,
        "jun" to Calendar.JUNE, "june" to Calendar.JUNE,
        "jul" to Calendar.JULY, "july" to Calendar.JULY,
        "aug" to Calendar.AUGUST, "august" to Calendar.AUGUST,
        "sep" to Calendar.SEPTEMBER, "sept" to Calendar.SEPTEMBER, "september" to Calendar.SEPTEMBER,
        "oct" to Calendar.OCTOBER, "october" to Calendar.OCTOBER,
        "nov" to Calendar.NOVEMBER, "november" to Calendar.NOVEMBER,
        "dec" to Calendar.DECEMBER, "december" to Calendar.DECEMBER
    )

    private data class ParsedDateToken(
        val startIndex: Int,
        val endIndex: Int,
        val year: Int,
        val monthZeroBased: Int,
        val dayOfMonth: Int,
        val explicitYear: Boolean,
        val fromRelativeDay: Boolean = false
    )

    fun isDailyRecurring(note: PersonalNoteEntity): Boolean =
        isDailyRecurrence(note.reminderRecurrence) &&
            (note.reminderMinuteOfDay != null || note.remindAtMillis != null || note.reminderStartMillis != null)

    fun isDailyRecurrence(recurrence: String?): Boolean =
        recurrence?.trim()?.equals(RECURRENCE_DAILY, ignoreCase = true) == true

    fun normalizeRecurrenceOrNull(recurrence: String?): String? =
        if (isDailyRecurrence(recurrence)) RECURRENCE_DAILY else null

    fun resolveMinuteOfDay(
        remindAtMillis: Long?,
        startMillis: Long?,
        minuteOfDay: Int?
    ): Int? {
        if (minuteOfDay != null) return minuteOfDay.coerceIn(0, 1439)
        val anchor = startMillis ?: remindAtMillis ?: return null
        val cal = Calendar.getInstance().apply { timeInMillis = anchor }
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
    }

    fun combineDateAndMinute(dateMillis: Long, minuteOfDay: Int): Long {
        val safeMinute = minuteOfDay.coerceIn(0, 1439)
        return Calendar.getInstance().apply {
            timeInMillis = dateMillis
            set(Calendar.HOUR_OF_DAY, safeMinute / 60)
            set(Calendar.MINUTE, safeMinute % 60)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    fun startOfDayMillis(dateMillis: Long): Long = Calendar.getInstance().apply {
        timeInMillis = dateMillis
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    fun computeNextTriggerMillis(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Long? {
        if (note.isCompleted) return null
        return computeNextTriggerMillis(
            remindAtMillis = note.remindAtMillis,
            recurrence = note.reminderRecurrence,
            startMillis = note.reminderStartMillis,
            endMillis = note.reminderEndMillis,
            minuteOfDay = note.reminderMinuteOfDay,
            nowMillis = nowMillis
        )
    }

    fun computeNextTriggerMillis(
        remindAtMillis: Long?,
        recurrence: String?,
        startMillis: Long?,
        endMillis: Long?,
        minuteOfDay: Int?,
        nowMillis: Long = System.currentTimeMillis()
    ): Long? {
        if (!isDailyRecurrence(recurrence)) {
            return remindAtMillis?.takeIf { it > nowMillis + 5_000L }
        }
        val resolvedMinute = resolveMinuteOfDay(remindAtMillis, startMillis, minuteOfDay) ?: return null
        val firstTrigger = (startMillis ?: remindAtMillis ?: nowMillis).let {
            combineDateAndMinute(it, resolvedMinute)
        }
        val lastTrigger = endMillis?.let { combineDateAndMinute(it, resolvedMinute) }
        if (lastTrigger != null && lastTrigger < firstTrigger) {
            return null
        }

        val threshold = nowMillis + 5_000L
        if (firstTrigger > threshold) {
            return if (lastTrigger != null && firstTrigger > lastTrigger) null else firstTrigger
        }

        val candidateCal = Calendar.getInstance().apply {
            timeInMillis = combineDateAndMinute(nowMillis, resolvedMinute)
            if (timeInMillis <= threshold) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        val candidateMillis = candidateCal.timeInMillis
        if (candidateMillis < firstTrigger) {
            return if (lastTrigger != null && firstTrigger > lastTrigger) null else firstTrigger
        }
        return if (lastTrigger != null && candidateMillis > lastTrigger) null else candidateMillis
    }

    fun isReminderPast(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Boolean {
        if (note.isCompleted) return false
        if (isDailyRecurring(note)) {
            val resolvedMinute = resolveMinuteOfDay(
                note.remindAtMillis,
                note.reminderStartMillis,
                note.reminderMinuteOfDay
            ) ?: return false
            val endMillis = note.reminderEndMillis ?: return false
            val finalTrigger = combineDateAndMinute(endMillis, resolvedMinute)
            return finalTrigger < nowMillis
        }
        val remindAt = note.remindAtMillis ?: return false
        return remindAt < nowMillis
    }

    fun effectiveDisplayTriggerMillis(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): Long? {
        if (!isDailyRecurring(note)) return note.remindAtMillis
        val next = computeNextTriggerMillis(
            remindAtMillis = note.remindAtMillis,
            recurrence = note.reminderRecurrence,
            startMillis = note.reminderStartMillis,
            endMillis = note.reminderEndMillis,
            minuteOfDay = note.reminderMinuteOfDay,
            nowMillis = nowMillis
        )
        if (next != null) return next
        val resolvedMinute = resolveMinuteOfDay(note.remindAtMillis, note.reminderStartMillis, note.reminderMinuteOfDay)
        val end = note.reminderEndMillis
        if (resolvedMinute != null && end != null) {
            return combineDateAndMinute(end, resolvedMinute)
        }
        return note.remindAtMillis ?: note.reminderStartMillis
    }

    fun formatScheduleSummary(
        remindAtMillis: Long?,
        recurrence: String?,
        startMillis: Long?,
        endMillis: Long?,
        minuteOfDay: Int?,
        nowMillis: Long = System.currentTimeMillis()
    ): String? {
        if (isDailyRecurrence(recurrence)) {
            val resolvedMinute = resolveMinuteOfDay(remindAtMillis, startMillis, minuteOfDay) ?: return null
            val timeText = DueDateFormatter.formatMinuteOfDay(resolvedMinute)
            val startAnchor = startMillis ?: remindAtMillis
            val endAnchor = endMillis
            if (startAnchor != null && endAnchor != null) {
                val startDay = startOfDayMillis(startAnchor)
                val endDay = startOfDayMillis(endAnchor)
                val startLabel = formatDateShort(startAnchor, nowMillis)
                val endLabel = formatDateShort(endAnchor, nowMillis)
                return if (startDay == endDay) {
                    "Daily $timeText • $startLabel"
                } else {
                    "Every day $timeText • $startLabel – $endLabel"
                }
            }
            if (startAnchor != null) {
                val todayStart = startOfDayMillis(nowMillis)
                val startDay = startOfDayMillis(startAnchor)
                return if (startDay > todayStart) {
                    "Every day $timeText • From ${formatDateShort(startAnchor, nowMillis)}"
                } else {
                    "Every day at $timeText"
                }
            }
            return "Every day at $timeText"
        }
        return remindAtMillis?.let { DueDateFormatter.formatFullDueDateTime(it, isAllDay = false) }
    }

    fun formatNoteScheduleSummary(
        note: PersonalNoteEntity,
        nowMillis: Long = System.currentTimeMillis()
    ): String? = formatScheduleSummary(
        remindAtMillis = note.remindAtMillis,
        recurrence = note.reminderRecurrence,
        startMillis = note.reminderStartMillis,
        endMillis = note.reminderEndMillis,
        minuteOfDay = note.reminderMinuteOfDay,
        nowMillis = nowMillis
    )

    fun formatDateShort(millis: Long, nowMillis: Long = System.currentTimeMillis()): String {
        val nowCal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val targetCal = Calendar.getInstance().apply { timeInMillis = millis }
        val pattern = if (nowCal.get(Calendar.YEAR) == targetCal.get(Calendar.YEAR)) {
            "MMM d"
        } else {
            "MMM d, yyyy"
        }
        return SimpleDateFormat(pattern, Locale.getDefault()).format(Date(millis))
    }

    /**
     * Parses natural-language reminder phrases such as:
     * - "remind me at jan 1 to jan 12 every 7am"
     * - "jan 1 - jan 12 every day 7:30 am"
     * - "dec 20 through jan 5 at 8pm"
     * - "every day at 7am"
     * - "tomorrow 8:30am"
     * - "in 2 hours"
     */
    fun parseNaturalReminderPhrase(
        input: String,
        nowMillis: Long = System.currentTimeMillis()
    ): ParsedNoteReminder? {
        val trimmed = input.trim()
        if (trimmed.isEmpty()) return null
        val lower = trimmed.lowercase(Locale.US)

        val nowCal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val hasRecurringWord = Regex(
            """\b(every|daily|everyday|each\s+day|each\s+morning|each\s+evening|each\s+night)\b"""
        ).containsMatchIn(lower)

        // 1. Relative offset like "in 2 hours", "in 45 mins"
        val relativeRegex = Regex(
            """\bin\s+(\d{1,3})\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)\b"""
        )
        val relMatch = relativeRegex.find(lower)
        if (relMatch != null && !hasRecurringWord) {
            val amount = relMatch.groupValues[1].toIntOrNull()?.coerceAtLeast(1)
            val unit = relMatch.groupValues[2]
            if (amount != null) {
                val cal = Calendar.getInstance().apply {
                    timeInMillis = nowMillis
                    when {
                        unit.startsWith("m") -> add(Calendar.MINUTE, amount)
                        unit.startsWith("h") -> add(Calendar.HOUR_OF_DAY, amount)
                        else -> add(Calendar.DAY_OF_YEAR, amount)
                    }
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                val minute = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
                val targetMillis = cal.timeInMillis
                return ParsedNoteReminder(
                    remindAtMillis = targetMillis,
                    recurrence = null,
                    startMillis = null,
                    endMillis = null,
                    minuteOfDay = minute,
                    previewLabel = DueDateFormatter.formatFullDueDateTime(targetMillis, isAllDay = false)
                )
            }
        }

        // 2. Extract time expression and strip it before scanning for dates
        var hour: Int? = null
        var minute: Int? = null
        var textWithoutTime = lower

        val amPmRegex = Regex("""\b(\d{1,2})(?::([0-5]\d))?\s*(a\.?m\.?|p\.?m\.?)\b""")
        val amPmMatch = amPmRegex.find(textWithoutTime)
        if (amPmMatch != null) {
            val rawHour = amPmMatch.groupValues[1].toIntOrNull()
            val rawMin = amPmMatch.groupValues[2].toIntOrNull() ?: 0
            val amPm = amPmMatch.groupValues[3].replace(".", "")
            if (rawHour != null && rawHour in 1..12) {
                hour = when {
                    amPm.startsWith("a") -> if (rawHour == 12) 0 else rawHour
                    else -> if (rawHour == 12) 12 else rawHour + 12
                }
                minute = rawMin
                textWithoutTime = textWithoutTime.removeRange(amPmMatch.range)
            }
        }

        if (hour == null) {
            val colon24Regex = Regex("""\b([01]?\d|2[0-3]):([0-5]\d)\b""")
            val cMatch = colon24Regex.find(textWithoutTime)
            if (cMatch != null) {
                hour = cMatch.groupValues[1].toIntOrNull()
                minute = cMatch.groupValues[2].toIntOrNull() ?: 0
                textWithoutTime = textWithoutTime.removeRange(cMatch.range)
            }
        }

        if (hour == null) {
            when {
                Regex("""\bnoon\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 12; minute = 0
                }
                Regex("""\bmidnight\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 0; minute = 0
                }
                Regex("""\bmorning\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 8; minute = 0
                }
                Regex("""\bafternoon\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 14; minute = 0
                }
                Regex("""\b(tonight|evening)\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 19; minute = 0
                }
                Regex("""\bnight\b""").containsMatchIn(textWithoutTime) -> {
                    hour = 21; minute = 0
                }
            }
        }

        // Also support "every 7" when followed cleanly or standalone "@ 7" if "every" / "at" precedes a bare hour 1..23 and no month follows
        val explicitTimeFound = hour != null

        // 3. Extract date tokens from textWithoutTime (ordered by position)
        val dateTokens = extractDateTokens(textWithoutTime, nowCal)
        if (!explicitTimeFound && dateTokens.isEmpty() && !hasRecurringWord) {
            return null
        }

        val resolvedHour = (hour ?: 9).coerceIn(0, 23)
        val resolvedMin = (minute ?: 0).coerceIn(0, 59)
        val minuteOfDay = resolvedHour * 60 + resolvedMin

        val isDaily = hasRecurringWord || dateTokens.size >= 2

        if (isDaily) {
            val startToken = dateTokens.getOrNull(0)
            val endToken = dateTokens.getOrNull(1)

            val startMillis = if (startToken != null) {
                resolveStartDateMillis(startToken, resolvedHour, resolvedMin, nowMillis)
            } else {
                // "every day at 7am" -> starts today (or tomorrow if 7am already passed, stored as today so next trigger computes cleanly)
                combineDateAndMinute(nowMillis, minuteOfDay)
            }

            val endMillis = if (endToken != null) {
                resolveEndDateMillis(endToken, startMillis, resolvedHour, resolvedMin)
            } else {
                null
            }

            val nextTrigger = computeNextTriggerMillis(
                remindAtMillis = startMillis,
                recurrence = RECURRENCE_DAILY,
                startMillis = startMillis,
                endMillis = endMillis,
                minuteOfDay = minuteOfDay,
                nowMillis = nowMillis
            ) ?: startMillis

            val preview = formatScheduleSummary(
                remindAtMillis = nextTrigger,
                recurrence = RECURRENCE_DAILY,
                startMillis = startMillis,
                endMillis = endMillis,
                minuteOfDay = minuteOfDay,
                nowMillis = nowMillis
            ) ?: DueDateFormatter.formatMinuteOfDay(minuteOfDay)

            return ParsedNoteReminder(
                remindAtMillis = nextTrigger,
                recurrence = RECURRENCE_DAILY,
                startMillis = startMillis,
                endMillis = endMillis,
                minuteOfDay = minuteOfDay,
                previewLabel = preview
            )
        } else {
            val singleDate = dateTokens.firstOrNull()
            val triggerMillis = if (singleDate != null) {
                if (singleDate.fromRelativeDay) {
                    buildLocalCalMillis(singleDate.year, singleDate.monthZeroBased, singleDate.dayOfMonth, resolvedHour, resolvedMin)
                } else {
                    resolveStartDateMillis(singleDate, resolvedHour, resolvedMin, nowMillis)
                }
            } else {
                // Only time supplied (e.g., "7am", "tonight 8pm")
                val candidate = combineDateAndMinute(nowMillis, minuteOfDay)
                if (candidate <= nowMillis + 60_000L) {
                    Calendar.getInstance().apply {
                        timeInMillis = candidate
                        add(Calendar.DAY_OF_YEAR, 1)
                    }.timeInMillis
                } else {
                    candidate
                }
            }
            return ParsedNoteReminder(
                remindAtMillis = triggerMillis,
                recurrence = null,
                startMillis = null,
                endMillis = null,
                minuteOfDay = minuteOfDay,
                previewLabel = DueDateFormatter.formatFullDueDateTime(triggerMillis, isAllDay = false)
            )
        }
    }

    private fun extractDateTokens(text: String, nowCal: Calendar): List<ParsedDateToken> {
        val tokens = mutableListOf<ParsedDateToken>()
        val usedRanges = mutableListOf<IntRange>()

        fun overlaps(start: Int, end: Int): Boolean =
            usedRanges.any { r -> start < r.last && end > r.first }

        val monthNamesAlternation = MONTH_MAP.keys.joinToString("|")

        // Pattern 1: "jan 1", "january 12, 2027", "jan. 1st"
        val monthDayPattern = Pattern.compile(
            """\b($monthNamesAlternation)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{4}))?\b"""
        )
        val m1 = monthDayPattern.matcher(text)
        while (m1.find()) {
            val month = MONTH_MAP[m1.group(1)] ?: continue
            val day = m1.group(2)?.toIntOrNull() ?: continue
            if (day !in 1..31) continue
            val explicitYear = m1.group(3)?.toIntOrNull()
            val s = m1.start()
            val e = m1.end()
            if (!overlaps(s, e)) {
                usedRanges += (s..e)
                tokens += ParsedDateToken(
                    startIndex = s,
                    endIndex = e,
                    year = explicitYear ?: nowCal.get(Calendar.YEAR),
                    monthZeroBased = month,
                    dayOfMonth = day,
                    explicitYear = explicitYear != null
                )
            }
        }

        // Pattern 2: "1st of jan", "12 jan 2027"
        val dayMonthPattern = Pattern.compile(
            """\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?($monthNamesAlternation)\.?(?:\s*,?\s*(\d{4}))?\b"""
        )
        val m2 = dayMonthPattern.matcher(text)
        while (m2.find()) {
            val day = m2.group(1)?.toIntOrNull() ?: continue
            val month = MONTH_MAP[m2.group(2)] ?: continue
            if (day !in 1..31) continue
            val explicitYear = m2.group(3)?.toIntOrNull()
            val s = m2.start()
            val e = m2.end()
            if (!overlaps(s, e)) {
                usedRanges += (s..e)
                tokens += ParsedDateToken(
                    startIndex = s,
                    endIndex = e,
                    year = explicitYear ?: nowCal.get(Calendar.YEAR),
                    monthZeroBased = month,
                    dayOfMonth = day,
                    explicitYear = explicitYear != null
                )
            }
        }

        // Pattern 3: Numeric "1/1", "1/12/2027", "01-12"
        val numericPattern = Pattern.compile("""\b(\d{1,2})[/\-](\d{1,2})(?:[/\-](\d{2,4}))?\b""")
        val m3 = numericPattern.matcher(text)
        while (m3.find()) {
            val monthNum = m3.group(1)?.toIntOrNull() ?: continue
            val day = m3.group(2)?.toIntOrNull() ?: continue
            if (monthNum !in 1..12 || day !in 1..31) continue
            val rawYr = m3.group(3)?.toIntOrNull()
            val explicitYear = rawYr?.let { if (it < 100) 2000 + it else it }
            val s = m3.start()
            val e = m3.end()
            if (!overlaps(s, e)) {
                usedRanges += (s..e)
                tokens += ParsedDateToken(
                    startIndex = s,
                    endIndex = e,
                    year = explicitYear ?: nowCal.get(Calendar.YEAR),
                    monthZeroBased = monthNum - 1,
                    dayOfMonth = day,
                    explicitYear = explicitYear != null
                )
            }
        }

        // Pattern 4: Relative day keywords ("today", "tomorrow", "tonight")
        val relDayPattern = Pattern.compile("""\b(today|tomorrow|tonight)\b""")
        val m4 = relDayPattern.matcher(text)
        while (m4.find()) {
            val word = m4.group(1) ?: continue
            val s = m4.start()
            val e = m4.end()
            if (!overlaps(s, e)) {
                usedRanges += (s..e)
                val offsetCal = (nowCal.clone() as Calendar).apply {
                    if (word == "tomorrow") add(Calendar.DAY_OF_YEAR, 1)
                }
                tokens += ParsedDateToken(
                    startIndex = s,
                    endIndex = e,
                    year = offsetCal.get(Calendar.YEAR),
                    monthZeroBased = offsetCal.get(Calendar.MONTH),
                    dayOfMonth = offsetCal.get(Calendar.DAY_OF_MONTH),
                    explicitYear = true,
                    fromRelativeDay = true
                )
            }
        }

        return tokens.sortedBy { it.startIndex }
    }

    private fun resolveStartDateMillis(
        token: ParsedDateToken,
        hour: Int,
        minute: Int,
        nowMillis: Long
    ): Long {
        var yr = token.year
        var candidate = buildLocalCalMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute)
        if (!token.explicitYear) {
            val oneDayAgo = startOfDayMillis(nowMillis) - 86_400_000L
            if (candidate < oneDayAgo) {
                yr += 1
                candidate = buildLocalCalMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute)
            }
        }
        return candidate
    }

    private fun resolveEndDateMillis(
        token: ParsedDateToken,
        startMillis: Long,
        hour: Int,
        minute: Int
    ): Long {
        val startCal = Calendar.getInstance().apply { timeInMillis = startMillis }
        var yr = if (token.explicitYear) token.year else startCal.get(Calendar.YEAR)
        var candidate = buildLocalCalMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute)
        if (!token.explicitYear && candidate < startMillis) {
            yr += 1
            candidate = buildLocalCalMillis(yr, token.monthZeroBased, token.dayOfMonth, hour, minute)
        }
        return maxOf(candidate, startMillis)
    }

    private fun buildLocalCalMillis(
        year: Int,
        monthZeroBased: Int,
        dayOfMonth: Int,
        hour: Int,
        minute: Int
    ): Long = Calendar.getInstance().apply {
        clear()
        set(Calendar.YEAR, year)
        set(Calendar.MONTH, monthZeroBased)
        set(Calendar.DAY_OF_MONTH, dayOfMonth.coerceAtMost(getActualMaximum(Calendar.DAY_OF_MONTH)))
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis
}
