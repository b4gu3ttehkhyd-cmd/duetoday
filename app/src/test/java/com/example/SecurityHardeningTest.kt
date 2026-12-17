package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.ai.ScheduleScreenshotExtractor
import com.example.ai.ScreenAssistStateHolder
import com.example.ai.ScreenAssistUiState
import com.example.data.cloud.AiAccessReason
import com.example.data.cloud.evaluateAiAccess
import com.example.data.cloud.isAdminAiEmail
import com.example.data.remote.IcsFeedParser
import com.example.data.security.UrlSecurityValidator
import com.example.data.workspace.GoogleWorkspaceSyncManager
import com.example.widgets.DueTodayWidgetKind
import com.example.widgets.WidgetActionAuth
import com.example.widgets.WidgetActionReceiver
import okhttp3.Dns
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.IOException
import java.net.InetAddress
import java.net.UnknownHostException

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class SecurityHardeningTest {

    @Test
    fun `M2 ICS unfolding runs linearly on 5000 continuation lines and rejects over-2MB feed`() {
        val sb = StringBuilder()
        sb.append("BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:evt1\nSUMMARY:Essay [HIST-101]\nDTSTART:20261220T120000Z\nDESCRIPTION:")
        repeat(5000) { idx ->
            sb.append("seg").append(idx).append("\r\n ")
        }
        sb.append("\nEND:VEVENT\nEND:VCALENDAR\n")

        val t0 = System.nanoTime()
        val parsed = IcsFeedParser.parse(sb.toString())
        val elapsedMs = (System.nanoTime() - t0) / 1_000_000L
        assertTrue("Expected linear unfolding (<500ms), got ${elapsedMs}ms", elapsedMs < 500L)
        assertEquals(1, parsed.size)
        assertEquals("Essay", parsed.first().title)

        val oversized = "X".repeat(2_050_000)
        var threw = false
        try {
            IcsFeedParser.parse(oversized)
        } catch (_: IllegalArgumentException) {
            threw = true
        }
        assertTrue("Expected IllegalArgumentException for >2MB feed", threw)
    }

    @Test
    fun `L1 OCR dimension bounds cap longest edge and total pixel budget`() {
        val (upW, upH) = ScheduleScreenshotExtractor.computeBoundedOcrDimensions(800, 600)
        assertEquals(1600, upW)
        assertEquals(1200, upH)

        val (tallW, tallH) = ScheduleScreenshotExtractor.computeBoundedOcrDimensions(100, 8000)
        assertTrue(maxOf(tallW, tallH) <= 2400)
        assertTrue(tallW.toLong() * tallH.toLong() <= 4_500_000L)

        val (bigW, bigH) = ScheduleScreenshotExtractor.computeBoundedOcrDimensions(6000, 6000)
        assertTrue(maxOf(bigW, bigH) <= 2400)
        assertTrue(bigW.toLong() * bigH.toLong() <= 4_500_000L)
    }

    @Test
    fun `L2 ScreenAssistStateHolder clearForSignOut wipes answers and workspace context`() {
        ScreenAssistStateHolder.update {
            ScreenAssistUiState(
                isRunning = true,
                latestAnswer = "Confidential solution",
                statusText = "Ready"
            )
        }
        ScreenAssistStateHolder.latestWorkspaceContext = "Private Course Work"

        ScreenAssistStateHolder.clearForSignOut()

        assertFalse(ScreenAssistStateHolder.state.value.isRunning)
        assertEquals("", ScreenAssistStateHolder.state.value.latestAnswer)
        assertEquals("", ScreenAssistStateHolder.latestWorkspaceContext)
        assertNull(ScreenAssistStateHolder.latestAiSubscription)
    }

    @Test
    fun `L3 admin AI access requires verified email`() {
        assertFalse(isAdminAiEmail("jeffreythepie@gmail.com", isEmailVerified = false))
        assertTrue(isAdminAiEmail("jeffreythepie@gmail.com", isEmailVerified = true))
        assertFalse(isAdminAiEmail("student@gmail.com", isEmailVerified = true))

        val unverifiedStatus = evaluateAiAccess(
            email = "jeffreythepie@gmail.com",
            subscription = null,
            isEmailVerified = false
        )
        assertFalse(unverifiedStatus.isAdmin)
        assertFalse(unverifiedStatus.allowed)
        assertEquals(AiAccessReason.NO_PLAN, unverifiedStatus.reason)

        val verifiedStatus = evaluateAiAccess(
            email = "jeffreythepie@gmail.com",
            subscription = null,
            isEmailVerified = true
        )
        assertTrue(verifiedStatus.isAdmin)
        assertTrue(verifiedStatus.allowed)
        assertEquals(AiAccessReason.ADMIN, verifiedStatus.reason)
    }

    @Test
    fun `L6 and L7 UrlSecurityValidator blocks private hosts, metadata IPs, private DNS, and unsafe or token-leaking redirects while preserving HKAA Canvas`() {
        assertTrue(UrlSecurityValidator.normalizeAndValidateCanvasBaseUrl("hkaa.instructure.com").isSuccess)
        assertTrue(
            UrlSecurityValidator.normalizeAndValidateIcsUrl(
                "https://hkaa.instructure.com/feeds/calendars/user_abc.ics"
            ).isSuccess
        )

        val blockedUrls = listOf(
            "http://hkaa.instructure.com",
            "https://127.0.0.1/api/v1/courses",
            "https://10.0.0.5/api/v1/courses",
            "https://172.16.0.1/api/v1/courses",
            "https://192.168.1.1/api/v1/courses",
            "https://169.254.169.254/latest/meta-data/",
            "https://localhost/api/v1/courses",
            "https://[::1]/",
            "https://[::ffff:127.0.0.1]/"
        )
        for (bad in blockedUrls) {
            assertTrue("Expected blocked URL: $bad", UrlSecurityValidator.normalizeAndValidateIcsUrl(bad).isFailure)
        }

        // DNS check blocks public domain resolving to metadata IP 169.254.169.254
        val rebindingDns = UrlSecurityValidator.createSafePublicDns(
            object : Dns {
                override fun lookup(hostname: String): List<InetAddress> =
                    listOf(InetAddress.getByAddress(byteArrayOf(169.toByte(), 254.toByte(), 169.toByte(), 254.toByte())))
            }
        )
        var dnsBlocked = false
        try {
            rebindingDns.lookup("evil-rebind.example.com")
        } catch (_: UnknownHostException) {
            dnsBlocked = true
        }
        assertTrue("Expected safePublicDns to reject metadata IP", dnsBlocked)

        // Redirect to private host is blocked
        val redirectToPrivateClient = OkHttpClient.Builder()
            .followRedirects(false)
            .addInterceptor { chain ->
                Response.Builder()
                    .request(chain.request())
                    .protocol(Protocol.HTTP_1_1)
                    .code(302)
                    .message("Found")
                    .header("Location", "https://127.0.0.1/secret")
                    .body("".toResponseBody())
                    .build()
            }
            .build()
        var redirectBlocked = false
        try {
            UrlSecurityValidator.executeWithSafeRedirects(
                redirectToPrivateClient,
                Request.Builder().url("https://hkaa.instructure.com/feeds/calendars/test.ics".toHttpUrl()).build()
            ).close()
        } catch (_: IOException) {
            redirectBlocked = true
        }
        assertTrue("Expected redirect to 127.0.0.1 to fail", redirectBlocked)

        // Cross-origin redirect strips Authorization & Cookie headers when allowed
        var forwardedAuth: String? = "Bearer secret_token"
        var forwardedCookie: String? = "session=secret"
        val crossOriginClient = OkHttpClient.Builder()
            .followRedirects(false)
            .addInterceptor { chain ->
                val req = chain.request()
                if (req.url.host == "hkaa.instructure.com") {
                    Response.Builder()
                        .request(req)
                        .protocol(Protocol.HTTP_1_1)
                        .code(302)
                        .message("Found")
                        .header("Location", "https://cdn.instructure.com/calendar.ics")
                        .body("".toResponseBody())
                        .build()
                } else {
                    forwardedAuth = req.header("Authorization")
                    forwardedCookie = req.header("Cookie")
                    Response.Builder()
                        .request(req)
                        .protocol(Protocol.HTTP_1_1)
                        .code(200)
                        .message("OK")
                        .body("BEGIN:VCALENDAR\nEND:VCALENDAR".toResponseBody())
                        .build()
                }
            }
            .build()
        val okRes = UrlSecurityValidator.executeWithSafeRedirects(
            crossOriginClient,
            Request.Builder()
                .url("https://hkaa.instructure.com/calendar.ics".toHttpUrl())
                .header("Authorization", "Bearer secret_token")
                .header("Cookie", "session=secret")
                .build(),
            allowCrossOriginRedirects = true
        )
        okRes.close()
        assertNull("Authorization must be stripped on cross-origin redirect", forwardedAuth)
        assertNull("Cookie must be stripped on cross-origin redirect", forwardedCookie)
    }

    @Test
    fun `L8 Workspace calendar selector rejects shared writer calendars and primary calendar`() {
        val sharedCal = JSONObject()
            .put("id", "shared_id")
            .put("summary", "DueToday")
            .put("accessRole", "writer")
            .put("primary", false)
        assertFalse(GoogleWorkspaceSyncManager.isOwnedDueTodayCalendarEntry(sharedCal))

        val primaryCal = JSONObject()
            .put("id", "primary_id")
            .put("summary", "DueToday")
            .put("accessRole", "owner")
            .put("primary", true)
        assertFalse(GoogleWorkspaceSyncManager.isOwnedDueTodayCalendarEntry(primaryCal))

        val ownedCal = JSONObject()
            .put("id", "owned_id")
            .put("summary", "DueToday")
            .put("accessRole", "owner")
            .put("primary", false)
        assertTrue(GoogleWorkspaceSyncManager.isOwnedDueTodayCalendarEntry(ownedCal))
    }

    @Test
    fun `M3 L11 and L12 widget action tokens bind owner, widgetId, kind, action, and targetId and invalidate on secret rotation`() {
        val context = ApplicationProvider.getApplicationContext<Context>()

        val token = WidgetActionAuth.signAction(
            context = context,
            ownerUid = "uid_alice",
            appWidgetId = 42,
            kindId = DueTodayWidgetKind.DEADLINES_LIST.id,
            action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
            targetId = "assign_1"
        )

        assertTrue(
            WidgetActionAuth.verifyAction(
                context = context,
                ownerUid = "uid_alice",
                appWidgetId = 42,
                kindId = DueTodayWidgetKind.DEADLINES_LIST.id,
                action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                targetId = "assign_1",
                providedToken = token
            )
        )
        // Cross-record / cross-user / cross-widget tampering fails
        assertFalse(
            WidgetActionAuth.verifyAction(
                context = context,
                ownerUid = "uid_alice",
                appWidgetId = 42,
                kindId = DueTodayWidgetKind.DEADLINES_LIST.id,
                action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                targetId = "assign_999",
                providedToken = token
            )
        )
        assertFalse(
            WidgetActionAuth.verifyAction(
                context = context,
                ownerUid = "uid_bob",
                appWidgetId = 42,
                kindId = DueTodayWidgetKind.DEADLINES_LIST.id,
                action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                targetId = "assign_1",
                providedToken = token
            )
        )

        // Secret rotation on sign-out permanently invalidates prior tokens
        WidgetActionAuth.rotateSecret(context)
        assertFalse(
            WidgetActionAuth.verifyAction(
                context = context,
                ownerUid = "uid_alice",
                appWidgetId = 42,
                kindId = DueTodayWidgetKind.DEADLINES_LIST.id,
                action = WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                targetId = "assign_1",
                providedToken = token
            )
        )

        // Widget kind allowlist blocks unrelated list template or cross-widget actions
        assertTrue(
            WidgetActionReceiver.isActionAllowedForWidgetKind(
                WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                DueTodayWidgetKind.DEADLINES_LIST,
                isFromListTemplate = true
            )
        )
        assertFalse(
            WidgetActionReceiver.isActionAllowedForWidgetKind(
                WidgetActionReceiver.ACTION_TOGGLE_ITEM,
                DueTodayWidgetKind.PINNED_NOTES,
                isFromListTemplate = true
            )
        )
        assertFalse(
            WidgetActionReceiver.isActionAllowedForWidgetKind(
                WidgetActionReceiver.ACTION_FOCUS_TOGGLE,
                DueTodayWidgetKind.GRADES_PULSE,
                isFromListTemplate = false
            )
        )

        // Signed-out owner fails closed
        assertNull(WidgetActionAuth.resolveVerifiedOwnerUid(context))
    }
}
