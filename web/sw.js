const CACHE_NAME = 'duetoday-shell-v140';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './circle-stage.html',
  './privacy.html',
  './styles.css?v=120',
  './js/app.js?v=138',
  './js/liquid-glass-nav.js?v=112',
  './js/theme-studio.js?v=106',
  './js/ai.js?v=89',
  './js/canvas.js?v=53',
  './js/canvas-modal.js?v=55',
  './js/focus-tab.js?v=57',
  './js/gemini-tab.js?v=95',
  './js/assignment-detail.js?v=1',
  './js/note-detail.js?v=2',
  './js/note-reminder.js?v=1',
  './js/screen-assist.js?v=108',
  './js/landing.js?v=86',
  './js/modals.js?v=94',
  './js/firebase.js?v=88',
  './js/formatters.js?v=30',
  './js/dom.js?v=86',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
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

  // Never cache APK downloads, dynamic build metadata, or runtime Firebase config
  if (
    url.pathname.endsWith('.apk') ||
    url.pathname.endsWith('build-info.json') ||
    url.pathname.endsWith('firebase-config.json')
  ) {
    return;
  }

  // Network-first for HTML navigations so new deploys appear immediately
  if (request.mode === 'navigate') {
    const isSubPage =
      url.pathname.endsWith('privacy.html') || url.pathname.endsWith('circle-stage.html');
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
