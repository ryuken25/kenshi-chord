#!/usr/bin/env node
/* Screenshots plus console, overflow, small-target and optional axe checks.
   node shot.js <base> <outdir> "name|path|w|h|light or dark|full|js" ...
   node shot.js <base> <outdir> --matrix name=/path name=/path
   Env: AXE=/path/to/axe.min.js runs axe, WAIT=ms settle time (900), JOBS=pages at once (4).
   Exits 1 on a failed page load, page error, console error, overflow, or serious axe finding. */
"use strict";
const fs = require("fs");
const { execSync } = require("child_process");

function load() {
  try { return require("playwright"); } catch (_) { /* not local, try the global folder */ }
  try { return require(require("path").join(execSync("npm root -g").toString().trim(), "playwright")); } catch (_) {
    console.error("playwright not found. Set NODE_PATH to the folder that holds it. Do not add it to frontend/package.json.");
    process.exit(2);
  }
}

const SIZES = [[320, 640, "dark"], [390, 844, "light"], [390, 844, "dark"], [768, 1024, "light"], [844, 390, "dark"], [1440, 900, "light"], [1440, 900, "dark"], [1920, 1080, "light"]];

(async () => {
  const [, , base, out, ...args] = process.argv;
  if (!base || !out || !args.length) { console.error(fs.readFileSync(__filename, "utf8").split("*/")[0]); process.exit(2); }
  const specs = args[0] !== "--matrix" ? args : args.slice(1).flatMap((a) => {
    const at = a.indexOf("=");
    return SIZES.map(([w, h, t]) => [`${a.slice(0, at)}-${w}x${h}-${t}`, a.slice(at + 1), w, h, t].join("|"));
  });
  const { chromium } = load();
  const browser = await chromium.launch();
  fs.mkdirSync(out, { recursive: true });
  let bad = 0;

  async function shoot(spec) {
    const [name, path, w, h, theme, full, js] = spec.split("|");
    const fail = (...x) => { bad++; console.log("FAIL", name, ...x); };
    const context = await browser.newContext({ viewport: { width: +w, height: +h }, colorScheme: theme === "dark" ? "dark" : "light", hasTouch: +w < 900, bypassCSP: !!process.env.AXE });
    try {
      const page = await context.newPage();
      page.on("console", (m) => { if (m.type() === "error") fail("console", m.text().slice(0, 240)); else if (m.type() === "warning") console.log("warn", name, m.text().slice(0, 240)); });
      page.on("pageerror", (e) => fail("page error", e.message));
      const res = await page.goto(base + path, { waitUntil: "load" });
      if (!res || !res.ok()) fail("status", res && res.status());
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(+process.env.WAIT || 900);
      if (js) {
        const r = await page.evaluate(js);
        if (r !== undefined) console.log("js", name, JSON.stringify(r));
        await page.waitForTimeout(700);
      }
      await page.screenshot({ path: `${out}/${name}.png`, fullPage: full === "1" });
      const found = await page.evaluate(() => {
        const who = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : e.className && e.className.baseVal === undefined ? "." + String(e.className).trim().replace(/\s+/g, ".") : "");
        const wide = innerWidth;
        // body clips sideways, so scrollWidth alone can miss text that is cut off
        const over = [...document.querySelectorAll("main *, .top *, .foot *, .dock *")].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && r.height && r.right > wide + 1 && !e.closest("svg, .sr") && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
        }).map(who);
        const small = [...document.querySelectorAll("button, input, select, nav a, a.btn, summary")].filter((e) => {
          const r = e.getBoundingClientRect();
          return e.type !== "file" && r.width && r.height && getComputedStyle(e).visibility !== "hidden" && (r.width < 43.5 || r.height < 43.5);
        }).map((e) => { const r = e.getBoundingClientRect(); return who(e) + " " + Math.round(r.width) + "x" + Math.round(r.height); });
        return { extra: document.documentElement.scrollWidth - wide, over: [...new Set(over)].slice(0, 6), small: [...new Set(small)].slice(0, 8) };
      });
      if (found.extra > 0) fail("OVERFLOW", found.extra + "px");
      if (found.over.length) fail("text past the right edge", found.over.join(", "));
      if (found.small.length) console.log("small", name, found.small.join(", "));
      if (process.env.AXE) {
        await page.addScriptTag({ path: process.env.AXE });
        const list = await page.evaluate(async () => (await window.axe.run()).violations.map((v) => [v.impact, v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")]));
        for (const [impact, id, nodes] of list) (/serious|critical/.test(impact) ? fail : (...x) => console.log("axe", name, ...x))("axe " + impact, id, nodes);
      }
    } catch (e) { fail(e.message.split("\n")[0]); }
    await context.close();
  }

  const queue = [...specs];
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { while (queue.length) await shoot(queue.shift()); }));
  await browser.close();
  console.log(`${specs.length} screenshots in ${out}, ${bad} problems`);
  process.exit(bad ? 1 : 0);
})();
