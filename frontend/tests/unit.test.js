"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const chord = require("../js/chord-utils.js");
const diagram = require("../js/chord-diagram.js");
const sheet = require("../js/sheet.js");
const align = require("../js/align.js");
const arrange = require("../js/arrange.js");
const v = require("../api/_lib/validate.js");
const dsp = require("../js/engine/dsp.js");

const sample = () => ({
  v: 1, duration: 16, bpm: 60, key: "A minor", time_sig: "4/4",
  beats: Array.from({ length: 16 }, (_, i) => i), downbeats: [0, 4, 8, 12],
  chords: [[0, "Am"], [4, "A"], [8, "F#m7b5"], [12, "N"]]
});

test("transpose, penulisan nada, dan mode sederhana", () => {
  assert.equal(chord.display("A#m7", { shift: 2 }), "Cm7");
  assert.equal(chord.display("A#", { flats: chord.usesFlats("F major") }), "Bb");
  assert.equal(chord.display("B#m7b5"), "Cm7b5");
  assert.equal(chord.display("G7", { simple: true }), "G");
  assert.equal(chord.display("N"), null);
  assert.equal(chord.pretty("F#m7b5"), "F♯m7♭5");
  assert.equal(chord.keyName("G minor", 2), "A minor");
});

test("saran capo memilih bentuk terbuka", () => {
  assert.equal(chord.suggestCapo([["C", 4], ["G", 4]]), 0);
  assert.equal(chord.suggestCapo([["D#", 4], ["G#", 4], ["A#", 4]]), 1);
});

test("semua chord punya bentuk jari dengan nada yang benar", () => {
  for (const [name, { tuning }] of Object.entries(diagram.INSTRUMENTS)) {
    for (const root of chord.SHARP) {
      for (const [q, tones] of Object.entries(chord.TONES)) {
        const frets = diagram.fretsFor(root + q, name);
        assert.ok(frets, `${name} ${root}${q}`);
        const want = tones.map((t) => (t + chord.noteToIdx(root)) % 12);
        const got = new Set(frets.map((f, s) => (f === null ? null : (tuning[s] + f) % 12)).filter((x) => x !== null));
        for (const n of got) assert.ok(want.includes(n), `${name} ${root}${q} nada asing`);
        tones.forEach((t, i) => t === 7 || assert.ok(got.has(want[i]), `${name} ${root}${q} kurang nada`));
      }
    }
  }
});

test("lembar tanpa lirik berisi semua bar", () => {
  const { blocks } = sheet.build(sample(), null);
  assert.equal(blocks.length, 1);
  assert.deepEqual(blocks[0].bars.map((b) => b.beats[0].name), ["Am", "A", "F#m7b5", "N"]);
});

test("lirik dipasangkan dengan chord yang sedang berbunyi", () => {
  const lines = sheet.parseLrc("[ar:x]\n[00:04.00]satu dua tiga empat\n[00:08.00]lima enam\n[00:10.00]");
  assert.equal(lines.length, 3);
  const { blocks } = sheet.build(sample(), lines);
  const rows = blocks.filter((b) => b.type === "line");
  const beats = (r) => r.bars.flatMap((b) => b.beats);
  assert.deepEqual(rows.map((r) => [...new Set(beats(r).map((b) => b.name))]), [["A"], ["F#m7b5"]]);
  assert.deepEqual(rows.map((r) => beats(r).flatMap((b) => b.words.map((w) => w.w)).join(" ")), ["satu dua tiga empat", "lima enam"]);
  // Tiap ketukan tampil tepat sekali, urut
  const all = blocks.flatMap((b) => b.bars.flatMap((x) => x.beats.map((y) => y.index)));
  assert.deepEqual(all, [...new Set(all)].sort((x, y) => x - y));
  assert.equal(blocks[0].type, "bars");
  assert.equal(sheet.locate(rows, 3), -1);
  assert.equal(sheet.locate(rows, 9), 1);
});

