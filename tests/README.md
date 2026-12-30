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
- `smoke.mjs [base]`: every route loads, is hydrated and has no console errors / failed or blocked requests; also a real mouse click on the nav.
- `dev-host.mjs` (standalone, copies the project and runs its own `next dev` on :3200): clicks through with the real mouse/keyboard from localhost, 127.0.0.1 and 127.0.2.2. Guards the `allowedDevOrigins` setting.
- `stale-worker.mjs` (standalone, own ports 3113/3114, run after a build): an older service worker left on an address that now serves a dev server removes itself instead of pinning a stale app.
- `create.mjs`: creating a character like a real user: all 25 Disciplines end to end, why Save is blocked, storage-full and corrupt-data handling, big portraits, phone viewport.
- `print.mjs`: the printed sheet is two 3-column pages at A4 width and includes inventory, Anting-Anting, gear and warband.
- `gear.mjs`: starting-gear suggestion chips and the Technique search/filters in the builder.
- `warband.mjs`: the Warband page groups characters by name, shows party stats and edits HP/Honor.
- `e2e.mjs`: the trackers end to end, backup export/import, compendium pages.
- `shot_narrative.mjs`: screenshot helper (not a test).

Screenshots and the server log go to `tests/out/` (git-ignored). Add or update a test with every feature.

## Test policy (water tight)

A feature or bug fix is not done until it is tested the way the app is really used:

1. **Real setup.** Run against the user's actual setup, not just `localhost` on a production build: dev server AND production,
   on `localhost`, `127.0.0.1` and `127.0.2.2` (`dev-host.mjs`, `smoke.mjs <base>`). The 127.0.2.2 dev server once left every page
   visible but dead, and only a test on that address could see it.
2. **Real input.** Key flows use the physical mouse (`page.mouse.click`) and keyboard (`page.keyboard.type`), not only
   `selectOption`, `fill` or force-clicks, which skip hit-testing and can hide an unclickable control.
3. **Hydration + noise, not only exceptions.** Use `lib.mjs`: `hydrated(page)` proves React attached, and `watch(page)` fails on
   console errors, hydration warnings, blocked or failed requests and HTTP 4xx/5xx (not just `pageerror`).
4. **Leftover state.** Test with an older service worker, corrupt or legacy localStorage, full storage, big uploads.
5. **Canaries.** For every class of environment bug, keep a test that deliberately re-creates it and asserts the detector
   fails (see the canary in `dev-host.mjs`), so a blind detector cannot pass unnoticed.
6. **Never touch** `.next/dev` or a dev server you did not start; tests that need a dev server copy the project to a temp dir.

**Browsers.** `lib.mjs` reads `BROWSER=chrome|firefox|webkit` (WebKit is the Safari engine; install once with
`npx playwright install firefox webkit`). `npm test` runs the whole UI suite on all three, then the dev-server test.
The one known gap: Playwright's Firefox cannot take a service worker offline, so that single offline check prints SKIP there.

**Production.** `npm run test:prd` runs smoke, create, pwa and e2e against the deployed site (https://palihan.vercel.app). Run it after
every deploy: it found that Vercel serves scripts from `/_next/static/immutable/chunks/`, which `next start` does not, so the offline
cache silently held no scripts there (`sw-assets.mjs` now pins both layouts).
