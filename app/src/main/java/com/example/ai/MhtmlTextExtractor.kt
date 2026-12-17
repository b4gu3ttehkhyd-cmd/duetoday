package com.example.ai

import android.os.Build
import android.text.Html
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.util.Locale

/**
 * Extracts clean, human-readable text (title, URL, headings, questions, body) from Chrome / Android
 * saved `.mhtml` / `.mht` web archives while discarding bulky embedded CSS, scripts, fonts, and images.
 */
object MhtmlTextExtractor {

    private val BOUNDARY_REGEX = Regex("""boundary\s*=\s*(?:"([^"]+)"|([^\s;]+))""", RegexOption.IGNORE_CASE)
    private val SCRIPT_STYLE_REGEX = Regex(
        """<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?</\1>""",
        RegexOption.IGNORE_CASE
    )
    private val HTML_COMMENT_REGEX = Regex("""<!--[\s\S]*?-->""")
    private val BLOCK_BREAK_REGEX = Regex(
        """</?(?:p|div|section|article|main|header|footer|h[1-6]|li|tr|blockquote|pre|hr|br)\b[^>]*>""",
        RegexOption.IGNORE_CASE
    )
    private val EXCESS_BLANK_LINES = Regex("""\n{3,}""")

    private const val MAX_MHTML_BYTES = 10_000_000
    private const val MAX_HTML_CHARS = 400_000

    fun extractReadableText(rawBytes: ByteArray, fileName: String, maxChars: Int = 120_000): String {
        val boundedBytes = if (rawBytes.size > MAX_MHTML_BYTES) rawBytes.copyOf(MAX_MHTML_BYTES) else rawBytes
        val raw = boundedBytes.toString(Charsets.ISO_8859_1)
        val headerSplit = findHeaderBodySplit(raw)
        val topHeaders = if (headerSplit >= 0) raw.substring(0, headerSplit) else raw.take(4096)
        val subject = extractHeaderValue(topHeaders, "Subject")
        val location = extractHeaderValue(topHeaders, "Snapshot-Content-Location")
            .ifBlank { extractHeaderValue(topHeaders, "Content-Location") }
        val boundaryMatch = BOUNDARY_REGEX.find(topHeaders)
        val boundary = boundaryMatch?.groupValues?.getOrNull(1)?.takeIf { it.isNotBlank() }
            ?: boundaryMatch?.groupValues?.getOrNull(2)?.takeIf { it.isNotBlank() }

        val extractedSections = mutableListOf<String>()

        if (!boundary.isNullOrBlank()) {
            val delimiter = "--$boundary"
            val parts = raw.split(delimiter)
            for (part in parts.drop(1)) {
                val trimmedStart = part.trimStart('\r', '\n')
                if (trimmedStart.startsWith("--")) break // closing boundary
                val splitIdx = findHeaderBodySplit(trimmedStart)
                if (splitIdx < 0) continue
                val partHeaders = trimmedStart.substring(0, splitIdx)
                val bodyOffset = if (trimmedStart.startsWith("\r\n\r\n", splitIdx)) splitIdx + 4 else splitIdx + 2
                val partBody = trimmedStart.substring(bodyOffset).trimEnd()
                val contentType = extractHeaderValue(partHeaders, "Content-Type").lowercase(Locale.US)
                if (!contentType.startsWith("text/html") && !contentType.startsWith("text/plain")) {
                    continue
                }
                val transferEncoding = extractHeaderValue(partHeaders, "Content-Transfer-Encoding")
                    .lowercase(Locale.US)
                val decoded = decodeMimeBody(partBody, transferEncoding)
                val cleaned = if (contentType.startsWith("text/html")) {
                    htmlToReadableText(decoded)
                } else {
                    decoded.trim()
                }
                if (cleaned.isNotBlank()) {
                    extractedSections += cleaned
                }
            }
        }

        // Fallback if file had no multipart boundary (plain HTML saved with .mhtml extension)
        if (extractedSections.isEmpty()) {
            val utf8Fallback = boundedBytes.toString(Charsets.UTF_8)
            val fallbackText = htmlToReadableText(utf8Fallback)
            if (fallbackText.isNotBlank()) {
                extractedSections += fallbackText
            }
        }

        val combined = buildString {
            append("[Saved Web Page (MHTML): ").append(fileName.ifBlank { "page.mhtml" }).append("]\n")
            if (subject.isNotBlank()) {
                append("Page Title: ").append(decodeMimeWord(subject)).append('\n')
            }
            if (location.isNotBlank()) {
                append("Source URL: ").append(location).append('\n')
            }
            append('\n')
            append(extractedSections.joinToString("\n\n---\n\n"))
        }.trim()

        return if (combined.length > maxChars) {
            combined.take(maxChars) + "\n\n[Truncated after $maxChars characters]"
        } else {
            combined
        }
    }

