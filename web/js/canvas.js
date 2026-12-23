/**
 * Canvas LMS automatic read-only token sync engine for DueToday Web & iOS PWA.
 * Produces course & academic item payloads matching Android's CloudModels.kt & firestore.rules.
 */

import { dedupeAcademicItems, startOfDayMillis } from './formatters.js?v=34';
import {
  safeJsonParse
} from './security-utils.js?v=2';

const LEGACY_STORAGE_KEY = 'duetoday_canvas_conn_v1';
const STORAGE_KEY_PREFIX = 'duetoday_canvas_conn_v2_';
const DATA_CACHE_KEY_PREFIX = 'duetoday_canvas_data_v1_';
const CANVAS_FETCH_TIMEOUT_MS = 12000;
const MAX_HTML_STRIP_CHARS = 120_000;

function dataCacheKeyForUid(uid) {
  const cleanUid = String(uid || '').trim();
  return cleanUid ? `${DATA_CACHE_KEY_PREFIX}${cleanUid}` : `${DATA_CACHE_KEY_PREFIX}anon`;
}

export function loadCachedCanvasData(uid = null) {
  try {
    const raw = localStorage.getItem(dataCacheKeyForUid(uid));
    if (!raw) return null;
    const parsed = safeJsonParse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      syncedAtMillis: Number(parsed.syncedAtMillis) || 0
    };
  } catch {
    return null;
  }
}

