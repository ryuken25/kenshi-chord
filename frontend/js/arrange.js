/* =================================================================
   KENSHICHORD — ARRANGE
   Dari hasil deteksi mentah jadi sesuatu yang enak dimainkan.
   Tidak menyentuh DOM atau audio, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.arrange = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1]; };

  /** Titik waktu tiap seperempat ketukan, untuk merapikan awal nada. */
  function grid(beats) {
    const out = [];
    for (let i = 0; i + 1 < beats.length; i++) for (let k = 0; k < 4; k++) out.push(beats[i] + ((beats[i + 1] - beats[i]) * k) / 4);
    if (beats.length) out.push(beats[beats.length - 1]);
    return out;
  }
  function nearest(list, t) {
    let lo = 0;
    let hi = list.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] < t) lo = m + 1; else hi = m; }
    return lo && t - list[lo - 1] < list[lo] - t ? list[lo - 1] : list[lo];
  }

  /**
   * Melodi hasil deteksi sering loncat satu oktaf, putus-putus, dan awalnya tidak pas ketukan.
   * @param {Array<[number, number, number]>} notes [[mulai, panjang, midi]]
   */
  function tidyMelody(notes, beats) {
    if (!notes || !notes.length) return [];
    // Oktaf yang nyasar ditarik ke sekitar nada di dekatnya
    let list = notes.map(([t, d, n], i) => {
      const around = median(notes.slice(Math.max(0, i - 6), i + 7).map((x) => x[2]));
      let m = n;
      while (m - around > 12) m -= 12;
      while (around - m > 12) m += 12;
      return { t, d, n: m };
    });
    // Nada sama yang terputus sebentar disambung
    const joined = [];
    for (const x of list) {
      const p = joined[joined.length - 1];
      if (p && p.n === x.n && x.t - (p.t + p.d) < 0.07 && p.d < 0.25) p.d = x.t + x.d - p.t;
      else joined.push(x);
    }
    // Kedipan pendek di antara dua nada hampir selalu salah dengar
    list = joined.filter((x, i) => {
      if (x.d >= 0.12) return true;
      const p = joined[i - 1];
      const q = joined[i + 1];
      return p && q && Math.abs(p.n - x.n) <= 2 && Math.abs(q.n - x.n) <= 2;
    });
    const lines = grid(beats);
    let last = -1;
    const out = [];
    for (const x of list) {
      const g = lines.length ? nearest(lines, x.t) : x.t;
      const t = Math.abs(g - x.t) <= 0.07 ? g : x.t;
      if (t <= last) continue;
      const p = out[out.length - 1];
      if (p && p.t + p.d > t) p.d = t - p.t;
      out.push({ t, d: Math.max(0.1, x.t + x.d - t), n: x.n });
      last = t;
    }
    return out;
  }

  // Ketukan ke-berapa, arah genjreng, dan kerasnya
  const STRUM = {
    2: [[0, 1, 1], [1, 1, 0.7], [1.5, -1, 0.45]],
    3: [[0, 1, 1], [1, 1, 0.6], [1.5, -1, 0.42], [2, 1, 0.62], [2.5, -1, 0.42]],
    4: [[0, 1, 1], [1, 1, 0.65], [1.5, -1, 0.45], [2.5, -1, 0.5], [3, 1, 0.7], [3.5, -1, 0.42]],
    6: [[0, 1, 1], [2, -1, 0.45], [3, 1, 0.75], [5, -1, 0.45]]
  };
  const BLOCK = { 2: [[0, 1, 1], [1, 1, 0.6]], 3: [[0, 1, 1], [1, 1, 0.5], [2, 1, 0.5]], 4: [[0, 1, 1], [1, 1, 0.5], [2, 1, 0.7], [3, 1, 0.5]], 6: [[0, 1, 1], [3, 1, 0.7]] };

  /**
   * Kapan chord dibunyikan. Gitar dan ukulele digenjreng, piano ditekan bersamaan.
   * @param {Array<{start, end, name}>} chords
   * @returns {Array<{t, d, name, way, loud}>} way 1 = turun, -1 = naik
   */
  function comp(chords, beats, downbeats, instrument) {
    const real = chords.filter((c) => c.name !== "N");
    const table = instrument === "piano" ? BLOCK : STRUM;
    const hits = [];
    const at = (b) => { const i = Math.floor(b); const next = i + 1 < beats.length ? beats[i + 1] : beats[i] + (beats[i] - beats[i - 1] || 0.5); return beats[i] + (next - beats[i]) * (b - i); };
    const bars = downbeats[0] === 0 ? downbeats : [0, ...downbeats];
    bars.forEach((from, k) => {
      const to = k + 1 < bars.length ? bars[k + 1] : beats.length;
      const n = to - from;
      const quick = n > 1 && beats[to - 1] - beats[from] < 0.36 * (n - 1);
      const pattern = table[n] || Array.from({ length: n }, (_, i) => [i, 1, i ? 0.6 : 1]);
      for (const [b, way, loud] of pattern) if (!quick || Number.isInteger(b)) hits.push({ t: at(from + b), way, loud });
    });
    const out = [];
    for (const c of real) {
      const own = hits.filter((x) => x.t >= c.start - 0.03 && x.t < c.end - 0.06);
      // Pergantian chord selalu dibunyikan, walau jatuh di luar pola
      if (!own.length || own[0].t > c.start + 0.12) own.unshift({ t: c.start, way: 1, loud: 0.85 });
      own.forEach((x, i) => out.push({ t: x.t, d: (i + 1 < own.length ? own[i + 1].t : c.end) - x.t, name: c.name, way: x.way, loud: x.loud }));
    }
    return out;
  }

  return { tidyMelody, comp };
});
