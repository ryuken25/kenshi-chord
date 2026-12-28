/* =================================================================
   KENSHICHORD — STRIP
   Siluet lagu. Tiap balok satu chord, lebarnya lama chord itu dan
   tingginya jarak dari nada dasar. Ujungnya dipotong miring.
   ================================================================= */

(function () {
  "use strict";
  const H = 100;
  const LEAN = 14;      // miringnya potongan, sama dengan sudut --cut di CSS

  function path(strip, minor) {
    let d = "";
    strip.forEach(([x, level, dark], i) => {
      if (level < 0 || !!dark !== minor) return;
      const end = i + 1 < strip.length ? strip[i + 1][0] : 1000;
      const h = 30 + level * 11.5;
      const lean = (LEAN * h) / H;
      d += `M${x} ${H}L${(x + lean).toFixed(1)} ${(H - h).toFixed(1)}H${(end + lean - 1.6).toFixed(1)}L${end - 1.6} ${H}Z`;
    });
    return d;
  }

  /** Gambar saja. Yang membaca layar mendapat keterangan dari teks di sebelahnya. */
  function svg(strip) {
    return `<svg class="strip" viewBox="0 0 1014 ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="ma" d="${path(strip, false)}"/><path class="mi" d="${path(strip, true)}"/></svg>`;
  }

  window.KC.strip = { svg };
})();
