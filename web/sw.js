// ustoz service worker: keeps only the static files (styles, scripts, fonts, icons) for speed, and shows
// "Aloqa yo'q" when a page cannot be reached. Pages, /api, /mcp, login and logout always go to the network
// and are never stored: a phone that is logged out or offline holds no one's data.
// The server puts the build's hash into the cache name, so a new version drops the old cache.
const CACHE = "ustoz-__CACHE_VERSION__";

// what may be stored: the app's own static files, and nothing else
const STATIC = /^\/(?:(?:css|fonts|lib|icons)\/[^?]*|[a-z]+\.(?:css|js)|favicon\.svg|manifest\.webmanifest)$/;
const NEVER = /^\/(?:api|mcp|login|logout|q|healthz)(?:\/|$)|^\/sw\.js$/;

const OFFLINE = `<!doctype html><html lang="uz"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark light">
<title>Aloqa yo'q · ustoz</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#1F1E1D;color:#ECE9E2}
main{max-width:22rem;padding:24px;text-align:center}h1{font-size:1.5rem;font-weight:600;line-height:1.2;margin:0 0 8px}p{margin:0 0 20px;color:#A8A39A}
a{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border-radius:12px;background:#DB8460;color:#1F1E1D;text-decoration:none;font-weight:600}
@media (prefers-color-scheme:light){body{background:#FAF9F5;color:#28251F}p{color:#69625A}a{background:#A94F24;color:#fff}}
</style></head><body><main><h1>Aloqa yo'q</h1><p>Internet ulanishini tekshirib, qayta urinib ko'ring.</p><a href="/">Qayta urinish</a></main></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || NEVER.test(url.pathname)) return;   // the network, untouched
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
    return;
  }
  if (!STATIC.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    // only a plain, successful answer from this site: never a redirect to the login page
    if (res.ok && res.type === "basic" && !res.redirected) cache.put(req, res.clone());
    return res;
  })());
});
