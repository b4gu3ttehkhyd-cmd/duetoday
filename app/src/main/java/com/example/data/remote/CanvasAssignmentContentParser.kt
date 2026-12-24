package com.example.data.remote

import androidx.compose.runtime.Immutable
import com.example.data.security.UrlSecurityValidator
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.util.Locale

enum class ExternalLinkKind {
    SLIDES,
    DOCS,
    SHEETS,
    FORMS,
    DRIVE,
    VIDEO,
    WEB
}

enum class CanvasPreviewKind {
    PDF,
    IMAGE
}

@Immutable
data class ExternalLinkCard(
    val url: String,
    val host: String,
    val siteName: String,
    val kind: ExternalLinkKind,
    val title: String
)

@Immutable
data class CanvasFileItem(
    val fileId: String,
    val courseId: String = "",
    val verifier: String = "",
    val displayName: String,
    val filename: String = "",
    val contentType: String = "",
    val sizeBytes: Long? = null,
    val updatedAtMillis: Long? = null,
    val lockedForUser: Boolean = false,
    val fetchable: Boolean = true,
    val fetchError: String = "",
    val sourceLabel: String = "From Assignment"
) {
    val previewKind: CanvasPreviewKind?
        get() = CanvasAssignmentContentParser.previewKindFor(contentType, displayName.ifBlank { filename })
}

@Immutable
data class ParsedCanvasContent(
    val plainText: String,
    val links: List<ExternalLinkCard>,
    val fileRefs: List<CanvasFileItem>
)

/**
 * Strict XSS-safe Canvas HTML parser, external link card extractor (Google Slides/Docs/Drive & web),
 * and Canvas file reference extractor matching web/js/assignment-content.js.
 *
 * Security invariants:
 * - Strips <script>, <style>, <iframe>, <object>, <embed>, <form>, <svg>, <math>, event handlers,
 *   and non-https URLs completely.
 * - Never attaches or forwards any Canvas token to external URLs.
 */
object CanvasAssignmentContentParser {

    private data class SiteBrandRule(
        val hostRegex: Regex,
        val pathRegex: Regex? = null,
        val siteName: String,
        val kind: ExternalLinkKind
    )

    private val SITE_BRANDS = listOf(
        SiteBrandRule(Regex("(^|\\.)docs\\.google\\.com$", RegexOption.IGNORE_CASE), Regex("^/presentation/", RegexOption.IGNORE_CASE), "Google Slides", ExternalLinkKind.SLIDES),
        SiteBrandRule(Regex("(^|\\.)slides\\.google\\.com$", RegexOption.IGNORE_CASE), null, "Google Slides", ExternalLinkKind.SLIDES),
        SiteBrandRule(Regex("(^|\\.)docs\\.google\\.com$", RegexOption.IGNORE_CASE), Regex("^/spreadsheets/", RegexOption.IGNORE_CASE), "Google Sheets", ExternalLinkKind.SHEETS),
        SiteBrandRule(Regex("(^|\\.)sheets\\.google\\.com$", RegexOption.IGNORE_CASE), null, "Google Sheets", ExternalLinkKind.SHEETS),
        SiteBrandRule(Regex("(^|\\.)docs\\.google\\.com$", RegexOption.IGNORE_CASE), Regex("^/forms/", RegexOption.IGNORE_CASE), "Google Forms", ExternalLinkKind.FORMS),
        SiteBrandRule(Regex("(^|\\.)docs\\.google\\.com$", RegexOption.IGNORE_CASE), null, "Google Docs", ExternalLinkKind.DOCS),
        SiteBrandRule(Regex("(^|\\.)drive\\.google\\.com$", RegexOption.IGNORE_CASE), null, "Google Drive", ExternalLinkKind.DRIVE),
        SiteBrandRule(Regex("(^|\\.)(youtube\\.com|youtu\\.be)$", RegexOption.IGNORE_CASE), null, "YouTube", ExternalLinkKind.VIDEO),
        SiteBrandRule(Regex("(^|\\.)khanacademy\\.org$", RegexOption.IGNORE_CASE), null, "Khan Academy", ExternalLinkKind.WEB),
        SiteBrandRule(Regex("(^|\\.)quizlet\\.com$", RegexOption.IGNORE_CASE), null, "Quizlet", ExternalLinkKind.WEB),
        SiteBrandRule(Regex("(^|\\.)desmos\\.com$", RegexOption.IGNORE_CASE), null, "Desmos", ExternalLinkKind.WEB),
        SiteBrandRule(Regex("(^|\\.)github\\.com$", RegexOption.IGNORE_CASE), null, "GitHub", ExternalLinkKind.WEB),
        SiteBrandRule(Regex("(^|\\.)canva\\.com$", RegexOption.IGNORE_CASE), null, "Canva", ExternalLinkKind.SLIDES),
        SiteBrandRule(Regex("(^|\\.)padlet\\.com$", RegexOption.IGNORE_CASE), null, "Padlet", ExternalLinkKind.WEB),
        SiteBrandRule(Regex("(^|\\.)notion\\.so$", RegexOption.IGNORE_CASE), null, "Notion", ExternalLinkKind.DOCS),
        SiteBrandRule(Regex("(^|\\.)onedrive\\.live\\.com$", RegexOption.IGNORE_CASE), null, "OneDrive", ExternalLinkKind.DRIVE),
        SiteBrandRule(Regex("(^|\\.)sharepoint\\.com$", RegexOption.IGNORE_CASE), null, "SharePoint", ExternalLinkKind.DRIVE)
    )