test("validasi menolak data ngawur", () => {
  assert.deepEqual(v.analysis({ ...sample(), extra: 1 }), sample());
  const broken = [
    { key: "H major" }, { duration: 1e9 }, { beats: [3, 1] }, { beats: ["0"] }, { chords: [[0, "<b>"]] },
    { chords: [[4, "Am"], [2, "C"]] }, { downbeats: [99] }, { time_sig: "4/4; DROP" }, { bpm: Infinity }, { v: 2 }
  ];
  for (const b of broken) assert.throws(() => v.analysis({ ...sample(), ...b }), { status: 400 }, JSON.stringify(b));
  assert.throws(() => v.youtubeId("x\"><script>"), { status: 400 });
  assert.throws(() => v.text("  ", 10, "Judul", true), { status: 400 });
});

test("romaji menjaga konsonan rangkap", async () => {
  const { words } = require("../api/_lib/japanese.js");
  const r = (await words("わかっている")).map((x) => x.r).join("");
  assert.equal(r, "wakatteiru");
  assert.deepEqual((await words("空は")).map((x) => x.r), ["sora", "wa"]);
});

test("CQT menaruh A4 di bin yang benar", () => {
  const y = Float32Array.from({ length: dsp.SR * 3 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / dsp.SR));
  const row = dsp.cqtFrames(y, 14, 15);
  const top = row.indexOf(Math.max(...row));
  assert.equal(top, Math.round(24 * Math.log2(440 / 32.703)));
});

test("teks tempelan dibersihkan dari chord dan penanda bagian", () => {
  assert.deepEqual(align.textLines("[Chorus]\nAm  G/B  C\nhalo dunia\n\n [Am]satu [G]dua "), ["halo dunia", "satu dua"]);
});

test("teks dicocokkan dengan kata yang terdengar", () => {
  const heard = "satu dia tiga lima enam".split(" ").map((w, i) => ({ w, t: 2 + i, end: 2.8 + i }));
  const { lines, match } = align.toWords(["satu dua tiga", "empat lima enam"], heard, 20);
  assert.deepEqual(lines.map((l) => l.t), [2, 4.5]);
  assert.ok(match > 0.6);
  assert.equal(align.toWords(["halo semua"], [], 20).match, 0);
});

test("tanpa transkrip, baris mengikuti melodi", () => {
  const melody = [[5, 2, 60], [10, 2, 62]];
  assert.deepEqual(align.toMelody(["aaaa", "bbbb"], melody, 20).map((l) => l.t), [5, 10]);
  assert.ok(align.toMelody(["satu", "dua"], null, 20).every((l) => l.t > 0 && l.t < 20));
});

test("transkrip yang berulang dipotong", () => {
  const heard = Array.from({ length: 40 }, (_, i) => ({ w: "la", t: i, end: i + 0.5 }));
  assert.ok(align.dropLoops(heard).length <= 4);
  assert.equal(align.fromHeard([{ w: "satu", t: 1, end: 1.4 }, { w: "dua", t: 1.5, end: 1.9 }, { w: "tiga", t: 5, end: 5.5 }]).length, 2);
});

test("validasi melodi dan lirik sendiri", () => {
  assert.deepEqual(v.melody([[0.123, 0.5, 60]]), [[0.12, 0.5, 60]]);
  for (const m of [[[0, 1, 200]], [[3, 1, 60], [1, 1, 60]], "x", [[0, 1]]]) assert.throws(() => v.melody(m), { status: 400 });
  assert.deepEqual(v.ownLyrics([{ t: 1, words: [{ w: "halo", x: 1 }] }]), [{ t: 1, words: [{ w: "halo" }] }]);
  for (const l of [[{ t: 5, words: [{ w: "a" }] }, { t: 1, words: [{ w: "b" }] }], [{ t: 1, words: [] }], [{ t: 1, words: [{ w: "" }] }], [null]]) assert.throws(() => v.ownLyrics(l), { status: 400 });
});

