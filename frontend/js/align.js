/* =================================================================
   KENSHICHORD — ALIGN
   Pasangkan teks lirik dengan kata yang terdengar, atau dengan melodi.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.align = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CJK = /[\u3040-\u30ff\u3400-\u9fff々]/;
  const clean = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}ー]/gu, "");
  const round = (t) => Math.round(t * 100) / 100;

  /** Teks tempelan → baris bersih. Penanda bagian seperti [Chorus] dan baris chord dibuang. */
  function textLines(text) {
    const chordLine = /^(?:\(?[A-G][#b♯♭]?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?\)?[\s|.-]*)+$/;
    return String(text || "").split(/\r?\n/)
      .map((l) => l.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim().slice(0, 300))
      .filter((l) => l && clean(l) && !chordLine.test(l)).slice(0, 400);
  }

  /** Huruf Jepang dibandingkan per huruf, yang lain per kata. */
  function pieces(line) {
    const out = [];
    for (const word of line.split(/\s+/)) {
      if (CJK.test(word)) for (const ch of word) { if (clean(ch)) out.push(clean(ch)); } else if (clean(word)) out.push(clean(word));
    }
    return out;
  }

  function likeness(a, b) {
    if (a === b) return 1;
    if (a.length < 3 || b.length < 3) return 0;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return 1 - row[b.length] / Math.max(a.length, b.length);
  }

  /**
   * @param {string[]} lines
   * @param {Array<{w, t, end}>} heard kata yang terdengar beserta waktunya
   * @returns {{ lines: Array<{t, words}>, match: number }} match = bagian teks yang benar-benar cocok
   */
  function toWords(lines, heard, duration) {
    const want = [];
    lines.forEach((l, i) => pieces(l).forEach((p) => want.push({ p, line: i, t: null })));
    const got = [];
    for (const h of heard) {
      const ps = pieces(h.w);
      ps.forEach((p, k) => got.push({ p, t: h.t + ((h.end - h.t) * k) / ps.length }));
    }
    const n = want.length;
    const m = got.length;
    const score = new Float32Array((n + 1) * (m + 1));
    const move = new Uint8Array((n + 1) * (m + 1));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= m; j++) {
        if (!i && !j) continue;
        const c = i * (m + 1) + j;
        let best = -Infinity;
        if (i && j) {
          const s = likeness(want[i - 1].p, got[j - 1].p);
          best = score[c - m - 2] + (s >= 0.6 ? 2 * s : -0.8);
          move[c] = s >= 0.6 ? 1 : 2;
        }
        if (i && score[c - m - 1] - 0.4 > best) { best = score[c - m - 1] - 0.4; move[c] = 3; }
        if (j && score[c - 1] - 0.4 > best) { best = score[c - 1] - 0.4; move[c] = 4; }
        score[c] = best;
      }
    }
    let hits = 0;
    for (let i = n, j = m; i || j;) {
      const mv = move[i * (m + 1) + j];
      if (mv === 1) { want[i - 1].t = got[j - 1].t; hits++; }
      if (mv <= 2) { i--; j--; } else if (mv === 3) i--; else j--;
    }
    // Potongan yang tidak terdengar diisi dari tetangganya
    const known = want.map((w, i) => (w.t === null ? -1 : i)).filter((i) => i >= 0);
    if (known.length < 2) return { lines: [], match: 0 };
    const pace = Math.min(1, Math.max(0.15, (want[known[known.length - 1]].t - want[known[0]].t) / Math.max(1, known[known.length - 1] - known[0])));
    want.forEach((w, i) => {
      if (w.t !== null) return;
      const after = known.find((k) => k > i);
      const before = [...known].reverse().find((k) => k < i);
      if (before === undefined) w.t = want[after].t - (after - i) * pace;
      else if (after === undefined) w.t = want[before].t + (i - before) * pace;
      else w.t = want[before].t + ((want[after].t - want[before].t) * (i - before)) / (after - before);
    });
    let last = 0;
    const out = lines.map((text, i) => {
      const own = want.filter((w) => w.line === i);
      last = Math.min(duration - 0.1, Math.max(last, own[0].t));
      return { t: round(last), words: words(text) };
    });
    return { lines: out, match: hits / n };
  }

  const words = (text) => text.split(/\s+/).filter(Boolean).map((w) => ({ w: w.slice(0, 80) })).slice(0, 80);

  /** Tanpa transkrip, baris dibagi rata di sepanjang melodi yang berbunyi. */
  function toMelody(lines, melody, duration) {
    const notes = melody && melody.length ? melody : [[duration * 0.08, duration * 0.84, 60]];
    const total = notes.reduce((s, x) => s + x[1], 0);
    const size = lines.map((l) => Math.max(1, pieces(l).join("").length));
    const sum = size.reduce((a, b) => a + b, 0);
    let used = 0;
    return lines.map((text, i) => {
      let left = (used / sum) * total;
      used += size[i];
      const note = notes.find((x) => { if (left < x[1]) return true; left -= x[1]; return false; }) || notes[notes.length - 1];
      return { t: round(Math.min(duration - 0.1, note[0] + left)), words: words(text) };
    });
  }

  /** Kata yang terdengar → baris lirik, dipotong di jeda napas. */
  function fromHeard(heard) {
    const out = [];
    let line = null;
    let prev = null;
    for (const h of heard) {
      const w = h.w.trim();
      if (!clean(w)) continue;
      const size = line ? line.words.reduce((s, x) => s + x.w.length, 0) : 0;
      const long = line && (line.words.length >= 10 || size > 42);
      if (!line || h.t - prev.end > 0.7 || long || /[.!?。]$/.test(prev.w)) { line = { t: round(h.t), words: [] }; out.push(line); }
      line.words.push({ w: w.slice(0, 80), t: round(Math.max(h.t, line.t)) });
      line.end = round(Math.max(h.end, line.t + 0.1));
      prev = h;
    }
    return out.slice(0, 400);
  }

  /** Model suka mengulang kalimat yang sama saat bingung. Ulangan lebih dari tiga kali dibuang. */
  function dropLoops(heard) {
    const out = [];
    for (const h of heard) {
      out.push(h);
      for (let n = 1; n <= 8; n++) {
        if (out.length < n * 4) break;
        const tail = out.slice(-n * 4).map((x) => clean(x.w));
        if (tail.every((x, i) => x === tail[i % n])) { out.length -= n; break; }
      }
    }
    return out;
  }

  return { textLines, toWords, toMelody, fromHeard, dropLoops };
});
