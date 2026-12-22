/* =================================================================
   KENSHICHORD — CHORD UTILS
   Urai, transpose, sederhanakan, dan tulis nama chord.
   Bisa dipakai di browser (window.KC.chord) dan di Node (tes).
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.chord = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

  /** Nada penyusun tiap jenis chord, dalam semitone dari nada dasar. */
  const TONES = {
    "": [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8],
    m6: [0, 3, 7, 9], 6: [0, 4, 7, 9], m7: [0, 3, 7, 10], mM7: [0, 3, 7, 11],
    maj7: [0, 4, 7, 11], 7: [0, 4, 7, 10], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10],
    sus2: [0, 2, 7], sus4: [0, 5, 7]
  };

  const SIMPLE = {
    m6: "m", 6: "", m7: "m", mM7: "m", maj7: "", 7: "", dim7: "dim", m7b5: "dim", sus2: "", sus4: "", aug: ""
  };

  const mod12 = (n) => ((n % 12) + 12) % 12;

  function noteToIdx(note) {
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[note[0]];
    return mod12(base + (note[1] === "#" ? 1 : note[1] === "b" ? -1 : 0));
  }

  /** "F#m7" → { root: 6, quality: "m7" }. "N" dan yang tidak dikenal → null. */
  function parse(name) {
    const m = /^([A-G][#b]?)(.*)$/.exec(name || "");
    if (!m || !(m[2] in TONES)) return null;
    return { root: noteToIdx(m[1]), quality: m[2] };
  }

  /** Lagu di nada mol ditulis dengan mol supaya enak dibaca (Bb, bukan A#). */
  function usesFlats(key, shift = 0) {
    const [tonic, mode] = String(key || "C major").split(" ");
    const major = mod12(noteToIdx(tonic) + (mode === "minor" ? 3 : 0) + shift);
    return [1, 3, 5, 8, 10].includes(major);
  }

  const noteName = (idx, flats) => (flats ? FLAT : SHARP)[mod12(idx)];

  /** Terapkan transpose dan mode sederhana. Hasilnya nama chord biasa. */
  function display(name, { shift = 0, simple = false, flats = false } = {}) {
    const c = parse(name);
    if (!c) return null;
    const q = simple && c.quality in SIMPLE ? SIMPLE[c.quality] : c.quality;
    return noteName(c.root + shift, flats) + q;
  }

  /** Tulisan untuk layar: F♯m7♭5. */
  const pretty = (name) => String(name).replace(/^([A-G])#/, "$1♯").replace(/^([A-G])b/, "$1♭").replace("7b5", "7♭5");

  function keyName(key, shift = 0) {
    const [tonic, mode] = String(key).split(" ");
    const n = pretty(noteName(noteToIdx(tonic) + shift, usesFlats(key, shift)));
    return mode === "minor" ? n + " minor" : n + " mayor";
  }

  const OPEN = new Set(["C", "D", "E", "G", "A", "Am", "Em", "Dm"]);
  const OPEN7 = new Set(["C7", "D7", "E7", "G7", "A7", "B7", "Am7", "Em7", "Dm7", "Cmaj7", "Dmaj7", "Fmaj7", "Amaj7", "Gmaj7", "Asus2", "Asus4", "Dsus2", "Dsus4", "Esus4"]);

  /**
   * Capo yang membuat paling banyak chord jadi bentuk terbuka.
   * @param {Array<[string, number]>} weighted nama chord dan lamanya
   */
  function suggestCapo(weighted, shift = 0, simple = false) {
    let best = { capo: 0, score: -Infinity };
    for (let capo = 0; capo <= 7; capo++) {
      let open = 0;
      let total = 0;
      for (const [name, w] of weighted) {
        const d = display(name, { shift: shift - capo, simple });
        if (!d) continue;
        total += w;
        if (OPEN.has(d) || OPEN7.has(d)) open += w;
      }
      // Capo tinggi sedikit dihukum, jadi hanya dipilih kalau benar-benar lebih mudah
      const score = (total ? open / total : 0) - capo * 0.02;
      if (score > best.score + 1e-9) best = { capo, score };
    }
    return best.capo;
  }

  /** Nomor MIDI untuk membunyikan chord, bas dulu lalu nada di tengah. */
  function voicing(name) {
    const c = parse(name);
    if (!c) return [];
    const bass = 41 + mod12(c.root - 5);
    const upper = TONES[c.quality].map((t) => 57 + mod12(c.root + t - 9)).sort((a, b) => a - b);
    return [bass, ...upper];
  }

  return { voicing, SHARP, FLAT, TONES, mod12, noteToIdx, parse, usesFlats, noteName, display, pretty, keyName, suggestCapo };
});