test("tiap posisi berisi nada chordnya, untuk ketiga alat musik", () => {
  for (const root of chord.SHARP) {
    for (const [q, tones] of Object.entries(chord.TONES)) {
      const allowed = tones.map((t) => (t + chord.noteToIdx(root)) % 12);
      for (const inst of ["guitar", "ukulele", "piano"]) {
        const all = diagram.shapes(root + q, inst);
        assert.ok(all.length >= 1 && all.length <= 5, root + q + inst);
        all.forEach((_, k) => {
          const notes = diagram.notes(root + q, inst, k);
          assert.ok(notes.length >= 3 && notes.every((n) => allowed.includes(n % 12)), `${root}${q} ${inst} ${k}: ${notes}`);
          assert.match(diagram.render(root + q, inst, k), /^<svg/);
        });
      }
    }
  }
  assert.deepEqual(diagram.notes("Am", "guitar"), [45, 52, 57, 60, 64]);
  assert.deepEqual(diagram.notes("N", "guitar"), []);
});

test("genjrengan mengikuti ketukan dan pergantian chord", () => {
  const beats = Array.from({ length: 9 }, (_, i) => i * 0.5);
  const chords = [{ start: 0, end: 2, name: "C" }, { start: 2, end: 3.5, name: "G" }, { start: 3.5, end: 4.2, name: "N" }];
  const hits = arrange.comp(chords, beats, [0, 4, 8], "guitar");
  assert.deepEqual(hits.filter((x) => x.name === "C").map((x) => [x.t, x.way]), [[0, 1], [0.5, 1], [0.75, -1], [1.25, -1], [1.5, 1], [1.75, -1]]);
  assert.ok(hits.every((x) => x.name !== "N" && x.d > 0));
  assert.equal(hits.find((x) => x.name === "G").t, 2);
  assert.ok(arrange.comp(chords, beats, [0, 4, 8], "piano").every((x) => x.way === 1));
});

test("melodi dirapikan ke ketukan tanpa tumpang tindih", () => {
  const out = arrange.tidyMelody([[0.03, 0.4, 60], [0.5, 0.05, 80], [0.52, 0.6, 62], [1.0, 0.5, 64]], [0, 0.5, 1, 1.5]);
  assert.deepEqual(out.map((x) => [x.t, x.n]), [[0, 60], [0.5, 62], [1, 64]]);
  out.slice(1).forEach((x, i) => assert.ok(out[i].t + out[i].d <= x.t + 1e-9));
  assert.deepEqual(arrange.tidyMelody(null, []), []);
});

test("judul video YouTube jadi judul dan penyanyi", () => {
  const titles = require("../js/titles.js");
  const cases = [
    ["Tulus - Hati-Hati di Jalan (Official Lyric Video)", "Tulus", "Hati-Hati di Jalan", "Tulus"],
    ["YOASOBI「アイドル」 Official Music Video", "Ayase / YOASOBI", "アイドル", "YOASOBI"],
    ["米津玄師  - Lemon / Kenshi Yonezu", "Kenshi Yonezu", "Lemon", "米津玄師"],
    ["NewJeans (뉴진스) 'Ditto' Official MV (side A)", "HYBE LABELS", "Ditto", "NewJeans"],
    ["Lemon", "Kenshi Yonezu - Topic", "Lemon", "Kenshi Yonezu"],
    ["Noah - Separuh Aku | Official Video", "NOAH", "Separuh Aku", "Noah"],
    ["Video Killed the Radio Star", "The Buggles - Topic", "Video Killed the Radio Star", "The Buggles"]
  ];
  for (const [name, channel, title, artist] of cases) {
    const g = titles.guess(name, channel);
    assert.deepEqual([g.title, g.artist], [title, artist], name);
    assert.deepEqual(g.tries[0], { title, artist });
  }
  assert.equal(titles.fromFile("01. Artis - Judul (Official Audio).mp3").title, "Judul");
  assert.ok(titles.alike("Café del Mar", "cafe del mar (live)"));
  assert.ok(!titles.alike("Dan", "Hujan Turun Lagi Kemarin".slice(0, 5)));
});