    private val DROP_SUBTREE_RE = Regex(
        "<(script|style|iframe|object|embed|applet|form|noscript|template|svg|math)\\b[^>]*>[\\s\\S]*?</\\1>",
        RegexOption.IGNORE_CASE
    )
    private val DROP_VOID_RE = Regex(
        "<(script|style|iframe|object|embed|applet|form|input|button|meta|link|base)\\b[^>]*?/?>",
        RegexOption.IGNORE_CASE
    )
    private val ANCHOR_RE = Regex("<a\\b([^>]*)>([\\s\\S]*?)</a>", RegexOption.IGNORE_CASE)
    private val IMG_RE = Regex("<img\\b([^>]*)>", RegexOption.IGNORE_CASE)
    private val ATTR_HREF_RE = Regex("\\bhref\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", RegexOption.IGNORE_CASE)
    private val ATTR_SRC_RE = Regex("\\bsrc\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", RegexOption.IGNORE_CASE)
    private val ATTR_API_RE = Regex("\\bdata-api-endpoint\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", RegexOption.IGNORE_CASE)
    private val ATTR_TITLE_RE = Regex("\\btitle\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", RegexOption.IGNORE_CASE)
    private val ATTR_ALT_RE = Regex("\\balt\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", RegexOption.IGNORE_CASE)
    private val COURSE_FILE_PATH_RE = Regex("^/(?:api/v1/)?courses/(\\d+)/files/(\\d+)(?:/(?:download|preview))?/?$", RegexOption.IGNORE_CASE)
    private val DIRECT_FILE_PATH_RE = Regex("^/(?:api/v1/)?files/(\\d+)(?:/(?:download|preview))?/?$", RegexOption.IGNORE_CASE)
    private val BARE_HTTPS_URL_RE = Regex("https://[^\\s<>)\"']+", RegexOption.IGNORE_CASE)
    private val UNSAFE_SCHEME_RE = Regex("^\\s*(?:javascript|vbscript|data|file):", RegexOption.IGNORE_CASE)
    private val DIGITS_ONLY_RE = Regex("^\\d+$")

    fun previewKindFor(mimeType: String?, fileName: String?): CanvasPreviewKind? {
        val mime = mimeType.orEmpty().lowercase(Locale.US).substringBefore(';').trim()
        val lowerName = fileName.orEmpty().lowercase(Locale.US).trim()
        if (mime == "application/pdf" || lowerName.endsWith(".pdf")) return CanvasPreviewKind.PDF
        if (
            mime == "image/png" ||
            mime == "image/jpeg" ||
            mime == "image/jpg" ||
            mime == "image/webp" ||
            mime == "image/gif" ||
            lowerName.endsWith(".png") ||
            lowerName.endsWith(".jpg") ||
            lowerName.endsWith(".jpeg") ||
            lowerName.endsWith(".webp") ||
            lowerName.endsWith(".gif")
        ) {
            return CanvasPreviewKind.IMAGE
        }
        return null
    }

    fun classifyExternalLink(rawUrl: String?, fallbackTitle: String = ""): ExternalLinkCard? {
        val candidate = rawUrl?.trim().orEmpty()
        if (candidate.isEmpty() || !UrlSecurityValidator.isSafeExternalWebUrl(candidate)) return null
        val parsed = candidate.toHttpUrlOrNull() ?: return null
        val host = parsed.host.lowercase(Locale.US)
        val path = parsed.encodedPath.ifBlank { "/" }
        var siteName = host.removePrefix("www.")
        var kind = ExternalLinkKind.WEB

        for (rule in SITE_BRANDS) {
            if (rule.hostRegex.containsMatchIn(host) &&
                (rule.pathRegex == null || rule.pathRegex.containsMatchIn(path))
            ) {
                siteName = rule.siteName
                kind = rule.kind
                break
            }
        }

        val cleanFallback = fallbackTitle.replace(Regex("\\s+"), " ").trim()
        val looksLikeRawUrl = cleanFallback.isEmpty() ||
            cleanFallback.startsWith("http://", ignoreCase = true) ||
            cleanFallback.startsWith("https://", ignoreCase = true)
        val title = if (looksLikeRawUrl) siteName else cleanFallback.take(140)
        return ExternalLinkCard(
            url = parsed.toString(),
            host = host,
            siteName = siteName,
            kind = kind,
            title = title
        )
    }

