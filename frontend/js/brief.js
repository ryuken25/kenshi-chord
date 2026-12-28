/* =================================================================
   KENSHICHORD — BRIEF
   Ringkasan satu lagu untuk daftar: siluet, cuplikan chord, dan berapa
   macam chordnya. Dipakai server dan browser, tidak menyentuh DOM.
   ================================================================= */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./chord-utils.js"));
  else { root.KC = root.KC || {}; root.KC.brief = factory(root.KC.chord); }
})(typeof self !== "undefined" ? self : this, function (chord) {
  "use strict";

  // Jarak dari nada dasar jadi tinggi balok. Tangga nada yang sama selalu setinggi yang sama.
  const STEP = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];
  const DARK = new Set(["m", "m6", "m7", "mM7", "dim", "dim7", "m7b5"]);

  /**
   * @param {{ key, chords: [[beat, name]], beats: number }} a beats = jumlah ketukan
   * @returns {{ strip: number[][], preview: string[], kinds: number }}
   *   strip = [[mulai 0..1000, tinggi 0..6 atau -1 untuk kosong, 1 kalau minor], ...]
   */
  function make({ key, chords, beats }) {
    const tonic = chord.noteToIdx(String(key || "C major").split(" ")[0]);
    const total = Math.max(1, beats);
    const strip = [];
    const names = [];
    for (const [at, name] of chords) {
      const c = chord.parse(name);
      const x = Math.round((at / total) * 1000);
      const row = c ? [x, STEP[chord.mod12(c.root - tonic)], DARK.has(c.quality) ? 1 : 0] : [x, -1, 0];
      const last = strip[strip.length - 1];
      if (last && last[1] === row[1] && last[2] === row[2]) { /* chord sama, baloknya disambung */ }
      else if (last && x - last[0] < 3) { last[1] = row[1]; last[2] = row[2]; }
      else strip.push(row);
      if (c && names[names.length - 1] !== name) names.push(name);
    }
    return { strip, preview: names.slice(0, 6), kinds: new Set(names).size };
  }

  const of = (a) => make({ key: a.key, chords: a.chords, beats: a.beats.length });

  return { make, of };
});
