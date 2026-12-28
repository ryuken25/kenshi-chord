"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const pitch = require("../js/pitch.js");
const diagram = require("../js/chord-diagram.js");
const chord = require("../js/chord-utils.js");
const practice = require("../js/practice.js");
const i18n = require("../js/i18n.js");

/* ---------- Stem ---------- */

/** Senar petik: nada atasnya padam lebih cepat, agak melar, plus sedikit desis. */
function pluck(hz, rate, { from = 0.15, size = 4096, noise = 0.002, stretch = 0.00005, weak = 1 } = {}) {
  const y = new Float32Array(size);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let k = 1; k <= 14; k++) {
    const f = hz * k * Math.sqrt(1 + stretch * k * k) / Math.sqrt(1 + stretch);
    if (f > rate / 2.2) break;
    const amp = (Math.abs(Math.sin((Math.PI * k) / 5)) + 0.05) / k * (k === 1 ? weak : 1);
    for (let i = 0; i < size; i++) { const t = from + i / rate; y[i] += 0.2 * amp * Math.exp(-t * (0.8 + 0.5 * k)) * Math.sin(2 * Math.PI * f * t + k); }
  }
  for (let i = 0; i < size; i++) y[i] += rnd() * noise;
  return y;
}

test("semua senar semua steman terbaca dalam 3 sen", () => {
  for (const rate of [44100, 48000]) {
    for (const t of pitch.TUNINGS) {
      t.notes.forEach((n, i) => {
        for (const off of [-40, -5, 0, 5, 40]) {
          const hz = pitch.hz(n + off / 100);
          const got = pitch.detect(pluck(hz, rate), rate);
          assert.ok(got, `${t.id} ${n} tidak terbaca`);
          const err = 1200 * Math.log2(got.hz / hz);
          assert.ok(Math.abs(err) < 3, `${t.id} senar ${i} ${off} sen, meleset ${err.toFixed(2)}`);
          assert.equal(pitch.nearest(got.hz, t.notes).at, i, `${t.id} salah senar`);
        }
      });
    }
  }
});

test("mikrofon HP yang lemah di nada rendah tetap terbaca di oktaf yang benar", () => {
  for (const n of [28, 33, 38, 40, 45]) {
    const got = pitch.detect(pluck(pitch.hz(n), 48000, { weak: 0.08 }), 48000);
    assert.ok(got && Math.abs(1200 * Math.log2(got.hz / pitch.hz(n))) < 3, String(n));
  }
});

test("mikrofon dengan geseran tetap tidak mengganggu", () => {
  for (const n of [40, 60, 64, 69]) {
    const got = pitch.detect(pluck(pitch.hz(n), 48000).map((v) => v * 0.2 + 0.15), 48000);
    assert.ok(got && Math.abs(1200 * Math.log2(got.hz / pitch.hz(n))) < 3, String(n));
  }
});

test("sepi dan desis bukan nada, dan A4 bisa digeser", () => {
  assert.equal(pitch.detect(new Float32Array(4096), 48000), null);
  assert.equal(pitch.detect(pluck(100, 48000, { from: 9, noise: 0.1 }), 48000), null);
  assert.ok(Math.abs(pitch.nearest(pitch.hz(45, 432), [40, 45], 432).cents) < 1e-6);
  assert.ok(Math.abs(pitch.nearest(110, [40, 45], 432).cents - 31.77) < 0.01);
});

/* ---------- Kamus chord ---------- */
const names = diagram.ROOTS.flatMap((r) => Object.keys(chord.TONES).map((q) => r + q));

