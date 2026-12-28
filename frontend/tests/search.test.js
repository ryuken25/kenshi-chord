"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fold, indexText } = require("../api/_lib/search.js");

test("tulisan yang bunyinya sama dilipat jadi sama", () => {
  const same = fold("ドライフラワー");
  for (const s of ["どらいふらわー", "doraifurawa-", "DORAIFURAWAA", "ﾄﾞﾗｲﾌﾗﾜｰ"]) assert.equal(fold(s), same, s);
  assert.equal(fold("Tōkyō"), fold("toukyou"));
  assert.equal(fold("  Lemon!! (Live) "), "lemon live");
  assert.equal(fold("%_\\"), "");
  assert.equal(fold(null), "");
});

test("indeks memuat cara baca kanji, dan tetap jadi walau kamusnya telat", async () => {
  assert.match(await indexText("雨上がり", "", 60000), /\| ameagari$/);
  const from = Date.now();
  const log = console.error;
  console.error = () => {};
  const cwd = process.cwd();
  try {
    // Salinan modul baru yang kamusnya tidak ada
    for (const k of Object.keys(require.cache)) if (k.includes("_lib") && k.endsWith("japanese.js")) delete require.cache[k];
    process.chdir(require("os").tmpdir());
    assert.equal(await indexText("恋", "aiko"), "恋 aiko | 恋 | aiko");
  } finally { process.chdir(cwd); console.error = log; }
  assert.ok(Date.now() - from < 3000);
});
