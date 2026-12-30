// Shared helpers so every suite can fail on the things a user would notice, not only on thrown exceptions.
import { chromium, firefox, webkit } from "playwright";
import fs from "node:fs";

export const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// BROWSER=chrome (default, the installed Google Chrome) | firefox | webkit (Safari engine). Needs `npx playwright install firefox webkit`.
export const BROWSER = process.env.BROWSER ?? "chrome";
export const launch = () =>
  BROWSER === "firefox" ? firefox.launch({ headless: true }) : BROWSER === "webkit" ? webkit.launch({ headless: true }) : chromium.launch({ executablePath: CHROME, headless: true });

/** Collect everything that signals a broken page: JS errors, console errors/warnings, failed or blocked requests. */
export function watch(page) {
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 160)}`));
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" || /hydration (failed|error)|did not match|Blocked cross-origin/i.test(t) && !/timeStamp/.test(t)) problems.push(`console.${m.type()}: ${t.slice(0, 160)}`);
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (/\?_rsc=|favicon|\/sw\.js/.test(u)) return; // prefetches are allowed to fail while offline
    problems.push(`requestfailed: ${u.slice(0, 110)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push(`http ${r.status()}: ${r.url().slice(0, 110)}`);
  });
  return problems;
}

/** True when React has attached to the page, i.e. clicks will actually do something (a dead SSR page fails this). */
export const hydrated = (page) =>
  page.evaluate(() => {
    const root = document.body.firstElementChild;
    const keys = (el) => (el ? Object.getOwnPropertyNames(el) : []);
    return [document.body, document.documentElement, ...document.querySelectorAll("button, a, input")].slice(0, 40).some((el) => keys(el).some((k) => k.startsWith("__reactFiber") || k.startsWith("__reactProps") || k.startsWith("__reactContainer")));
  });

/** isVisible() that waits (up to 8s) for the element first; a bare isVisible() races rendering and fails randomly. */
export async function waitVis(loc, timeout = 8000) {
  await loc.waitFor({ state: "visible", timeout }).catch(() => {});
  return loc.isVisible();
}

/** Cache names the service worker uses, read from public/sw.js so tests never hard-code a version. */
export function swCaches() {
  const v = fs.readFileSync(new URL("../public/sw.js", import.meta.url), "utf8").match(/const VERSION = "([^"]+)"/)[1];
  return { pages: `palihan-pages-${v}`, assets: `palihan-assets-${v}` };
}
