"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const brief = require("../js/brief.js");

test("ringkasan lagu, chord kosong tidak dihitung dan yang sama disambung", () => {
  const b = brief.make({ key: "C major", beats: 16, chords: [[0, "N"], [2, "C"], [6, "C"], [8, "Am"], [12, "G"]] });
  assert.deepEqual(b.strip, [[0, -1, 0], [125, 0, 0], [500, 5, 1], [750, 4, 0]]);
  assert.deepEqual(b.preview, ["C", "Am", "G"]);
  assert.equal(b.kinds, 3);
});

test("bentuk siluet ikut pindah nada", () => {
  const a = brief.make({ key: "C major", beats: 8, chords: [[0, "C"], [4, "F"]] });
  const b = brief.make({ key: "D major", beats: 8, chords: [[0, "D"], [4, "G"]] });
  assert.deepEqual(a.strip, b.strip);
});

test("lagu kosong dan lagu sangat panjang tetap aman", () => {
  assert.deepEqual(brief.make({ key: null, beats: 0, chords: [] }), { strip: [], preview: [], kinds: 0 });
  const names = ["C", "G", "Am", "F"];
  const long = brief.make({ key: "C major", beats: 6000, chords: Array.from({ length: 6000 }, (_, i) => [i, names[i % 4]]) });
  assert.ok(long.strip.length <= 334, long.strip.length);
  assert.ok(long.strip.every(([x, y, m]) => x >= 0 && x <= 1000 && y >= -1 && y <= 6 && (m === 0 || m === 1)));
});

test("gambar siluet hanya berisi angka", () => {
  const window = { KC: {} };
  new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", "strip.js"), "utf8"))(window);
  const svg = window.KC.strip.svg([[0, 0, 0], [500, 5, 1], [700, -1, 0]]);
  assert.match(svg, /^<svg class="strip"[^>]*><path class="ma" d="M[MLHZ0-9. -]+"\/><path class="mi" d="M[MLHZ0-9. -]+"\/><\/svg>$/);
  assert.ok(!svg.includes("NaN"));
});
