/* =================================================================
   KENSHICHORD — PITCH
   Nada dari potongan suara, dengan metode McLeod. Tidak menyentuh DOM
   atau mikrofon, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.pitch = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** [nomor MIDI tiap senar], dari senar paling tebal. */
  const TUNINGS = [
    { id: "guitar", name: "Gitar standar", notes: [40, 45, 50, 55, 59, 64] },
    { id: "dropd", name: "Gitar drop D", notes: [38, 45, 50, 55, 59, 64] },
    { id: "half", name: "Gitar turun setengah", notes: [39, 44, 49, 54, 58, 63] },
    { id: "dadgad", name: "Gitar DADGAD", notes: [38, 45, 50, 55, 57, 62] },
    { id: "openg", name: "Gitar open G", notes: [38, 43, 50, 55, 59, 62] },
    { id: "ukulele", name: "Ukulele", notes: [67, 60, 64, 69] },
    { id: "bass", name: "Bas", notes: [28, 33, 38, 43] }
  ];

  const hz = (midi, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
  const midi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);

  /**
   * @param {Float32Array} sound
   * @returns {{ hz: number, clarity: number } | null} null kalau terlalu pelan atau bukan nada
   */
  function detect(sound, rate, { min = 35, max = 1200, floor = 0.006 } = {}) {
    // Sebagian mikrofon punya geseran tetap, dan itu mengalahkan nada yang pelan
    let mean = 0;
    for (const v of sound) mean += v;
    mean /= sound.length;
    const y = sound.map((v) => v - mean);
    let power = 0;
    for (const v of y) power += v * v;
    if (Math.sqrt(power / y.length) < floor) return null;
    const far = Math.min(y.length >> 1, Math.ceil(rate / min) + 1);
    const size = y.length - far;
    // Kemiripan suara dengan dirinya sendiri yang digeser k sampel
    const near = new Float32Array(far + 1);
    let energy = 0;
    for (let i = 0; i < size; i++) energy += 2 * y[i] * y[i];
    for (let k = 0; k <= far; k++) {
      let sum = 0;
      for (let i = 0; i < size; i++) sum += y[i] * y[i + k];
      near[k] = energy > 0 ? (2 * sum) / energy : 0;
      energy += y[size + k] * y[size + k] - y[k] * y[k];
    }
    // Puncak tertinggi di antara dua titik nol, mulai setelah titik nol pertama
    const peaks = [];
    let k = 1;
    while (k < far && near[k] > 0) k++;
    while (k < far) {
      while (k < far && near[k] <= 0) k++;
      let top = k;
      while (k < far && near[k] > 0) { if (near[k] > near[top]) top = k; k++; }
      if (top > 0 && top < far && near[top] > 0 && near[top] >= near[top - 1] && near[top] >= near[top + 1]) peaks.push(top);
    }
    if (!peaks.length) return null;
    const best = Math.max(...peaks.map((p) => near[p]));
    const p = peaks.find((x) => near[x] >= best * 0.92);
    const [a, b, c] = [near[p - 1], near[p], near[p + 1]];
    const bend = a - 2 * b + c;
    const at = p + (bend ? (0.5 * (a - c)) / bend : 0);
    const f = rate / at;
    return f >= min && f <= max && b > 0.8 ? { hz: f, clarity: Math.min(1, b) } : null;
  }

  /** Senar terdekat dan selisihnya dalam sen. */
  function nearest(f, notes, a4 = 440) {
    const m = midi(f, a4);
    let at = 0;
    notes.forEach((n, i) => { if (Math.abs(m - n) < Math.abs(m - notes[at])) at = i; });
    return { at, cents: (m - notes[at]) * 100 };
  }

  return { TUNINGS, hz, midi, detect, nearest };
});
