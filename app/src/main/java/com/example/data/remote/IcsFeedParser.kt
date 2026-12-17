package com.example.data.remote

import com.example.data.security.UrlSecurityValidator

data class ParsedIcsEvent(
    val uid: String,
    val title: String,
    val courseName: String,
    val dueAtMillis: Long?,
    val isAllDay: Boolean,
    val descriptionPlain: String,
    val htmlUrl: String?,
    val itemType: String
)

/**
 * Parses RFC 5545 iCalendar (.ics) feeds exported from Canvas LMS Calendar Feed.
 */
object IcsFeedParser {

    private const val MAX_ICS_CHARS = 2_000_000
    private const val MAX_ICS_LINES = 25_000
    private const val MAX_ICS_EVENTS = 1_000
    private const val MAX_FIELD_CHARS = 16_000
    private val URL_IN_TEXT_REGEX = Regex("""https://[^\s<>"){}\[\]]{1,1000}""")

    fun parse(icsContent: String): List<ParsedIcsEvent> {
        val bounded = if (icsContent.length > MAX_ICS_CHARS) icsContent.substring(0, MAX_ICS_CHARS) else icsContent
        val unfoldedLines = unfoldLines(bounded)
        val events = mutableListOf<ParsedIcsEvent>()

        var inEvent = false
        var uid = ""
        var summary = ""
        var dtStartRaw = ""
        var dtStartTz: String? = null
        var dtEndRaw = ""
        var dtEndTz: String? = null
        var description = ""
        var url = ""
        var location = ""

        for (line in unfoldedLines) {
            when {
                line.equals("BEGIN:VEVENT", ignoreCase = true) -> {
                    if (events.size >= MAX_ICS_EVENTS) break
                    inEvent = true
                    uid = ""
                    summary = ""
                    dtStartRaw = ""
                    dtStartTz = null
                    dtEndRaw = ""
                    dtEndTz = null
                    description = ""
                    url = ""
                    location = ""
                }
                line.equals("END:VEVENT", ignoreCase = true) && inEvent -> {
                    inEvent = false
                    buildEvent(
                        uid = uid,
                        summary = summary,
                        dtStartRaw = dtStartRaw,
                        dtStartTz = dtStartTz,
                        dtEndRaw = dtEndRaw,
                        dtEndTz = dtEndTz,
                        description = description,
                        url = url,
                        location = location
                    )?.let { events.add(it) }
                    if (events.size >= MAX_ICS_EVENTS) break
                }
                inEvent -> {
                    val colonIndex = line.indexOf(':')
                    if (colonIndex <= 0) continue
                    val keyPart = line.substring(0, colonIndex)
                    val valuePart = line.substring(colonIndex + 1).take(MAX_FIELD_CHARS)

                    val keySegments = keyPart.split(';')
                    val propName = keySegments.firstOrNull()?.uppercase().orEmpty()
                    val tzId = keySegments.drop(1)
                        .firstOrNull { it.startsWith("TZID=", ignoreCase = true) }
                        ?.substringAfter('=')

                    when (propName) {
                        "UID" -> uid = valuePart.trim().take(220)
                        "SUMMARY" -> summary = unescapeIcsText(valuePart).take(600)
                        "DTSTART" -> {
                            dtStartRaw = valuePart.trim().take(64)
                            dtStartTz = tzId?.take(64)
                        }
                        "DTEND" -> {
                            dtEndRaw = valuePart.trim().take(64)
                            dtEndTz = tzId?.take(64)
                        }
                        "DESCRIPTION" -> description = unescapeIcsText(valuePart).take(MAX_FIELD_CHARS)
                        "URL" -> url = valuePart.trim().take(1_000)
                        "LOCATION" -> location = unescapeIcsText(valuePart).take(300)
                    }
                }
            }
        }
        return events
    }