test("bentuk jari di steman lain berisi nada chordnya", () => {
  for (const t of pitch.TUNINGS.filter((x) => x.notes.length === 6)) {
    for (const name of names) {
      const list = diagram.shapes(name, "guitar", t.notes);
      assert.ok(list.length, `${t.id} ${name}`);
      const c = chord.parse(name);
      const tones = chord.TONES[c.quality].map((x) => (x + c.root) % 12);
      list.forEach((frets, k) => {
        assert.equal(frets.length, 6);
        for (const n of diagram.notes(name, "guitar", k, t.notes)) assert.ok(tones.includes(n % 12), `${t.id} ${name} ${frets}`);
      });
    }
  }
  assert.deepEqual(diagram.shapes("Eb", "guitar", pitch.TUNINGS[2].notes)[0], diagram.shapes("E", "guitar")[0], "turun setengah memakai bentuk E");
  assert.deepEqual(diagram.shapes("C", "guitar", pitch.TUNINGS[0].notes), diagram.shapes("C", "guitar"));
});

test("nada jadi nama chord", () => {
  const first = (...n) => (diagram.identify(n)[0] || {}).name;
  assert.equal(first(48, 52, 55), "C");
  assert.equal(first(52, 55, 60), "C/E");
  assert.equal(first(55, 60, 64), "C/G");
  assert.equal(first(54, 57, 62), "D/F#");
  assert.equal(first(56, 59, 64), "E/G#");
  assert.equal(first(51, 55, 60), "Cm/Eb");
  assert.equal(first(58, 60, 64, 67), "C7/Bb");
  assert.equal(first(45, 48, 52, 55), "Am7");
  assert.equal(first(48, 52, 55, 57), "C6");
  assert.equal(first(50, 60, 64, 67), "C/D");
  assert.equal(first(40, 47, 52), "E5");
  assert.equal(first(48, 52, 58), "C7", "kuint boleh hilang");
  assert.equal(first(48), undefined);
  assert.deepEqual(diagram.identify([]), []);
  assert.deepEqual(diagram.identify([48, 49, 50]), []);
});

test("semua chord ketemu lagi dari bentuknya, juga kalau dibalik", () => {
  for (const name of names) {
    const c = chord.parse(name);
    diagram.shapes(name, "guitar").forEach((_, k) => {
      const notes = diagram.notes(name, "guitar", k);
      const all = diagram.identify(notes);
      // C6 tanpa kuint nadanya persis Am/C, jadi cukup ada di daftarnya
      const twin = c.quality.endsWith("6") && !notes.some((n) => n % 12 === (c.root + 7) % 12);
      const got = twin ? all.find((x) => x.root === c.root && x.quality === c.quality) : all[0];
      assert.ok(got && got.root === c.root && got.quality === c.quality, `${name} posisi ${k} jadi ${all.map((x) => x.name)}`);
    });
    for (let i = 1; i < chord.TONES[c.quality].length; i++) {
      const notes = chord.TONES[c.quality].map((t, j) => 48 + c.root + t + (j < i ? 12 : 0));
      const got = diagram.identify(notes).find((x) => x.root === c.root && x.quality === c.quality);
      assert.ok(got, `${name} balikan ${i}`);
      const [, under] = got.name.split("/");
      assert.equal(chord.noteToIdx(under), Math.min(...notes) % 12, got.name);
    }
  }
});

