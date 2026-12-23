/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Prima la rete, così l'app si aggiorna da sola; la copia locale serve quando manca la connessione. */
const CACHE = 'squilla-v18';
const FILE = ['./', 'index.html', 'stile.css', 'manifest.webmanifest', 'js/app.js', 'js/filo.js', 'js/dominio.js', 'js/archivio.js', 'js/google.js', 'js/posta.js', 'js/campanaro.js', 'js/versione.js', 'js/modelli.js', 'js/gmail.js', 'js/regole.js', 'js/viaggi.js', 'js/bilancio.js', 'js/briefing.js', 'js/verbali.js', 'js/gemini.js', 'js/esempi.js', 'js/simboli.js', 'vendor/firebase.js',
  'vendor/fonts/alegreya-sans-latin-400-normal.woff2', 'vendor/fonts/alegreya-sans-latin-500-normal.woff2', 'vendor/fonts/alegreya-sans-latin-700-normal.woff2', 'vendor/fonts/marcellus-latin-400-normal.woff2',
  'icons/favicon-32.png', 'icons/favicon-notifica-32.png', 'icons/icona-192.png', 'icons/icona-notifica-192.png', 'icons/distintivo-96.png', 'icons/icona.svg', 'icons/icona-notifica.svg', 'guida.html', 'configurazione.html'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('squilla-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.url.endsWith('/versione.json')) return; /* sempre dalla rete: una copia direbbe il falso */
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
/* Avviso dal campanaro. Safari pretende che ogni avviso ricevuto sia mostrato; altrove, con Squilla in primo piano, basta quello interno. */
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json().data || {}; } catch { /* avviso senza contenuto */ }
  const safari = !/Chrome|Chromium|Firefox/.test(self.navigator.userAgent);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((c) => {
    const n = Number(d.conta || 0);
    try { n ? self.navigator.setAppBadge?.(n) : self.navigator.clearAppBadge?.(); } catch { /* non supportato */ }
    if (!safari && c.some((x) => x.focused)) return null;
    return self.registration.showNotification(d.titolo || 'Squilla', { body: d.corpo || '', icon: 'icons/icona-notifica-192.png', badge: 'icons/distintivo-96.png', tag: (d.titolo || '') + (d.corpo || ''), data: './' + (/^#\//.test(d.vai || '') ? d.vai : '#/oggi') });
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const meta = new URL(e.notification.data || './', self.registration.scope).href;
  /* La finestrella del filo diretto resta tale: gli altri avvisi si aprono nell'app. */
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((c) => {
    const nelFilo = (x) => new URL(x.url).searchParams.has('filo'), solo = meta.endsWith('#/filo') && c.find(nelFilo), app = c.find((x) => !nelFilo(x));
    return solo ? solo.focus() : app ? app.focus().then((w) => w.navigate(meta)) : self.clients.openWindow(meta);
  }));
});