    private fun unfoldLines(raw: String): List<String> {
        val normalized = raw.replace("\r\n", "\n").replace("\r", "\n")
        val rawLines = normalized.split('\n')
        val result = ArrayList<String>(minOf(rawLines.size, MAX_ICS_LINES))
        for (line in rawLines) {
            if ((line.startsWith(" ") || line.startsWith("\t")) && result.isNotEmpty()) {
                val combined = result.last() + line.substring(1)
                result[result.lastIndex] = if (combined.length > MAX_FIELD_CHARS) {
                    combined.substring(0, MAX_FIELD_CHARS)
                } else {
                    combined
                }
            } else if (line.isNotEmpty()) {
                if (result.size >= MAX_ICS_LINES) break
                result.add(line)
            }
        }
        return result
    }

    private fun unescapeIcsText(input: String): String {
        return input
            .replace("\\n", "\n")
            .replace("\\N", "\n")
            .replace("\\,", ",")
            .replace("\\;", ";")
            .replace("\\\\", "\\")
            .trim()
    }

    private fun splitCanvasBracketSummary(summary: String): Pair<String, String> {
        val trimmed = summary.trim()
        if (!trimmed.endsWith("]")) return trimmed to "Canvas Calendar"
        val openIdx = trimmed.lastIndexOf('[')
        if (openIdx <= 0 || openIdx >= trimmed.length - 2) return trimmed to "Canvas Calendar"
        val title = trimmed.substring(0, openIdx).trim()
        val course = trimmed.substring(openIdx + 1, trimmed.length - 1).trim()
        if (title.isEmpty() || course.isEmpty() || course.contains(']')) {
            return trimmed to "Canvas Calendar"
        }
        return title to course
    }

    private fun buildEvent(
        uid: String,
        summary: String,
        dtStartRaw: String,
        dtStartTz: String?,
        dtEndRaw: String,
        dtEndTz: String?,
        description: String,
        url: String,
        location: String
    ): ParsedIcsEvent? {
        if (summary.isBlank()) return null

        val parsedDate = CanvasDateParser.parseIcsDateTime(dtStartRaw, dtStartTz)
            ?: CanvasDateParser.parseIcsDateTime(dtEndRaw, dtEndTz)

        val (rawTitle, rawCourse) = splitCanvasBracketSummary(summary)
        val title = rawTitle.take(400)
        val courseName = rawCourse.take(200)

        val candidateUrl = url.ifBlank {
            URL_IN_TEXT_REGEX.find(description.take(4_000))?.value.orEmpty()
        }
        val safeUrl = candidateUrl.takeIf { UrlSecurityValidator.isSafeExternalWebUrl(it) }

        val combinedDetails = buildString {
            val cleanDesc = UrlSecurityValidator.stripHtmlToPlainText(description)
            if (cleanDesc.isNotBlank()) append(cleanDesc)
            if (location.isNotBlank()) {
                if (isNotEmpty()) append("\n\n")
                append("Location: ").append(location)
            }
        }.take(8_000)

        val inferredType = when {
            uid.contains("quiz", ignoreCase = true) ||
                candidateUrl.contains("/quizzes/", ignoreCase = true) -> "QUIZ"
            uid.contains("discussion", ignoreCase = true) ||
                candidateUrl.contains("/discussion_topics/", ignoreCase = true) -> "DISCUSSION"
            uid.contains("assignment", ignoreCase = true) ||
                candidateUrl.contains("/assignments/", ignoreCase = true) -> "ASSIGNMENT"
            else -> "EVENT"
        }

        val stableId = uid.ifBlank { "ics_${courseName.hashCode()}_${title.hashCode()}_${parsedDate?.first ?: 0L}" }

        return ParsedIcsEvent(
            uid = "ics_$stableId".take(256),
            title = title,
            courseName = courseName,
            dueAtMillis = parsedDate?.first,
            isAllDay = parsedDate?.second ?: false,
            descriptionPlain = combinedDetails,
            htmlUrl = safeUrl,
            itemType = inferredType
        )
    }
}