test("latihan bawaan lolos pemeriksaan yang sama dengan lagu tersimpan", () => {
  const practice = require("../js/practice.js");
  for (const row of practice.list) {
    const s = practice.get(row.id);
    assert.equal(s.analysis.chords.length, 16);
    assert.ok(Math.abs(s.analysis.duration - row.duration) < 0.01);
    assert.ok(s.melody.every(([t, d, n], i) => t >= 0 && d > 0 && t + d <= s.analysis.duration && n > 55 && n < 90 && (!i || t >= s.melody[i - 1][0])));
    assert.doesNotThrow(() => require("../api/_lib/validate").analysis(s.analysis));
  }
  assert.equal(practice.get("bukan"), null);
});

test("lirik versi lain digeser mengikuti kata yang terdengar", () => {
  const say = "달려 지금 이 밤을 넘어|멈추지 마 끝까지 가자|별빛 아래 우리 둘이|다시 한번 소리쳐 봐|내일은 더 멀리 날아|손을 잡고 뛰어가자".split("|");
  const lrc = say.map((text, i) => ({ t: 10 + i * 5, text }));
  // Rekamannya punya pembuka 17 detik, dan sebagian kata salah dengar
  const heard = lrc.flatMap((l, i) => l.text.split(" ").map((w, k) => ({ w: (i + k) % 4 ? w : "라라", t: l.t + 17 + k * 0.6, end: l.t + 17.5 + k * 0.6 })));
  const { times, match } = align.fit(lrc, heard, 120);
  assert.ok(match > 0.5);
  times.forEach((row, i) => assert.ok(Math.abs(row[0] - lrc[i].t - 17) < 0.5, `baris ${i} mulai ${row[0]}`));
  const words = align.stamp(sheet.splitWords(say[1]), times[1]);
  assert.ok(Math.abs(words[2].t - 33.2) < 0.4);
  assert.equal(align.fit(lrc, [{ w: "halo dunia", t: 3, end: 4 }], 120), null);
  assert.doesNotThrow(() => v.lyricTiming(times));
  assert.throws(() => v.lyricTiming([[5], [3]]));
});

test("reff yang berulang tidak tertukar saat sebagian lagu tidak terdengar", () => {
  const verse = ["lampu kota mulai menyala", "kita jalan tanpa tujuan", "angin malam ikut bernyanyi"];
  const chorus = ["i gotta run", "break up the way", "i am in my dream", "do not make me cry"];
  const text = [...verse, ...chorus, ...chorus, ...verse, ...chorus, ...chorus, ...verse, ...chorus, ...chorus];
  const lrc = text.map((x, i) => ({ t: 10 + i * 3, text: x }));
  // Hanya reff pertama, sebagian reff kedua, dan sebagian reff terakhir yang terdengar
  const clear = (i) => (i >= 3 && i <= 10) || (i >= 18 && i <= 21) || i >= 29;
  const at = (shift) => lrc.flatMap((l, i) => (clear(i) ? l.text.split(" ").map((w, k) => ({ w, t: l.t + shift + k * 0.45, end: l.t + shift + 0.4 + k * 0.45 })) : []));
  for (const shift of [0, 0.4, 26.3]) {
    const { times } = align.fit(lrc, at(shift), 120 + shift, 118);
    times.forEach((row, i) => assert.ok(Math.abs(row[0] - lrc[i].t - shift) < 0.5, `geser ${shift}, baris ${i} mulai ${row[0]}`));
  }
});

test("asal versi lirik dikenali dari tanda waktu yang disalin", () => {
  const synced = "[00:10.79] a\n[00:14.94] b";
  const list = [175, 239, 174, 175].map((duration) => ({ duration, synced }));
  assert.ok(align.origin(list, list[1]) <= 175);
  assert.equal(align.language("달려 지금"), "korean");
  assert.equal(align.language("aku ingin kau tahu yang di hati"), "indonesian");
});