export function saveCachedCanvasData(uid, { courses = [], items = [], announcements = [], syncedAtMillis = Date.now() }) {
  if (!uid) return;
  try {
    localStorage.setItem(
      dataCacheKeyForUid(uid),
      JSON.stringify({
        courses: courses.slice(0, 60),
        items: items.slice(0, 200),
        announcements: announcements.slice(0, 60),
        syncedAtMillis: Number(syncedAtMillis) || Date.now()
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCachedCanvasData(uid = null) {
  try {
    if (uid) {
      localStorage.removeItem(dataCacheKeyForUid(uid));
    }
    localStorage.removeItem(`${DATA_CACHE_KEY_PREFIX}anon`);
  } catch {
    // Ignore
  }
}

export function clearCanvasConnection(uid = null, { purgeAll = false } = {}) {
  const removeMatching = (store) => {
    if (!store) return;
    try {
      if (uid) {
        const key = storageKeyForUid(uid);
        if (key) store.removeItem(key);
      }
      store.removeItem(LEGACY_STORAGE_KEY);
      if (purgeAll) {
        const toDelete = [];
        for (let i = 0; i < store.length; i += 1) {
          const k = store.key(i);
          if (k && (k.startsWith(STORAGE_KEY_PREFIX) || k.startsWith(DATA_CACHE_KEY_PREFIX))) {
            toDelete.push(k);
          }
        }
        toDelete.forEach((k) => store.removeItem(k));
      }
    } catch {
      // Ignore storage access errors
    }
  };

  removeMatching(typeof localStorage !== 'undefined' ? localStorage : null);
  removeMatching(typeof sessionStorage !== 'undefined' ? sessionStorage : null);
  clearCachedCanvasData(uid);
}

export function normalizeCanvasHost(rawInput) {
  let clean = String(rawInput || '').trim();
  if (!clean) return '';
  clean = clean.replace(/^https?:\/\//i, '');
  clean = clean.split('/')[0].split('?')[0].split('#')[0].trim().toLowerCase();
  if (clean && !clean.includes('.')) {
    clean = `${clean}.instructure.com`;
  }
  return clean;
}

export function normalizeProxyUrl(rawInput) {
  const clean = String(rawInput || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const baseOrigin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    const u = clean.startsWith('/') && baseOrigin ? new URL(clean, baseOrigin) : new URL(clean);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
      return '';
    }
    return `${u.origin}${u.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function storageKeyForUid(uid) {
  const cleanUid = String(uid || '').trim();
  return cleanUid ? `${STORAGE_KEY_PREFIX}${cleanUid}` : '';
}

export function normalizeCanvasConnectionRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const accessToken = String(raw.accessToken || '').trim();
  if (!accessToken) return null;
  return {
    schoolHost: normalizeCanvasHost(raw.schoolHost || ''),
    accessToken,
    proxyUrl: '',
    studentName: String(raw.studentName || '').trim(),
    lastSyncMillis: Number(raw.lastSyncMillis) || 0,
    autoSyncEnabled: raw.autoSyncEnabled !== false,
    sessionOnly: Boolean(raw.sessionOnly)
  };
}

export function loadSavedCanvasConnection(uid = null) {
  try {
    // Always purge unscoped legacy tokens so another Google account on this browser never inherits them.
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    const key = storageKeyForUid(uid);
    if (!key) return null;

    if (typeof sessionStorage !== 'undefined') {
      const sessionRaw = sessionStorage.getItem(key);
      if (sessionRaw) {
        const parsed = normalizeCanvasConnectionRecord(safeJsonParse(sessionRaw, { maxBytes: 16_384 }));
        if (parsed) return { ...parsed, sessionOnly: true };
      }
    }

    if (typeof localStorage !== 'undefined') {
      const localRaw = localStorage.getItem(key);
      if (localRaw) {
        const parsed = normalizeCanvasConnectionRecord(safeJsonParse(localRaw, { maxBytes: 16_384 }));
        if (parsed) return { ...parsed, sessionOnly: false };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCanvasConnection(conn, uid = null) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    const key = storageKeyForUid(uid);
    if (!key) return;
    const normalized = normalizeCanvasConnectionRecord(conn);
    if (!normalized) {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
      return;
    }
    if (normalized.sessionOnly) {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(key, JSON.stringify({ ...normalized, sessionOnly: true }));
      }
    } else {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify({ ...normalized, sessionOnly: false }));
      }
    }
  } catch {
    // Ignore storage quota errors
  }
}



function stableColorIndex(seedText, fallback = 0) {
  const s = String(seedText || '');
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = ((hash * 31) + s.charCodeAt(i)) | 0;
  }
  return Math.abs(hash + fallback) % 8;
}

function stripHtmlToPlain(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  const bounded = rawHtml.length > MAX_HTML_STRIP_CHARS ? rawHtml.slice(0, MAX_HTML_STRIP_CHARS) : rawHtml;
  if (!bounded.includes('<') && !bounded.includes('&')) {
    return bounded.trim().slice(0, 8000);
  }
  return bounded
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .slice(0, 8000);
}

function parseIsoMillis(rawIso) {
  if (!rawIso) return null;
  const text = String(rawIso).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [y, m, d] = text.split('-').map(Number);
    const localDt = new Date(y, m - 1, d, 23, 59, 0, 0);
    return Number.isNaN(localDt.getTime()) ? null : localDt.getTime();
  }
  const ms = Date.parse(text);
  return Number.isNaN(ms) || ms < 0 ? null : Math.round(ms);
}

function mapCanvasItemType(rawType) {
  const upper = String(rawType || '').toUpperCase();
  if (upper.includes('QUIZ')) return 'QUIZ';
  if (upper.includes('DISCUSSION')) return 'DISCUSSION';
  if (upper.includes('EVENT') || upper.includes('CALENDAR')) return 'EVENT';
  if (upper.includes('TODO') || upper.includes('PLANNER_NOTE')) return 'TODO';
  return 'ASSIGNMENT';
}

const MAX_COMMENTS_COUNT = 30;
const MAX_COMMENTS_JSON_LENGTH = 11500;

export function encodeSubmissionComments(rawComments) {
  if (!Array.isArray(rawComments) || rawComments.length === 0) return '';
  const cleaned = [];
  for (let i = 0; i < rawComments.length; i += 1) {
    const c = rawComments[i];
    if (!c || typeof c !== 'object') continue;
    const body = stripHtmlToPlain(String(c.comment || '')).trim().slice(0, 1000);
    if (!body) continue;
    const authorName = String(c.author_name || c.author?.display_name || 'Instructor').trim().slice(0, 120) || 'Instructor';
    const createdAtMillis = parseIsoMillis(c.created_at);
    const id = c.id != null ? String(c.id) : `c_${i}_${createdAtMillis ?? 0}`;
    cleaned.push({ id, authorName, comment: body, createdAtMillis });
  }
  if (!cleaned.length) return '';

  cleaned.sort((a, b) => (a.createdAtMillis ?? Number.MAX_SAFE_INTEGER) - (b.createdAtMillis ?? Number.MAX_SAFE_INTEGER));
  const bounded = cleaned.slice(-MAX_COMMENTS_COUNT);

  const chosen = [];
  for (let i = bounded.length - 1; i >= 0; i -= 1) {
    const candidate = [bounded[i], ...chosen];
    if (JSON.stringify(candidate).length <= MAX_COMMENTS_JSON_LENGTH) {
      chosen.unshift(bounded[i]);
    } else {
      break;
    }
  }
  return chosen.length ? JSON.stringify(chosen) : '';
}

function extractSubmissionDetails(sub, dueAtMillis, nowMs = Date.now()) {
  if (!sub || typeof sub !== 'object') {
    return {
      hasSubmissionObj: false,
      submitted: false,
      graded: false,
      missing: false,
      late: false,
      score: null,
      grade: null,
      gradedAtMillis: null,
      teacherCommentsJson: ''
    };
  }
  const stateStr = String(sub.workflow_state || '').toLowerCase();
  const rawScore = typeof sub.score === 'number' && Number.isFinite(sub.score)
    ? sub.score
    : (typeof sub.entered_score === 'number' && Number.isFinite(sub.entered_score) ? sub.entered_score : null);
  const score = rawScore !== null && rawScore >= 0 && rawScore <= 100000 ? rawScore : null;
  const rawGrade = typeof sub.grade === 'string' && sub.grade.trim()
    ? sub.grade.trim()
    : (typeof sub.entered_grade === 'string' && sub.entered_grade.trim() ? sub.entered_grade.trim() : null);
  const grade = rawGrade ? rawGrade.slice(0, 40) : null;
  const gradedAtMillis = parseIsoMillis(sub.graded_at);
  const teacherCommentsJson = encodeSubmissionComments(sub.submission_comments);

  const submitted = Boolean(
    stateStr === 'submitted' ||
    stateStr === 'pending_review' ||
    sub.submitted_at ||
    sub.excused
  );
  const graded = Boolean(
    stateStr === 'graded' ||
    gradedAtMillis !== null ||
    score !== null ||
    grade !== null
  );
  const gradedZeroWhileUnsubmitted = Boolean(
    !submitted &&
    graded &&
    score !== null &&
    score <= 0 &&
    dueAtMillis != null &&
    dueAtMillis < nowMs
  );
  const missing = !submitted && Boolean(sub.missing || gradedZeroWhileUnsubmitted);
  const late = Boolean(sub.late);

  return {
    hasSubmissionObj: true,
    submitted,
    graded,
    missing,
    late,
    score,
    grade,
    gradedAtMillis,
    teacherCommentsJson
  };
}

export function applySubmissionDtoToItem(item, sub, nowMs = Date.now()) {
  if (!item || !sub || typeof sub !== 'object') return item;
  const details = extractSubmissionDetails(sub, item.dueAtMillis, nowMs);
  const submitted = details.submitted || Boolean(item.canvasSubmitted);
  const graded = details.graded || Boolean(item.canvasGraded);
  const missing = !submitted && (details.missing || Boolean(item.canvasMissing));
  const late = details.late || Boolean(item.canvasLate);
  return {
    ...item,
    canvasSubmitted: submitted,
    canvasGraded: graded,
    canvasMissing: missing,
    canvasLate: late,
    score: details.score !== null ? details.score : (item.score ?? null),
    grade: details.grade !== null ? details.grade : (item.grade ?? null),
    gradedAtMillis: details.gradedAtMillis !== null ? details.gradedAtMillis : (item.gradedAtMillis ?? null),
    teacherCommentsJson: details.teacherCommentsJson || item.teacherCommentsJson || '',
    syncedAtMillis: nowMs
  };
}

function isProxyAllowlistError(err) {
  const msg = String(err?.message || '');
  return /not allowlisted|allowlist/i.test(msg);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = CANVAS_FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Canvas took too long to respond. Check your connection and try again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const workerAuthCapCache = new Map();

async function resolveWorkerFirebaseAuthHeaders(proxyBase, getFirebaseIdToken) {
  if (typeof getFirebaseIdToken !== 'function') return {};
  let supportsHeader = workerAuthCapCache.get(proxyBase);
  if (supportsHeader === undefined) {
    try {
      const healthRes = await fetchWithTimeout(`${proxyBase}/health`, { method: 'GET', cache: 'no-store' }, 4000);
      if (healthRes.ok) {
        const health = await healthRes.json().catch(() => ({}));
        supportsHeader = Boolean(health?.canvasAuthHeader);
      } else {
        supportsHeader = false;
      }
    } catch {
      supportsHeader = false;
    }
    workerAuthCapCache.set(proxyBase, supportsHeader);
  }
  if (!supportsHeader) return {};
  try {
    const idToken = await getFirebaseIdToken();
    return idToken ? { 'X-Firebase-Auth': idToken } : {};
  } catch {
    return {};
  }
}

async function canvasGetJson({ proxyUrl, schoolHost, accessToken, pathAndQuery, firebaseAuthHeaders = null }) {
  const base = normalizeProxyUrl(proxyUrl);
  if (!base) {
    throw new Error('Canvas sync proxy URL is not configured yet.');
  }
  const url = `${base}${pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`}`;
  const res = await fetchWithTimeout(url, {
    method: 'GET',
    headers: {
      ...(firebaseAuthHeaders || {}),
      Authorization: `Bearer ${accessToken}`,
      'X-Canvas-Host': schoolHost,
      Accept: 'application/json'
    },
    cache: 'no-store'
  });

  if (res.status === 401) {
    let detail = '';
    try {
      const errBody = await res.json();
      detail = errBody?.error || '';
    } catch {
      // Ignore parse error
    }
    if (/firebase|sign in/i.test(detail)) {
      const err = new Error(detail);
      err.status = res.status;
      throw err;
    }
    const err = new Error('Canvas rejected your Access Token. Double-check your school URL and paste a fresh token from Canvas → Account → Settings → + New Access Token.');
    err.status = res.status;
    throw err;
  }
  if (res.status === 403) {
    let rawText = '';
    try {
      rawText = await res.text();
    } catch {
      rawText = '';
    }
    if (/user agent/i.test(rawText)) {
      const err = new Error('Your Cloudflare Worker needs the updated worker.js code (with the User-Agent header). Paste the updated cloudflare-worker/worker.js into Cloudflare and click Deploy.');
      err.status = res.status;
      throw err;
    }
    let detail = '';
    try {
      const errBody = JSON.parse(rawText);
      detail = errBody?.error || errBody?.errors?.[0]?.message || '';
    } catch {
      // Non-JSON 403 body
    }
    const err = new Error(detail || 'Canvas returned HTTP 403 (Forbidden). Check your token permissions and Cloudflare Worker deployment.');
    err.status = res.status;
    throw err;
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errBody = await res.json();
      detail = errBody?.error || errBody?.errors?.[0]?.message || '';
    } catch {
      // Ignore parse failure
    }
    const err = new Error(detail || `Canvas sync failed (HTTP ${res.status}). Check your school URL and try again.`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/**
 * Performs a fast single-wave Canvas LMS sync (courses + live grades, planner items,
 * missing submissions, and conditional fallbacks only if needed) via the configured CORS proxy.
 */
export async function fetchCanvasSnapshot({ schoolHost, accessToken, proxyUrl, skipUserProfile = false, getFirebaseIdToken = null }) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  if (!host) throw new Error('Enter your school Canvas URL (for example: hkaa.instructure.com).');
  if (!token) throw new Error('Enter your Canvas Access Token.');
  const base = normalizeProxyUrl(proxyUrl);
  if (!base) throw new Error('Canvas sync proxy URL is not configured yet.');
  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);

  const nowMs = Date.now();
  const startIso = new Date(nowMs - 35 * 86400 * 1000).toISOString();
  const endIso = new Date(nowMs + 45 * 86400 * 1000).toISOString();

  // Single parallel wave: courses + planner + missing (+ users/self only on first connect)
  let plannerOk = false;
  let missingOk = false;
  let plannerErr = null;
  let missingErr = null;

  const [userDto, rawCourses, plannerItems, missingSubs] = await Promise.all([
    skipUserProfile
      ? Promise.resolve(null)
      : canvasGetJson({ proxyUrl: base, schoolHost: host, accessToken: token, pathAndQuery: '/api/v1/users/self', firebaseAuthHeaders }),
    canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: '/api/v1/courses?enrollment_state=active&include[]=total_scores&include[]=current_grading_period_scores&per_page=50',
      firebaseAuthHeaders
    }),
    canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/planner/items?start_date=${encodeURIComponent(startIso)}&end_date=${encodeURIComponent(endIso)}&per_page=100`,
      firebaseAuthHeaders
    })
      .then((res) => {
        plannerOk = Array.isArray(res);
        return res;
      })
      .catch((err) => {
        plannerErr = err;
        return [];
      }),
    canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: '/api/v1/users/self/missing_submissions?per_page=100',
      firebaseAuthHeaders
    })
      .then((res) => {
        missingOk = Array.isArray(res);
        return res;
      })
      .catch((err) => {
        missingErr = err;
        return [];
      })
  ]);

  const safeRawCourses = Array.isArray(rawCourses) ? rawCourses : [];
  const eligibleRawCourses = safeRawCourses.filter(
    (c) => c && c.id != null && c.name && c.access_restricted_by_date !== true && c.workflow_state !== 'completed'
  );

  // Conditional fallback #1: only call /enrollments if /courses returned zero inline scores
  const hasAnyInlineGrade = eligibleRawCourses.some((c) => {
    const enrList = Array.isArray(c.enrollments) ? c.enrollments : [];
    const stuEnr = enrList.find((e) => e?.type === 'student' || e?.type === 'StudentEnrollment') || enrList[0];
    return typeof stuEnr?.computed_current_score === 'number' || Boolean(stuEnr?.computed_current_grade);
  });

  const rawEnrollments = eligibleRawCourses.length > 0 && !hasAnyInlineGrade
    ? await canvasGetJson({
        proxyUrl: base,
        schoolHost: host,
        accessToken: token,
        pathAndQuery: '/api/v1/users/self/enrollments?type[]=StudentEnrollment&state[]=active&per_page=50',
        firebaseAuthHeaders
      }).catch(() => [])
    : [];

  const gradeByCourseId = new Map();
  for (const enr of Array.isArray(rawEnrollments) ? rawEnrollments : []) {
    const cid = String(enr?.course_id ?? '');
    const grades = enr?.grades || {};
    const score = typeof grades.current_score === 'number'
      ? grades.current_score
      : typeof grades.final_score === 'number'
        ? grades.final_score
        : null;
    const grade = grades.current_grade || grades.final_grade || null;
    if (cid && (score !== null || grade)) {
      gradeByCourseId.set(cid, { currentScore: score, currentGrade: grade });
    }
  }

  const courses = [];
  const courseById = new Map();
  eligibleRawCourses.forEach((c, idx) => {
    const cid = String(c.id);
    const enrList = Array.isArray(c.enrollments) ? c.enrollments : [];
    const stuEnr = enrList.find((e) => e?.type === 'student' || e?.type === 'StudentEnrollment') || enrList[0];
    const fromCourseScore = typeof stuEnr?.current_period_computed_current_score === 'number'
      ? stuEnr.current_period_computed_current_score
      : typeof stuEnr?.computed_current_score === 'number'
        ? stuEnr.computed_current_score
        : null;
    const fromCourseGrade = stuEnr?.current_period_computed_current_grade || stuEnr?.computed_current_grade || null;
    const fallbackEnr = gradeByCourseId.get(cid);

    const score = fromCourseScore ?? fallbackEnr?.currentScore ?? null;
    const grade = fromCourseGrade ?? fallbackEnr?.currentGrade ?? null;

    const courseObj = {
      courseId: cid,
      name: String(c.name).trim().slice(0, 200),
      courseCode: String(c.course_code || '').trim().slice(0, 120),
      colorIndex: stableColorIndex(cid, idx),
      currentScore: typeof score === 'number' && score >= 0 && score <= 200 ? score : null,
      currentGrade: grade ? String(grade).trim().slice(0, 24) : null
    };
    courses.push(courseObj);
    courseById.set(cid, courseObj);
  });

  // Fetch Canvas course announcements AND per-course submissions (grades + teacher comments) in parallel.
  // Gracefully handles older Cloudflare Workers that haven't allowlisted /announcements or /students/submissions yet.
  let announcementsApiOk = false;
  let rawAnnouncements = [];
  let submissionsAllowlistBlocked = false;
  let submissionsFetchedCount = 0;
  const submissionsByAssignmentId = new Map();

  if (courses.length > 0) {
    const annStartIso = new Date(nowMs - 60 * 86400 * 1000).toISOString();
    const annEndIso = new Date(nowMs + 2 * 86400 * 1000).toISOString();
    const contextParams = courses
      .slice(0, 25)
      .map((c) => `context_codes[]=${encodeURIComponent(`course_${c.courseId}`)}`)
      .join('&');

    const annPromise = canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/announcements?${contextParams}&start_date=${encodeURIComponent(annStartIso)}&end_date=${encodeURIComponent(annEndIso)}&active_only=true&per_page=50`,
      firebaseAuthHeaders
    }).catch(() => null);

    const subCourses = courses.slice(0, 16);
    const subsPromise = Promise.all(
      subCourses.map((course) =>
        canvasGetJson({
          proxyUrl: base,
          schoolHost: host,
          accessToken: token,
          pathAndQuery: `/api/v1/courses/${encodeURIComponent(course.courseId)}/students/submissions?student_ids[]=self&include[]=submission_comments&per_page=100`,
          firebaseAuthHeaders
        })
          .then((res) => ({ ok: true, course, list: Array.isArray(res) ? res : [] }))
          .catch((err) => ({ ok: false, course, allowlistBlocked: isProxyAllowlistError(err), list: [] }))
      )
    );

    const [annRes, subResults] = await Promise.all([annPromise, subsPromise]);
    if (Array.isArray(annRes)) {
      announcementsApiOk = true;
      rawAnnouncements = annRes;
    }

    const fallbackCourses = [];
    for (const r of subResults) {
      if (r.ok) {
        submissionsFetchedCount += 1;
        for (const sub of r.list) {
          if (sub && sub.assignment_id != null) {
            submissionsByAssignmentId.set(String(sub.assignment_id), sub);
          }
        }
      } else if (r.allowlistBlocked) {
        submissionsAllowlistBlocked = true;
        fallbackCourses.push(r.course);
      }
    }

    // If the Cloudflare Worker hasn't been redeployed with /students/submissions yet,
    // automatically pull grades/scores from the already-allowlisted /assignments?include[]=submission route.
    if (fallbackCourses.length > 0) {
      const fallbackLists = await Promise.all(
        fallbackCourses.slice(0, 12).map((course) =>
          canvasGetJson({
            proxyUrl: base,
            schoolHost: host,
            accessToken: token,
            pathAndQuery: `/api/v1/courses/${encodeURIComponent(course.courseId)}/assignments?include[]=submission&per_page=100`,
            firebaseAuthHeaders
          }).catch(() => [])
        )
      );
      for (const assignList of fallbackLists) {
        if (!Array.isArray(assignList)) continue;
        submissionsFetchedCount += 1;
        for (const a of assignList) {
          if (a && a.id != null && a.submission && typeof a.submission === 'object') {
            submissionsByAssignmentId.set(String(a.id), { ...a.submission, assignment_id: a.id });
          }
        }
      }
    }
  }

  // Conditional fallback #2: only hit per-course /assignments if /planner/items failed or returned empty
  let courseAssignOkCount = 0;
  let firstCourseAssignErr = null;
  const needPerCourseFallback = courses.length > 0 && (
    !plannerOk || (Array.isArray(plannerItems) && plannerItems.length === 0 && Array.isArray(missingSubs) && missingSubs.length === 0)
  );
  const courseAssignmentsLists = needPerCourseFallback
    ? await Promise.all(
        courses.slice(0, 6).map((course) =>
          canvasGetJson({
            proxyUrl: base,
            schoolHost: host,
            accessToken: token,
            pathAndQuery: `/api/v1/courses/${encodeURIComponent(course.courseId)}/assignments?bucket=upcoming&order_by=due_at&include[]=submission&per_page=40`,
            firebaseAuthHeaders
          })
            .then((res) => {
              if (Array.isArray(res)) courseAssignOkCount += 1;
              return res;
            })
            .catch((err) => {
              if (!firstCourseAssignErr) firstCourseAssignErr = err;
              return [];
            })
        )
      )
    : [];

  const anyItemEndpointSucceeded = plannerOk || missingOk || courseAssignOkCount > 0;
  if (!anyItemEndpointSucceeded && courses.length > 0) {
    throw plannerErr || missingErr || firstCourseAssignErr || new Error('Could not load assignments from Canvas. Try again in a moment.');
  }

  const itemsById = new Map();
  const startTodayMs = startOfDayMillis(nowMs);

  const upsertItem = (entry) => {
    if (!entry || !entry.itemId || !entry.title) return;
    const prev = itemsById.get(entry.itemId);
    if (!prev) {
      itemsById.set(entry.itemId, {
        ...entry,
        canvasMissing: Boolean(entry.canvasMissing) && !Boolean(entry.canvasSubmitted),
        canvasLate: Boolean(entry.canvasLate),
        score: typeof entry.score === 'number' ? entry.score : null,
        grade: typeof entry.grade === 'string' && entry.grade.trim() ? entry.grade.trim() : null,
        gradedAtMillis: typeof entry.gradedAtMillis === 'number' ? entry.gradedAtMillis : null,
        teacherCommentsJson: typeof entry.teacherCommentsJson === 'string' ? entry.teacherCommentsJson : ''
      });
    } else {
      const submitted = Boolean(prev.canvasSubmitted || entry.canvasSubmitted);
      const graded = Boolean(prev.canvasGraded || entry.canvasGraded);
      const prevComments = String(prev.teacherCommentsJson || '');
      const nextComments = String(entry.teacherCommentsJson || '');
      itemsById.set(entry.itemId, {
        ...prev,
        ...entry,
        descriptionPlain: entry.descriptionPlain || prev.descriptionPlain || '',
        pointsPossible: entry.pointsPossible ?? prev.pointsPossible ?? null,
        htmlUrl: entry.htmlUrl || prev.htmlUrl || null,
        canvasSubmitted: submitted,
        canvasGraded: graded,
        canvasMissing: !submitted && Boolean(prev.canvasMissing || entry.canvasMissing),
        canvasLate: Boolean(prev.canvasLate || entry.canvasLate),
        score: typeof entry.score === 'number' ? entry.score : (typeof prev.score === 'number' ? prev.score : null),
        grade: (typeof entry.grade === 'string' && entry.grade.trim()) ? entry.grade.trim() : (prev.grade || null),
        gradedAtMillis: typeof entry.gradedAtMillis === 'number' ? entry.gradedAtMillis : (typeof prev.gradedAtMillis === 'number' ? prev.gradedAtMillis : null),
        teacherCommentsJson: nextComments.length > prevComments.length ? nextComments : prevComments
      });
    }
  };

  const announcementsById = new Map();
  const upsertAnnouncement = (entry) => {
    if (!entry || !entry.announcementId || !entry.title) return;
    const prev = announcementsById.get(entry.announcementId);
    if (!prev) {
      announcementsById.set(entry.announcementId, entry);
    } else {
      announcementsById.set(entry.announcementId, {
        ...prev,
        ...entry,
        messagePlain: entry.messagePlain || prev.messagePlain || '',
        authorName: entry.authorName || prev.authorName || '',
        htmlUrl: entry.htmlUrl || prev.htmlUrl || null,
        postedAtMillis: Math.max(Number(prev.postedAtMillis) || 0, Number(entry.postedAtMillis) || 0)
      });
    }
  };

  // Process full course announcements from /api/v1/announcements
  for (const ann of rawAnnouncements) {
    if (!ann || ann.id == null) continue;
    const title = String(ann.title || '').trim();
    if (!title) continue;
    const contextCode = String(ann.context_code || '').trim();
    const cid = contextCode.startsWith('course_') ? contextCode.slice('course_'.length) : 'canvas_general';
    if (cid !== 'canvas_general' && courseById.size > 0 && !courseById.has(cid)) continue;
    const course = courseById.get(cid);
    const postedMs =
      parseIsoMillis(ann.posted_at) ??
      parseIsoMillis(ann.created_at) ??
      parseIsoMillis(ann.delayed_post_at) ??
      nowMs;
    const rawHtmlUrl = String(ann.html_url || ann.url || '').trim();
    const htmlUrl = rawHtmlUrl
      ? (rawHtmlUrl.startsWith('http') ? rawHtmlUrl : `https://${host}${rawHtmlUrl}`)
      : null;
    const authorName = String(ann.author?.display_name || ann.user_name || '').trim().slice(0, 160);

    upsertAnnouncement({
      announcementId: `ann_${ann.id}`,
      courseId: cid,
      courseName: course?.name || 'Canvas',
      courseColorIndex: course?.colorIndex ?? stableColorIndex(cid),
      title: title.slice(0, 400),
      messagePlain: stripHtmlToPlain(ann.message || '').slice(0, 8000),
      authorName,
      postedAtMillis: postedMs,
      htmlUrl: htmlUrl ? htmlUrl.slice(0, 1000) : null,
      read: ann.read_state === 'read',
      syncedAtMillis: nowMs
    });
  }

  // Process planner items using canonical Android-compatible IDs (`asgn_` / `plan_`)
  for (const p of Array.isArray(plannerItems) ? plannerItems : []) {
    const plannable = p?.plannable || {};
    const rawType = String(p?.plannable_type || 'assignment').toLowerCase();
    const plannableId = p?.plannable_id ?? plannable?.id;
    if (plannableId == null) continue;
    const rawCid = p?.course_id ?? plannable?.course_id;
    const cid = rawCid != null ? String(rawCid) : 'canvas_general';
    if (rawCid != null && courseById.size > 0 && !courseById.has(cid)) continue;
    const course = courseById.get(cid);
    const title = String(plannable?.title || p?.title || '').trim();
    if (!title) continue;

    if (rawType.includes('announcement')) {
      const annId = `ann_${plannableId}`;
      const postedMs =
        parseIsoMillis(p?.plannable_date || plannable?.created_at || plannable?.updated_at) ?? nowMs;
      const rawHtmlUrl = String(p?.html_url || '').trim();
      const htmlUrl = rawHtmlUrl
        ? (rawHtmlUrl.startsWith('http') ? rawHtmlUrl : `https://${host}${rawHtmlUrl}`)
        : null;
      const existing = announcementsById.get(annId);
      upsertAnnouncement({
        announcementId: annId,
        courseId: cid,
        courseName: course?.name || String(p?.context_name || 'Canvas').trim().slice(0, 200),
        courseColorIndex: course?.colorIndex ?? stableColorIndex(cid),
        title: title.slice(0, 400),
        messagePlain: existing?.messagePlain || stripHtmlToPlain(plannable?.message || plannable?.description || '').slice(0, 8000),
        authorName: existing?.authorName || '',
        postedAtMillis: existing?.postedAtMillis || postedMs,
        htmlUrl: existing?.htmlUrl || (htmlUrl ? htmlUrl.slice(0, 1000) : null),
        read: Boolean(existing?.read || p?.planner_override?.dismissed),
        syncedAtMillis: nowMs
      });
      continue;
    }

    const itemType = mapCanvasItemType(rawType);
    const dueAtMillis = parseIsoMillis(p?.plannable_date || plannable?.due_at || plannable?.todo_date);
    const sub = typeof p?.submissions === 'object' && p?.submissions !== null ? p.submissions : {};
    const overrideDone = Boolean(p?.planner_override?.marked_complete || p?.planner_override?.dismissed);
    const canvasSubmitted = Boolean(sub.submitted || sub.excused || overrideDone);
    const canvasGraded = Boolean(sub.graded);
    // Keep missing=true even when graded (e.g., teacher entered a 0 for a missing assignment)
    const canvasMissing = !canvasSubmitted && Boolean(sub.missing);
    const canvasLate = Boolean(sub.late);

    // Skip past calendar events (e.g. finished lectures/meetings) from lookback window
    if (itemType === 'EVENT' && !canvasMissing && dueAtMillis != null && dueAtMillis < startTodayMs) {
      continue;
    }

    const stableNumId = (itemType === 'ASSIGNMENT' || itemType === 'QUIZ' || itemType === 'DISCUSSION')
      ? (plannable?.assignment_id ?? plannableId)
      : plannableId;
    const itemId = (itemType === 'ASSIGNMENT' || itemType === 'QUIZ' || itemType === 'DISCUSSION')
      ? `asgn_${stableNumId}`
      : `plan_${stableNumId}`;

    const htmlUrl = p?.html_url
      ? (p.html_url.startsWith('http') ? p.html_url : `https://${host}${p.html_url}`)
      : null;

    upsertItem({
      itemId,
      courseId: cid,
      courseName: course?.name || String(p?.context_name || 'Canvas').trim().slice(0, 200),
      courseColorIndex: course?.colorIndex ?? stableColorIndex(cid),
      title: title.slice(0, 400),
      itemType,
      dueAtMillis,
      allDay: Boolean(plannable?.all_day),
      pointsPossible: typeof plannable?.points_possible === 'number' && plannable.points_possible >= 0
        ? plannable.points_possible
        : null,
      descriptionPlain: stripHtmlToPlain(plannable?.description || plannable?.details || ''),
      descriptionHtml: String(plannable?.description || plannable?.details || '').slice(0, 60000),
      htmlUrl: htmlUrl ? htmlUrl.slice(0, 1000) : null,
      canvasSubmitted,
      canvasGraded,
      canvasMissing,
      canvasLate,
      syncedAtMillis: nowMs
    });
  }

  // Process missing submissions
  for (const a of Array.isArray(missingSubs) ? missingSubs : []) {
    if (!a || a.id == null || !a.name) continue;
    if (a.published === false) continue;
    const cid = String(a.course_id ?? 'canvas_general');
    if (a.course_id != null && courseById.size > 0 && !courseById.has(cid)) continue;
    const sub = a.submission || {};
    const dueAtMillis = parseIsoMillis(a.due_at);
    const subDetails = extractSubmissionDetails(sub, dueAtMillis, nowMs);
    const isSubmittedOrExcused = Boolean(a.excused || subDetails.submitted);
    const isGraded = subDetails.graded;
    const isMissing = !isSubmittedOrExcused && sub.missing !== false;
    const isLate = subDetails.late;
    const course = courseById.get(cid);
    upsertItem({
      itemId: `asgn_${a.id}`,
      courseId: cid,
      courseName: course?.name || String(a.course?.name || 'Canvas').trim().slice(0, 200),
      courseColorIndex: course?.colorIndex ?? stableColorIndex(cid),
      title: String(a.name).trim().slice(0, 400),
      itemType: a.is_quiz_assignment ? 'QUIZ' : 'ASSIGNMENT',
      dueAtMillis,
      allDay: false,
      pointsPossible: typeof a.points_possible === 'number' && a.points_possible >= 0 ? a.points_possible : null,
      descriptionPlain: stripHtmlToPlain(a.description || ''),
      descriptionHtml: String(a.description || '').slice(0, 60000),
      htmlUrl: a.html_url ? String(a.html_url).slice(0, 1000) : null,
      canvasSubmitted: isSubmittedOrExcused,
      canvasGraded: isGraded,
      canvasMissing: isMissing,
      canvasLate: isLate,
      score: subDetails.score,
      grade: subDetails.grade,
      gradedAtMillis: subDetails.gradedAtMillis,
      teacherCommentsJson: subDetails.teacherCommentsJson,
      syncedAtMillis: nowMs
    });
  }

  // Process per-course upcoming assignments (rich descriptions & submission status)
  courseAssignmentsLists.forEach((assignList, idx) => {
    const course = courses[idx];
    if (!course || !Array.isArray(assignList)) return;
    for (const a of assignList) {
      if (!a || a.id == null || !a.name) continue;
      if (a.published === false) continue;
      const dueAtMillis = parseIsoMillis(a.due_at);
      const subDetails = extractSubmissionDetails(a.submission, dueAtMillis, nowMs);
      upsertItem({
        itemId: `asgn_${a.id}`,
        courseId: course.courseId,
        courseName: course.name,
        courseColorIndex: course.colorIndex,
        title: String(a.name).trim().slice(0, 400),
        itemType: a.is_quiz_assignment ? 'QUIZ' : 'ASSIGNMENT',
        dueAtMillis,
        allDay: false,
        pointsPossible: typeof a.points_possible === 'number' && a.points_possible >= 0 ? a.points_possible : null,
        descriptionPlain: stripHtmlToPlain(a.description || ''),
        descriptionHtml: String(a.description || '').slice(0, 60000),
        htmlUrl: a.html_url ? String(a.html_url).slice(0, 1000) : null,
        canvasSubmitted: subDetails.submitted,
        canvasGraded: subDetails.graded,
        canvasMissing: subDetails.missing,
        canvasLate: subDetails.late,
        score: subDetails.score,
        grade: subDetails.grade,
        gradedAtMillis: subDetails.gradedAtMillis,
        teacherCommentsJson: subDetails.teacherCommentsJson,
        syncedAtMillis: nowMs
      });
    }
  });

  // Enrich all `asgn_<id>` items with exact scores, grades, graded timestamps, and teacher comments
  if (submissionsByAssignmentId.size > 0) {
    for (const [key, item] of itemsById.entries()) {
      if (!key.startsWith('asgn_')) continue;
      const asgnId = key.slice('asgn_'.length);
      const sub = submissionsByAssignmentId.get(asgnId);
      if (!sub) continue;
      itemsById.set(key, applySubmissionDtoToItem(item, sub, nowMs));
    }
  }

  const dedupedItems = dedupeAcademicItems(Array.from(itemsById.values())).map(({ _duplicateDocIds, ...clean }) => clean);
  const announcements = Array.from(announcementsById.values())
    .sort((a, b) => (Number(b.postedAtMillis) || 0) - (Number(a.postedAtMillis) || 0))
    .slice(0, 60);

  return {
    schoolHost: host,
    studentName: String(userDto?.short_name || userDto?.name || '').trim(),
    courses,
    items: dedupedItems,
    announcements,
    syncedAtMillis: nowMs,
    meta: {
      canPruneCourses: Array.isArray(rawCourses) && courses.length > 0,
      canPruneItems: anyItemEndpointSucceeded,
      canPruneAnnouncements: announcementsApiOk && announcements.length > 0,
      submissionsSynced: submissionsFetchedCount > 0,
      proxySupportsSubmissionComments: !submissionsAllowlistBlocked
    }
  };
}

/**
 * Fetches a single assignment's submission (score, grade, and teacher comments) on demand.
 * Falls back cleanly to /assignments?include[]=submission if an older Cloudflare Worker hasn't
 * allowlisted /submissions/self yet.
 */
export async function fetchSingleAssignmentSubmission({ schoolHost, accessToken, proxyUrl, courseId, assignmentId, getFirebaseIdToken = null }) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const cid = String(courseId || '').trim();
  const aid = String(assignmentId || '').trim();
  const base = normalizeProxyUrl(proxyUrl);
  if (!base || !host || !token || !cid || !aid || !/^\d+$/.test(cid) || !/^\d+$/.test(aid)) {
    return { submission: null, proxyNeedsCommentsUpdate: false };
  }
  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);

  try {
    const sub = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/assignments/${encodeURIComponent(aid)}/submissions/self?include[]=submission_comments`,
      firebaseAuthHeaders
    });
    return { submission: sub && typeof sub === 'object' ? sub : null, proxyNeedsCommentsUpdate: false };
  } catch (err) {
    if (!isProxyAllowlistError(err)) {
      throw err;
    }
    // Older Worker deployed without /submissions/self — fall back to allowlisted assignments route for grades
    const list = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/assignments?include[]=submission&per_page=100`,
      firebaseAuthHeaders
    }).catch(() => []);
    const matched = Array.isArray(list) ? list.find((a) => String(a?.id) === aid) : null;
    return {
      submission: matched?.submission && typeof matched.submission === 'object'
        ? { ...matched.submission, assignment_id: matched.id }
        : null,
      proxyNeedsCommentsUpdate: true
    };
  }
}

