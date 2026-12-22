/* =================================================================
   KENSHICHORD — SHEET
   Gabungkan hasil analisis dengan lirik jadi susunan lembar chord.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.sheet = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** Analisis ringkas → daftar chord dan bar dengan waktu detik. */
  function expand(a) {
    const time = (i) => (i < a.beats.length ? a.beats[i] : a.duration);
    const chords = a.chords.map(([beat, name], i) => ({
      name, beat, start: time(beat),
      end: i + 1 < a.chords.length ? time(a.chords[i + 1][0]) : a.duration
    })).filter((c) => c.end > c.start);

    const marks = a.downbeats.length ? a.downbeats.slice() : [0];
    if (marks[0] !== 0) marks.unshift(0);
    const bars = marks.map((from, i) => {
      const to = i + 1 < marks.length ? marks[i + 1] : a.beats.length;
      const beats = [];
      for (let b = from; b < to; b++) {
        const now = chords.find((c) => c.beat <= b && b < beatAfter(c));
        beats.push({ index: b, time: time(b), name: now ? now.name : "N", change: !!now && now.beat === b });
      }
      return { index: i, start: time(from), end: time(to), beats };
    });
    return { chords, bars };

    function beatAfter(c) {
      const k = a.chords.findIndex((x) => x[0] === c.beat);
      return k + 1 < a.chords.length ? a.chords[k + 1][0] : a.beats.length;
    }
  }

  /** "[01:02.34] teks" → [{ t, text }], urut waktu. */
  function parseLrc(text) {
    const out = [];
    for (const raw of String(text || "").split(/\r?\n/)) {
      const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
      if (!stamps.length) continue;
      const body = raw.replace(/\[[^\]]*\]/g, "").replace(/<\d+:[\d.]+>/g, "").trim();
      for (const s of stamps) out.push({ t: +s[1] * 60 + parseFloat(s[2].replace(":", ".")), text: body });
    }
    return out.sort((x, y) => x.t - y.t);
  }

  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

  function splitWords(text) {
    const parts = text.split(/\s+/).filter(Boolean);
    return parts.map((w) => ({ w, r: "" }));
  }

  /** Perkiraan lama nyanyi sebuah kata. */
  function weight(word) {
    if (word.r) return Math.max(1, (word.r.match(/[aeiou]/gi) || []).length);
    if (CJK.test(word.w)) return Math.max(1, word.w.length);
    return Math.max(1, (word.w.match(/[aeiouy]+/gi) || []).length);
  }

  /**
   * @param {object} analysis
   * @param {Array<{t, text, end?, words?: [{w, r, t?}]}>} lines lirik bertanda waktu
   * @returns blok { type: "bars", bars } atau { type: "line", start, end, words, bars }.
   * Tiap ketukan hanya ada di satu blok. Ketukan di baris lirik membawa kata yang mulai di situ.
   */
  function build(analysis, lines) {
    const { chords, bars } = expand(analysis);
    const sung = (lines || []).filter((l) => l.text && l.t < analysis.duration);
    if (!sung.length) return { chords, bars, blocks: [{ type: "bars", start: 0, end: analysis.duration, bars }] };

    const barLen = bars.length > 2 ? (bars[bars.length - 1].start - bars[0].start) / (bars.length - 1) : 2;
    const all = lines.slice();
    const rows = sung.map((l) => {
      const i = all.indexOf(l);
      const next = i + 1 < all.length ? all[i + 1].t : analysis.duration;
      const words = l.words && l.words.length ? l.words.map((w) => ({ ...w })) : splitWords(l.text);
      const units = words.reduce((s, w) => s + weight(w), 0);
      const guess = Math.max(1.5, units * 0.42);
      return { start: l.t, next, sing: Math.min(next, l.end || l.t + Math.min(guess, Math.max(guess * 0.8, next - l.t))), words, units };
    });

    const blocks = [];
    let cursor = 0;
    rows.forEach((row, i) => {
      addGap(cursor, row.start);
      const following = i + 1 < rows.length ? rows[i + 1].start : analysis.duration;
      // Jeda lebih dari dua bar ditulis sebagai bar instrumental sendiri
      const long = following - row.sing > barLen * 2.2 || i === rows.length - 1;
      const end = long ? nextBar(row.sing) : following;
      addLine(row, Math.min(end, following));
      cursor = Math.min(end, following);
    });
    addGap(cursor, analysis.duration);
    shareBeats();
    return { chords, bars, blocks: blocks.filter((b) => b.type === "line" || b.bars.length) };

    function nextBar(t) {
      const b = bars.find((x) => x.start >= t - 0.05);
      return b ? b.start : analysis.duration;
    }

    function addGap(from, to) {
      const list = bars.filter((b) => b.start >= from - 0.05 && b.start < to - barLen * 0.5);
      if (list.length && list.some((b) => b.beats.some((x) => x.name !== "N"))) {
        blocks.push({ type: "bars", start: list[0].start, end: Math.min(to, list[list.length - 1].end), bars: list });
      }
    }

    function addLine(row, end) {
      let t = row.start;
      const pace = Math.max(0.3, row.sing - row.start) / row.units;
      for (const w of row.words) {
        w.start = w.t !== undefined ? w.t : t;
        t = w.start + weight(w) * pace;
      }
      blocks.push({ type: "line", start: row.start, end, words: row.words });
    }

    /** Bagi ketukan ke blok-bloknya. Baris mulai di ketukan terdekat, karena orang sering masuk sedikit lebih awal. */
    function shareBeats() {
      const times = analysis.beats;
      const marks = times.map((start) => ({ start }));
      const near = (t) => {
        const i = Math.max(0, locate(marks, t));
        return i + 1 < times.length && times[i + 1] - t < t - times[i] ? i + 1 : i;
      };
      const cut = (from, to) => bars
        .map((bar) => ({ ...bar, beats: bar.beats.filter((x) => x.index >= from && x.index < to).map((x) => ({ ...x, down: x === bar.beats[0] })) }))
        .filter((bar) => bar.beats.length)
        .map((bar) => ({ ...bar, start: bar.beats[0].time, end: Math.min(bar.end, bar.beats[bar.beats.length - 1].index + 1 < times.length ? times[bar.beats[bar.beats.length - 1].index + 1] : analysis.duration) }));
      let used = 0;
      blocks.forEach((block, k) => {
        const next = blocks[k + 1];
        const until = next ? near(next.start) : times.length;
        if (block.type === "bars") {
          const last = block.bars[block.bars.length - 1].beats;
          const to = Math.min(until, last[last.length - 1].index + 1);
          block.bars = cut(Math.max(used, block.bars[0].beats[0].index), to);
          used = Math.max(used, to);
          return;
        }
        const from = Math.max(used, near(block.start));
        const to = Math.max(from, Math.min(until, block.end >= analysis.duration ? times.length : near(block.end)));
        block.bars = cut(from, to);
        used = to;
        // Dua baris bisa jatuh di ketukan yang sama. Katanya tetap tampil, tanpa garis ketukan.
        const cells = block.bars.flatMap((bar) => bar.beats);
        if (!cells.length) { block.bars = [{ start: block.start, end: block.end, beats: [{ time: null, name: "N", words: block.words }] }]; return; }
        for (const c of cells) c.words = [];
        for (const w of block.words) cells[Math.min(cells.length - 1, Math.max(0, near(w.start) - from))].words.push(w);
      });
    }
  }

  /** Indeks elemen terakhir yang start-nya sudah lewat, atau -1. */
  function locate(list, t) {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].start <= t) lo = mid + 1; else hi = mid;
    }
    return lo - 1;
  }

  return { expand, parseLrc, build, locate, splitWords, CJK };
});
