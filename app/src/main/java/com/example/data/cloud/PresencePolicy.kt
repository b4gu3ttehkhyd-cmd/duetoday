package com.example.data.cloud

/**
 * Pure presence freshness, expiry, partitioning, and relative-time policy shared across
 * Android CloudSyncRepository, MainViewModel foreground heartbeats, AdminPresenceDialog, and unit tests.
 */
object PresencePolicy {
    const val ONLINE_TTL_MS: Long = 5L * 60L * 1000L // 5 minutes
    const val HEARTBEAT_INTERVAL_MS: Long = 2L * 60L * 1000L // 2 minutes (foreground only)
    const val FUTURE_SKEW_TOLERANCE_MS: Long = 60L * 1000L // 1 minute clock skew tolerance

    fun isEffectivelyOnline(
        rawOnline: Boolean,
        lastChangedAtMillis: Long,
        nowMillis: Long = System.currentTimeMillis(),
        ttlMillis: Long = ONLINE_TTL_MS
    ): Boolean {
        if (!rawOnline) return false
        if (lastChangedAtMillis <= 0L) return false
        val ageMs = nowMillis - lastChangedAtMillis
        if (ageMs < -FUTURE_SKEW_TOLERANCE_MS) return false
        return ageMs <= ttlMillis
    }

    fun isEffectivelyOnline(
        user: CloudUserPresence,
        nowMillis: Long = System.currentTimeMillis(),
        ttlMillis: Long = ONLINE_TTL_MS
    ): Boolean = isEffectivelyOnline(
        rawOnline = user.online,
        lastChangedAtMillis = user.lastChangedAtMillis,
        nowMillis = nowMillis,
        ttlMillis = ttlMillis
    )

    fun isStaleSession(
        user: CloudUserPresence,
        nowMillis: Long = System.currentTimeMillis(),
        ttlMillis: Long = ONLINE_TTL_MS
    ): Boolean = user.online && !isEffectivelyOnline(user, nowMillis, ttlMillis)

    fun formatRelativeTime(
        lastChangedAtMillis: Long,
        nowMillis: Long = System.currentTimeMillis()
    ): String {
        if (lastChangedAtMillis <= 0L) return "a while ago"
        val diffSec = ((nowMillis - lastChangedAtMillis) / 1000L).coerceAtLeast(0L)
        if (diffSec < 60L) return "just now"
        val diffMin = diffSec / 60L
        if (diffMin < 60L) return "${diffMin}m ago"
        val diffHr = diffMin / 60L
        if (diffHr < 24L) return "${diffHr}h ago"
        val diffDay = diffHr / 24L
        return "${diffDay}d ago"
    }

    fun formatStatusLabel(
        user: CloudUserPresence,
        nowMillis: Long = System.currentTimeMillis(),
        ttlMillis: Long = ONLINE_TTL_MS
    ): String {
        val rel = formatRelativeTime(user.lastChangedAtMillis, nowMillis)
        return when {
            isEffectivelyOnline(user, nowMillis, ttlMillis) -> "Online · active $rel"
            isStaleSession(user, nowMillis, ttlMillis) -> "Offline · last active $rel"
            else -> "Offline · left $rel"
        }
    }

    data class PartitionedPresence(
        val onlineUsers: List<CloudUserPresence>,
        val offlineUsers: List<CloudUserPresence>,
        val sortedUsers: List<CloudUserPresence>
    )

    fun partitionAndSort(
        users: List<CloudUserPresence>,
        nowMillis: Long = System.currentTimeMillis(),
        ttlMillis: Long = ONLINE_TTL_MS
    ): PartitionedPresence {
        val online = mutableListOf<CloudUserPresence>()
        val offline = mutableListOf<CloudUserPresence>()
        for (u in users) {
            if (isEffectivelyOnline(u, nowMillis, ttlMillis)) {
                online.add(u)
            } else {
                offline.add(u)
            }
        }
        online.sortByDescending { it.lastChangedAtMillis }
        offline.sortByDescending { it.lastChangedAtMillis }
        return PartitionedPresence(
            onlineUsers = online,
            offlineUsers = offline,
            sortedUsers = online + offline
        )
    }
}
