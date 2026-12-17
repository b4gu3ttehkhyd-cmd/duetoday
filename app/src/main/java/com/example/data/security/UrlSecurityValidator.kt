package com.example.data.security

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.net.InetAddress
import java.util.Locale

/**
 * Validates user-supplied school Canvas domains, calendar feed URLs, and external links
 * to enforce HTTPS and prevent requests to loopback/private/link-local addresses.
 */
object UrlSecurityValidator {

    private const val MAX_URL_LENGTH = 2_048
    private const val MAX_HTML_INPUT_CHARS = 120_000
    private const val MAX_HTML_OUTPUT_CHARS = 8_000
    private val HTML_TAG_REGEX = Regex("<[^>]*>")
    private val MULTI_WHITESPACE_REGEX = Regex("[ \\t\\x0B\\f]+")
    private val MULTI_NEWLINE_REGEX = Regex("\\n{3,}")

    private fun hasUnsafeUrlCharacters(value: String): Boolean =
        value.length > MAX_URL_LENGTH || value.any { it.isISOControl() || it.isWhitespace() }

    fun normalizeAndValidateCanvasBaseUrl(rawInput: String): Result<String> {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) {
            return Result.failure(IllegalArgumentException("Enter your school's Canvas URL (e.g., myschool.instructure.com)."))
        }
        if (hasUnsafeUrlCharacters(trimmed)) {
            return Result.failure(IllegalArgumentException("Enter a valid school Canvas address without spaces or control characters."))
        }

        val withScheme = when {
            trimmed.startsWith("https://", ignoreCase = true) -> trimmed
            trimmed.startsWith("http://", ignoreCase = true) -> {
                return Result.failure(IllegalArgumentException("Only secure HTTPS Canvas URLs are supported."))
            }
            trimmed.contains("://") -> {
                return Result.failure(IllegalArgumentException("Unsupported URL scheme. Use your school's HTTPS Canvas address."))
            }
            else -> "https://$trimmed"
        }

        val parsed = withScheme.toHttpUrlOrNull()
            ?: return Result.failure(IllegalArgumentException("Enter a valid school Canvas address (e.g., myschool.instructure.com)."))

        validateSafeHttpsHost(parsed).onFailure { return Result.failure(it) }

        val canonicalBase = HttpUrl.Builder()
            .scheme("https")
            .host(parsed.host)
            .apply {
                if (parsed.port != 443) port(parsed.port)
            }
            .build()
            .toString()

