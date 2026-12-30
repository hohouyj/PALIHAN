// The dev server must be usable from any loopback address (http://127.0.2.2:3000 etc.), not just localhost: Next 16 blocks dev
// scripts for other hosts, which leaves a page that looks fine but ignores every click. Drives the app with REAL mouse and keyboard.
// Standalone: copies the project to a temp dir and runs `next dev` there on :3200 (so it never touches a dev server you have running).
// usage (from PALIHAN/): node tests/dev-host.mjs
import { chromium } from "playwright";
import { execSync, spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const T = fs.mkdtempSync(path.join(os.tmpdir(), "palihan-dev-"));
execSync(`rsync -a --exclude node_modules --exclude .next --exclude tests/out ./ "${T}/" && cp -Rc node_modules "${T}/node_modules"`, { stdio: "ignore" });
const port = 3200;
const dev = spawn("./node_modules/.bin/next", ["dev", "-p", String(port), "-H", "0.0.0.0"], { cwd: T, stdio: "ignore", detached: true });
const cleanup = () => { try { process.kill(-dev.pid); } catch {} try { fs.rmSync(T, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup);
for (let i = 0; i < 90; i++) { try { if ((await fetch(`http://localhost:${port}/characters`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
for (const host of ["localhost", "127.0.0.1", "127.0.2.2"]) {
  const page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const base = `http://${host}:${port}`;
  const click = async (loc) => { await loc.scrollIntoViewIfNeeded(); const r = await loc.boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  await click(page.getByRole("link", { name: "My Characters" }).first());
  await page.waitForURL(/\/characters$/);
  await click(page.getByRole("link", { name: /New Character|Forge your first/ }).first());
  await page.waitForURL(/\/characters\/new/);
  await page.waitForTimeout(1500);
  await click(page.getByPlaceholder("Your Kadungganan's name"));
  await page.keyboard.type("Physical " + host);
  await click(page.getByRole("button", { name: /^5\./ }));
  check(`${host}: clicking step 5 moves to Discipline (page is interactive)`, (await page.locator("h2").first().innerText()).startsWith("5."));
  const sel = page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) });
  await click(sel); await page.keyboard.type("Beast"); await page.keyboard.press("Enter");
  check(`${host}: choosing a Discipline with the keyboard works`, (await sel.inputValue()) === "Beast Hunter");
  await click(page.getByRole("button", { name: "Next →" }));
  for (const t of ["Balatik Trap Technique", "Pit Trap Technique"]) await click(page.getByTestId(`tech-${t}`).getByRole("checkbox"));
  await click(page.getByRole("button", { name: /^8\./ }));
  await click(page.getByRole("button", { name: "Save Character" }));
  await page.waitForURL(/\/characters\/(?!new)[^/]+$/, { timeout: 15000 }).catch(() => {});
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters") || "[]"));
  check(`${host}: physically clicking through to Save creates the character`, saved.length === 1 && saved[0].disciplines[0] === "Beast Hunter" && saved[0].techniques.length === 2, JSON.stringify(saved.map((c) => c.name)));
}
await b.close();
console.log(`${pass}/${pass + fail} passed`);
cleanup();
process.exit(fail ? 1 : 0);
