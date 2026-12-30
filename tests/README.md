# PALIHAN tests

Run from the `PALIHAN/` folder.

| Command | What it does |
|---|---|
| `npm run test:unit` | `rules.test.ts`: the rules engine (`src/lib/rules.ts`) against the real rulebook data, plus randomized legal playthroughs. No browser needed. |
| `npm run build && npm run test:ui` | Starts `next start` on :3111 and runs every browser test below, then stops the server. |
| `npm test` | Unit tests, then build, then the browser tests. |

Browser tests (Playwright, driving the installed Google Chrome):

- `tabs.mjs`: Narrative / Combat tab split and print.
- `combat.mjs`: Combat view (Beats, Violence Cast, vitals, innate elements, phone viewport).
- `narrative.mjs`: Narrative view (Honor, Debts, Downtime rolls, Inventory, Anting-Anting).
- `legend.mjs`: plays a character from Legend 0 to 8 and past 8 against the Advancement Table (p.193).
- `builder.mjs`: the builder enforces prerequisites, point budgets, house rules.
- `pwa.mjs`: manifest, icons, service worker caching, and the whole app working **offline** (including creating a character offline).
- `dev-host.mjs` (standalone, copies the project and runs its own `next dev` on :3200): clicks through with the real mouse/keyboard from localhost, 127.0.0.1 and 127.0.2.2. Guards the `allowedDevOrigins` setting.
- `stale-worker.mjs` (standalone, own ports 3113/3114, run after a build): an older service worker left on an address that now serves a dev server removes itself instead of pinning a stale app.
- `create.mjs`: creating a character like a real user: all 25 Disciplines end to end, why Save is blocked, storage-full and corrupt-data handling, big portraits, phone viewport.
- `print.mjs`: the printed sheet is two 3-column pages at A4 width and includes inventory, Anting-Anting, gear and warband.
- `gear.mjs`: starting-gear suggestion chips and the Technique search/filters in the builder.
- `warband.mjs`: the Warband page groups characters by name, shows party stats and edits HP/Honor.
- `e2e.mjs`: the trackers end to end, backup export/import, compendium pages.
- `shot_narrative.mjs`: screenshot helper (not a test).

Screenshots and the server log go to `tests/out/` (git-ignored). Add or update a test with every feature.
