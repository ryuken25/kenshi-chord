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

  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af々]/;
  const clean = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}ー]/gu, "");
  const round = (t) => Math.round(t * 100) / 100;

  /** Teks tempelan → baris bersih. Penanda bagian seperti [Chorus] dan baris chord dibuang. */
  function textLines(text) {
    const chordLine = /^(?:\(?[A-G][#b♯♭]?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[A-G][#b]?)?\)?[\s|.-]*)+$/;
    return String(text || "").split(/\r?\n/)
      .map((l) => l.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim().slice(0, 300))
      .filter((l) => l && clean(l) && !chordLine.test(l)).slice(0, 400);
  }

  /** Huruf Jepang, Mandarin, dan Korea dibandingkan per huruf, yang lain per kata. */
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

  /**
   * Lirik bertanda waktu dari internet sering dibuat untuk versi lain (single, MV, siaran).
   * Kata yang terdengar dipakai mencari selisih waktunya. Selisih boleh berubah di tengah lagu,
   * misalnya kalau videonya punya adegan tambahan.
   * @param {Array<{t, text}>} lrc semua baris, termasuk yang kosong
   * @param {Array<{w, t, end}>} heard
   * @returns {null | { times: number[][], match: number }} times[i] = [mulai baris, mulai tiap potongan...]
   */
  function fit(lrc, heard, duration) {
    const STEP = 0.25;
    const lines = lrc.map((l, i) => {
      const ps = pieces(l.text || "");
      const next = i + 1 < lrc.length ? lrc[i + 1].t : l.t + 5;
      const pace = Math.min(CJK.test(l.text || "") ? 0.28 : 0.45, Math.max(0.05, next - l.t) / Math.max(1, ps.length));
      return { t: l.t, next, ps: ps.map((p, k) => ({ p, t: l.t + k * pace })), pace };
    });
    const got = [];
    for (const h of heard) {
      const ps = pieces(h.w);
      ps.forEach((p, k) => got.push({ p, t: h.t + ((h.end - h.t) * k) / ps.length }));
    }
    // Dua potongan berurutan jauh lebih jarang cocok kebetulan daripada satu
    const pairs = (list) => list.slice(1).map((x, i) => ({ k: list[i].p + " " + x.p, t: list[i].t }));
    const where = new Map();
    for (const x of pairs(got)) where.set(x.k, [...(where.get(x.k) || []), x.t]);

    const low = -Math.ceil((lrc.length ? lrc[lrc.length - 1].t : 0) / STEP);
    const size = Math.ceil(duration / STEP) - low + 1;
    const votes = lines.map((l) => {
      const v = new Float32Array(size);
      for (const x of pairs(l.ps)) {
        const at = where.get(x.k) || [];
        for (const t of at) {
          const c = Math.round((t - x.t) / STEP) - low;
          for (let d = -3; d <= 3; d++) if (c + d >= 0 && c + d < size) v[c + d] += (1 - Math.abs(d) / 4) / Math.sqrt(at.length);
        }
      }
      return v;
    });

    // Jalur selisih terbaik dari baris pertama sampai terakhir, pindah selisih ada ongkosnya
    const MOVE = 4;
    let best = new Float32Array(size);
    const from = [];
    lines.forEach((l, i) => {
      let top = 0;
      for (let c = 1; c < size; c++) if (best[c] > best[top]) top = c;
      const back = new Int32Array(size);
      const next = new Float32Array(size);
      for (let c = 0; c < size; c++) {
        const jump = i && best[top] - MOVE > best[c];
        back[c] = jump ? top : c;
        const t = l.t + (c + low) * STEP;
        next[c] = (jump ? best[top] - MOVE : best[c]) + votes[i][c] - (l.ps.length && (t < -0.5 || t > duration) ? 1 : 0);
      }
      from.push(back);
      best = next;
    });
    let c = 0;
    for (let k = 1; k < size; k++) if (best[k] > best[c]) c = k;
    const shift = [];
    for (let i = lines.length - 1; i >= 0; i--) { shift[i] = (c + low) * STEP; c = from[i][c]; }

    // Setelah selisih kasarnya ketemu, tiap potongan dicocokkan dengan yang terdengar di dekatnya
    let hits = 0;
    let all = 0;
    const gaps = [];
    lines.forEach((l, i) => {
      let after = -Infinity;
      all += l.ps.length;
      for (const x of l.ps) {
        const want = x.t + shift[i];
        let pick = null;
        for (const g of got) {
          if (g.t <= after || Math.abs(g.t - want) > 1.6 || likeness(g.p, x.p) < 0.75) continue;
          if (!pick || Math.abs(g.t - want) < Math.abs(pick.t - want)) pick = g;
        }
        if (pick) { x.at = pick.t; after = pick.t; hits++; gaps.push({ i, d: pick.t - x.t }); }
      }
    });
    const match = all ? hits / all : 0;
    if (hits < 6 || match < 0.15) return null;

    let last = 0;
    const times = lines.map((l, i) => {
      // Awal kata pertama paling bisa dipercaya, lalu selisih rata-rata baris di sekitarnya
      const near = gaps.filter((g) => Math.abs(g.i - i) <= 3 && Math.abs(shift[g.i] - shift[i]) < 0.6).map((g) => g.d).sort((a, b) => a - b);
      const mid = near.length >= 4 ? near[near.length >> 1] : shift[i];
      let start = l.t + mid;
      if (l.ps.length && l.ps[0].at !== undefined && Math.abs(l.ps[0].at - start) < 1) start = l.ps[0].at;
      start = Math.min(duration - 0.1, Math.max(last, start, 0));
      last = start;
      const known = l.ps.filter((x) => x.at !== undefined).length;
      if (known < 2 || known < l.ps.length * 0.3) return [round(start)];
      const at = l.ps.map((x, k) => (k ? x.at : start));
      for (let k = 1; k < at.length; k++) {
        if (at[k] !== undefined) { at[k] = Math.max(at[k], at[k - 1]); continue; }
        let n = k + 1;
        while (n < at.length && at[n] === undefined) n++;
        at[k] = n < at.length ? at[k - 1] + Math.max(0, at[n] - at[k - 1]) / (n - k + 1) : at[k - 1] + l.pace;
      }
      return [round(start), ...at.map((t) => round(Math.min(duration, t)))];
    });
    return { times, match };
  }

  /** Pasang hasil fit() ke kata-kata sebuah baris. */
  function stamp(words, times) {
    if (times.length < 2) return words;
    let k = 1;
    return words.map((w) => {
      const n = pieces(w.w).length;
      const t = times[Math.min(k, times.length - 1)];
      k += n;
      return { ...w, t };
    });
  }

  /**
   * Durasi versi yang dipakai saat lirik ini diberi waktu. Di LRCLIB tanda waktu yang sama sering
   * disalin ke versi lain, jadi durasi terbanyak yang dipercaya.
   */
  const stamps = (r) => (String(r.synced).match(/\[\d+:[\d.]+\]/g) || []).slice(0, 6).join();
  function origin(list, chosen) {
    const same = list.filter((r) => r.synced && stamps(r) === stamps(chosen)).map((r) => r.duration).sort((a, b) => a - b);
    const near = (d) => same.filter((x) => Math.abs(x - d) <= 4).length;
    return same.reduce((best, d) => (near(d) > near(best) ? d : best), chosen.duration);
  }

  /** Tebakan bahasa untuk model pendengar. */
  function language(text) {
    if (/[\uac00-\ud7af]/.test(text)) return "korean";
    if (/[\u3040-\u30ff]/.test(text)) return "japanese";
    const w = String(text).toLowerCase().match(/[a-z]+/g) || [];
    const n = w.filter((x) => /^(yang|aku|kau|kamu|ku|tak|tidak|dan|di|ini|itu|cinta|hati|dengan|untuk|akan|ada|kita|dia)$/.test(x)).length;
    return n > w.length * 0.05 ? "indonesian" : "english";
  }

  return { textLines, toWords, toMelody, fromHeard, dropLoops, fit, stamp, stamps, origin, language };
});
