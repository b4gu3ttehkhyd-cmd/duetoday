/**
 * Canonical domain redirect helper (CSP-safe external script).
 * Redirects browser visits on www.duetodays.com, plain http://duetodays.com,
 * or the legacy GitHub Pages host (b4gu3ttehkhyd-cmd.github.io/duetoday/)
 * to the canonical https://duetodays.com/ URL while preserving query/hash.
 * Never affects localhost, Cloud Run preview hosts, /downloads/*, or /__/auth/*.
 */
(function enforceCanonicalOrigin() {
  try {
    var loc = window.location;
    if (!loc || !loc.hostname) return;
    var host = loc.hostname.toLowerCase();
    var pathname = loc.pathname || '/';

    if (
      pathname.indexOf('/downloads/') !== -1 ||
      pathname.indexOf('/__/auth/') !== -1 ||
      pathname.indexOf('/canvas-proxy') !== -1
    ) {
      return;
    }

    var targetPath = null;

    if (host === 'www.duetodays.com') {
      targetPath = pathname;
    } else if (host === 'duetodays.com' && loc.protocol === 'http:') {
      targetPath = pathname;
    } else if (host === 'b4gu3ttehkhyd-cmd.github.io') {
      targetPath = pathname.replace(/^\/duetoday(?=\/|$)/i, '') || '/';
    }

    if (!targetPath) return;

    // Sanitize path strictly: block protocol-relative (//), backslashes, encoded slashes/backslashes, and traversal
    var cleanPath = String(targetPath || '/').trim();
    if (
      !cleanPath ||
      cleanPath.length > 512 ||
      !cleanPath.startsWith('/') ||
      cleanPath.startsWith('//') ||
      /[\r\n\t\\]/.test(cleanPath) ||
      /^\/+[a-z][a-z0-9+.-]*:/i.test(cleanPath) ||
      /%2f|%5c|%252f|%255c|%00|%0a|%0d/i.test(cleanPath) ||
      cleanPath.split('/').some(function (seg) {
        return seg === '..' || seg === '.';
      })
    ) {
      cleanPath = '/';
    } else {
      cleanPath = cleanPath.replace(/\/{2,}/g, '/');
      if (cleanPath === '/index.html') cleanPath = '/';
    }

    var search = typeof loc.search === 'string' && loc.search.startsWith('?') ? loc.search : '';
    var hash = typeof loc.hash === 'string' && loc.hash.startsWith('#') ? loc.hash : '';
    var targetUrl = 'https://duetodays.com' + cleanPath + search + hash;
    var parsedTarget = new URL(targetUrl);
    if (parsedTarget.origin !== 'https://duetodays.com') return;

    if (targetUrl !== loc.href) {
      loc.replace(targetUrl);
    }
  } catch {
    // Non-fatal in restricted frames or sandboxed previews
  }
})();