/**
 * Fetches full assignment details (rich HTML description + attachments) and prefetches
 * Canvas file metadata in parallel so downloads are ready before the student taps.
 * Gracefully degrades if an older Cloudflare Worker hasn't allowlisted the new file routes yet.
 */
export async function fetchAssignmentDetailAndFiles({
  schoolHost,
  accessToken,
  proxyUrl,
  courseId,
  assignmentId,
  parseContentFn,
  fallbackDescriptionHtml = '',
  fallbackDescriptionPlain = '',
  getFirebaseIdToken = null
}) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const cid = String(courseId || '').trim();
  const aid = String(assignmentId || '').trim();
  const base = normalizeProxyUrl(proxyUrl);

  if (!base || !host || !token || !cid || !aid || !/^\d+$/.test(cid) || !/^\d+$/.test(aid)) {
    const parsed = typeof parseContentFn === 'function'
      ? parseContentFn({
          descriptionHtml: fallbackDescriptionHtml,
          descriptionPlain: fallbackDescriptionPlain,
          attachments: [],
          schoolHost: host,
          defaultCourseId: cid
        })
      : { plainText: fallbackDescriptionPlain, links: [], fileRefs: [] };
    return {
      descriptionHtml: fallbackDescriptionHtml,
      descriptionPlain: parsed.plainText || fallbackDescriptionPlain,
      links: parsed.links || [],
      files: parsed.fileRefs || [],
      proxyNeedsFilesUpdate: false,
      fetchError: ''
    };
  }

  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);
  let assignmentDto = null;
  let proxyNeedsFilesUpdate = false;
  let fetchError = '';

  try {
    assignmentDto = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/assignments/${encodeURIComponent(aid)}`,
      firebaseAuthHeaders
    });
  } catch (err) {
    if (isProxyAllowlistError(err)) {
      proxyNeedsFilesUpdate = true;
      // Older Cloudflare Worker fallback: pull from already-allowlisted /courses/:cid/assignments list
      try {
        const list = await canvasGetJson({
          proxyUrl: base,
          schoolHost: host,
          accessToken: token,
          pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/assignments?per_page=100`,
          firebaseAuthHeaders
        });
        assignmentDto = Array.isArray(list) ? list.find((a) => String(a?.id) === aid) || null : null;
      } catch (fallbackErr) {
        fetchError = fallbackErr?.message || 'Could not load full assignment details from Canvas.';
      }
    } else {
      fetchError = err?.message || 'Could not load full assignment details from Canvas.';
    }
  }

  const descriptionHtml = String(assignmentDto?.description || fallbackDescriptionHtml || '').slice(0, 60000);
  const rawAttachments = Array.isArray(assignmentDto?.attachments) ? assignmentDto.attachments : [];

  const parsed = typeof parseContentFn === 'function'
    ? parseContentFn({
        descriptionHtml,
        descriptionPlain: fallbackDescriptionPlain,
        attachments: rawAttachments,
        schoolHost: host,
        defaultCourseId: cid
      })
    : { plainText: stripHtmlToPlain(descriptionHtml) || fallbackDescriptionPlain, links: [], fileRefs: [] };

  const initialFiles = Array.isArray(parsed.fileRefs) ? parsed.fileRefs : [];

  // Prefetch metadata for each discovered Canvas file in parallel so names, sizes, and MIME types are ready immediately
  const enrichedFiles = await Promise.all(
    initialFiles.map(async (ref) => {
      const fid = String(ref.fileId || '').trim();
      const fileCid = String(ref.courseId || cid || '').trim();
      if (!/^\d+$/.test(fid)) return { ...ref, fetchable: false };
      if (proxyNeedsFilesUpdate) {
        return {
          ...ref,
          fetchable: false,
          fetchError: 'File downloads require the updated Canvas proxy. Open in Canvas instead.'
        };
      }
      const metaPath = /^\d+$/.test(fileCid)
        ? `/api/v1/courses/${encodeURIComponent(fileCid)}/files/${encodeURIComponent(fid)}`
        : `/api/v1/files/${encodeURIComponent(fid)}`;
      try {
        const meta = await canvasGetJson({
          proxyUrl: base,
          schoolHost: host,
          accessToken: token,
          pathAndQuery: metaPath,
          firebaseAuthHeaders
        });
        return {
          ...ref,
          fileId: fid,
          courseId: fileCid,
          displayName: String(meta?.display_name || meta?.filename || ref.displayName || `File ${fid}`).trim(),
          filename: String(meta?.filename || meta?.display_name || ref.filename || `file-${fid}`).trim(),
          contentType: String(meta?.['content-type'] || meta?.content_type || ref.contentType || '').trim(),
          size: Number.isFinite(Number(meta?.size)) ? Number(meta.size) : ref.size,
          lockedForUser: Boolean(meta?.locked_for_user),
          fetchable: !meta?.locked_for_user,
          fetchError: meta?.locked_for_user ? 'This file is locked in Canvas.' : '',
          sourceLabel: 'From Assignment'
        };
      } catch (err) {
        if (isProxyAllowlistError(err)) {
          proxyNeedsFilesUpdate = true;
          return {
            ...ref,
            fileId: fid,
            courseId: fileCid,
            fetchable: false,
            fetchError: 'File downloads require updating the Cloudflare Worker proxy. Open in Canvas instead.',
            sourceLabel: 'From Assignment'
          };
        }
        return {
          ...ref,
          fileId: fid,
          courseId: fileCid,
          fetchable: false,
          fetchError: err?.message || 'Could not load this file from Canvas.',
          sourceLabel: 'From Assignment'
        };
      }
    })
  );

  return {
    descriptionHtml,
    descriptionPlain: parsed.plainText || stripHtmlToPlain(descriptionHtml) || fallbackDescriptionPlain,
    links: parsed.links || [],
    files: enrichedFiles.map((f) => ({ ...f, sourceLabel: f.sourceLabel || 'From Assignment' })),
    proxyNeedsFilesUpdate,
    fetchError
  };
}