test("petikan senar tidak menyimpan simpangan tetap", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "js", "player.js"), "utf8");
  const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
  const string = new Function("resonate", "level", "return {" + cut("    string(n, {", "    /** Senar piano").trim() + "}.string")(() => {}, (out) => out);
  const ctx = { sampleRate: 44100, createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }) };
  for (const n of [40, 64, 76, 88]) for (let i = 0; i < 10; i++) {
    const out = string.call({ ctx }, n, { bright: 0.5, sustain: 3, body: [] }).subarray(4000, 8000);
    const mean = out.reduce((a, b) => a + b, 0) / out.length;
    assert.ok(Math.abs(mean) < 0.01, n + " " + mean);
  }
});

/* ---------- Vokal ---------- */
const { SR } = dsp;
const engine = require("../js/engine/analyze.js");

/** Suara berharmoni. bend(t) = geseran nada dalam semiton. */
function voice(seconds, note, bend = () => 0) {
  const y = new Float32Array(Math.round(seconds * SR));
  let ph = 0;
  for (let i = 0; i < y.length; i++) {
    ph += (2 * Math.PI * 440 * 2 ** ((note + bend(i / SR) - 69) / 12)) / SR;
    y[i] = 0.3 * Math.sin(ph) + 0.15 * Math.sin(2 * ph) + 0.08 * Math.sin(3 * ph);
  }
  return y;
}

/** Model tiruan. share = bagian suara yang dianggap vokal, Basic Pitch-nya diam. */
function fakeModels(y, share) {
  class Tensor { constructor(type, data) { this.data = data; } }
  const session = async (name) => (name === "vocal"
    ? { run: async ({ x }) => ({ y: { data: x.data.map((v) => v * share) } }) }
    : { inputNames: ["in"], run: async () => ({ "StatefulPartitionedCall:1": { data: new Float32Array(172 * 88) }, "StatefulPartitionedCall:2": { data: new Float32Array(172 * 88) } }) });
  const used = [];
  return { used, exec: (op, args) => { used.push(op); return engine.runOp({ y, Tensor, session }, op, args); } };
}

test("suara yang dipecah jadi blok vokal kembali utuh", async () => {
  const y = voice(25, 60, (t) => 0.4 * Math.sin(2 * Math.PI * 5.5 * t));
  const out = await engine.runVocal(y, fakeModels(y, 1).exec);
  assert.equal(out.length, y.length);
  let worst = 0;
  for (let i = 2048; i < y.length - 2048; i++) worst = Math.max(worst, Math.abs(out[i] - y[i]));
  assert.ok(worst < 0.02, "selisih " + worst);
});

test("melodi diambil dari vokal, termasuk suara pria yang rendah", async () => {
  const y = voice(12, 45, (t) => 0.4 * Math.sin(2 * Math.PI * 5.5 * t));
  const melody = await engine.runMelody(y, fakeModels(y, 1).exec, () => {}, true);
  assert.ok(melody.length && melody.every((n) => n[2] === 45), JSON.stringify(melody));
});

test("lagu tanpa penyanyi memakai cara biasa", async () => {
  const flute = voice(12, 72);
  for (const share of [1, 0]) {
    const { used, exec } = fakeModels(flute, share);
    await engine.runMelody(flute, exec, () => {}, true);
    const windows = Math.ceil(Math.floor(flute.length / 256) / 142);
    assert.equal(used.filter((op) => op === "pitch").length, 2 * windows);
  }
  const plain = fakeModels(flute, 1);
  await engine.runMelody(flute, plain.exec, () => {});
  assert.ok(!plain.used.includes("vocal"));
});

test("bagian tanpa vokal diisi dari seluruh suara, jeda pendek tidak", () => {
  const sung = [[10, 1, 60], [13, 1, 62], [24, 1, 64]];
  const whole = [[1, 1, 70], [9.5, 0.4, 71], [11.5, 1, 72], [15, 2, 73], [23.5, 1, 74], [26, 1, 75], [31, 1, 76]];
  assert.deepEqual(engine.fillGaps(sung, whole, 33), [[1, 1, 70], [10, 1, 60], [13, 1, 62], [15, 2, 73], [24, 1, 64], [26, 1, 75], [31, 1, 76]]);
});
