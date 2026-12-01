// Offline support: app shell is precached. The deploy workflow stamps VERSION with the commit,
// so every release installs a fresh cache; the new version takes over the next time the app is opened.
const VERSION = 'aum-qt-v1';
const ASSETS = [
  './',
  'assets/fonts/sarabun-latin-400-normal.woff2',
  'assets/fonts/sarabun-latin-600-normal.woff2',
  'assets/fonts/sarabun-latin-700-normal.woff2',
  'assets/fonts/sarabun-thai-400-normal.woff2',
  'assets/fonts/sarabun-thai-600-normal.woff2',
  'assets/fonts/sarabun-thai-700-normal.woff2',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-192.png',
  'assets/icon-maskable-512.png',
  'assets/logo-full.png',
  'assets/logo-icon.png',
  'css/a4.css',
  'css/app.css',
  'index.html',
  'js/a4.js',
  'js/bahttext.js',
  'js/catalog.js',
  'js/catalog-store.js',
  'js/date.js',
  'js/dom.js',
  'js/main.js',
  'js/model.js',
  'js/money.js',
  'js/numbering.js',
  'js/pdf.js',
  'js/pricing.js',
  'js/quotes.js',
  'js/store.js',
  'js/sync.js',
  'js/syncui.js',
  'js/ui/components.js',
  'js/ui/editor.js',
  'js/ui/home.js',
  'js/ui/priceform.js',
  'js/ui/prices.js',
  'js/ui/settings.js',
  'js/ui/step1.js',
  'js/ui/step2.js',
  'js/ui/step3.js',
  'manifest.webmanifest',
  'vendor/html2canvas.min.js',
  'vendor/jspdf.umd.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Sheet sync goes straight to network
  if (e.request.mode === 'navigate') {
    // cache first: a phone with signal bars but no data must still open the app at once
    e.respondWith(caches.match('index.html', { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
