// Shared helpers so every suite can fail on the things a user would notice, not only on thrown exceptions.
import { chromium } from "playwright";

export const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const launch = () => chromium.launch({ executablePath: CHROME, headless: true });

/** Collect everything that signals a broken page: JS errors, console errors/warnings, failed or blocked requests. */
export function watch(page) {
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${String(e).slice(0, 160)}`));
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" || /hydrat|Blocked cross-origin|did not match/i.test(t)) problems.push(`console.${m.type()}: ${t.slice(0, 160)}`);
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