test("nada ditulis sesuai chordnya", () => {
  const spell = (n) => { const c = chord.parse(n); const r = /^[A-G][#b]?/.exec(n)[0]; return chord.TONES[c.quality].map((t) => diagram.spell(r, t)).join(" "); };
  assert.equal(spell("Cm"), "C Eb G");
  assert.equal(spell("E"), "E G# B");
  assert.equal(spell("F#"), "F# A# C#");
  assert.equal(spell("Bb7"), "Bb D F Ab");
  assert.equal(spell("Bdim"), "B D F");
});

/* ---------- Latihan buatan sendiri ---------- */
test("latihan bolak-balik lewat ID", () => {
  for (const beats of [3, 4]) {
    for (const name of names) {
      const id = practice.encode({ chords: [name, "C"], bpm: 90, beats });
      assert.match(id, /^[a-z0-9-]+$/);
      const p = practice.decode(id);
      assert.deepEqual(p.chords.map(chord.parse), [chord.parse(name), chord.parse("C")]);
      const s = practice.get(id);
      const a = s.analysis;
      assert.equal(s.id, id);
      assert.equal(a.time_sig, beats + "/4");
      assert.equal(a.beats.length, a.chords.length * beats);
      assert.equal(a.downbeats[1], beats);
      const tones = chord.TONES[chord.parse(name).quality].map((t) => (t + chord.parse(name).root) % 12);
      for (const [t, d, n] of s.melody) {
        assert.ok(t >= 0 && d > 0 && t + d <= a.duration + 1e-6 && n >= 60 && n <= 84);
        if (t < (60 / 90) * beats - 1e-6) assert.ok(tones.includes(n % 12), name);
      }
    }
  }
  const long = Array(16).fill("F#m7b5");
  assert.deepEqual(practice.decode(practice.encode({ chords: long, bpm: 220, beats: 4 })).chords, long);
});

test("ID ngawur ditolak", () => {
  const good = practice.encode({ chords: ["C", "G"], bpm: 96, beats: 4 });
  assert.ok(practice.get(good));
  for (const bad of ["", null, undefined, "latihan-x-", "latihan-x-96-4-", good + "a", good + "zz", good + "\n", " " + good, good.toUpperCase(), good.replace("-4-", "-5-"),
    good.replace("96", "096"), good.replace("96", "39"), good.replace("96", "221"), good.replace("96", "9e1"), "latihan-x-96-4-" + "aa".repeat(17), "latihan-x-96-4-ma", "latihan-x-96-4-ao"]) assert.equal(practice.get(bad), null, String(bad));
  assert.equal(practice.encode({ chords: [], bpm: 96, beats: 4 }), null);
  assert.equal(practice.encode({ chords: ["H"], bpm: 96, beats: 4 }), null);
  assert.equal(practice.encode({ chords: ["C"], bpm: 96.5, beats: 4 }), null);
  assert.equal(practice.encode({ chords: ["C"], bpm: 96, beats: 5 }), null);
  assert.equal(practice.encode({ chords: Array(17).fill("C"), bpm: 96, beats: 4 }), null);
});

test("nada dasar ditebak dan chord ketikan dibaca", () => {
  const key = (s) => practice.guess(s.split(" "));
  assert.equal(key("C G Am F"), "C major");
  assert.equal(key("Am F C G"), "A minor");
  assert.equal(key("Am Dm E7 Am"), "A minor");
  assert.equal(key("Dm7 G7 Cmaj7"), "C major");
  assert.equal(key("G D Em C"), "G major");
  assert.deepEqual(practice.family("C major"), ["C", "Dm", "Em", "F", "G", "Am", "Bdim"]);
  assert.deepEqual(practice.read("c, am | F♯m7 bb CM7 E- Dsus B°").chords, ["C", "Am", "F#m7", "Bb", "Cmaj7", "Em", "Dsus4", "Bdim"]);
  assert.deepEqual(practice.read("C halo toString C/G").unknown, ["halo", "toString", "C/G"]);
  assert.deepEqual(practice.read("CtoString Cconstructor").unknown, ["CtoString", "Cconstructor"]);
  assert.deepEqual(practice.read("  ").chords, []);
});

test("teks di halaman Alat ada terjemahannya", () => {
  const known = new Set(i18n.ROWS.map((r) => r[0]));
  const raw = fs.readFileSync(path.join(__dirname, "../pages/tools.html"), "utf8");
  const meta = JSON.parse(raw.slice(4, raw.indexOf("-->")));
  const body = raw.slice(raw.indexOf("\n"));
  const texts = [meta.title, meta.description, ...pitch.TUNINGS.map((t) => t.name), "Latihan buatan sendiri",
    ...[...body.matchAll(/>([^<]+)</g)].map((m) => m[1].replace(/\s+/g, " ").trim()), ...[...body.matchAll(/(?:aria-label|placeholder)="([^"]+)"/g)].map((m) => m[1])];
  assert.deepEqual(texts.filter((t) => /[A-Za-z]{2}/.test(t) && !known.has(t)), []);
});
