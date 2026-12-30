// Every route loads, hydrates (React attached, so clicks work) and produces no console errors, failed or blocked requests.
// usage (from PALIHAN/, server on :3111): node tests/smoke.mjs [base]. Pass a different base (e.g. http://127.0.2.2:3111) to test another host.
import { launch, watch, hydrated } from "./lib.mjs";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const problems = watch(page);
await page.addInitScript(() => {
  if (!localStorage.getItem("gubat-banwa:characters"))
    localStorage.setItem("gubat-banwa:characters", JSON.stringify([{ id: "smoke1", name: "Smoke", folk: "Bamboofolk", alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 1, honor: 1, hp: { current: 12, max: 12 }, attributes: { brv: 5, fth: 3, pos: 3, res: 3, spd: 3 }, disciplines: ["Beast Hunter"], techniques: ["Balatik Trap Technique", "Pit Trap Technique"], warband: { name: "Iron Owl" }, createdAt: 1, updatedAt: 1 }]));
});
const routes = ["/", "/disciplines", "/disciplines/beast-hunter", "/techniques", "/cultures", "/folk", "/backgrounds", "/advancement", "/statuses", "/anting-anting", "/characters", "/characters/new", "/characters/smoke1", "/characters/smoke1/edit", "/warband"];
for (const r of routes) {
  problems.length = 0;
  const res = await page.goto(base + r, { waitUntil: "networkidle" }).catch((e) => ({ status: () => 0, err: String(e) }));
  await page.waitForTimeout(600);
  check(`${r}: loads (HTTP ${res.status?.()})`, res.status?.() === 200);
  check(`${r}: hydrated, so it is interactive`, await hydrated(page));
  check(`${r}: no console errors, failed or blocked requests`, problems.length === 0, problems.join(" | "));
}
// a real click on the nav must navigate (client side), proving event handlers are attached
await page.goto(base + "/", { waitUntil: "networkidle" });
const link = page.getByRole("link", { name: "Folk", exact: true });
const r = await link.boundingBox();
await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
await page.waitForURL(/\/folk$/, { timeout: 8000 }).catch(() => {});
check("a real mouse click on a nav link navigates", /\/folk$/.test(page.url()));
console.log(`${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
