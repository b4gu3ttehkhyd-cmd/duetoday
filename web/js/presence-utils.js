/**
 * Pure presence freshness, expiry, partitioning, and relative-time helpers.
 * Shared across web Firebase presence reads/writes, admin UI, and unit tests.
 */

export const PRESENCE_ONLINE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const PRESENCE_HEARTBEAT_MS = 2 * 60 * 1000; // 2 minutes (foreground only)
export const PRESENCE_FUTURE_SKEW_MS = 60 * 1000; // 1 minute clock skew tolerance

/**
 * Returns true ONLY when the user is explicitly marked online AND has a valid
 * recent activity timestamp within the short expiry window.
 */
export function isPresenceEffectivelyOnline(
  record,
  nowMs = Date.now(),
  ttlMs = PRESENCE_ONLINE_TTL_MS
) {
  if (!record || !Boolean(record.online)) return false;
  const ts = Number(record.lastChangedAtMillis);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  const ageMs = nowMs - ts;
  if (ageMs < -PRESENCE_FUTURE_SKEW_MS) return false;
  return ageMs <= ttlMs;
}

/**
 * Returns true when Firestore still has `online: true` from an abrupt tab close,
 * network drop, crash, or killed Android process, but the timestamp has expired.
 */
export function isPresenceStaleSession(
  record,
  nowMs = Date.now(),
  ttlMs = PRESENCE_ONLINE_TTL_MS
) {
  if (!record) return false;
  if (record.stale === true) return true;
  const rawOnline = Boolean(record.rawOnline ?? record.online);
  if (!rawOnline) return false;
  return !isPresenceEffectivelyOnline({ ...record, online: rawOnline }, nowMs, ttlMs);
}

/**
 * Formats a concise human-readable relative time string.
 */
export function formatPresenceRelativeTime(lastChangedAtMillis, nowMs = Date.now()) {
  const ts = Number(lastChangedAtMillis);
  if (!Number.isFinite(ts) || ts <= 0) return 'a while ago';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

/**
 * Formats the subtitle shown on an admin presence row.
 * Never prints "Online · active 1d ago" for expired sessions.
 */
export function formatPresenceStatusLabel(
  record,
  nowMs = Date.now(),
  ttlMs = PRESENCE_ONLINE_TTL_MS
) {
  const rel = formatPresenceRelativeTime(record?.lastChangedAtMillis, nowMs);
  if (isPresenceEffectivelyOnline(record, nowMs, ttlMs)) {
    return `Online · active ${rel}`;
  }
  if (isPresenceStaleSession(record, nowMs, ttlMs)) {
    return `Offline · last active ${rel}`;
  }
  return `Offline · left ${rel}`;
}

/**
 * Normalizes, classifies, and sorts user_presence records into Online Now and Recently Offline.
 */
export function partitionAndSortPresenceUsers(
  users = [],
  nowMs = Date.now(),
  ttlMs = PRESENCE_ONLINE_TTL_MS
) {
  const normalized = (Array.isArray(users) ? users : []).map((u) => {
    const rawOnline = Boolean(u?.rawOnline ?? u?.online);
    const ts = Number(u?.lastChangedAtMillis) || 0;
    const base = { ...u, online: rawOnline, lastChangedAtMillis: ts };
    const effectiveOnline = isPresenceEffectivelyOnline(base, nowMs, ttlMs);
    const stale = isPresenceStaleSession(base, nowMs, ttlMs);
    return {
      ...u,
      rawOnline,
      online: effectiveOnline,
      stale,
      lastChangedAtMillis: ts
    };
  });

  const byNewest = (a, b) => (b.lastChangedAtMillis || 0) - (a.lastChangedAtMillis || 0);
  const onlineUsers = normalized.filter((u) => u.online).sort(byNewest);
  const offlineUsers = normalized.filter((u) => !u.online).sort(byNewest);
  return {
    onlineUsers,
    offlineUsers,
    sortedUsers: [...onlineUsers, ...offlineUsers]
  };
}
