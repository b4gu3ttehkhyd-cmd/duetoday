const CACHE_NAME = 'duetoday-shell-v145';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './terms.html',
  './accessibility.html',
  './styles.css?v=149',
  './js/canonical-redirect.js?v=2',
  './js/boot-watchdog.js?v=2',
  './js/app.js?v=176',
  './js/privacy-theme.js?v=1',
  './js/privacy-content.js?v=3',
  './js/privacy-modal.js?v=7',
  './js/privacy-page.js?v=3',
  './js/terms-content.js?v=1',
  './js/terms-modal.js?v=4',
  './js/terms-page.js?v=1',
  './js/accessibility-content.js?v=3',
  './js/accessibility-modal.js?v=7',
  './js/accessibility-page.js?v=3',
  './js/schedule-scanner.js?v=2',
  './js/scroll-reveal.js?v=6',
  './js/wheel-scroll.js?v=4',
  './js/rubber-band.js?v=5',
  './js/liquid-glass-nav.js?v=125',
  './js/theme-studio.js?v=116',
  './js/ai.js?v=94',
  './js/canvas.js?v=55',
  './js/canvas-modal.js?v=64',
  './js/focus-tab.js?v=63',
  './js/assignment-detail.js?v=7',
  './js/note-detail.js?v=8',
  './js/note-reminder.js?v=2',
  './js/landing.js?v=109',
  './js/sample-demo.js?v=9',
  './js/onboarding.js?v=4',
  './js/modals.js?v=111',
  './js/firebase.js?v=95',
  './js/presence-utils.js?v=1',
  './js/formatters.js?v=34',
  './js/dom.js?v=86',
  './js/security-utils.js?v=2',
  './js/motion-part3-math.js?v=2',
  './js/motion-effects.js?v=10',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/og-share.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache-first for immutable versioned Firebase JS SDK modules from gstatic CDN
  if (
    url.origin === 'https://www.gstatic.com' &&
    url.pathname.startsWith('/firebasejs/') &&
    url.pathname.endsWith('.js')
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Never intercept other cross-origin Firebase, Google Auth, or API requests
  if (url.origin !== self.location.origin) return;

  // Never cache APK downloads, dynamic version/build metadata, SEO crawl files, Canvas proxy calls, or runtime Firebase config
  if (
    url.pathname.startsWith('/canvas-proxy') ||
    url.pathname.endsWith('.apk') ||
    url.pathname.endsWith('build-info.json') ||
    url.pathname.endsWith('web-version.json') ||
    url.pathname.endsWith('firebase-config.json') ||
    url.pathname.endsWith('llms.txt') ||
    url.pathname.endsWith('robots.txt') ||
    url.pathname.endsWith('sitemap.xml')
  ) {
    return;
  }

  // Network-first for HTML navigations so new deploys appear immediately
  if (request.mode === 'navigate') {
    const isSubPage =
      url.pathname.endsWith('privacy.html') ||
      url.pathname.endsWith('terms.html') ||
      url.pathname.endsWith('accessibility.html');
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok && !isSubPage) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => (isSubPage ? caches.match(request) : caches.match('./index.html')))
    );
    return;
  }

  // Cache-first for immutable versioned (?v=...) JS and CSS assets for instant page loads
  if (url.searchParams.has('v') && (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'))) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Stale-while-revalidate for icons, manifest, and other static files
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const networkPromise = fetch(request)
        .then((response) => {
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);
      return cached || (await networkPromise) || new Response('', { status: 504 });
    })
  );
});
