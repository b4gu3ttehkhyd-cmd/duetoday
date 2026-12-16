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
      targetPath = pathname === '/index.html' ? '/' : pathname;
    } else if (host === 'duetodays.com' && loc.protocol === 'http:') {
      targetPath = pathname === '/index.html' ? '/' : pathname;
    } else if (host === 'b4gu3ttehkhyd-cmd.github.io') {
      var stripped = pathname.replace(/^\/duetoday(?=\/|$)/i, '') || '/';
      if (!stripped.startsWith('/')) stripped = '/' + stripped;
      if (stripped === '/index.html') stripped = '/';
      targetPath = stripped;
    }

    if (!targetPath) return;

    var targetUrl = 'https://duetodays.com' + targetPath + (loc.search || '') + (loc.hash || '');
    if (targetUrl !== loc.href) {
      loc.replace(targetUrl);
    }
  } catch {
    // Non-fatal in restricted frames or sandboxed previews
  }
})();