    data class CanvasFileUrlRef(
        val fileId: String,
        val courseId: String,
        val verifier: String
    )

    fun extractCanvasFileRefFromUrl(rawUrl: String?, schoolHost: String = ""): CanvasFileUrlRef? {
        val trimmed = rawUrl?.trim().orEmpty()
        if (trimmed.isEmpty()) return null
        val normalizedHost = normalizeHost(schoolHost)
        val resolved = if (trimmed.startsWith("/")) {
            val baseHost = normalizedHost.ifBlank { return null }
            "https://$baseHost$trimmed".toHttpUrlOrNull()
        } else {
            trimmed.toHttpUrlOrNull()
        } ?: return null

        if (!resolved.isHttps) return null
        val host = resolved.host.lowercase(Locale.US)
        if (normalizedHost.isNotEmpty() && host != normalizedHost) return null

        val path = resolved.encodedPath
        val verifier = resolved.queryParameter("verifier").orEmpty()
        COURSE_FILE_PATH_RE.matchEntire(path)?.let { m ->
            return CanvasFileUrlRef(
                fileId = m.groupValues[2],
                courseId = m.groupValues[1],
                verifier = verifier
            )
        }
        DIRECT_FILE_PATH_RE.matchEntire(path)?.let { m ->
            return CanvasFileUrlRef(
                fileId = m.groupValues[1],
                courseId = "",
                verifier = verifier
            )
        }
        return null
    }

