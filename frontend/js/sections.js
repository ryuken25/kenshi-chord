/* =================================================================
   KENSHICHORD — SECTIONS
   Bagi lembar jadi bagian berhuruf seperti di band score. Bagian yang
   chordnya sama memakai huruf yang sama. Tidak menebak mana reff.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.sections = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const beatsOf = (blocks) => blocks.flatMap((b) => b.bars.flatMap((bar) => bar.beats)).filter((x) => x.time !== null);

  /** Urutan chord tanpa pengulangan berturut-turut. */
  function changes(blocks) {
    const out = [];
    for (const b of beatsOf(blocks)) if (b.name !== "N" && b.name !== out[out.length - 1]) out.push(b.name);
    return out;
  }

  /** 0 sampai 1, panjang urutan bersama terpanjang dibagi yang terpanjang. */
  function alike(a, b) {
    if (!a.length || !b.length) return 0;
    let row = new Array(b.length + 1).fill(0);
    for (const x of a) {
      const next = [0];
      b.forEach((y, j) => next.push(x === y ? row[j] + 1 : Math.max(row[j + 1], next[j])));
      row = next;
    }
    return row[b.length] / Math.max(a.length, b.length);
  }

  /**
   * @param {{ blocks, bars }} model hasil sheet.build
   * @returns {Array<{ name: string, start, end, first: number }>} first = indeks blok pertamanya.
   *   name = "" untuk bagian tanpa lirik di lagu yang berlirik.
   */
  function find(model) {
    const { blocks, bars } = model;
    if (!blocks.length) return [];
    const sung = blocks.some((b) => b.type === "line");
    const groups = [];
    if (sung) {
      // Selaan alat musik memisahkan bagian. Bagian panjang tanpa selaan dibagi tiap empat baris.
      let lines = [];
      const flush = () => {
        const size = lines.length > 6 ? 4 : lines.length;
        for (let i = 0; i < lines.length; i += size) {
          // Sisa satu baris ikut bagian sebelumnya
          if (i && lines.length - i === 1) groups[groups.length - 1].list.push(lines[i]);
          else groups.push({ list: lines.slice(i, i + size), sung: true });
        }
        lines = [];
      };
      blocks.forEach((b, i) => {
        if (b.type === "line") lines.push(i);
        else { flush(); groups.push({ list: [i], sung: false }); }
      });
      flush();
    } else return bars.length > 11 ? split(bars) : [];

    const known = [];
    return groups.map(({ list, sung: hasWords }) => {
      const part = list.map((i) => blocks[i]);
      const base = { start: part[0].start, end: part[part.length - 1].end, first: list[0] };
      if (!hasWords) return { ...base, name: "" };
      return { ...base, name: letter(known, changes(part)) };
    });
  }

  function letter(known, tune) {
    const hit = known.find((k) => alike(k.tune, tune) >= 0.75);
    if (hit) return hit.name;
    const name = known.length < 26 ? String.fromCharCode(65 + known.length) : "Z";
    known.push({ name, tune });
    return name;
  }

  /** Tanpa lirik, tiap delapan bar satu bagian. */
  function split(bars) {
    const known = [];
    const out = [];
    for (let i = 0; i < bars.length; i += 8) {
      const part = bars.slice(i, i + 8);
      if (part.length < 3 && out.length) { out[out.length - 1].end = part[part.length - 1].end; break; }
      out.push({ start: part[0].start, end: part[part.length - 1].end, first: -1, bar: i, name: letter(known, changes([{ bars: part }])) });
    }
    return out;
  }

  return { find, alike };
});
