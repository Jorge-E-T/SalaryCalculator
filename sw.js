/* Service worker: lets the app open offline and be installed on phones and computers.
   Network first: online you always get the newest files; offline the last copy is used.
   Payroll data is never stored here (it stays in the browser's database and in your cloud). */
const CACHE = 'lacasa-payroll-v17';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './extras.css', './cloud-sync.css',
  './script.js', './extras.js', './cloud-sync.js', './firebase-config.js', './js/paystubs.js', './js/employees.js', './js/reports.js', './js/shared.js', './js/paidby.js', './js/profiles.js', './js/w2.js', './js/taxes.js', './js/vacation.js', './js/home.js', './js/festive.js', './js/sortable.js', './js/ui.js', './js/i18n-es.js', './js/i18n.js', './js/resize.js', './js/shell.js',
  './lib/xlsx.full.min.js', './lib/chart.umd.js', './lib/jspdf.umd.min.js',
  './lib/firebase/firebase-app-compat.js', './lib/firebase/firebase-auth-compat.js', './lib/firebase/firebase-firestore-compat.js',
  './fonts/marcellus.woff2', './fonts/source-sans-3-400-normal.woff2', './fonts/source-sans-3-600-normal.woff2', './fonts/source-sans-3-700-normal.woff2',
  './icons/logo-mark.png', './icons/logo-menu.gif', './icons/logo-stub.gif', './icons/logo-cut.png', './icons/stub-logo.jpg', './icons/favicon-64.png', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './P15.pdf'
];
self.addEventListener('install', (e) => {
  // a missing file must not stop the install
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // Firebase, Google and Gmail go straight to the network
  if (/backup.*\.json$/i.test(new URL(req.url).pathname)) return;                       // never keep backup files
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
