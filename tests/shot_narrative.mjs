// Clean full-page screenshots of the Narrative tab. usage (from PALIHAN/, server on :3111): node tests/shot_narrative.mjs [base]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3111";
const ch = { id: "n1", name: "Talker", pronouns: "they/them", player: "Sam", folk: "Bamboofolk", notes: "", items: "Kris, rice cakes",
  culture: { name: "x", lineage: "Warrior Lineage", socialStanding: "Freeman", subculture: "Hill" },
  background: { conviction: "Protect the village", conjuncture: "A drought", complications: "Owes a datu" },
  warband: { name: "The Reeds", nature: "Wandering Mangubat" },
  alignments: { fire: 4, water: 3, metal: 3, air: 2, earth: 2 }, legend: 2, honor: 3, hp: { current: 10, max: 12 },
  attributes: { brv: 5, fth: 3, pos: 4, res: 3, spd: 3 }, disciplines: ["Beast Hunter"], techniques: [],
  debts: [{ id: "a", entity: "Datu Baha", amount: 2 }, { id: "b", entity: "Lakan Dula", amount: 1, owedByMe: true }], downtimeActions: 2, weapon: "Kris", armor: "Shawl, breastplate", inventory: [{ id: "i1", item: "Jade amulet", notes: "Gift from Datu Baha, warm to the touch" }, { id: "i2", item: "Sack of rice", notes: "For the village" }], ownedAnting: ["Healer’s Diadem"], equippedAnting: ["Healer’s Diadem"], createdAt: 1, updatedAt: 1 };
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await page.addInitScript((c) => localStorage.setItem("gubat-banwa:characters", JSON.stringify([c])), ch);
await page.goto(`${base}/characters/n1`);
await page.getByRole("tab", { name: "Narrative" }).waitFor();
await page.locator("section", { has: page.locator("h3", { hasText: "Weapons" }) }).scrollIntoViewIfNeeded();
const top = await page.locator("section", { has: page.locator("h3", { hasText: "Weapons" }) }).boundingBox();
await page.screenshot({ path: "tests/out/narrative-boxes.png", fullPage: true, clip: { x: 0, y: top.y + (await page.evaluate(() => window.scrollY)) - 10, width: 1280, height: 900 } });
await b.close();
