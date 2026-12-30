// The service worker must find every script/style a page needs in its HTML, whatever URL layout the host uses.
// Vercel serves /_next/static/immutable/chunks/..., `next start` serves /_next/static/chunks/...; matching only one of them
// left the deployed app with no offline scripts. usage: node tests/sw-assets.mjs
import fs from "node:fs";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  -> " + d}`); };
const src = fs.readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const re = new RegExp(src.match(/const ASSET_RE = \/(.*)\/g;/)[1], "g");
const find = (html) => html.match(re) ?? [];
check("next start layout: /_next/static/chunks/x.js and css", find('<script src="/_next/static/chunks/abc-123.js"></script><link href="/_next/static/css/a1b2.css">').length === 2);
check("Vercel layout: /_next/static/immutable/chunks/x.js and css", find('<script src="/_next/static/immutable/chunks/3cgj4troyf26w.js"></script><link href="/_next/static/immutable/chunks/01d9flq0cvjv5.css">').length === 2);
check("fonts under static/media", find('url(/_next/static/media/font.abc.woff2)').length === 1);
check("encoded turbopack names (%5B...%5D)", find('"/_next/static/chunks/%5Bturbopack%5D_browser_dev_hmr-client.js"').length === 1);
check("non-asset text is ignored", find("static analysis of static things").length === 0);
console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
