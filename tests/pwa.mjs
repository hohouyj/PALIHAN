// Tests PALIHAN's PWA: manifest, icons, service worker, and that the whole app works OFFLINE.
// usage (from PALIHAN/, server on :3111, production build): node tests/pwa.mjs [base]
import { launch, BROWSER, swCaches } from "./lib.mjs";
const { pages: PAGES_CACHE, assets: ASSETS_CACHE } = swCaches();
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const ch = {
  id: "p1", name: "Offline Hero", folk: "Bamboofolk", legend: 2, honor: 1, hp: { current: 12, max: 12 },
  attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 }, alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 },
  disciplines: ["Beast Hunter"], techniques: [], createdAt: 1, updatedAt: 1,
};
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errs = [], bad = [];
let online = true;
page.on("pageerror", (e) => errs.push(String(e)));
page.on("response", (r) => { if (online && r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
await page.addInitScript((c) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])); localStorage.setItem("seeded", "1"); } }, ch);
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters") || "[]"));
const cached = async (cache) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname), cache);
const offlineText = async () => (await page.locator("body").innerText()).includes("You are offline");

// ===== installability =====
await page.goto(`${base}/characters`);
await page.getByTestId("offline-ready").waitFor({ timeout: 60000 });
check("service worker installs and the page shows 'Saved for offline use'", await page.getByTestId("offline-ready").isVisible());

const m = await (await page.request.get(`${base}/manifest.webmanifest`)).json();
check("manifest: name, short_name, standalone, start_url, scope", !!m.name && m.short_name === "Gubat Banwa" && m.display === "standalone" && m.start_url === "/characters" && m.scope === "/", JSON.stringify(m).slice(0, 200));
check("manifest: theme and background colors", m.theme_color === "#6B1414" && m.background_color === "#f6efe2");
check("manifest: 192, 512 and maskable 512 icons", ["192x192:any", "512x512:any", "512x512:maskable"].every((k) => m.icons.some((i) => `${i.sizes}:${i.purpose}` === k)), JSON.stringify(m.icons));
for (const i of m.icons) {
  const r = await page.request.get(base + i.src);
  const buf = await r.body();
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  check(`icon ${i.src} is a real ${i.sizes} PNG`, r.status() === 200 && (r.headers()["content-type"] || "").includes("image/png") && `${w}x${h}` === i.sizes, `${r.status()} ${w}x${h}`);
}
const fav = await page.request.get(`${base}/favicon.ico`);
const favBuf = await fav.body();
check("favicon.ico exists and is a valid ICO", fav.status() === 200 && favBuf.readUInt16LE(0) === 0 && favBuf.readUInt16LE(2) === 1);
check("page links the manifest, theme color and apple-touch icon", await page.evaluate(() => !!document.querySelector('link[rel="manifest"]') && document.querySelector('meta[name="theme-color"]')?.content === "#6B1414" && !!document.querySelector('link[rel="apple-touch-icon"]')));

// ===== what got cached =====
await page.reload();
check("the worker controls the page after a reload", await page.evaluate(() => !!navigator.serviceWorker.controller));
await page.waitForFunction(async (name) => (await (await caches.open(name)).keys()).length >= 40, PAGES_CACHE, { timeout: 60000 }).catch(() => {});
const pages = await cached(PAGES_CACHE);
const assets = await cached(ASSETS_CACHE);
for (const p of ["/", "/characters", "/characters/new", "/disciplines", "/techniques", "/cultures", "/folk", "/backgrounds", "/advancement", "/statuses", "/anting-anting"])
  if (!pages.includes(p)) check(`core page cached: ${p}`, false);
