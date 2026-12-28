"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const i18n = require("../js/i18n.js");
const pages = require("../scripts/pages.js");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const known = new Set(i18n.ROWS.map((r) => r[0]));
const marks = (s) => (s.match(/\{\w\}/g) || []).sort().join();

test("tiap teks punya terjemahan dengan sisipan yang sama", () => {
  assert.equal(known.size, i18n.ROWS.length, "ada kunci kembar");
  for (const [id, en, ja] of i18n.ROWS) {
    assert.ok(en && ja, id);
    assert.equal(marks(en), marks(id), id);
    assert.equal(marks(ja), marks(id), id);
    assert.ok(!/[—–]/.test(id + en + ja), id);
  }
});

test("teks di HTML dan di kode ada di daftar", () => {
  const missing = [];
  // Nama bahasa ditulis dalam bahasanya sendiri, sisanya bukan teks untuk orang
  const same = /^(Kenshi Chord|https:.*|ID|EN|JP|English|日本語|0:00|[−+0-9:.%\s]*)$/;
  const code = /^([A-G] major|Not\w+Error)$/;
  assert.ok(pages.names().length >= 4);
  const html = pages.names().map((f) => pages.render(f));
  const find = read("js/find.js");
  html.push(find.slice(find.indexOf("`") + 1, find.indexOf("</dialog>`")));
  for (const h of html) {
    const body = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, "").replace(/<(noscript)[\s\S]*?<\/\1>/g, "");
    const nodes = new Set([...body.matchAll(/>([^<]+)</g)].map((m) => m[1].replace(/\s+/g, " ").trim()));
    for (const m of body.matchAll(/(?:placeholder|aria-label|alt)="([^"]+)"/g)) nodes.add(m[1]);
    for (const t of nodes) if (t && !same.test(t) && !known.has(t)) missing.push(t);
  }
  for (const f of fs.readdirSync(path.join(root, "js")).filter((x) => x.endsWith(".js") && !["i18n.js", "practice.js"].includes(x))) {
    for (const m of read("js/" + f).matchAll(/\b(?:say|toast|tell|notice|note|hint|fail|ownLyrics|editError|choice|step|fact)\(\s*"([^"]+)"/g)) if (!known.has(m[1]) && !code.test(m[1])) missing.push(f + " " + m[1]);
    for (const m of read("js/" + f).matchAll(/[?:] "([A-Z][^"]* [^"]*)"/g)) if (!m[1].startsWith("KenshiChord") && !known.has(m[1]) && !code.test(m[1])) missing.push(f + " " + m[1]);
  }
  // Pesan server yang bisa dilihat orang biasa. Kode 400 dan 415 hanya muncul kalau isinya diutak-atik
  for (const f of fs.readdirSync(path.join(root, "api"), { recursive: true }).filter((x) => x.endsWith(".js"))) {
    for (const m of read("api/" + f).matchAll(/HttpError\((?:403|404|413|429|502), "([^"]+)"\)/g)) if (!known.has(m[1])) missing.push("api/" + f + " " + m[1]);
  }
  assert.deepEqual([...new Set(missing)], []);
});

test("say mengisi sisipan dan mundur ke teks asli", () => {
  i18n.lang = "en";
  assert.equal(i18n.say("{n} lagu", { n: 3 }), "3 songs");
  assert.equal(i18n.say("Judul lagu orang"), "Judul lagu orang");
  assert.equal(i18n.num(0.5), "0.5");
  i18n.lang = "id";
  assert.equal(i18n.num(0.5), "0,5");
});
