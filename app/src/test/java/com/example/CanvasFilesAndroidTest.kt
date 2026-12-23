package com.example

import com.example.data.remote.CanvasAssignmentContentParser
import com.example.data.remote.CanvasAttachmentDto
import com.example.data.remote.CanvasPreviewKind
import com.example.data.remote.ExternalLinkKind
import com.example.data.security.UrlSecurityValidator
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class CanvasFilesAndroidTest {

    @Test
    fun `parser sanitizes XSS, extracts Google Slides Docs Drive cards, and discovers Canvas files`() {
        val html = """
            <p>Read the slides before class!</p>
            <script>alert('xss')</script>
            <iframe src="https://evil.example/frame"></iframe>
            <a href="javascript:alert(1)">Bad Link</a>
            <a href="https://docs.google.com/presentation/d/abc123/edit">Unit 4 Slides</a>
            <a href="https://docs.google.com/document/d/doc999/edit">Lab Rubric</a>
            <a href="https://drive.google.com/file/d/drv777/view">Reference Folder</a>
            <a href="https://hkaa.instructure.com/courses/42/files/9001/download?verifier=abc123">Worksheet.pdf</a>
            <img src="/courses/42/files/9002/preview" alt="Diagram.png" />
        """.trimIndent()

        val parsed = CanvasAssignmentContentParser.parse(
            descriptionHtml = html,
            attachments = listOf(
                CanvasAttachmentDto(
                    id = 9003L,
                    displayName = "Syllabus.pdf",
                    filename = "Syllabus.pdf",
                    contentType = "application/pdf",
                    size = 245_000L
                )
            ),
            schoolHost = "hkaa.instructure.com",
            defaultCourseId = "42"
        )

        assertFalse("Script body must be stripped", parsed.plainText.contains("alert("))
        assertFalse("Iframe must be stripped", parsed.plainText.contains("evil.example"))
        assertTrue(parsed.plainText.contains("Read the slides before class!"))

        assertEquals(3, parsed.links.size)
        assertEquals("Google Slides", parsed.links[0].siteName)
        assertEquals(ExternalLinkKind.SLIDES, parsed.links[0].kind)
        assertEquals("Google Docs", parsed.links[1].siteName)
        assertEquals(ExternalLinkKind.DOCS, parsed.links[1].kind)
        assertEquals("Google Drive", parsed.links[2].siteName)
        assertEquals(ExternalLinkKind.DRIVE, parsed.links[2].kind)

        assertEquals(3, parsed.fileRefs.size)
        val byId = parsed.fileRefs.associateBy { it.fileId }
        assertEquals(CanvasPreviewKind.PDF, byId["9003"]?.previewKind)
        assertEquals("abc123", byId["9001"]?.verifier)
        assertEquals(CanvasPreviewKind.PDF, byId["9001"]?.previewKind)
        assertEquals(CanvasPreviewKind.IMAGE, byId["9002"]?.previewKind)
    }

    @Test
    fun `Canvas file CDN allowlist permits Instructure storage hosts and blocks arbitrary external hosts`() {
        val allowed = listOf(
            "https://hkaa.instructure.com/courses/10/files/20/download",
            "https://cdn.inst-fs-iad-prod.inscloudgate.net/files/signed?token=eyJabc",
            "https://cluster123.canvas-user-content.com/files/signed",
            "https://inst-fs-iad-prod.s3.us-east-1.amazonaws.com/object.pdf",
            "https://instructure-uploads.s3.amazonaws.com/account_1/file.pdf",
            "https://s3.us-east-1.amazonaws.com/instructure-uploads/file.pdf"
        )
        for (url in allowed) {
            assertTrue(
                "Expected allowed CDN URL: $url",
                UrlSecurityValidator.isAllowedCanvasFileCdnUrl(url.toHttpUrl(), "hkaa.instructure.com")
            )
        }

        val blocked = listOf(
            "https://evil.example.com/steal.pdf",
            "https://docs.google.com/presentation/d/123",
            "https://s3.amazonaws.com/random-attacker-bucket/file.pdf",
            "http://cdn.inst-fs-iad-prod.inscloudgate.net/insecure.pdf"
        )
        for (url in blocked) {
            assertFalse(
                "Expected blocked CDN URL: $url",
                UrlSecurityValidator.isAllowedCanvasFileCdnUrl(url.toHttpUrl(), "hkaa.instructure.com")
            )
        }
    }

    @Test
    fun `Canvas file download strips Authorization before following Instructure CDN redirect and blocks third-party redirect`() {
        val secretToken = "1234~superSecretCanvasTokenValue"
        val observedHeaders = mutableListOf<Pair<String, String?>>()

        val cdnClient = OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .addInterceptor { chain ->
                val req = chain.request()
                observedHeaders.add(req.url.host to req.header("Authorization"))
                when (req.url.host) {
                    "hkaa.instructure.com" -> Response.Builder()
                        .request(req)
                        .protocol(Protocol.HTTP_1_1)
                        .code(302)
                        .message("Found")
                        .header("Location", "https://cdn.inst-fs-iad-prod.inscloudgate.net/signed/hw.pdf?token=eyJhbGciOi")
                        .body("".toResponseBody(null))
                        .build()
                    "cdn.inst-fs-iad-prod.inscloudgate.net" -> Response.Builder()
                        .request(req)
                        .protocol(Protocol.HTTP_1_1)
                        .code(200)
                        .message("OK")
                        .header("Content-Type", "application/pdf")
                        .body("%PDF-1.4 sample".toResponseBody(null))
                        .build()
                    else -> error("Unexpected host ${req.url.host}")
                }
            }
            .build()

        val initialReq = Request.Builder()
            .url("https://hkaa.instructure.com/courses/42/files/9001/download?download_frd=1")
            .header("Authorization", "Bearer $secretToken")
            .build()

        val response = UrlSecurityValidator.executeCanvasFileDownloadWithSafeRedirects(
            client = cdnClient,
            initialRequest = initialReq,
            canvasHost = "hkaa.instructure.com",
            accessToken = secretToken
        )
        response.use { res ->
            assertEquals(200, res.code)
            assertEquals("application/pdf", res.header("Content-Type"))
            assertEquals("%PDF-1.4 sample", res.body?.string())
        }
        assertEquals(2, observedHeaders.size)
        assertNotNull("Authorization sent to school Canvas host", observedHeaders[0].second)
        assertNull("Authorization MUST be stripped before CDN redirect", observedHeaders[1].second)

        // Verify non-allowlisted cross-domain redirect is blocked
        val blockedClient = OkHttpClient.Builder()
            .followRedirects(false)
            .followSslRedirects(false)
            .addInterceptor { chain ->
                val req = chain.request()
                Response.Builder()
                    .request(req)
                    .protocol(Protocol.HTTP_1_1)
                    .code(302)
                    .message("Found")
                    .header("Location", "https://evil.example.com/phish.pdf")
                    .body("".toResponseBody(null))
                    .build()
            }
            .build()

        var blockedThrown = false
        try {
            UrlSecurityValidator.executeCanvasFileDownloadWithSafeRedirects(
                client = blockedClient,
                initialRequest = initialReq,
                canvasHost = "hkaa.instructure.com",
                accessToken = secretToken
            )
        } catch (e: IOException) {
            blockedThrown = e.message.orEmpty().contains("Blocked cross-domain Canvas redirect")
        }
        assertTrue("Cross-domain redirect to non-allowlisted host must be blocked", blockedThrown)
    }
}