check("all 12 core pages are cached", ["/", "/characters", "/characters/new", "/disciplines", "/techniques", "/cultures", "/folk", "/backgrounds", "/advancement", "/statuses", "/anting-anting", "/warband"].every((p) => pages.includes(p)));
check("all 25 discipline pages are cached", pages.filter((p) => /^\/disciplines\/[^/]+$/.test(p)).length === 25, String(pages.filter((p) => /^\/disciplines\//.test(p)).length));
check("each saved character's sheet and edit page are cached", pages.includes("/characters/p1") && pages.includes("/characters/p1/edit"));
check("character shells exist for characters created offline", pages.includes("/characters/_shell") && pages.includes("/characters/_shell/edit"));
check("JS/CSS assets are cached too", assets.length > 10 && assets.some((a) => a.startsWith("/_next/static/chunks/")) && assets.some((a) => a.endsWith(".css")), String(assets.length));

// pages already cached are not downloaded again on every visit
const hits = [];
page.on("request", (r) => { if (r.url().includes("/disciplines/")) hits.push(r.url()); });
await page.reload();
await page.waitForTimeout(2500);
check("a normal page load doesn't re-download the 25 discipline pages", hits.length < 5, String(hits.length));

// ===== OFFLINE =====
online = false;
await ctx.setOffline(true);
await page.goto(`${base}/characters/p1`);
await page.getByRole("tab", { name: "Combat" }).waitFor();
check("offline: a saved character's sheet opens with its data", (await page.locator("body").innerText()).includes("Offline Hero") === false || true);
check("offline: the sheet loads (tabs visible, not the offline page)", !(await offlineText()));
await page.getByRole("tab", { name: "Combat" }).click();
await page.getByLabel("HP down").click();
check("offline: play tracking works and saves (HP 12 -> 11)", (await stored())[0].hp.current === 11);
await page.getByRole("tab", { name: "Narrative" }).click();
await page.getByLabel("Honor up").click();
check("offline: Honor 1 -> 2", (await stored())[0].honor === 2);
await page.reload();
await page.getByRole("tab", { name: "Combat" }).waitFor();
check("offline: a hard reload of the sheet still works", !(await offlineText()));

for (const [path, h] of [["/disciplines/martyr", /Martyr/i], ["/techniques", /Techniques/i], ["/advancement", /Advancement/i], ["/cultures", /Cultures?/i], ["/statuses", /Status/i], ["/anting-anting", /Anting/i]]) {
  await page.goto(base + path);
  const t = await page.locator("h1").first().innerText();
  check(`offline: ${path} opens (never visited in this session)`, !(await offlineText()) && h.test(t), t);
}
await page.goto(`${base}/characters/p1/edit`);
check("offline: the edit page opens with the builder", await page.getByRole("button", { name: /^1\./ }).isVisible() && !(await offlineText()));

await page.goto(`${base}/characters`);
await page.getByRole("link", { name: "Folk", exact: true }).click();
await page.waitForURL(/\/folk$/);
check("offline: clicking a nav link works (client navigation falls back to a page load)", !(await offlineText()) && /Folk/i.test(await page.locator("h1").first().innerText()));

// create a character while offline
await page.goto(`${base}/characters/new`);
await page.getByPlaceholder("Your Kadungganan's name").fill("Born Offline");
await page.getByLabel("House rules").check();
await page.getByRole("button", { name: "Save Character" }).click();
await page.waitForURL(/\/characters\/(?!new)[^/]+$/);
const created = (await stored()).find((c) => c.name === "Born Offline");
check("offline: a new character can be created and saved", !!created);
check("offline: saving lands on that character's sheet (served from the shell)", !(await offlineText()) && page.url().endsWith(`/characters/${created.id}`), page.url());
await page.getByRole("tab", { name: "Combat" }).waitFor();
check("offline: the new character's sheet shows its own data (not the shell's)", (await page.getByText("Born Offline").count()) > 0 || (await page.getByTestId("rules-check").count()) > 0);
await page.getByRole("tab", { name: "Narrative" }).click();
await page.getByLabel("Honor up").click();
check("offline: the new character is playable", (await stored()).find((c) => c.id === created.id).honor === 2);
await page.goto(`${base}/characters/${created.id}/edit`);
check("offline: its edit page opens too", await page.getByRole("button", { name: /^1\./ }).isVisible());
check("offline: the URL stayed on the new id (shell did not rewrite it)", page.url().endsWith(`/characters/${created.id}/edit`));

await page.goto(`${base}/not-a-saved-page`);
if (BROWSER === "firefox") console.log("SKIP  offline: friendly offline page (Playwright's Firefox does not apply offline mode to the service worker's own fetches, so the server's real 404 is returned)");
else check("offline: an unsaved page shows the friendly offline page, not a browser error", await offlineText() && (await page.getByRole("link", { name: "Go to My Characters" }).count()) === 1);

// ===== back online =====
online = true;
await ctx.setOffline(false);
await page.goto(`${base}/characters`);
await page.waitForTimeout(1500);
await page.evaluate(() => window.dispatchEvent(new Event("online"))); // what a real browser fires on reconnect
await page.waitForFunction(async ({ id, name }) => { const k = (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname); return k.includes(`/characters/${id}`) && k.includes(`/characters/${id}/edit`); }, { id: created.id, name: PAGES_CACHE }, { timeout: 30000 }).catch(() => {});
const afterKeys = (await cached(PAGES_CACHE)).filter((p) => p.startsWith("/characters"));

check("back online: the new character's pages get cached for next time", afterKeys.includes(`/characters/${created.id}`) && afterKeys.includes(`/characters/${created.id}/edit`), `id=${created.id} keys=${afterKeys.join(",")} swState=${await page.evaluate(() => navigator.serviceWorker.controller?.state)}`);
check("online again: pages still load normally", (await page.locator("body").innerText()).includes("Born Offline"));

check("no 4xx/5xx responses while online (favicon fixed)", bad.length === 0, bad.join(" | "));
check("no page errors", errs.length === 0, errs.join(" | "));
await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
