/* PALIHAN service worker: makes the whole app work offline.
 *
 * - Pages are cached as you visit them and when the app asks (all compendium pages and every
 *   saved character's sheet/edit page), together with the JS/CSS/font files each page needs.
 * - Navigation is network-first (you always get the newest build when online) and falls back to the
 *   cached copy when offline or the connection is slow.
 * - Hashed /_next/static files are cache-first. Other same-origin GETs are stale-while-revalidate.
 * Bump VERSION to force clients to drop old caches.
 */
const VERSION = "v3";
const PAGES = `palihan-pages-${VERSION}`;
const ASSETS = `palihan-assets-${VERSION}`;
const CORE = [
  "/", "/characters", "/characters/new", "/disciplines", "/techniques", "/cultures", "/folk",
  "/backgrounds", "/advancement", "/statuses", "/anting-anting", "/warband",
  // Character pages read their id from the address bar, so any cached one can serve any id. These two
  // always exist as shells for characters created while offline.
  "/characters/_shell", "/characters/_shell/edit",
];
const CHARACTER_PAGE = /^\/characters\/(?!new$)[^/]+(\/edit)?$/;
// Files a page needs show up in its HTML (script tags and the inline Next payload).
const ASSET_RE = /static\/[A-Za-z0-9_\-./%~]+\.(?:js|css|woff2?)/g; // any /_next/static/... file, incl. Vercel's static/immutable/chunks/
const SLOW_MS = 4000;
const DEV_PAGE = /_browser_dev_hmr-client|react-refresh/;

const key = (url) => new URL(url, self.location.origin).pathname;

async function cacheAssetsFromHtml(html) {
  const cache = await caches.open(ASSETS);
  const urls = [...new Set(html.match(ASSET_RE) || [])].map((u) => `/_next/${u}`);
  await Promise.all(
    urls.map(async (u) => {
      if (await cache.match(u)) return;
      try {
        const res = await fetch(u);
        if (res.ok) await cache.put(u, res);
      } catch {}
    }),
  );
}

/** Fetch a page and store it together with its assets. Resolves true when stored.
 *  With onlyIfMissing, a page that is already cached is left alone (fresh copies arrive when you
 *  visit it online). */
async function cachePage(url, onlyIfMissing = false) {
  try {
    if (onlyIfMissing && (await (await caches.open(PAGES)).match(key(url)))) return true;
    const res = await fetch(key(url), { credentials: "same-origin" });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return false;
    const html = await res.text();
    if (DEV_PAGE.test(html)) return false; // never keep dev-server pages; navigate() removes the worker
    await (await caches.open(PAGES)).put(key(url), new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
    await cacheAssetsFromHtml(html);
    return true;
  } catch {
    return false;
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Never let a slow or hanging page keep a new worker from activating (it would leave an old one in charge).
  event.waitUntil(Promise.race([Promise.all(CORE.map((u) => cachePage(u))), new Promise((r) => setTimeout(r, 10000))]));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (![PAGES, ASSETS].includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache") return;
  const urls = Array.isArray(event.data.urls) ? event.data.urls : [];
  event.waitUntil(
    (async () => {
      const results = await Promise.all([...CORE, ...urls].map((u) => cachePage(u, true)));
      event.source?.postMessage({ type: "cache-done", cached: results.filter(Boolean).length, total: results.length });
    })(),
  );
});

const offlinePage = () =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline</title><body style="font-family:Georgia,serif;background:#f6efe2;color:#2a1a12;padding:2rem;max-width:32rem;margin:auto">
<h1 style="color:#6B1414">You are offline</h1>
<p>This page was not saved on this device yet. Pages you have opened, the whole compendium and all your characters are available offline.</p>
<p><a href="/characters" style="color:#6B1414">Go to My Characters</a></p>`,
    { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
  );

/** A cached character page of the same kind (sheet or edit) to stand in for an uncached character id. */
async function characterShell(pathname) {
  if (!CHARACTER_PAGE.test(pathname)) return undefined;
  const edit = pathname.endsWith("/edit");
  const cache = await caches.open(PAGES);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (CHARACTER_PAGE.test(p) && p.endsWith("/edit") === edit) return cache.match(req);
  }
  return undefined;
}

async function selfDestruct() {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll()) c.navigate(c.url).catch(() => {});
}

async function navigate(request) {
  const cache = await caches.open(PAGES);
  const cached = (await cache.match(key(request.url))) || (await characterShell(key(request.url)));
  const network = fetch(request).then((res) => {
    if (res.ok && (res.headers.get("content-type") || "").includes("text/html")) {
      const copy = res.clone();
      copy
        .text()
        .then((html) => {
          // A dev server's pages load its hot-reload client. If this origin runs one now, this worker (left over from an
          // earlier production run) would pin stale pages and scripts, so remove it and its caches instead.
          if (DEV_PAGE.test(html)) return selfDestruct();
          cache.put(key(request.url), new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
          return cacheAssetsFromHtml(html);
        })
        .catch(() => {});
    }
    return res;
  });
  if (!cached) return network.catch(offlinePage);
  // Prefer the fresh page, but do not make an offline or slow user wait for it.
  return Promise.race([network, new Promise((r) => setTimeout(() => r(cached), SLOW_MS))]).catch(() => cached);
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  let res;
  try {
    res = await fetch(request);
  } catch {
    return Response.error(); // offline or aborted (e.g. the page was left): a plain network error, not a worker crash
  }
  // Only fingerprinted production files are immutable; anything else (dev server chunks) must not be pinned.
  if (res.ok && /immutable/i.test(res.headers.get("cache-control") || "")) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  const net = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone());
      return res;
    })
    .catch(() => hit || Response.error());
  return hit || net;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") return event.respondWith(navigate(request));
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(request));
  // Next's client-side navigation fetches (RSC) are left alone: offline they fail and Next
  // falls back to a normal page load, which the worker answers from the page cache.
  if (request.headers.get("rsc") || url.searchParams.has("_rsc") || url.pathname.startsWith("/_next/")) return;
  event.respondWith(staleWhileRevalidate(request));
});
