/* =================================================================
   KENSHICHORD — FIX
   Betulkan chord hasil deteksi. Yang disimpan selalu nama chord di nada
   aslinya, jadi tetap benar walau lagunya ditranspose atau memakai capo.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./chord-utils.js"));
  else { root.KC = root.KC || {}; root.KC.fix = factory(root.KC.chord); }
})(typeof self !== "undefined" ? self : this, function (chord) {
  "use strict";

  /** Dari nama di layar ke nada asli. `shift` = transpose dikurangi capo. */
  function toOriginal(name, shift) {
    const c = chord.parse(name);
    return c ? chord.SHARP[chord.mod12(c.root - shift)] + c.quality : null;
  }

  /** Chord yang sedang berlaku di satu ketukan, atau -1. */
  function indexAt(chords, beat) {
    let i = -1;
    while (i + 1 < chords.length && chords[i + 1][0] <= beat) i++;
    return i;
  }

  /** @param {{ [index]: string }} fixes @returns {Array<[number, string]>} salinan yang sudah dibetulkan */
  const apply = (chords, fixes) => chords.map(([beat, name], i) => [beat, (fixes && chord.parse(fixes[i]) && fixes[i]) || name]);

  /** Semua tempat yang di layar tertulis sama. */
  const same = (chords, shownName, show) => chords.map((c, i) => (show(c[1]) === shownName ? i : -1)).filter((i) => i >= 0);

  /** Bedanya dengan hasil deteksi, untuk disimpan di perangkat. */
  function diff(base, chords) {
    const out = {};
    chords.forEach(([, name], i) => { if (name !== base[i][1]) out[i] = name; });
    return out;
  }

  return { toOriginal, indexAt, apply, same, diff };
});
