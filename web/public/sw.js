/* BBGK Bookings — offline shell service worker */
const CACHE = "bbgk-shell-v2";
const SHELL = ["/", "/offline.html", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

function isAppRouterDataRequest(req, url) {
  // Next.js soft navigations / router.refresh() must always hit the network.
  if (req.headers.get("RSC") === "1") return true;
  if (req.headers.get("Next-Router-State-Tree")) return true;
  if (req.headers.get("Next-Router-Prefetch")) return true;
  if (url.pathname.startsWith("/_next/")) return true;
  return false;
}

function isStaticAsset(url) {
  return (
    url.pathname === "/manifest.webmanifest" ||
    /\.(?:js|css|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|map)$/i.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Let the browser handle RSC / flight refreshes — never cache-first these.
  if (isAppRouterDataRequest(req, url)) return;

  // Navigation: network first, offline offline page
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          return cached || caches.match("/offline.html");
        }),
    );
    return;
  }

  // Only cache-first known static assets (not HTML/API/RSC).
  if (!isStaticAsset(url)) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});