/**
 * Downloads a Canvas attachment blob through DueToday's read-only school proxy
 * with live progress callbacks. The student's Canvas token is sent ONLY to the
 * read-only proxy for their school host (the proxy strips Authorization before
 * following Canvas's signed CDN download redirect).
 */
export async function downloadCanvasFileBlob({
  schoolHost,
  accessToken,
  proxyUrl,
  file,
  onProgress = null,
  getFirebaseIdToken = null
}) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const base = normalizeProxyUrl(proxyUrl);
  const fid = String(file?.fileId || '').trim();
  const cid = String(file?.courseId || '').trim();
  if (!base || !host || !token || !/^\d+$/.test(fid)) {
    throw new Error('Could not fetch this file from Canvas. Open in Canvas instead.');
  }

  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);
  const query = file?.verifier ? `?verifier=${encodeURIComponent(file.verifier)}&download_frd=1` : '?download_frd=1';
  const pathAndQuery = /^\d+$/.test(cid)
    ? `/courses/${encodeURIComponent(cid)}/files/${encodeURIComponent(fid)}/download${query}`
    : `/files/${encodeURIComponent(fid)}/download${query}`;
  const url = `${base}${pathAndQuery}`;

  const res = await fetchWithTimeout(
    url,
    {
      method: 'GET',
      headers: {
        ...(firebaseAuthHeaders || {}),
        Authorization: `Bearer ${token}`,
        'X-Canvas-Host': host,
        Accept: '*/*'
      },
      cache: 'no-store'
    },
    30_000
  );

  if (!res.ok) {
    let detail = '';
    try {
      const txt = await res.text();
      try {
        const parsed = JSON.parse(txt);
        detail = parsed?.error || parsed?.errors?.[0]?.message || '';
      } catch {
        detail = txt.slice(0, 180);
      }
    } catch {
      // Ignore body read error
    }
    if (res.status === 403 && /not allowlisted/i.test(detail)) {
      const err = new Error('File downloads require updating the Canvas proxy Worker. Open the assignment in Canvas instead.');
      err.isProxyAllowlist = true;
      throw err;
    }
    throw new Error(detail || `Could not download file from Canvas (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get('content-type') || file?.contentType || 'application/octet-stream';
  const totalBytes = Number(res.headers.get('content-length') || file?.size || 0);

  let blob;
  if (res.body && typeof res.body.getReader === 'function' && typeof onProgress === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    onProgress({ loaded: 0, total: totalBytes, percent: totalBytes > 0 ? 0 : null });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        const percent = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : null;
        onProgress({ loaded, total: totalBytes, percent });
      }
    }
    blob = new Blob(chunks, { type: contentType });
    onProgress({ loaded, total: loaded || totalBytes, percent: 100 });
  } else {
    if (typeof onProgress === 'function') {
      onProgress({ loaded: 0, total: totalBytes, percent: null });
    }
    blob = await res.blob();
    if (typeof onProgress === 'function') {
      onProgress({ loaded: blob.size, total: blob.size, percent: 100 });
    }
  }

  return {
    blob,
    contentType,
    filename: String(file?.filename || file?.displayName || `canvas-file-${fid}`).trim()
  };
}

/**
 * Lists published Canvas Pages for a course (read-only, device-only token).
 * Gracefully degrades with a clear Open in Canvas fallback if Pages are disabled or proxy needs updating.
 */
export async function fetchCoursePages({
  schoolHost,
  accessToken,
  proxyUrl,
  courseId,
  getFirebaseIdToken = null
}) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const cid = String(courseId || '').trim();
  const base = normalizeProxyUrl(proxyUrl);
  if (!base || !host || !token || !/^\d+$/.test(cid)) {
    return {
      pages: [],
      disabled: false,
      proxyNeedsUpdate: false,
      error: 'Connect Canvas on this device to browse course Pages, or open this course in Canvas.'
    };
  }
  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);
  try {
    const list = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/pages?per_page=100&sort=updated_at&order=desc`,
      firebaseAuthHeaders
    });
    const pages = (Array.isArray(list) ? list : [])
      .filter((p) => p && p.published !== false && (p.url || p.page_id != null))
      .map((p) => ({
        slug: String(p.url || p.page_id).trim(),
        title: String(p.title || p.url || 'Untitled Page').trim().slice(0, 240),
        updatedAtMillis: parseIsoMillis(p.updated_at || p.created_at),
        frontPage: Boolean(p.front_page),
        htmlUrl: p.html_url
          ? String(p.html_url).slice(0, 1000)
          : `https://${host}/courses/${encodeURIComponent(cid)}/pages/${encodeURIComponent(String(p.url || p.page_id))}`
      }));
    return { pages, disabled: false, proxyNeedsUpdate: false, error: '' };
  } catch (err) {
    if (isProxyAllowlistError(err)) {
      return {
        pages: [],
        disabled: false,
        proxyNeedsUpdate: true,
        error: 'Browsing course Pages requires updating the Cloudflare Worker proxy. Open this course in Canvas instead.'
      };
    }
    if (err?.status === 404) {
      return {
        pages: [],
        disabled: true,
        proxyNeedsUpdate: false,
        error: ''
      };
    }
    return {
      pages: [],
      disabled: false,
      proxyNeedsUpdate: false,
      error: err?.message || 'Course Pages are unavailable for this class in Canvas. Open in Canvas instead.'
    };
  }
}

