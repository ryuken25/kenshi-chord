"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sheet = require("../js/sheet.js");
const sections = require("../js/sections.js");
const chord = require("../js/chord-utils.js");
const fix = require("../js/fix.js");

/** Satu chord per bar, empat ketukan, dua detik per bar. */
function song(names) {
  const beats = Array.from({ length: names.length * 4 }, (_, i) => i * 0.5);
  return { duration: names.length * 2, bpm: 120, key: "C major", time_sig: "4/4", beats, downbeats: names.map((_, i) => i * 4), chords: names.map((n, i) => [i * 4, n]) };
}

test("tanpa lirik dibagi tiap delapan bar, chord yang sama hurufnya sama", () => {
  const a = "C G Am F C G F G".split(" ");
  const b = "Dm A7 Dm E Bb C7 F E7".split(" ");
  const model = sheet.build(song([...a, ...b, ...a, "C", "C"]), null);
  const parts = sections.find(model);
  assert.deepEqual(parts.map((x) => x.name), ["A", "B", "A"]);
  assert.deepEqual(parts.map((x) => x.bar), [0, 8, 16]);
  // Sisa dua bar ikut bagian terakhir, jadi tidak ada bar yang hilang
  assert.equal(parts[2].end, model.bars[25].end);
  assert.ok(parts.every((x) => x.first < 0));
});

test("lagu pendek tanpa lirik tidak diberi huruf", () => {
  assert.deepEqual(sections.find(sheet.build(song("C G Am F".split(" ")), null)), []);
});

test("dengan lirik, selaan memisahkan bagian dan tidak diberi huruf", () => {
  const verse = "C G Am F".split(" ");
  const lines = [0, 4, 24, 28].map((t) => ({ t, text: "satu dua tiga" }));
  const model = sheet.build(song([...verse, ...verse, "Dm", "E", "Dm", "E", ...verse, ...verse]), lines);
  const parts = sections.find(model);
  assert.equal(parts[0].first, 0);
  assert.ok(parts.some((x) => x.name === ""));
  for (const x of parts) assert.equal(x.start, model.blocks[x.first].start);
});

test("nama di layar kembali ke nada asli walau ditranspose dan memakai capo", () => {
  for (const [shift, capo] of [[0, 0], [2, 0], [0, 3], [-5, 4], [6, 9]]) {
    for (const name of ["C", "F#m7", "Bbmaj7", "G#dim", "Am7b5"]) {
      const d = shift - capo;
      const shown = chord.display(name, { shift: d, flats: true });
      assert.deepEqual(chord.parse(fix.toOriginal(shown, d)), chord.parse(name));
    }
  }
  assert.equal(fix.toOriginal("H7", 0), null);
});

test("chord di satu ketukan dicari dari ketukan mulainya", () => {
  const chords = [[0, "C"], [4, "G"], [10, "Am"]];
  assert.deepEqual([0, 3, 4, 9, 10, 99].map((b) => fix.indexAt(chords, b)), [0, 0, 1, 1, 2, 2]);
  assert.equal(fix.indexAt([[2, "C"]], 0), -1);
});

test("pembetulan di perangkat tidak mengubah hasil deteksi", () => {
  const base = [[0, "C"], [4, "G"], [8, "C"]];
  const next = fix.apply(base, { 1: "G7", 2: "bukan chord" });
  assert.deepEqual(next, [[0, "C"], [4, "G7"], [8, "C"]]);
  assert.equal(base[1][1], "G");
  assert.deepEqual(fix.diff(base, next), { 1: "G7" });
  assert.deepEqual(fix.diff(base, base), {});
  assert.deepEqual(fix.same(base, "D", (n) => chord.display(n, { shift: 2 })), [0, 2]);
});