        return Result.success(if (canonicalBase.endsWith("/")) canonicalBase else "$canonicalBase/")
    }

    fun normalizeAndValidateIcsUrl(rawInput: String): Result<String> {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) {
            return Result.failure(IllegalArgumentException("Paste your Canvas Calendar Feed (.ics) link."))
        }
        if (hasUnsafeUrlCharacters(trimmed)) {
            return Result.failure(IllegalArgumentException("The calendar feed link is too long or contains invalid characters."))
        }

        val withScheme = when {
            trimmed.startsWith("https://", ignoreCase = true) -> trimmed
            trimmed.startsWith("webcal://", ignoreCase = true) -> "https://${trimmed.substring(9)}"
            trimmed.startsWith("http://", ignoreCase = true) -> {
                return Result.failure(IllegalArgumentException("Only secure HTTPS calendar feed URLs are supported."))
            }
            else -> {
                return Result.failure(IllegalArgumentException("Paste the full https:// Canvas calendar feed link."))
            }
        }

        val parsed = withScheme.toHttpUrlOrNull()
            ?: return Result.failure(IllegalArgumentException("The calendar feed link isn't a valid URL."))

        validateSafeHttpsHost(parsed).onFailure { return Result.failure(it) }

        return Result.success(parsed.toString())
    }

    fun isSafeExternalWebUrl(rawUrl: String?): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        val trimmed = rawUrl.trim()
        if (hasUnsafeUrlCharacters(trimmed)) return false
        val parsed = trimmed.toHttpUrlOrNull() ?: return false
        if (!parsed.isHttps) return false
        return validateSafeHttpsHost(parsed).isSuccess
    }

    fun extractHostDisplay(url: String): String {
        return url.toHttpUrlOrNull()?.host ?: url.removePrefix("https://").substringBefore("/")
    }

    /**
     * Detects common misspellings of "*.instructure.com" (e.g. "hkaa.instrcture.com")
     * and returns the likely intended host, or null if no typo pattern matches.
     */
    fun suggestCanvasHostCorrection(urlOrHost: String): String? {
        val host = extractHostDisplay(urlOrHost).lowercase(Locale.US)
        val typoSuffixes = listOf(
            ".instrcture.com",
            ".instructur.com",
            ".instructre.com",
            ".intructure.com",
            ".instucture.com",
            ".instruture.com",
            ".instructure.con",
            ".instructure.cm",
            ".instructure.co"
        )
        for (typo in typoSuffixes) {
            if (host.endsWith(typo)) {
                val prefix = host.removeSuffix(typo)
                if (prefix.isNotEmpty()) {
                    return "$prefix.instructure.com"
                }
            }
        }
        return null
    }

    private fun validateSafeHttpsHost(url: HttpUrl): Result<Unit> {
        if (!url.isHttps) {
            return Result.failure(IllegalArgumentException("Only secure HTTPS connections are allowed."))
        }
        if (url.username.isNotEmpty() || url.password.isNotEmpty()) {
            return Result.failure(IllegalArgumentException("URLs cannot contain embedded credentials."))
        }
        val host = url.host.lowercase(Locale.US)
        if (host.isEmpty() || !host.contains(".") || host == "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
            return Result.failure(IllegalArgumentException("Enter a valid public school Canvas domain."))
        }
        if (isPrivateOrLoopbackLiteral(host)) {
            return Result.failure(IllegalArgumentException("Local or private network addresses are not allowed."))
        }
        return Result.success(Unit)
    }

    private fun isPrivateOrLoopbackLiteral(host: String): Boolean {
        val cleaned = host.removePrefix("[").removeSuffix("]")
        val isIpLiteral = cleaned.all { it.isDigit() || it == '.' } || cleaned.contains(':')
        if (!isIpLiteral) return false

        return try {
            val addr = InetAddress.getByName(cleaned)
            val bytes = addr.address
            val isIpv4Private = bytes.size == 4 && (
                (bytes[0].toInt() and 0xFF) == 10 ||
                    ((bytes[0].toInt() and 0xFF) == 172 && (bytes[1].toInt() and 0xFF) in 16..31) ||
                    ((bytes[0].toInt() and 0xFF) == 192 && (bytes[1].toInt() and 0xFF) == 168) ||
                    ((bytes[0].toInt() and 0xFF) == 169 && (bytes[1].toInt() and 0xFF) == 254) ||
                    ((bytes[0].toInt() and 0xFF) == 127) ||
                    ((bytes[0].toInt() and 0xFF) == 0)
                )
            val isIpv6UniqueLocal = bytes.size == 16 && ((bytes[0].toInt() and 0xFE) == 0xFC)
            addr.isLoopbackAddress ||
                addr.isLinkLocalAddress ||
                addr.isSiteLocalAddress ||
                addr.isAnyLocalAddress ||
                addr.isMulticastAddress ||
                isIpv4Private ||
                isIpv6UniqueLocal
        } catch (_: Exception) {
            true
        }
    }

    /**
     * Converts Canvas HTML assignment descriptions into safe plain text without executing scripts or HTML.
     */
    fun stripHtmlToPlainText(rawHtml: String?): String {
        if (rawHtml.isNullOrBlank()) return ""
        val bounded = if (rawHtml.length > MAX_HTML_INPUT_CHARS) rawHtml.substring(0, MAX_HTML_INPUT_CHARS) else rawHtml
        val withLineBreaks = bounded
            .replace(Regex("<br\\s*/?>", RegexOption.IGNORE_CASE), "\n")
            .replace(Regex("</(p|div|li|h[1-6]|tr)>", RegexOption.IGNORE_CASE), "\n")
            .replace(Regex("<li[^>]*>", RegexOption.IGNORE_CASE), "• ")

        val stripped = HTML_TAG_REGEX.replace(withLineBreaks, "")
        val decoded = stripped
            .replace("&nbsp;", " ")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&apos;", "'")
            .replace("&mdash;", "—")
            .replace("&ndash;", "–")
            .replace("&rsquo;", "’")
            .replace("&lsquo;", "‘")
            .replace("&rdquo;", "”")
            .replace("&ldquo;", "“")

        return decoded
            .lines()
            .map { MULTI_WHITESPACE_REGEX.replace(it.trim(), " ") }
            .joinToString("\n")
            .let { MULTI_NEWLINE_REGEX.replace(it, "\n\n") }
            .trim()
            .take(MAX_HTML_OUTPUT_CHARS)
    }
}