/**
 * Fetches a single Canvas course Page, sanitizes its content, extracts its external links,
 * and prefetches metadata for any Canvas files referenced inside the page.
 */
export async function fetchCoursePageDetail({
  schoolHost,
  accessToken,
  proxyUrl,
  courseId,
  pageSlug,
  parseContentFn,
  getFirebaseIdToken = null
}) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const cid = String(courseId || '').trim();
  const slug = String(pageSlug || '').trim();
  const base = normalizeProxyUrl(proxyUrl);
  if (!base || !host || !token || !/^\d+$/.test(cid) || !slug) {
    return {
      slug,
      title: 'Course Page',
      bodyHtml: '',
      bodyPlain: '',
      links: [],
      files: [],
      htmlUrl: '',
      error: 'Connect Canvas on this device to view this page, or open it in Canvas.'
    };
  }
  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);
  try {
    const pageDto = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/pages/${encodeURIComponent(slug)}`,
      firebaseAuthHeaders
    });
    const title = String(pageDto?.title || slug || 'Course Page').trim().slice(0, 240);
    const bodyHtml = String(pageDto?.body || '').slice(0, 80000);
    const htmlUrl = pageDto?.html_url
      ? String(pageDto.html_url).slice(0, 1000)
      : `https://${host}/courses/${encodeURIComponent(cid)}/pages/${encodeURIComponent(slug)}`;

    const parsed = typeof parseContentFn === 'function'
      ? parseContentFn({
          descriptionHtml: bodyHtml,
          descriptionPlain: '',
          attachments: [],
          schoolHost: host,
          defaultCourseId: cid
        })
      : { plainText: stripHtmlToPlain(bodyHtml), links: [], fileRefs: [] };

    const sourceLabel = `From Page: ${title}`;
    const enrichedFiles = await Promise.all(
      (Array.isArray(parsed.fileRefs) ? parsed.fileRefs : []).map(async (ref) => {
        const fid = String(ref.fileId || '').trim();
        const fileCid = String(ref.courseId || cid || '').trim();
        if (!/^\d+$/.test(fid)) return { ...ref, fetchable: false, sourceLabel };
        const metaPath = /^\d+$/.test(fileCid)
          ? `/api/v1/courses/${encodeURIComponent(fileCid)}/files/${encodeURIComponent(fid)}`
          : `/api/v1/files/${encodeURIComponent(fid)}`;
        try {
          const meta = await canvasGetJson({
            proxyUrl: base,
            schoolHost: host,
            accessToken: token,
            pathAndQuery: metaPath,
            firebaseAuthHeaders
          });
          return {
            ...ref,
            fileId: fid,
            courseId: fileCid,
            displayName: String(meta?.display_name || meta?.filename || ref.displayName || `File ${fid}`).trim(),
            filename: String(meta?.filename || meta?.display_name || ref.filename || `file-${fid}`).trim(),
            contentType: String(meta?.['content-type'] || meta?.content_type || ref.contentType || '').trim(),
            size: Number.isFinite(Number(meta?.size)) ? Number(meta.size) : ref.size,
            lockedForUser: Boolean(meta?.locked_for_user),
            fetchable: !meta?.locked_for_user,
            fetchError: meta?.locked_for_user ? 'This file is locked in Canvas.' : '',
            sourceLabel
          };
        } catch (err) {
          return {
            ...ref,
            fileId: fid,
            courseId: fileCid,
            fetchable: false,
            fetchError: isProxyAllowlistError(err)
              ? 'File downloads require updating the Cloudflare Worker proxy. Open in Canvas instead.'
              : err?.message || 'Could not load this file from Canvas.',
            sourceLabel
          };
        }
      })
    );

    return {
      slug,
      title,
      updatedAtMillis: parseIsoMillis(pageDto?.updated_at || pageDto?.created_at),
      bodyHtml,
      bodyPlain: parsed.plainText || stripHtmlToPlain(bodyHtml),
      links: parsed.links || [],
      files: enrichedFiles,
      htmlUrl,
      error: ''
    };
  } catch (err) {
    return {
      slug,
      title: slug || 'Course Page',
      bodyHtml: '',
      bodyPlain: '',
      links: [],
      files: [],
      htmlUrl: `https://${host}/courses/${encodeURIComponent(cid)}/pages/${encodeURIComponent(slug)}`,
      error: isProxyAllowlistError(err)
        ? 'Viewing course Pages requires updating the Cloudflare Worker proxy. Open in Canvas instead.'
        : err?.message || 'Could not load this Canvas page. Open it in Canvas instead.'
    };
  }
}

