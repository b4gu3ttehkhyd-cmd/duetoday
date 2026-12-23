package com.example.data.security

import okhttp3.Dns
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import java.io.IOException
import java.net.InetAddress
import java.net.UnknownHostException
import java.util.Locale

/**
 * Validates user-supplied school Canvas domains and external links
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

    fun validateSafeHttpsUrl(url: HttpUrl): Result<HttpUrl> {
        validateSafeHttpsHost(url).onFailure { return Result.failure(it) }
        return Result.success(url)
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

    fun isPublicRoutableAddress(addr: InetAddress): Boolean {
        if (addr.isLoopbackAddress ||
            addr.isLinkLocalAddress ||
            addr.isSiteLocalAddress ||
            addr.isAnyLocalAddress ||
            addr.isMulticastAddress
        ) {
            return false
        }
        val bytes = addr.address
        if (bytes.size == 4) {
            return isPublicRoutableIpv4Bytes(bytes, 0)
        }
        if (bytes.size == 16) {
            val b0 = bytes[0].toInt() and 0xFF
            val b1 = bytes[1].toInt() and 0xFF
            // Unique local addresses (fc00::/7) and link-local (fe80::/10)
            if ((b0 and 0xFE) == 0xFC) return false
            if (b0 == 0xFE && (b1 and 0xC0) == 0x80) return false
            // Unspecified (::) and loopback (::1)
            val allZeroPrefix = (0 until 15).all { bytes[it].toInt() == 0 }
            if (allZeroPrefix && ((bytes[15].toInt() and 0xFF) == 0 || (bytes[15].toInt() and 0xFF) == 1)) {
                return false
            }
            // IPv4-mapped IPv6 (::ffff:0:0/96) or IPv4-compatible (::/96)
            val isV4Mapped = (0 until 10).all { bytes[it].toInt() == 0 } &&
                (bytes[10].toInt() and 0xFF) == 0xFF &&
                (bytes[11].toInt() and 0xFF) == 0xFF
            if (isV4Mapped) {
                return isPublicRoutableIpv4Bytes(bytes, 12)
            }
            // Documentation 2001:db8::/32
            if (b0 == 0x20 && b1 == 0x01 && (bytes[2].toInt() and 0xFF) == 0x0D && (bytes[3].toInt() and 0xFF) == 0xB8) {
                return false
            }
            return true
        }
        return false
    }

    private fun isPublicRoutableIpv4Bytes(bytes: ByteArray, offset: Int): Boolean {
        val a = bytes[offset].toInt() and 0xFF
        val b = bytes[offset + 1].toInt() and 0xFF
        val c = bytes[offset + 2].toInt() and 0xFF
        if (a == 0) return false // 0.0.0.0/8
        if (a == 10) return false // 10.0.0.0/8 RFC1918
        if (a == 100 && b in 64..127) return false // 100.64.0.0/10 CGNAT
        if (a == 127) return false // 127.0.0.0/8 loopback
        if (a == 169 && b == 254) return false // 169.254.0.0/16 link-local & cloud metadata
        if (a == 172 && b in 16..31) return false // 172.16.0.0/12 RFC1918
        if (a == 192 && b == 0 && c == 0) return false // 192.0.0.0/24 IETF
        if (a == 192 && b == 0 && c == 2) return false // 192.0.2.0/24 TEST-NET-1
        if (a == 192 && b == 168) return false // 192.168.0.0/16 RFC1918
        if (a == 198 && (b == 18 || b == 19)) return false // 198.18.0.0/15 benchmark
        if (a == 198 && b == 51 && c == 100) return false // 198.51.100.0/24 TEST-NET-2
        if (a == 203 && b == 0 && c == 113) return false // 203.0.113.0/24 TEST-NET-3
        if (a >= 224) return false // Multicast & reserved (224.0.0.0/4+)
        return true
    }

    /**
     * OkHttp Dns implementation that rejects any hostname resolving to loopback, RFC1918 private,
     * link-local, cloud metadata (169.254.169.254), CGNAT, or IPv6 unique-local addresses.
     */
    fun createSafePublicDns(delegate: Dns = Dns.SYSTEM): Dns = object : Dns {
        override fun lookup(hostname: String): List<InetAddress> {
            val clean = hostname.trim().lowercase(Locale.US)
            if (clean.isEmpty() || clean == "localhost" || clean.endsWith(".local") || clean.endsWith(".internal")) {
                throw UnknownHostException("Blocked connection to local or internal host: $hostname")
            }
            val resolved = delegate.lookup(hostname)
            if (resolved.isEmpty()) {
                throw UnknownHostException("No addresses resolved for $hostname")
            }
            if (resolved.any { !isPublicRoutableAddress(it) }) {
                throw UnknownHostException("Blocked connection to private, loopback, or metadata IP address for $hostname")
            }
            return resolved
        }
    }

    val safePublicDns: Dns by lazy { createSafePublicDns(Dns.SYSTEM) }

    /**
     * Executes an HTTP request with manual redirect validation so every redirect target must be
     * HTTPS on a public host (and DNS-checked via [safePublicDns]), never leaking Authorization
     * headers across origins and blocking redirect-to-private destinations.
     */
    fun executeWithSafeRedirects(
        client: OkHttpClient,
        initialRequest: Request,
        allowCrossOriginRedirects: Boolean = true,
        maxRedirects: Int = 5
    ): Response {
        validateSafeHttpsUrl(initialRequest.url).getOrElse {
            throw IOException(it.message ?: "Unsafe destination URL.")
        }
        var currentRequest = initialRequest
        val initialHost = initialRequest.url.host.lowercase(Locale.US)
        val initialPort = initialRequest.url.port

        for (hop in 0..maxRedirects) {
            val response = client.newCall(currentRequest).execute()
            val code = response.code
            if (code !in setOf(301, 302, 303, 307, 308)) {
                return response
            }
            val location = response.header("Location")?.trim().orEmpty()
            response.close()
            if (location.isEmpty()) {
                throw IOException("Redirect response missing Location header.")
            }
            if (hop == maxRedirects) {
                throw IOException("Too many redirects while fetching destination.")
            }
            val nextUrl = currentRequest.url.resolve(location)
                ?: throw IOException("Invalid redirect target URL.")
            validateSafeHttpsUrl(nextUrl).getOrElse {
                throw IOException("Blocked redirect to unsafe destination: ${it.message}")
            }
            val sameOrigin = nextUrl.host.equals(initialHost, ignoreCase = true) && nextUrl.port == initialPort
            if (!allowCrossOriginRedirects && !sameOrigin) {
                throw IOException("Blocked cross-origin redirect from $initialHost to ${nextUrl.host}.")
            }
            val builder = currentRequest.newBuilder().url(nextUrl)
            if (!sameOrigin) {
                builder.removeHeader("Authorization")
                builder.removeHeader("Cookie")
            }
            currentRequest = builder.build()
        }
        throw IOException("Too many redirects while fetching destination.")
    }

    private val CANVAS_USER_CONTENT_HOST_RE = Regex("^[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.canvas-user-content\\.com$")
    private val INSCLOUDGATE_HOST_RE = Regex("^[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.inscloudgate\\.net$")
    private val INSTRUCTURE_UPLOADS_HOST_RE = Regex("^[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.instructure-uploads\\.com$")
    private val INSTRUCTURE_MEDIA_HOST_RE = Regex("^[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.instructuremedia\\.com$")
    private val INSTRUCTURE_S3_HOST_RES = listOf(
        Regex("^instructure-uploads[a-z0-9-]*\\.s3(?:-accelerate)?(?:\\.dualstack)?(?:[.-][a-z0-9-]+)?\\.amazonaws\\.com$"),
        Regex("^inst-fs[a-z0-9-]*\\.s3(?:-accelerate)?(?:\\.dualstack)?(?:[.-][a-z0-9-]+)?\\.amazonaws\\.com$"),
        Regex("^canvas-[a-z0-9-]*uploads[a-z0-9-]*\\.s3(?:-accelerate)?(?:\\.dualstack)?(?:[.-][a-z0-9-]+)?\\.amazonaws\\.com$"),
        Regex("^notorious-prod[a-z0-9-]*\\.s3(?:-accelerate)?(?:\\.dualstack)?(?:[.-][a-z0-9-]+)?\\.amazonaws\\.com$")
    )
    private val S3_ENDPOINT_HOST_RE = Regex("^s3(?:-accelerate)?(?:\\.dualstack)?(?:[.-][a-z0-9-]+)?\\.amazonaws\\.com$")
    private val INSTRUCTURE_S3_BUCKET_PATH_RE = Regex(
        "^/(?:instructure-uploads|inst-fs|canvas-[a-z0-9-]*uploads|notorious-prod)[a-z0-9-]*/",
        RegexOption.IGNORE_CASE
    )
    private val SAME_HOST_FILE_DOWNLOAD_PATH_RE =
        Regex("^/(?:(?:courses|users|groups|accounts)/\\d+/)?files/\\d+/download$", RegexOption.IGNORE_CASE)

    fun isAllowedCanvasFileCdnHost(rawHost: String, canvasHost: String): Boolean {
        val host = rawHost.trim().lowercase(Locale.US)
        if (host.isEmpty() || host.contains("..")) return false
        val cleanCanvas = canvasHost.trim().lowercase(Locale.US)
        if (cleanCanvas.isNotEmpty() && host == cleanCanvas) return true
        if (CANVAS_USER_CONTENT_HOST_RE.matches(host)) return true
        if (INSCLOUDGATE_HOST_RE.matches(host)) return true
        if (INSTRUCTURE_UPLOADS_HOST_RE.matches(host)) return true
        if (INSTRUCTURE_MEDIA_HOST_RE.matches(host)) return true
        return INSTRUCTURE_S3_HOST_RES.any { it.matches(host) }
    }

    fun isAllowedCanvasFileCdnUrl(url: HttpUrl, canvasHost: String): Boolean {
        if (!url.isHttps) return false
        val host = url.host.lowercase(Locale.US)
        if (isAllowedCanvasFileCdnHost(host, canvasHost)) return true
        if (S3_ENDPOINT_HOST_RE.matches(host) && INSTRUCTURE_S3_BUCKET_PATH_RE.containsMatchIn(url.encodedPath)) {
            return true
        }
        return false
    }

    fun redirectLeaksCanvasToken(url: HttpUrl, accessToken: String): Boolean {
        val cleanToken = accessToken.removePrefix("Bearer ").removePrefix("bearer ").trim()
        for (i in 0 until url.querySize) {
            val key = url.queryParameterName(i).trim().lowercase(Locale.US)
            val value = url.queryParameterValue(i).orEmpty()
            if (key == "access_token" || key == "authorization") return true
            if (cleanToken.isNotEmpty() && value.isNotEmpty()) {
                if (value == cleanToken || (cleanToken.length >= 12 && value.contains(cleanToken))) {
                    return true
                }
            }
        }
        return false
    }

    /**
     * Executes a Canvas file download request following up to [maxRedirects] HTTPS redirects
     * strictly to the student's school Canvas host or allowlisted Instructure file-storage CDN hosts.
     * Permanently strips Authorization and Cookie headers when following verifier hops or leaving
     * [canvasHost], and blocks any non-allowlisted cross-domain redirect or token-leaking redirect.
     */
    fun executeCanvasFileDownloadWithSafeRedirects(
        client: OkHttpClient,
        initialRequest: Request,
        canvasHost: String,
        accessToken: String,
        maxRedirects: Int = 5
    ): Response {
        validateSafeHttpsUrl(initialRequest.url).getOrElse {
            throw IOException(it.message ?: "Unsafe Canvas file download URL.")
        }
        val cleanCanvasHost = canvasHost.trim().lowercase(Locale.US)
        var currentRequest = initialRequest
        var sendAuth = true

        for (hop in 0..maxRedirects) {
            val response = client.newCall(currentRequest).execute()
            val code = response.code
            if (code !in setOf(301, 302, 303, 307, 308)) {
                return response
            }
            val location = response.header("Location")?.trim().orEmpty()
            response.close()
            if (location.isEmpty()) {
                throw IOException("Canvas file redirect missing Location header.")
            }
            if (hop == maxRedirects) {
                throw IOException("Too many redirects while downloading Canvas file.")
            }
            val nextUrl = currentRequest.url.resolve(location)
                ?: throw IOException("Invalid Canvas file redirect target.")
            validateSafeHttpsUrl(nextUrl).getOrElse {
                throw IOException("Blocked redirect to unsafe destination: ${it.message}")
            }
            if (nextUrl.encodedPath.startsWith("/login", ignoreCase = true)) {
                throw IOException("Canvas session unauthorized for this file. Open in Canvas instead.")
            }
            if (redirectLeaksCanvasToken(nextUrl, accessToken)) {
                throw IOException("Blocked Canvas redirect carrying credentials in query parameters.")
            }
            if (!isAllowedCanvasFileCdnUrl(nextUrl, cleanCanvasHost)) {
                throw IOException("Blocked cross-domain Canvas redirect to ${nextUrl.host}.")
            }
            val isSameCanvasHost = nextUrl.host.equals(cleanCanvasHost, ignoreCase = true)
            val isSameHostDownload = isSameCanvasHost && SAME_HOST_FILE_DOWNLOAD_PATH_RE.matches(nextUrl.encodedPath)
            val hasVerifier = !nextUrl.queryParameter("verifier").isNullOrBlank()
            if (!isSameCanvasHost || !isSameHostDownload || hasVerifier) {
                sendAuth = false
            }
            val builder = currentRequest.newBuilder().url(nextUrl)
            if (!sendAuth) {
                builder.removeHeader("Authorization")
                builder.removeHeader("Cookie")
            }
            currentRequest = builder.build()
        }
        throw IOException("Too many redirects while downloading Canvas file.")
    }

    private fun isPrivateOrLoopbackLiteral(host: String): Boolean {
        val cleaned = host.removePrefix("[").removeSuffix("]")
        val isIpLiteral = cleaned.all { it.isDigit() || it == '.' } || cleaned.contains(':')
        if (!isIpLiteral) return false

        return try {
            val addr = InetAddress.getByName(cleaned)
            !isPublicRoutableAddress(addr)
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
