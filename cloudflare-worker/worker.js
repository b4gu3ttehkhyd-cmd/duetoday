/**
 * DueToday — Secure Canvas LMS Read-Only CORS Proxy (Cloudflare Worker)
 *
 * Deploy free on https://dash.cloudflare.com -> Workers & Pages -> Create Worker,
 * paste this file, Deploy, and add the resulting https://<name>.<subaccount>.workers.dev
 * URL as a GitHub Actions secret named CANVAS_PROXY_URL.
 *
 * Security guarantees:
 * - Strictly GET/OPTIONS only (read-only; cannot mutate Canvas data).
 * - Strict path allowlist limited to Canvas LMS student read endpoints & .ics feeds.
 * - Strict hostname validation blocking localhost, private IPs, and non-HTTPS targets.
 * - Never stores or logs Authorization tokens.
 */

const ALLOWED_ORIGINS = [
  'https://b4gu3ttehkhyd-cmd.github.io',
  'http://localhost:8000',
  'http://localhost:3000',
  'http://127.0.0.1:8000'
];

const ALLOWED_PATH_PATTERNS = [
  /^\/api\/v1\/users\/self$/,
  /^\/api\/v1\/users\/self\/enrollments$/,
  /^\/api\/v1\/users\/self\/todo$/,
  /^\/api\/v1\/users\/self\/missing_submissions$/,
  /^\/api\/v1\/users\/self\/upcoming_events$/,
  /^\/api\/v1\/courses$/,
  /^\/api\/v1\/courses\/\d+\/assignments$/,
  /^\/api\/v1\/planner\/items$/,
  /^\/api\/v1\/announcements$/,
  /^\/feeds\/calendars\/[A-Za-z0-9_.\-]+\.ics$/
];

function isValidPublicCanvasHost(rawHost) {
  if (!rawHost || typeof rawHost !== 'string') return false;
  const host = rawHost.trim().toLowerCase();
  if (host.length < 4 || host.length > 200) return false;
  if (!/^[a-z0-9.-]+$/.test(host)) return false;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || host.includes('..')) return false;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
  // Block raw IPv4 addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  return true;
}

function corsHeadersFor(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, X-Canvas-Host, Accept',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin, Authorization, X-Canvas-Host'
  };
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeadersFor(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'GET') {
      return new Response(JSON.stringify({ error: 'Only GET requests are allowed.' }), {
        status: 405,
        headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    const incomingUrl = new URL(request.url);
    const canvasHost = (request.headers.get('X-Canvas-Host') || '').trim().toLowerCase();

    if (incomingUrl.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'duetoday-canvas-proxy' }), {
        status: 200,
        headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    if (!isValidPublicCanvasHost(canvasHost)) {
      return new Response(JSON.stringify({ error: 'Invalid or missing X-Canvas-Host header.' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    const pathAllowed = ALLOWED_PATH_PATTERNS.some((rx) => rx.test(incomingUrl.pathname));
    if (!pathAllowed) {
      return new Response(JSON.stringify({ error: 'Endpoint path is not allowlisted.' }), {
        status: 403,
        headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
      });
    }

    const targetUrl = `https://${canvasHost}${incomingUrl.pathname}${incomingUrl.search}`;
    const forwardHeaders = new Headers();
    const auth = request.headers.get('Authorization');
    if (auth && auth.startsWith('Bearer ')) {
      forwardHeaders.set('Authorization', auth);
    }
    forwardHeaders.set('Accept', request.headers.get('Accept') || 'application/json');
    forwardHeaders.set('Cache-Control', 'no-cache, no-store');
    forwardHeaders.set('User-Agent', 'DueToday-Planner/1.0 (+https://b4gu3ttehkhyd-cmd.github.io/duetoday/)');

    try {
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: forwardHeaders,
        redirect: 'follow',
        cf: {
          cacheTtl: -1,
          cacheEverything: false
        }
      });

      const responseHeaders = new Headers(cors);
      responseHeaders.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
      responseHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      responseHeaders.set('Pragma', 'no-cache');

      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: `Could not reach ${canvasHost}: ${err.message}` }), {
        status: 502,
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }
  }
};
