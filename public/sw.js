/* The offline shell is static. Never cache HTML from Next.js, API responses,
 * location/search requests, map tiles, saved exports, profiles or messages. */
const CACHE = "atlas-public-v3";
const SHELL = "/pwa/offline.html";
const ASSETS = [
  SHELL, "/pwa/offline.js", "/pwa/offline.css",
  "/pwa/icon-192-v2.png", "/pwa/icon-512-v2.png",
  "/pwa/maskable-512-v2.png", "/pwa/apple-touch-icon-v2.png"
];
const PUBLIC_PAGES = new Set(["/", "/offline", "/saved", "/support", "/coverage", "/coverage/cities"]);
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(path => new Request(path, { cache: "reload", credentials: "omit" })));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("atlas-public-") && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (ASSETS.includes(url.pathname) && !url.search) {
    event.respondWith((async () => (await (await caches.open(CACHE)).match(url.pathname)) || fetch(request))());
    return;
  }
  if (request.mode !== "navigate" || !PUBLIC_PAGES.has(url.pathname)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (![502, 503, 504].includes(response.status)) return response;
    } catch {
      // A failed navigation is the only time the static fallback is used.
    }
    return (await (await caches.open(CACHE)).match(SHELL)) ||
      new Response("Recovery Atlas is unavailable. Reconnect and try again.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
  })());
});

// No payload content or caller-supplied links are rendered on a shared screen.
self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("Personal reminder", {
    body: "You set a reminder for now.", tag: "atlas-personal-reminder", icon: "/pwa/icon-192-v2.png"
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/reminders"));
});