    private fun findHeaderBodySplit(text: String): Int {
        val crlf = text.indexOf("\r\n\r\n")
        val lf = text.indexOf("\n\n")
        return when {
            crlf >= 0 && lf >= 0 -> minOf(crlf, lf)
            crlf >= 0 -> crlf
            else -> lf
        }
    }

    private fun extractHeaderValue(headers: String, headerName: String): String {
        val unfolded = headers.replace(Regex("""\r?\n[ \t]+"""), " ")
        val regex = Regex("""^${Regex.escape(headerName)}\s*:\s*(.+)$""", setOf(RegexOption.IGNORE_CASE, RegexOption.MULTILINE))
        return regex.find(unfolded)?.groupValues?.getOrNull(1)?.trim().orEmpty()
    }

    private fun decodeMimeWord(value: String): String {
        return Regex("""=\?UTF-8\?([QB])\?([^?]+)\?=""", RegexOption.IGNORE_CASE).replace(value) { m ->
            val enc = m.groupValues[1].uppercase(Locale.US)
            val payload = m.groupValues[2]
            runCatching {
                if (enc == "B") {
                    Base64.decode(payload, Base64.DEFAULT).toString(Charsets.UTF_8)
                } else {
                    decodeQuotedPrintable(payload.replace('_', ' '))
                }
            }.getOrDefault(m.value)
        }
    }

    private fun decodeMimeBody(body: String, encoding: String): String {
        return when {
            encoding.contains("quoted-printable") -> decodeQuotedPrintable(body)
            encoding.contains("base64") -> runCatching {
                val clean = body.replace(Regex("""\s+"""), "")
                Base64.decode(clean, Base64.DEFAULT).toString(Charsets.UTF_8)
            }.getOrDefault(body)
            else -> body.toByteArray(Charsets.ISO_8859_1).toString(Charsets.UTF_8)
        }
    }

    private fun decodeQuotedPrintable(input: String): String {
        val softRemoved = input.replace("=\r\n", "").replace("=\n", "")
        val out = ByteArrayOutputStream(softRemoved.length)
        var i = 0
        while (i < softRemoved.length) {
            val ch = softRemoved[i]
            if (ch == '=' && i + 2 < softRemoved.length) {
                val hi = Character.digit(softRemoved[i + 1], 16)
                val lo = Character.digit(softRemoved[i + 2], 16)
                if (hi >= 0 && lo >= 0) {
                    out.write((hi shl 4) or lo)
                    i += 3
                    continue
                }
            }
            out.write(ch.code and 0xFF)
            i++
        }
        return out.toByteArray().toString(Charsets.UTF_8)
    }

    private fun htmlToReadableText(html: String): String {
        val boundedHtml = if (html.length > MAX_HTML_CHARS) html.substring(0, MAX_HTML_CHARS) else html
        val stripped = HTML_COMMENT_REGEX.replace(SCRIPT_STYLE_REGEX.replace(boundedHtml, " "), " ")
        val withBreaks = BLOCK_BREAK_REGEX.replace(stripped, "\n")
        val plain = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Html.fromHtml(withBreaks, Html.FROM_HTML_MODE_COMPACT).toString()
            } else {
                @Suppress("DEPRECATION")
                Html.fromHtml(withBreaks).toString()
            }
        }.getOrElse {
            withBreaks.replace(Regex("""<[^>]+>"""), " ")
        }
        val normalizedLines = plain
            .replace('\u00A0', ' ')
            .replace("\r\n", "\n")
            .lines()
            .map { it.trim() }
            .joinToString("\n")
        return EXCESS_BLANK_LINES.replace(normalizedLines, "\n\n").trim()
    }
}
