// Creating a character as a real user would: every Discipline end-to-end, blocked-Save explanation, storage failures, big portraits,
// corrupt saved data, phone viewport. usage (from PALIHAN/, server on :3111): node tests/create.mjs [base]
import { chromium, devices } from "playwright";
import zlib from "node:zlib";
const base = process.argv[2] ?? "http://localhost:3111";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const newPage = async (opts = { viewport: { width: 1280, height: 1000 } }) => {
  const ctx = await b.newContext(opts); const page = await ctx.newPage();
  page.errs = []; page.on("pageerror", (e) => page.errs.push(String(e).slice(0, 150)));
  return page;
};
const step = (page, n) => page.getByRole("button", { name: new RegExp(`^${n}\\.`) }).click();
const discSelect = (page) => page.locator("select").filter({ has: page.locator("option", { hasText: "Beast Hunter" }) });
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("gubat-banwa:characters") || "[]"));
async function create(page, value, name) {
  await page.goto(`${base}/characters/new`);
  await page.getByPlaceholder("Your Kadungganan's name").fill(name);
  await step(page, 5);
  await discSelect(page).selectOption(value);
  await step(page, 6);
  const boxes = page.locator('label[data-testid^="tech-"] input[type=checkbox]:enabled:not(:checked)');
  for (let k = 0; k < 2 && (await boxes.count()); k++) await boxes.first().check();
  await step(page, 8);
  const save = page.getByRole("button", { name: "Save Character" });
  if (await save.isDisabled()) return false;
  await save.click();
  await page.waitForURL(/\/characters\/(?!new)[^/]+$/, { timeout: 8000 }).catch(() => {});
  return /\/characters\/(?!new)[^/]+$/.test(page.url());
}

// ===== 1. every Discipline can be created and saved from a blank profile =====
let page = await newPage();
await page.goto(`${base}/characters/new`);
await step(page, 5);
const opts = (await discSelect(page).locator("option").evaluateAll((o) => o.map((x) => [x.value, x.textContent]))).filter(([v]) => v);
check("all 25 Disciplines are offered", opts.length === 25, String(opts.length));
const failed = [];
for (const [value, label] of opts) if (!(await create(page, value, "T " + label))) failed.push(label);
check("every Discipline: create -> pick 2 Techniques -> Save lands on the sheet", failed.length === 0, failed.join(", "));
const all = await stored(page);
check("all 25 characters were saved with their Discipline and 2 Techniques", all.length === 25 && all.every((c) => c.disciplines.length === 1 && c.techniques.length === 2), String(all.length));
check("no page errors during 25 creations", page.errs.length === 0, page.errs.join("|"));

// ===== 2. a blocked Save always says why =====
page = await newPage();
await page.goto(`${base}/characters/new`);
await step(page, 8);
check("Save is flagged blocked with no Discipline, and the reason sits beside the button", (await page.getByRole("button", { name: "Save Character" }).isDisabled()) && /Choose a Discipline/.test(await page.getByTestId("save-blocked").innerText()));
await page.getByRole("button", { name: "Save Character" }).click({ force: true }); // aria-disabled, but really clickable
check("clicking a blocked Save jumps to the step that fixes it (5. Discipline) and saves nothing", (await page.locator("h2").first().innerText()).startsWith("5.") && (await stored(page)).length === 0 && /\/characters\/new/.test(page.url()));
await discSelect(page).selectOption(opts[0][0]);
await step(page, 6);
const bk = page.locator('label[data-testid^="tech-"] input[type=checkbox]:enabled:not(:checked)');
for (let k = 0; k < 2; k++) await bk.first().check();
await page.getByRole("button", { name: "Save Character" }).click();
await page.waitForURL(/\/characters\/(?!new)[^/]+$/, { timeout: 8000 }).catch(() => {});
check("after fixing it, the same Save button works", /\/characters\/(?!new)/.test(page.url()) && (await stored(page)).length === 1);

// ===== 3. phone viewport =====
page = await newPage({ ...devices["iPhone 13"] });
check("phone: create + save works", await create(page, opts.find(([, l]) => /Kawal/.test(l))[0], "Phone Kawal"));

// ===== 4. storage full: Save explains instead of silently doing nothing =====
page = await newPage();
await page.goto(`${base}/characters/new`);
await page.getByPlaceholder("Your Kadungganan's name").fill("Full Storage");
await step(page, 5);
await discSelect(page).selectOption(opts[0][0]);
await step(page, 6);
const bx = page.locator('label[data-testid^="tech-"] input[type=checkbox]:enabled:not(:checked)');
for (let k = 0; k < 2; k++) await bx.first().check();
await step(page, 8);
await page.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException("quota", "QuotaExceededError"); }; window.__real = real; });
await page.getByRole("button", { name: "Save Character" }).click();
check("storage full: stays on the builder and shows a readable error", /\/characters\/new/.test(page.url()) && /storage is full/.test(await page.getByTestId("save-error").innerText()));
check("storage full: the global banner appears too", await page.getByTestId("storage-banner").isVisible());
await page.evaluate(() => { Storage.prototype.setItem = window.__real; });
await page.getByRole("button", { name: "Save Character" }).click();
await page.waitForURL(/\/characters\/(?!new)[^/]+$/, { timeout: 8000 }).catch(() => {});
check("storage full: after freeing space, the same Save works", /\/characters\/(?!new)/.test(page.url()) && (await stored(page)).some((c) => c.name === "Full Storage"));

// ===== 5. a failed save during play warns instead of vanishing =====
await page.getByRole("tab", { name: "Narrative" }).waitFor();
await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException("quota", "QuotaExceededError"); }; });
await page.getByLabel("Honor up").click().catch(() => {});
check("play view: a failed save shows the storage banner", await page.getByTestId("storage-banner").isVisible());

// ===== 6. a huge portrait is shrunk, not stored raw =====
page = await newPage();
const crc = (buf) => { let c, crcT = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; } let x = 0xffffffff; for (const v of buf) x = crcT[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const W = 3000, H = 3000, raw = Buffer.alloc((W * 3 + 1) * H);
for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24; // noisy => big file
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 1 })), chunk("IEND", Buffer.alloc(0))]);
await page.goto(`${base}/characters/new`);
await page.locator('input[type=file]').setInputFiles({ name: "big.png", mimeType: "image/png", buffer: png });
await page.locator('img[alt="portrait"]').waitFor({ timeout: 20000 });
const dim = await page.locator('img[alt="portrait"]').evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight, bytes: i.src.length }));
check(`a ${(png.length / 1e6).toFixed(1)} MB, 3000px portrait is shrunk to <=480px and small`, dim.w <= 480 && dim.h <= 480 && dim.bytes < 400000, JSON.stringify(dim));

// ===== 7. corrupt data from an older run doesn't block creating =====
page = await newPage();
await page.goto(`${base}/characters`);
await page.evaluate(() => localStorage.setItem("gubat-banwa:characters", "{not json"));
check("corrupt saved data: still able to create a character", await create(page, opts[0][0], "After Corrupt"));
check("corrupt saved data: the new character is stored", (await stored(page)).some((c) => c.name === "After Corrupt"));

console.log(`${pass}/${pass + fail} passed`);
await b.close();
process.exit(fail ? 1 : 0);
