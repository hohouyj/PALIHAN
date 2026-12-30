// A leftover (older) service worker must not pin a stale app when the same address later serves a dev server.
// Standalone: starts its own servers on :3113/:3114, so it is not in run-ui.sh. usage (from PALIHAN/, after npm run build): node tests/stale-worker.mjs
import { chromium } from "playwright";
import { execSync, spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
const sh = (c) => execSync(c, { encoding: "utf8" });
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const port = 3113, back = 3114, base = `http://localhost:${port}`;
const NEW = fs.readFileSync("public/sw.js", "utf8");
fs.writeFileSync("public/sw.js", sh("git show c897762:public/sw.js")); // phase 1 ships the OLD worker (what an existing user's browser has)
const restore = () => fs.writeFileSync("public/sw.js", NEW);
process.on("exit", restore);
const start = (cmd) => spawn("sh", ["-c", cmd], { stdio: "ignore", detached: true });
const waitUp = async (p) => { for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${p}/characters`)).ok) return; } catch {} await new Promise((r) => setTimeout(r, 1000)); } };
const pidOn = (p) => { try { return +sh(`lsof -ti tcp:${p} -sTCP:LISTEN`).trim().split("\n")[0]; } catch { return 0; } };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx0 = await b.newContext({ viewport: { width: 1280, height: 1000 } });
const page = await ctx0.newPage();
start(`./node_modules/.bin/next start -p ${port} > /dev/null 2>&1`); await waitUp(port);
await page.goto(base + "/characters/new", { waitUntil: "networkidle" });
await page.getByTestId("offline-ready").waitFor({ timeout: 60000 });
check("an OLD worker (first PWA release) is installed and controlling", await page.evaluate(() => !!navigator.serviceWorker.controller));
process.kill(pidOn(port)); await new Promise((r) => setTimeout(r, 1500));
restore(); // the current worker is on disk now
// phase 2: a "dev-like" server on the same origin: no-store pages, un-fingerprinted scripts
start(`./node_modules/.bin/next start -p ${back} > /dev/null 2>&1`); await waitUp(back);
let blockSw = false; // a real dev server never registers a worker, so stop the (production) page from re-registering one
const proxy = http.createServer((req, res) => {
  if (blockSw && req.url.startsWith("/sw.js")) { res.writeHead(404); return res.end(); }
  const headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !/^if-|^accept-encoding/.test(k)));
  const pr = http.request({ port: back, path: req.url, method: req.method, headers }, (r) => {
    const h = { ...r.headers };
    if (!String(h["content-type"] || "").includes("text/html")) { res.writeHead(r.statusCode, h); return r.pipe(res); }
    // make pages look like a dev server's: it loads the hot-reload client
    const chunks = [];
    r.on("data", (c) => chunks.push(c));
    r.on("end", () => {
      const body = Buffer.concat([Buffer.concat(chunks), Buffer.from("<!-- /_next/static/chunks/[turbopack]_browser_dev_hmr-client -->")]);
      delete h["content-length"]; h["cache-control"] = "no-store, must-revalidate";
      res.writeHead(r.statusCode, h); res.end(body);
    });
  });
  req.pipe(pr);
}).listen(port);
await new Promise((r) => setTimeout(r, 500));
let st;
for (let i = 0; i < 15; i++) {
  await page.goto(base + "/characters/new", { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(2000);
  st = await page.evaluate(async () => ({ regs: (await navigator.serviceWorker.getRegistrations()).length, caches: await caches.keys(), pageEntries: (await Promise.all((await caches.keys()).filter((k) => k.includes("pages")).map(async (k) => (await (await caches.open(k)).keys()).length))).reduce((a, n) => a + n, 0) })).catch(() => null);
  if (st && st.caches.some((c) => c.endsWith("-v2"))) blockSw = true;
  if (st && st.regs === 0) break;
}
check("after the origin starts serving a dev-like server (pages that load a hot-reload client), the stale worker updates itself, drops every cached page and unregisters", st.regs === 0 && st.pageEntries === 0, JSON.stringify(st));
await page.goto(base + "/characters/new", { waitUntil: "networkidle" });
check("the page then loads live and is usable", (await page.locator("h2").first().innerText()).startsWith("1.") && (await page.getByRole("button", { name: /^5\./ }).isEnabled()));
proxy.close(); process.kill(pidOn(back)); await b.close();
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
