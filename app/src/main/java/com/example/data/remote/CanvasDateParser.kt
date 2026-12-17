package com.example.data.remote

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * API 24-safe ISO-8601 date/time parser for Canvas API responses.
 */
object CanvasDateParser {

    private val isoPatterns = listOf(
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd'T'HH:mm:ssZ",
        "yyyy-MM-dd"
    )

    fun parseIsoToEpochMillis(raw: String?): Long? {
        val value = raw?.trim().orEmpty()
        if (value.isEmpty()) return null

        for (pattern in isoPatterns) {
            try {
                val sdf = SimpleDateFormat(pattern, Locale.US)
                sdf.isLenient = false
                if (pattern.endsWith("'Z'") || pattern == "yyyy-MM-dd") {
                    sdf.timeZone = TimeZone.getTimeZone("UTC")
                }
                val parsed = sdf.parse(value)
                if (parsed != null) {
                    if (pattern == "yyyy-MM-dd") {
                        // Treat date-only Canvas dates as end-of-day local time (11:59 PM)
                        val utcCal = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { time = parsed }
                        val localCal = Calendar.getInstance().apply {
                            set(Calendar.YEAR, utcCal.get(Calendar.YEAR))
                            set(Calendar.MONTH, utcCal.get(Calendar.MONTH))
                            set(Calendar.DAY_OF_MONTH, utcCal.get(Calendar.DAY_OF_MONTH))
                            set(Calendar.HOUR_OF_DAY, 23)
                            set(Calendar.MINUTE, 59)
                            set(Calendar.SECOND, 0)
                            set(Calendar.MILLISECOND, 0)
                        }
                        return localCal.timeInMillis
                    }
                    return parsed.time
                }
            } catch (_: Exception) {
                // Try next format
            }
        }
        return null
    }

    fun formatIsoDateOnlyOffsetDays(offsetDays: Int, nowMillis: Long = System.currentTimeMillis()): String {
        val cal = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            timeInMillis = nowMillis
            add(Calendar.DAY_OF_YEAR, offsetDays)
        }
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'00:00:00'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(cal.timeInMillis))
    }
}
