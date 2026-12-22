/* =================================================================
   KENSHICHORD — PRACTICE
   Latihan bawaan, tanpa file dan tanpa server. Satu chord per bar.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.practice = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9 };
  const LIST = [
    { id: "latihan-last-train-home", title: "Last Train Home", style: "City pop", bpm: 96, key: "C major", bars: "C G Am F Dm Em F G" },
    { id: "latihan-blue-hour", title: "Blue Hour", style: "Indie pop", bpm: 80, key: "A minor", bars: "Am F C G Am F Dm Em" },
    { id: "latihan-hanabi", title: "Hanabi", style: "J-rock", bpm: 120, key: "G major", bars: "G D Em C G D C D" }
  ];
  // [ketukan mulai, panjang, nada ke berapa dari chordnya], bergantian tiap bar
  const TUNE = [
    [[0, 1.5, 1], [1.5, 0.5, 2], [2, 1, 2], [3, 1, 1]],
    [[0, 2, 0], [2, 1, 1], [3, 1, 2]],
    [[0, 1, 2], [1, 1, 1], [2, 1.5, 0], [3.5, 0.5, 1]],
    [[0, 3, 1]]
  ];

  function build(p) {
    const gap = 60 / p.bpm;
    const names = [...p.bars.split(" "), ...p.bars.split(" ")];
    const beats = Array.from({ length: names.length * 4 }, (_, i) => +(i * gap).toFixed(4));
    const melody = names.flatMap((name, b) => {
      const root = 60 + NOTES[name[0]];
      const tones = [0, name.endsWith("m") ? 3 : 4, 7].map((x) => { const n = root + x; return n > 71 ? n - 12 : n; }).sort((a, z) => a - z);
      return TUNE[b % 4].map(([at, d, k]) => [+((b * 4 + at) * gap).toFixed(3), +(d * gap * 0.95).toFixed(3), tones[k] + 12]);
    });
    return {
      id: p.id, title: p.title, artist: p.style, practice: true, youtube_id: null, melody,
      analysis: { v: 1, duration: +(names.length * 4 * gap).toFixed(3), bpm: p.bpm, key: p.key, time_sig: "4/4", beats, downbeats: names.map((_, i) => i * 4), chords: names.map((n, i) => [i * 4, n]) }
    };
  }

  const get = (id) => { const p = LIST.find((x) => x.id === id); return p ? build(p) : null; };
  /** Bentuk ringkas untuk daftar lagu. */
  const list = LIST.map((p) => ({ id: p.id, title: p.title, artist: p.style, key: p.key, bpm: p.bpm, duration: (64 * 60) / p.bpm, preview: p.bars.split(" ") }));
  return { get, list };
});
