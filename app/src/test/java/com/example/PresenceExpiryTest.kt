package com.example

import com.example.data.cloud.CloudUserPresence
import com.example.data.cloud.PresencePolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PresenceExpiryTest {

    private val now = 1_766_000_000_000L

    private fun record(
        id: String,
        online: Boolean,
        ageMs: Long,
        platform: String = "WEB"
    ) = CloudUserPresence(
        id = id,
        userId = id,
        email = "$id@hkaa.edu.hk",
        displayName = id,
        online = online,
        platform = platform,
        lastChangedAtMillis = now - ageMs
    )

    @Test
    fun justNowActiveUserIsOnlineNow() {
        val active = record("jeffrey", online = true, ageMs = 15_000L)
        assertTrue(PresencePolicy.isEffectivelyOnline(active, nowMillis = now))
        assertFalse(PresencePolicy.isStaleSession(active, nowMillis = now))
        assertEquals("Online · active just now", PresencePolicy.formatStatusLabel(active, nowMillis = now))
    }

    @Test
    fun recentMinutesWithinWindowStayOnlineAndExpiredMinutesMoveOffline() {
        val threeMin = record("active3m", online = true, ageMs = 3L * 60_000L)
        val tenMin = record("stale10m", online = true, ageMs = 10L * 60_000L)

        assertTrue(PresencePolicy.isEffectivelyOnline(threeMin, nowMillis = now))
        assertEquals("Online · active 3m ago", PresencePolicy.formatStatusLabel(threeMin, nowMillis = now))

        assertFalse(PresencePolicy.isEffectivelyOnline(tenMin, nowMillis = now))
        assertTrue(PresencePolicy.isStaleSession(tenMin, nowMillis = now))
        assertEquals("Offline · last active 10m ago", PresencePolicy.formatStatusLabel(tenMin, nowMillis = now))
    }

    @Test
    fun hoursAgoAndOneDayAgoNeverAppearUnderOnlineNow() {
        val threeHours = record("hours", online = true, ageMs = 3L * 3_600_000L)
        val cedric1d = record("cedric", online = true, ageMs = 26L * 3_600_000L)
        val angelina1d = record("angelina", online = true, ageMs = 28L * 3_600_000L)

        assertFalse(PresencePolicy.isEffectivelyOnline(threeHours, nowMillis = now))
        assertEquals("Offline · last active 3h ago", PresencePolicy.formatStatusLabel(threeHours, nowMillis = now))

        assertFalse(PresencePolicy.isEffectivelyOnline(cedric1d, nowMillis = now))
        assertFalse(PresencePolicy.isEffectivelyOnline(angelina1d, nowMillis = now))
        assertEquals("Offline · last active 1d ago", PresencePolicy.formatStatusLabel(cedric1d, nowMillis = now))
        assertEquals("Offline · last active 1d ago", PresencePolicy.formatStatusLabel(angelina1d, nowMillis = now))
    }

    @Test
    fun signedOutTabCloseAndAndroidBackgroundAreOfflineWithLeftRelativeTime() {
        val signedOut = record("signed_out", online = false, ageMs = 45_000L, platform = "WEB")
        val tabClosed = record("tab_closed", online = false, ageMs = 8L * 60_000L, platform = "WEB")
        val androidBg = record("android_bg", online = false, ageMs = 2L * 3_600_000L, platform = "ANDROID")

        assertFalse(PresencePolicy.isEffectivelyOnline(signedOut, nowMillis = now))
        assertFalse(PresencePolicy.isStaleSession(signedOut, nowMillis = now))
        assertEquals("Offline · left just now", PresencePolicy.formatStatusLabel(signedOut, nowMillis = now))

        assertFalse(PresencePolicy.isEffectivelyOnline(tabClosed, nowMillis = now))
        assertEquals("Offline · left 8m ago", PresencePolicy.formatStatusLabel(tabClosed, nowMillis = now))

        assertFalse(PresencePolicy.isEffectivelyOnline(androidBg, nowMillis = now))
        assertEquals("Offline · left 2h ago", PresencePolicy.formatStatusLabel(androidBg, nowMillis = now))
    }

    @Test
    fun partitionAndSortSeparatesFreshOnlineFromStaleAndExplicitOffline() {
        val users = listOf(
            record("cedric", online = true, ageMs = 25L * 3_600_000L),
            record("angelina", online = true, ageMs = 30L * 3_600_000L),
            record("jeffrey", online = true, ageMs = 20_000L),
            record("signed_out", online = false, ageMs = 120_000L),
            record("missing_ts", online = true, ageMs = now) // lastChangedAtMillis == 0
        )

        val partitioned = PresencePolicy.partitionAndSort(users, nowMillis = now)
        assertEquals(listOf("jeffrey"), partitioned.onlineUsers.map { it.userId })
        assertEquals(
            listOf("signed_out", "cedric", "angelina", "missing_ts"),
            partitioned.offlineUsers.map { it.userId }
        )
    }
}
