// The dev server must be usable from any loopback address (http://127.0.2.2:3000 etc.), not just localhost: Next 16 blocks dev
// scripts for other hosts, which leaves a page that looks fine but ignores every click. Drives the app with REAL mouse and keyboard.
// Standalone: copies the project to temp dirs and runs `next dev` there (:3200, :3201), so it never touches a dev server you have running.
// It also runs a CANARY: with allowedDevOrigins removed the same checks must FAIL, proving the detector can see this class of bug.
// usage (from PALIHAN/): node tests/dev-host.mjs
import { execSync, spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { launch, watch, hydrated } from "./lib.mjs";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const servers = [];
async function startDev(port, { stripAllowedOrigins = false } = {}) {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), "palihan-dev-"));
  execSync(`rsync -a --exclude node_modules --exclude .next --exclude tests/out ./ "${T}/" && cp -Rc node_modules "${T}/node_modules"`, { stdio: "ignore" });
  if (stripAllowedOrigins) fs.writeFileSync(path.join(T, "next.config.mjs"), "export default { reactStrictMode: true };\n");
  const dev = spawn("./node_modules/.bin/next", ["dev", "-p", String(port), "-H", "0.0.0.0"], { cwd: T, stdio: "ignore", detached: true });
  servers.push({ dev, T });
  for (let i = 0; i < 90; i++) { try { if ((await fetch(`http://localhost:${port}/characters`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
}
const cleanup = () => { for (const { dev, T } of servers) { try { process.kill(-dev.pid); } catch {} try { fs.rmSync(T, { recursive: true, force: true }); } catch {} } };
process.on("exit", cleanup);
const b = await launch();

/** Click through like a person: home -> My Characters -> New -> name -> step 5 -> Discipline -> Techniques -> Save. Returns what happened. */
async function journey(host, port) {
  const page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const problems = watch(page);
  const base = `http://${host}:${port}`;
  const click = async (loc) => { await loc.scrollIntoViewIfNeeded({ timeout: 8000 }); const r = await loc.boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
  const out = { host, problems };
  try {
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    out.homeHydrated = await hydrated(page);
    await click(page.getByRole("link", { name: "My Characters" }).first());
    await page.waitForURL(/\/characters$/, { timeout: 8000 }).catch(() => {});
    await click(page.getByRole("link", { name: /New Character|Forge your first/ }).first());
    await page.waitForURL(/\/characters\/new/, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1500);
    out.builderHydrated = await hydrated(page);
    await click(page.getByPlaceholder("Your Kadungganan's name"));
    await page.keyboard.type("Physical " + host);
    await click(page.getByRole("button", { name: /^5\./ }));
    out.reachedStep5 = (await page.locator("h2").first().innerText()).startsWith("5.");
    if (out.reachedStep5) {
      const sel = page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) });
      await click(sel); await page.keyboard.type("Beast"); await page.keyboard.press("Enter");
      out.discipline = await sel.inputValue();
      await click(page.getByRole("button", { name: "Next →" }));
      for (const t of ["Balatik Trap Technique", "Pit Trap Technique"]) await click(page.getByTestId(`tech-${t}`).getByRole("checkbox"));
      await click(page.getByRole("button", { name: /^8\./ }));
      await click(page.getByRole("button", { name: "Save Character" }));
      await page.waitForURL(/\/characters\/(?!new)[^/]+$/, { timeout: 15000 }).catch(() => {});
    }
  } catch (e) {
    out.crashed = String(e).slice(0, 120);
  }
  out.saved = await page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters") || "[]")).catch(() => []);
  await page.context().close();
  return out;
}

// ===== real setup: every loopback address works =====
await startDev(3200);
for (const host of ["localhost", "127.0.0.1", "127.0.2.2"]) {
  const o = await journey(host, 3200);
  check(`${host}: pages are hydrated (interactive), not just rendered`, !!(o.homeHydrated && o.builderHydrated), o.crashed);
  check(`${host}: clicking step 5 moves to Discipline`, !!o.reachedStep5);
  check(`${host}: choosing a Discipline with the keyboard works`, o.discipline === "Beast Hunter");
  check(`${host}: physically clicking through to Save creates the character`, o.saved.length === 1 && o.saved[0].disciplines[0] === "Beast Hunter" && o.saved[0].techniques.length === 2);
  const real = o.problems.filter((p) => !/WebSocket|webpack-hmr/.test(p));
  check(`${host}: no console errors, blocked or failed requests`, real.length === 0, real.slice(0, 3).join(" | "));
}

// ===== canary: without allowedDevOrigins the SAME journey must be caught failing on 127.0.2.2 =====
await startDev(3201, { stripAllowedOrigins: true });
const bad = await journey("127.0.2.2", 3201);
check("canary: the original bug (127.0.2.2 without allowedDevOrigins) is detected: not hydrated, or not clickable, or nothing saved", !bad.builderHydrated || !bad.reachedStep5 || bad.saved.length === 0, JSON.stringify({ ...bad, problems: undefined, saved: bad.saved.length }));
check("canary: the blocked dev request shows up as a reported problem", bad.problems.length > 0, "no problems were reported");

await b.close();
console.log(`${pass}/${pass + fail} passed`);
cleanup();
process.exit(fail ? 1 : 0);
