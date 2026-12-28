"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const pages = require("../scripts/pages.js");
const vercel = require("../vercel.json");
const root = path.join(__dirname, "..");
const built = new Set(["ort.wasm.min.js"]);    // disalin ke /vendor saat build

for (const name of pages.names()) {
  test(name + " utuh dan lolos CSP", () => {
    const html = pages.render(name);
    assert.ok(!/undefined|\[object/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "ada nilai kosong");
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, "h1 harus satu");
    assert.match(html, /<main[^>]*id="main"/);
    for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      assert.match(attrs, /src="/, "skrip inline ditolak CSP");
      assert.equal(body, "");
    }
    assert.ok(!/<[^>]+\son\w+\s*=/i.test(html), "onclick dan sejenisnya ditolak CSP");
    assert.ok(!/javascript:/i.test(html));
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), [], "id kembar");
    for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"#?]*)/g)) {
      const file = url === "/" ? "index.html" : url.slice(1);
      if (built.has(path.basename(file))) continue;
      assert.ok(pages.names().includes(file) || fs.existsSync(path.join(root, file)), url + " tidak ada");
    }
    const src = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(src).size, src.length, "skrip dimuat dua kali");
  });
}

test("vercel.json, CSP tidak melonggar dan kamus kanji ikut ke fungsi yang memakainya", () => {
  const csp = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === "Content-Security-Policy").value;
  assert.ok(!/'unsafe-eval'/.test(csp));
  assert.ok(!/unsafe-inline/.test(/script-src[^;]*/.exec(csp)[0]));
  for (const rule of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"]) assert.ok(csp.includes(rule), rule);
  for (const f of ["api/romaji.js", "api/songs/*.js"]) {
    const dir = vercel.functions[f].includeFiles.replace("/**", "");
    assert.ok(fs.existsSync(path.join(root, dir, "base.dat.gz")), f);
  }
});
