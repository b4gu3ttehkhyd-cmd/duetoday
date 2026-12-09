const CACHE_NAME = 'duetoday-shell-v65';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=65',
  './js/app.js?v=65',
  './js/ai.js?v=65',
  './js/alipayhk-qr-data.js?v=51',
  './js/canvas.js?v=50',
  './js/canvas-modal.js?v=50',
  './js/focus-tab.js?v=50',
  './js/gemini-tab.js?v=65',
  './js/screen-assist.js?v=65',
  './js/landing.js?v=50',
  './js/modals.js?v=65',
  './js/firebase.js?v=65',
  './js/formatters.js?v=27',
  './js/dom.js?v=50',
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

  // Never intercept cross-origin Firebase, Google Auth, or CDN requests
  if (url.origin !== self.location.origin) return;

  // Never cache APK downloads, dynamic build metadata, or runtime Firebase config
  if (
    url.pathname.endsWith('.apk') ||
    url.pathname.endsWith('build-info.json') ||
    url.pathname.endsWith('firebase-config.json')
  ) {
    return;
  }

  // Network-first for HTML navigations so deploys appear immediately
  if (request.mode === 'navigate') {
    const isPrivacyPage = url.pathname.endsWith('privacy.html');
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok && !isPrivacyPage) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => (isPrivacyPage ? caches.match(request) : caches.match('./index.html')))
    );
    return;
  }

  // Network-first for app shell code & styles so updates never stay stuck on stale JS/CSS
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
