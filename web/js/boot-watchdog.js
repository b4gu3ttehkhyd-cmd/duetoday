/**
 * DueToday Boot Watchdog (CSP-compliant external classic script).
 *
 * Runs independently of the ES module graph so that if a module fails to fetch,
 * link, or finish bootstrapping (for example due to a stale service-worker cache,
 * blocked CDN, or fatal ESM error), the page can never remain stuck indefinitely
 * on "Preparing your workspace…".
 *
 * Security & privacy invariants:
 * - Zero inline scripts or innerHTML injection (CSP script-src 'self' compliant).
 * - Never reads or displays previous-user data, Canvas tokens, or cached workspace items.
 * - Never grants account or admin access; only offers safe reload/cache-reset
 *   recovery and links to static Privacy / Accessibility pages.
 */
(function initDueTodayBootWatchdog(globalObj) {
  'use strict';

  var DEFAULT_TIMEOUT_MS = 12000;
  var FAST_ERROR_FALLBACK_MS = 2500;

  function createBootWatchdog(options) {
    var opts = options || {};
    var win = opts.window || (typeof window !== 'undefined' ? window : null);
    var doc = opts.document || (typeof document !== 'undefined' ? document : null);
    var timeoutMs = typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0 ? opts.timeoutMs : DEFAULT_TIMEOUT_MS;
    var fastErrorMs =
      typeof opts.fastErrorMs === 'number' && opts.fastErrorMs > 0 ? opts.fastErrorMs : FAST_ERROR_FALLBACK_MS;
    var setTimeoutFn = opts.setTimeout || (win && win.setTimeout ? win.setTimeout.bind(win) : setTimeout);
    var clearTimeoutFn = opts.clearTimeout || (win && win.clearTimeout ? win.clearTimeout.bind(win) : clearTimeout);

    var started = false;
    var settled = false;
    var fallbackRendered = false;
    var bootErrorSeen = false;
    var mainTimer = null;
    var fastTimer = null;
    var listenersAttached = false;

    function clearTimers() {
      if (mainTimer !== null) {
        clearTimeoutFn(mainTimer);
        mainTimer = null;
      }
      if (fastTimer !== null) {
        clearTimeoutFn(fastTimer);
        fastTimer = null;
      }
    }

    function detachListeners() {
      if (!listenersAttached || !win || typeof win.removeEventListener !== 'function') return;
      listenersAttached = false;
      win.removeEventListener('error', handleWindowError);
      win.removeEventListener('unhandledrejection', handleUnhandledRejection);
      if (doc && typeof doc.querySelector === 'function') {
        var entryScript = doc.querySelector('script[data-duetoday-entry="true"]');
        if (entryScript && typeof entryScript.removeEventListener === 'function') {
          entryScript.removeEventListener('error', handleEntryScriptError);
        }
      }
    }

    function buildCacheBustUrl(href) {
      try {
        var parsed = new URL(href || (win && win.location ? win.location.href : 'https://duetodays.com/'));
        parsed.searchParams.set('v', 'retry_' + Date.now());
        return parsed.toString();
      } catch {
        return './?v=retry_' + Date.now();
      }
    }

    function reloadPage() {
      if (!win || !win.location) return;
      var nextUrl = buildCacheBustUrl(win.location.href);
      if (typeof win.location.replace === 'function') {
        win.location.replace(nextUrl);
      } else if (typeof win.location.reload === 'function') {
        win.location.reload();
      }
    }

    function resetAppCacheAndReload() {
      var tasks = [];
      try {
        if (win && win.navigator && win.navigator.serviceWorker && typeof win.navigator.serviceWorker.getRegistrations === 'function') {
          tasks.push(
            win.navigator.serviceWorker
              .getRegistrations()
              .then(function (regs) {
                return Promise.all(
                  (regs || []).map(function (reg) {
                    try {
                      if (reg && reg.waiting && typeof reg.waiting.postMessage === 'function') {
                        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                      }
                      return reg && typeof reg.unregister === 'function' ? reg.unregister() : Promise.resolve(false);
                    } catch {
                      return Promise.resolve(false);
                    }
                  })
                );
              })
              .catch(function () {})
          );
        }
      } catch {
        // Ignore restricted SW environments
      }

      try {
        if (win && win.caches && typeof win.caches.keys === 'function') {
          tasks.push(
            win.caches
              .keys()
              .then(function (keys) {
                return Promise.all(
                  (keys || []).map(function (key) {
                    try {
                      return win.caches.delete(key).catch(function () {
                        return false;
                      });
                    } catch {
                      return Promise.resolve(false);
                    }
                  })
                );
              })
              .catch(function () {})
          );
        }
      } catch {
        // Ignore restricted Cache Storage environments
      }

      return Promise.all(tasks)
        .catch(function () {})
        .finally(function () {
          reloadPage();
        });
    }

    function renderFallback(reason) {
      if (settled || fallbackRendered) return false;
      if (!doc || typeof doc.getElementById !== 'function') return false;

      var appRoot = doc.getElementById('app-root');
      if (!appRoot) return false;

      // Only intervene if the static boot screen is still on screen or root is empty
      var bootScreen = typeof appRoot.querySelector === 'function' ? appRoot.querySelector('.boot-screen') : null;
      if (!bootScreen && appRoot.children && appRoot.children.length > 0) {
        settled = true;
        clearTimers();
        detachListeners();
        return false;
      }

      fallbackRendered = true;
      clearTimers();

      if (!bootScreen) {
        bootScreen = doc.createElement('div');
        bootScreen.className = 'boot-screen';
        appRoot.appendChild(bootScreen);
      }

      var labelEl = typeof bootScreen.querySelector === 'function' ? bootScreen.querySelector('.boot-label') : null;
      if (labelEl) {
        labelEl.textContent =
          reason === 'module_error'
            ? 'DueToday could not finish starting.'
            : 'Startup is taking longer than expected.';
      }

      var existingCard =
        typeof bootScreen.querySelector === 'function' ? bootScreen.querySelector('.boot-recovery-card') : null;
      if (existingCard && existingCard.parentNode) {
        existingCard.parentNode.removeChild(existingCard);
      }

      var card = doc.createElement('section');
      card.className = 'boot-recovery-card';
      card.setAttribute('role', 'alert');
      card.setAttribute('aria-live', 'assertive');

      var heading = doc.createElement('h1');
      heading.className = 'boot-recovery-title';
      heading.textContent =
        reason === 'module_error'
          ? 'Unable to load the workspace script'
          : 'Workspace startup timed out';

      var desc = doc.createElement('p');
      desc.className = 'boot-recovery-desc';
      desc.textContent =
        reason === 'module_error'
          ? 'A browser script failed to load or your cached app files are out of date. Reloading or resetting cached app files usually fixes this immediately—your cloud data stays safe.'
          : 'Your network or cached app files slowed down startup. Retry loading DueToday, or reset cached app files to fetch a fresh copy—your cloud data stays safe.';

      var actions = doc.createElement('div');
      actions.className = 'boot-recovery-actions';

      var reloadBtn = doc.createElement('button');
      reloadBtn.type = 'button';
      reloadBtn.className = 'btn btn-primary btn-sm';
      reloadBtn.textContent = 'Reload DueToday';
      reloadBtn.addEventListener('click', function () {
        reloadBtn.disabled = true;
        reloadBtn.textContent = 'Reloading…';
        reloadPage();
      });

      var resetBtn = doc.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-outline btn-sm';
      resetBtn.textContent = 'Reset App Cache & Reload';
      resetBtn.addEventListener('click', function () {
        resetBtn.disabled = true;
        resetBtn.textContent = 'Clearing cache…';
        resetAppCacheAndReload();
      });

      actions.appendChild(reloadBtn);
      actions.appendChild(resetBtn);

      var links = doc.createElement('nav');
      links.className = 'boot-recovery-links';
      links.setAttribute('aria-label', 'Help and policy links');

      var privacyLink = doc.createElement('a');
      privacyLink.href = './privacy.html';
      privacyLink.textContent = 'Privacy & Security';

      var sep = doc.createElement('span');
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = ' · ';

      var a11yLink = doc.createElement('a');
      a11yLink.href = './accessibility.html';
      a11yLink.textContent = 'Accessibility';

      links.appendChild(privacyLink);
      links.appendChild(sep);
      links.appendChild(a11yLink);

      card.appendChild(heading);
      card.appendChild(desc);
      card.appendChild(actions);
      card.appendChild(links);

      bootScreen.appendChild(card);
      return true;
    }

    function scheduleFastFallback(reason) {
      if (settled || fallbackRendered) return;
      bootErrorSeen = true;
      if (fastTimer !== null) return;
      fastTimer = setTimeoutFn(function () {
        fastTimer = null;
        if (!settled && !fallbackRendered) {
          renderFallback(reason || 'module_error');
        }
      }, fastErrorMs);
    }

    function isBootScreenOrEmpty() {
      if (!doc || typeof doc.getElementById !== 'function') return true;
      var appRoot = doc.getElementById('app-root');
      if (!appRoot) return true;
      if (!appRoot.children || appRoot.children.length === 0) return true;
      return Boolean(typeof appRoot.querySelector === 'function' && appRoot.querySelector('.boot-screen'));
    }

    function handleWindowError(event) {
      if (settled || (started && !isBootScreenOrEmpty())) return;
      var msg = String((event && (event.message || (event.error && event.error.message))) || '');
      var src = String((event && event.filename) || '');
      if (
        !src ||
        src.indexOf('/js/') !== -1 ||
        /export|import|module|syntaxerror|typeerror|failed to fetch|load/i.test(msg)
      ) {
        scheduleFastFallback('module_error');
      }
    }

    function handleUnhandledRejection() {
      if (settled || (started && !isBootScreenOrEmpty())) return;
      scheduleFastFallback('module_error');
    }

    function handleEntryScriptError() {
      if (settled) return;
      scheduleFastFallback('module_error');
    }

    function arm() {
      if (settled) return api;
      clearTimers();
      mainTimer = setTimeoutFn(function () {
        mainTimer = null;
        if (!settled) {
          renderFallback(bootErrorSeen ? 'module_error' : 'timeout');
        }
      }, timeoutMs);

      if (!listenersAttached && win && typeof win.addEventListener === 'function') {
        listenersAttached = true;
        win.addEventListener('error', handleWindowError);
        win.addEventListener('unhandledrejection', handleUnhandledRejection);
        if (doc && typeof doc.querySelector === 'function') {
          var entryScript = doc.querySelector('script[data-duetoday-entry="true"]');
          if (entryScript && typeof entryScript.addEventListener === 'function') {
            entryScript.addEventListener('error', handleEntryScriptError);
          }
        }
      }
      return api;
    }

    var api = {
      arm: arm,
      markStarted: function () {
        started = true;
      },
      markSettled: function () {
        settled = true;
        clearTimers();
        detachListeners();
      },
      isStarted: function () {
        return started;
      },
      isSettled: function () {
        return settled;
      },
      isFallbackRendered: function () {
        return fallbackRendered;
      },
      triggerFallback: function (reason) {
        return renderFallback(reason || 'timeout');
      },
      resetAppCacheAndReload: resetAppCacheAndReload,
      destroy: function () {
        clearTimers();
        detachListeners();
      }
    };

    return api;
  }

  if (globalObj) {
    var instance = createBootWatchdog({
      window: typeof window !== 'undefined' ? window : globalObj,
      document: typeof document !== 'undefined' ? document : null
    });
    instance.createBootWatchdog = createBootWatchdog;
    globalObj.__dueTodayBoot = instance;
    if (typeof document !== 'undefined') {
      instance.arm();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
