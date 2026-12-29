// ReadLog Phone's service worker: keeps a copy of the app's own files on the phone so
// it opens with no internet. It never touches your readings or sessions (those live in
// the app's storage on the phone, see app.js).
//
// After you change any file on GitHub, raise VERSION so phones fetch the new files.
const VERSION = "rlp-1";
const FILES = ["./", "index.html", "app.css", "app.js", "manifest.webmanifest",
               "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Answer from the phone's copy straight away; when online, also fetch a fresh copy for next time.
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; })
                                  .catch(() => saved);
    return saved || fresh;
  }));
});
