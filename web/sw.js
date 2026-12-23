const CACHE_NAME = 'duetoday-shell-v176';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './privacy.html',
  './terms.html',
  './accessibility.html',
  './styles.css?v=157',
  './js/canonical-redirect.js?v=2',
  './js/boot-watchdog.js?v=1',
  './js/app.js?v=189',
  './js/privacy-theme.js?v=1',
  './js/privacy-content.js?v=3',
  './js/privacy-modal.js?v=4',
  './js/privacy-page.js?v=3',
  './js/terms-content.js?v=1',
  './js/terms-modal.js?v=2',
  './js/terms-page.js?v=1',
  './js/accessibility-content.js?v=2',
  './js/accessibility-modal.js?v=5',
  './js/accessibility-page.js?v=2',
  './js/schedule-scanner.js?v=3',
  './js/image-upload.js?v=1',
  './js/scroll-reveal.js?v=2',
  './js/wheel-scroll.js?v=4',
  './js/liquid-glass-nav.js?v=121',
  './js/theme-studio.js?v=115',
  './js/canvas.js?v=57',
  './js/canvas-modal.js?v=63',
  './js/focus-tab.js?v=58',
  './js/assignment-content.js?v=2',
  './js/assignment-detail.js?v=7',
  './js/workspace-search.js?v=3',
  './js/note-detail.js?v=5',
  './js/note-reminder.js?v=2',
  './js/landing.js?v=108',
  './js/mobile-landing-deck.js?v=1',
  './js/sample-demo.js?v=21',
  './js/onboarding.js?v=4',
  './js/modals.js?v=110',
  './js/firebase.js?v=95',
  './js/formatters.js?v=34',
  './js/dom.js?v=87',
  './js/security-utils.js?v=2',
  './js/motion-effects.js?v=2',
  './js/swarm-intro-core.js?v=3',
  './js/swarm-intro.js?v=9',
  './js/android-springs.js?v=1',
  './js/rubber-band.js?v=2',
  './js/local-store.js?v=1',
  './js/reminder-engine.js?v=1',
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
      .then(() => self.skipWaiting())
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
    url.pathname.endsWith('robots.txt') ||
    url.pathname.endsWith('sitemap.xml') ||
    url.pathname.endsWith('llms.txt')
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