    fun parse(
        descriptionHtml: String?,
        descriptionPlain: String? = "",
        attachments: List<CanvasAttachmentDto> = emptyList(),
        schoolHost: String = "",
        defaultCourseId: String = "",
        defaultSourceLabel: String = "From Assignment"
    ): ParsedCanvasContent {
        val linksByUrl = LinkedHashMap<String, ExternalLinkCard>()
        val filesById = LinkedHashMap<String, CanvasFileItem>()
        val normalizedHost = normalizeHost(schoolHost)

        // 1. Seed from structured Canvas attachments first
        for (att in attachments) {
            val rawId = att.id?.toString()?.trim().orEmpty()
            val refFromUrl = extractCanvasFileRefFromUrl(att.url ?: att.htmlUrl, normalizedHost)
            val fileId = if (DIGITS_ONLY_RE.matches(rawId)) rawId else refFromUrl?.fileId.orEmpty()
            if (fileId.isEmpty()) continue
            val name = (att.displayName ?: att.filename ?: "File $fileId").trim()
            filesById[fileId] = CanvasFileItem(
                fileId = fileId,
                courseId = refFromUrl?.courseId?.ifBlank { defaultCourseId } ?: defaultCourseId,
                verifier = refFromUrl?.verifier.orEmpty(),
                displayName = name,
                filename = (att.filename ?: att.displayName ?: "file-$fileId").trim(),
                contentType = (att.contentType ?: att.contentTypeAlt ?: att.mimeClass ?: "").trim(),
                sizeBytes = att.size,
                lockedForUser = att.lockedForUser == true,
                fetchable = att.lockedForUser != true,
                fetchError = if (att.lockedForUser == true) "This file is locked in Canvas." else "",
                sourceLabel = defaultSourceLabel
            )
        }

        val rawHtml = descriptionHtml.orEmpty().trim()
        val cleanedHtml = if (rawHtml.isNotEmpty()) {
            val bounded = if (rawHtml.length > 120_000) rawHtml.substring(0, 120_000) else rawHtml
            DROP_VOID_RE.replace(DROP_SUBTREE_RE.replace(bounded, ""), "")
        } else {
            ""
        }

        if (cleanedHtml.isNotEmpty()) {
            // 2. Extract <a> links and Canvas file references
            for (m in ANCHOR_RE.findAll(cleanedHtml)) {
                val attrs = m.groupValues[1]
                val innerText = decodeEntities(
                    m.groupValues[2].replace(Regex("<[^>]+>"), " ").replace(Regex("\\s+"), " ").trim()
                )
                val rawHref = decodeEntities(extractAttr(ATTR_HREF_RE, attrs))
                val apiEndpoint = decodeEntities(extractAttr(ATTR_API_RE, attrs))
                val titleAttr = decodeEntities(extractAttr(ATTR_TITLE_RE, attrs))
                val href = normalizeHref(rawHref, normalizedHost)

                val fileRef = extractCanvasFileRefFromUrl(apiEndpoint, normalizedHost)
                    ?: extractCanvasFileRefFromUrl(href, normalizedHost)
                if (fileRef != null) {
                    if (!filesById.containsKey(fileRef.fileId)) {
                        filesById[fileRef.fileId] = CanvasFileItem(
                            fileId = fileRef.fileId,
                            courseId = fileRef.courseId.ifBlank { defaultCourseId },
                            verifier = fileRef.verifier,
                            displayName = innerText.ifBlank { titleAttr.ifBlank { "File ${fileRef.fileId}" } },
                            filename = titleAttr.ifBlank { innerText.ifBlank { "file-${fileRef.fileId}" } },
                            contentType = "",
                            sizeBytes = null,
                            sourceLabel = defaultSourceLabel
                        )
                    }
                    continue
                }

                if (href.isNotEmpty()) {
                    val classified = classifyExternalLink(href, innerText)
                    if (classified != null && !linksByUrl.containsKey(classified.url)) {
                        linksByUrl[classified.url] = classified
                    }
                }
            }

            // 3. Extract <img> tags pointing to Canvas files
            for (m in IMG_RE.findAll(cleanedHtml)) {
                val attrs = m.groupValues[1]
                val src = normalizeHref(decodeEntities(extractAttr(ATTR_SRC_RE, attrs)), normalizedHost)
                val apiEndpoint = decodeEntities(extractAttr(ATTR_API_RE, attrs))
                val alt = decodeEntities(extractAttr(ATTR_ALT_RE, attrs))
                val fileRef = extractCanvasFileRefFromUrl(apiEndpoint, normalizedHost)
                    ?: extractCanvasFileRefFromUrl(src, normalizedHost)
                if (fileRef != null && !filesById.containsKey(fileRef.fileId)) {
                    filesById[fileRef.fileId] = CanvasFileItem(
                        fileId = fileRef.fileId,
                        courseId = fileRef.courseId.ifBlank { defaultCourseId },
                        verifier = fileRef.verifier,
                        displayName = alt.ifBlank { "Image ${fileRef.fileId}" },
                        filename = alt.ifBlank { "image-${fileRef.fileId}.png" },
                        contentType = "image/*",
                        sizeBytes = null,
                        sourceLabel = defaultSourceLabel
                    )
                }
            }
        }

        val safePlainText = if (cleanedHtml.isNotEmpty()) {
            UrlSecurityValidator.stripHtmlToPlainText(cleanedHtml)
        } else {
            descriptionPlain.orEmpty().trim()
        }

        // 4. Scan bare https:// URLs in plain text
        for (m in BARE_HTTPS_URL_RE.findAll(safePlainText)) {
            val candidate = m.value.trimEnd('.', ',', ';', ':', '!', '?')
            if (extractCanvasFileRefFromUrl(candidate, normalizedHost) != null) continue
            val classified = classifyExternalLink(candidate, "")
            if (classified != null && !linksByUrl.containsKey(classified.url)) {
                linksByUrl[classified.url] = classified
            }
        }

        return ParsedCanvasContent(
            plainText = safePlainText.ifBlank { descriptionPlain.orEmpty().trim() },
            links = linksByUrl.values.toList(),
            fileRefs = filesById.values.toList()
        )
    }

    private fun extractAttr(regex: Regex, attrs: String): String {
        val m = regex.find(attrs) ?: return ""
        return (1 until m.groupValues.size)
            .firstNotNullOfOrNull { idx -> m.groupValues[idx].takeIf { it.isNotEmpty() } }
            .orEmpty()
    }

    private fun normalizeHost(raw: String): String {
        return raw.trim()
            .lowercase(Locale.US)
            .removePrefix("https://")
            .removePrefix("http://")
            .substringBefore("/")
            .substringBefore("?")
    }

    private fun normalizeHref(rawHref: String, schoolHost: String): String {
        val trimmed = rawHref.trim()
        if (trimmed.isEmpty() || UNSAFE_SCHEME_RE.containsMatchIn(trimmed)) return ""
        if (trimmed.startsWith("/")) {
            if (schoolHost.isEmpty()) return ""
            return "https://$schoolHost$trimmed"
        }
        return if (UrlSecurityValidator.isSafeExternalWebUrl(trimmed)) trimmed else ""
    }

    private fun decodeEntities(text: String): String {
        return text
            .replace("&nbsp;", " ", ignoreCase = true)
            .replace("&amp;", "&", ignoreCase = true)
            .replace("&lt;", "<", ignoreCase = true)
            .replace("&gt;", ">", ignoreCase = true)
            .replace("&quot;", "\"", ignoreCase = true)
            .replace("&#39;", "'")
            .replace("&apos;", "'", ignoreCase = true)
    }
}
