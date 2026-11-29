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

    private val COURSE_BRACKET_REGEX = Regex("""^(.*)\s+\[([^\]]+)\]\s*$""")
    private val URL_IN_TEXT_REGEX = Regex("""https://[^\s<>")]+""")

    fun parse(icsContent: String): List<ParsedIcsEvent> {
        val unfoldedLines = unfoldLines(icsContent)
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
                }
                inEvent -> {
                    val colonIndex = line.indexOf(':')
                    if (colonIndex <= 0) continue
                    val keyPart = line.substring(0, colonIndex)
                    val valuePart = line.substring(colonIndex + 1)

                    val keySegments = keyPart.split(';')
                    val propName = keySegments.firstOrNull()?.uppercase().orEmpty()
                    val tzId = keySegments.drop(1)
                        .firstOrNull { it.startsWith("TZID=", ignoreCase = true) }
                        ?.substringAfter('=')

                    when (propName) {
                        "UID" -> uid = valuePart.trim()
                        "SUMMARY" -> summary = unescapeIcsText(valuePart)
                        "DTSTART" -> {
                            dtStartRaw = valuePart.trim()
                            dtStartTz = tzId
                        }
                        "DTEND" -> {
                            dtEndRaw = valuePart.trim()
                            dtEndTz = tzId
                        }
                        "DESCRIPTION" -> description = unescapeIcsText(valuePart)
                        "URL" -> url = valuePart.trim()
                        "LOCATION" -> location = unescapeIcsText(valuePart)
                    }
                }
            }
        }
        return events
    }

    private fun unfoldLines(raw: String): List<String> {
        val normalized = raw.replace("\r\n", "\n").replace("\r", "\n")
        val rawLines = normalized.split('\n')
        val result = ArrayList<String>(rawLines.size)
        for (line in rawLines) {
            if ((line.startsWith(" ") || line.startsWith("\t")) && result.isNotEmpty()) {
                result[result.lastIndex] = result.last() + line.substring(1)
            } else if (line.isNotEmpty()) {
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

        val match = COURSE_BRACKET_REGEX.matchEntire(summary.trim())
        val title = match?.groupValues?.getOrNull(1)?.trim()?.ifBlank { summary.trim() } ?: summary.trim()
        val courseName = match?.groupValues?.getOrNull(2)?.trim()?.ifBlank { "Canvas Calendar" } ?: "Canvas Calendar"

        val candidateUrl = url.ifBlank {
            URL_IN_TEXT_REGEX.find(description)?.value.orEmpty()
        }
        val safeUrl = candidateUrl.takeIf { UrlSecurityValidator.isSafeExternalWebUrl(it) }

        val combinedDetails = buildString {
            val cleanDesc = UrlSecurityValidator.stripHtmlToPlainText(description)
            if (cleanDesc.isNotBlank()) append(cleanDesc)
            if (location.isNotBlank()) {
                if (isNotEmpty()) append("\n\n")
                append("Location: ").append(location)
            }
        }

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
            uid = "ics_$stableId",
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