/**
 * Lists files from the Canvas course Files tab (read-only, device-only token).
 * Each file is ready for one-tap instant download and PDF/image preview.
 */
export async function fetchCourseFiles({
  schoolHost,
  accessToken,
  proxyUrl,
  courseId,
  getFirebaseIdToken = null
}) {
  const host = normalizeCanvasHost(schoolHost);
  const token = String(accessToken || '').replace(/^bearer\s+/i, '').replace(/\s+/g, '').trim();
  const cid = String(courseId || '').trim();
  const base = normalizeProxyUrl(proxyUrl);
  if (!base || !host || !token || !/^\d+$/.test(cid)) {
    return {
      files: [],
      disabled: false,
      proxyNeedsUpdate: false,
      error: 'Connect Canvas on this device to browse course Files, or open this course in Canvas.'
    };
  }
  const firebaseAuthHeaders = await resolveWorkerFirebaseAuthHeaders(base, getFirebaseIdToken);
  try {
    const list = await canvasGetJson({
      proxyUrl: base,
      schoolHost: host,
      accessToken: token,
      pathAndQuery: `/api/v1/courses/${encodeURIComponent(cid)}/files?per_page=100&sort=updated_at&order=desc`,
      firebaseAuthHeaders
    });
    const files = (Array.isArray(list) ? list : [])
      .filter((f) => f && f.id != null && !f.hidden_for_user)
      .map((f) => ({
        fileId: String(f.id),
        courseId: cid,
        displayName: String(f.display_name || f.filename || `File ${f.id}`).trim(),
        filename: String(f.filename || f.display_name || `file-${f.id}`).trim(),
        contentType: String(f['content-type'] || f.content_type || '').trim(),
        size: Number.isFinite(Number(f.size)) ? Number(f.size) : null,
        updatedAtMillis: parseIsoMillis(f.updated_at || f.modified_at || f.created_at),
        lockedForUser: Boolean(f.locked_for_user),
        fetchable: !f.locked_for_user,
        fetchError: f.locked_for_user ? 'This file is locked in Canvas.' : '',
        sourceLabel: 'Course Files'
      }));
    return { files, disabled: false, proxyNeedsUpdate: false, error: '' };
  } catch (err) {
    if (isProxyAllowlistError(err)) {
      return {
        files: [],
        disabled: false,
        proxyNeedsUpdate: true,
        error: 'Browsing course Files requires updating the Cloudflare Worker proxy. Open this course in Canvas instead.'
      };
    }
    if (err?.status === 404) {
      return {
        files: [],
        disabled: true,
        proxyNeedsUpdate: false,
        error: ''
      };
    }
    return {
      files: [],
      disabled: false,
      proxyNeedsUpdate: false,
      error: err?.message || 'Course Files are unavailable for this class in Canvas. Open in Canvas instead.'
    };
  }
}

