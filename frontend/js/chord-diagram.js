/* =================================================================
   KENSHICHORD — CHORD DIAGRAM
   Bentuk jari dicari langsung dari nada penyusun chord, jadi semua
   chord yang bisa dideteksi pasti punya diagram.
   ================================================================= */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./chord-utils.js"));
  else { root.KC = root.KC || {}; root.KC.diagram = factory(root.KC.chord); }
})(typeof self !== "undefined" ? self : this, function (chord) {
  "use strict";

  const INSTRUMENTS = {
    guitar: { label: "Gitar", tuning: [40, 45, 50, 55, 59, 64], minStrings: 4, rootBass: true },
    ukulele: { label: "Ukulele", tuning: [67, 60, 64, 69], minStrings: 4, rootBass: false }
  };

  // Bentuk yang sudah jadi kebiasaan gitaris. Selebihnya dicari otomatis.
  const COMMON = {
    guitar: {
      C: "x32010", D: "xx0232", E: "022100", F: "133211", G: "320003", A: "x02220", B: "x24442",
      Am: "x02210", Bm: "x24432", Dm: "xx0231", Em: "022000", Fm: "133111", Gm: "355333", Cm: "x35543",
      C7: "x32310", D7: "xx0212", E7: "020100", G7: "320001", A7: "x02020", B7: "x21202",
      Am7: "x02010", Dm7: "xx0211", Em7: "020000", Bm7: "x20202",
      Cmaj7: "x32000", Dmaj7: "xx0222", Fmaj7: "xx3210", Gmaj7: "320002", Amaj7: "x02120", Emaj7: "021100",
      Asus2: "x02200", Asus4: "x02230", Dsus2: "xx0230", Dsus4: "xx0233", Esus4: "022200"
    },
    ukulele: {
      C: "0003", D: "2220", E: "4442", F: "2010", G: "0232", A: "2100", B: "4322",
      Am: "2000", Bm: "4222", Cm: "0333", Dm: "2210", Em: "0432", Fm: "1013", Gm: "0231",
      C7: "0001", D7: "2223", E7: "1202", F7: "2310", G7: "0212", A7: "0100", B7: "2322",
      Am7: "0000", Dm7: "2213", Em7: "0202", Cmaj7: "0002", Fmaj7: "2413", Gmaj7: "0222"
    }
  };

  // Bentuk barre gitar yang bisa digeser. Angka = jarak dari fret nada dasar.
  const MOVABLE = [
    { string: 40, shapes: { "": "022100", m: "022000", 7: "020100", m7: "020000", sus4: "022200", maj7: "0x110x", mM7: "021000" } },
    { string: 45, shapes: { "": "x02220", m: "x02210", 7: "x02020", m7: "x02010", maj7: "x02120", sus2: "x02200", sus4: "x02230", m7b5: "x0101x", mM7: "x02110" } }
  ];

  function movable(c) {
    return MOVABLE.filter(({ shapes }) => shapes[c.quality]).map(({ string, shapes }) => {
      const fret = (c.root - (string % 12) + 12) % 12;
      return { fret, frets: [...shapes[c.quality]].map((x) => (x === "x" ? null : +x + fret)) };
    }).filter((x) => x.fret <= 10).sort((a, b) => a.fret - b.fret).map((x) => x.frets);
  }

  /** Berapa jari yang dipakai. Fret terendah boleh ditekan satu jari (barre). */
  function fingersOf(frets) {
    const down = frets.map((f, s) => [f, s]).filter(([f]) => f > 0);
    if (!down.length) return { count: 0, barre: null };
    const low = Math.min(...down.map(([f]) => f));
    const atLow = down.filter(([f]) => f === low).map(([, s]) => s);
    const from = atLow[0];
    const to = atLow[atLow.length - 1];
    const covers = (down.length > 4 || (atLow.length > 2 && !frets.includes(0))) && atLow.length > 1
      && frets.slice(from, to + 1).every((f) => f === null || f >= low);
    return covers
      ? { count: down.length - atLow.length + 1, barre: { fret: low, from, to } }
      : { count: down.length, barre: null };
  }

  function search(c, instrument, tuning) {
    const { minStrings, rootBass } = INSTRUMENTS[instrument];
    const tones = chord.TONES[c.quality].map((t) => (t + c.root) % 12);
    // Kuint boleh hilang kalau chordnya empat nada
    const needed = tones.filter((_, i) => !(tones.length === 4 && chord.TONES[c.quality][i] === 7));
    // Satu bentuk paling enak untuk tiap posisi tangan
    const found = [];
    let best = null;
    for (let pos = 1; pos <= 10; pos++) {
      best = null;
      const options = tuning.map((open) => {
        const list = [null];
        for (const f of [0, pos, pos + 1, pos + 2, pos + 3]) if (tones.includes((open + f) % 12)) list.push(f);
        return list;
      });
      const frets = [];
      const walk = (s) => {
        if (s === tuning.length) return consider(frets.slice(), pos);
        for (const f of options[s]) {
          // Senar mati hanya di sisi bas, supaya mudah digenjreng
          if (f === null && frets.some((x) => x !== null)) continue;
          frets.push(f);
          walk(s + 1);
          frets.pop();
        }
      };
      walk(0);
      if (best) found.push(best);
    }
    return found;

    function consider(frets, pos) {
      const played = frets.map((f, s) => (f === null ? null : tuning[s] + f)).filter((n) => n !== null);
      if (played.length < minStrings) return;
      const set = new Set(played.map((n) => n % 12));
      if (!needed.every((t) => set.has(t))) return;
      if (rootBass && played[0] % 12 !== c.root) return;
      const { count, barre } = fingersOf(frets);
      if (count > 4) return;
      const down = frets.filter((f) => f > 0);
      const span = down.length ? Math.max(...down) - Math.min(...down) : 0;
      const opens = frets.filter((f) => f === 0).length;
      const mixed = opens && down.length && Math.min(...down) > 4 ? 6 : 0;
      const cost = count * 1.2 + span * 1.1 + pos * 0.7 + (barre ? 0.8 : 0) + mixed
        + (tuning.length - played.length) * 1.1 + (tones.length - set.size) * 1.5;
      if (!best || cost < best.cost) best = { frets, cost };
    }
  }

  const view = { left: false };
  const memo = new Map();
  const low = (frets) => { const down = frets.filter((f) => f > 0); return down.length ? Math.min(...down) : 0; };

  /**
   * Semua posisi yang enak dimainkan. Yang pertama adalah yang paling umum.
   * @param {number[]} [tuning] nada senar kosong, kalau stemannya bukan yang standar
   */
  function shapes(name, instrument, tuning) {
    let c = chord.parse(name);
    if (!c) return [];
    let strings = instrument === "piano" ? null : INSTRUMENTS[instrument].tuning;
    let usual = true;
    if (tuning && strings) {
      const gap = tuning[0] - strings[0];
      // Semua senar turun sama jauh, jadi bentuk jarinya tetap bentuk yang biasa
      if (tuning.length === strings.length && tuning.every((n, i) => n - strings[i] === gap)) c = { root: chord.mod12(c.root - gap), quality: c.quality };
      else { strings = tuning; usual = false; }
    }
    const id = [instrument, c.root, c.quality, usual ? "" : tuning].join(":");
    if (memo.has(id)) return memo.get(id);
    let list;
    if (instrument === "piano") {
      const tones = chord.TONES[c.quality].map((t) => c.root + t);
      list = tones.map((_, k) => {
        const keys = tones.map((t, i) => (i < k ? t + 12 : t)).sort((a, b) => a - b);
        return keys[0] >= 12 ? keys.map((x) => x - 12) : keys;
      }).filter((keys) => keys[keys.length - 1] < 24);
    } else {
      const found = search(c, instrument, strings);
      const known = usual && COMMON[instrument][chord.SHARP[c.root] + c.quality];
      const barre = usual && instrument === "guitar" ? movable(c) : [];
      if (!known && !barre.length && !found.length) { memo.set(id, []); return []; }
      const first = known ? [...known].map((x) => (x === "x" ? null : +x)) : (barre[0] && low(barre[0]) <= 8 ? barre[0] : !found.length ? barre[0] : [...found].sort((a, b) => a.cost - b.cost)[0].frets);
      list = [first];
      // Senar kosong di tengah posisi tinggi sulit dimainkan, jadi dilewati
      const rest = found.map((x) => x.frets).filter((f) => low(f) < 4 || !f.includes(0));
      for (const frets of [...barre, ...rest]) {
        const same = list.some((x) => String(x) === String(frets) || Math.abs(low(x) - low(frets)) < 2);
        if (!same && list.length < 5) list.push(frets);
      }
      list = [first, ...list.slice(1).sort((a, b) => low(a) - low(b))];
    }
    memo.set(id, list);
    return list;
  }
  const pickShape = (name, instrument, k, tuning) => { const list = shapes(name, instrument, tuning); return list[k || 0] || list[0] || null; };
  const fretsFor = (name, instrument, k) => pickShape(name, instrument, k);

  /** Nomor MIDI dari bentuk yang digambar, jadi yang terdengar sama dengan yang dilihat. */
  function notes(name, instrument, k, strings) {
    const shape = pickShape(name, instrument, k, strings);
    if (!shape) return [];
    if (instrument === "piano") return [shape[0] + 36, ...shape.map((x) => x + 48)];
    const tuning = strings || INSTRUMENTS[instrument].tuning;
    return shape.map((f, s) => (f === null ? null : tuning[s] + f)).filter((x) => x !== null);
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

  /** Nomor jari, telunjuk 1 sampai kelingking 4. */
  function fingering(frets, barre) {
    const out = frets.map(() => 0);
    let next = barre ? 2 : 1;
    const order = frets.map((f, s) => [f, s]).filter(([f]) => f > 0 && !(barre && f === barre.fret)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, s] of order) out[s] = next++;
    return out;
  }

  function fretboard(name, instrument, k, tuning) {
    const frets = pickShape(name, instrument, k, tuning);
    if (!frets) return "";
    const n = frets.length;
    const down = frets.filter((f) => f > 0);
    const max = down.length ? Math.max(...down) : 0;
    const base = max <= 4 ? 1 : Math.min(...down);
    const rows = Math.max(4, max - base + 1);
    const gap = 15;
    const row = 17;
    const x0 = 20;
    const y0 = 20;
    // Kidal: senarnya dibalik, seperti melihat gitarnya sendiri
    const x = (s) => x0 + (view.left ? n - 1 - s : s) * gap;
    const y = (f) => y0 + (f - base + 0.5) * row;
    const w = x0 + (n - 1) * gap + 14;
    const h = y0 + rows * row + 6;
    let g = "";
    for (let r = 0; r <= rows; r++) g += `<path d="M${x0} ${y0 + r * row}H${x0 + (n - 1) * gap}" ${r === 0 && base === 1 ? 'stroke-width="3.5"' : ""}/>`;
    for (let s = 0; s < n; s++) g += `<path d="M${x(s)} ${y0}V${y0 + rows * row}"/>`;
    let marks = "";
    const { barre } = fingersOf(frets);
    const finger = fingering(frets, barre);
    const digit = (cx, cy, v) => `<text class="dg-finger" x="${cx}" y="${cy + 3}">${v}</text>`;
    if (barre) marks += `<rect class="dg-dot" x="${Math.min(x(barre.from), x(barre.to)) - 5.5}" y="${y(barre.fret) - 5.5}" width="${(barre.to - barre.from) * gap + 11}" height="11" rx="5.5"/>` + digit((x(barre.from) + x(barre.to)) / 2, y(barre.fret), 1);
    frets.forEach((f, s) => {
      if (f === null) marks += `<text x="${x(s)}" y="12" class="dg-top">×</text>`;
      else if (f === 0) marks += `<circle class="dg-open" cx="${x(s)}" cy="9" r="3.6"/>`;
      else if (!barre || f !== barre.fret) marks += `<circle class="dg-dot" cx="${x(s)}" cy="${y(f)}" r="5.5"/>` + digit(x(s), y(f), finger[s]);
    });
    if (base > 1) marks += `<text x="7" y="${y(base) + 4}" class="dg-fret">${base}</text>`;
    const spoken = frets.map((f) => (f === null ? "mati" : f)).join(" ");
    return `<svg class="diagram" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(name)}, fret ${spoken}"><g class="dg-grid">${g}</g>${marks}</svg>`;
  }

  function keyboard(name, k) {
    const shape = pickShape(name, "piano", k);
    if (!shape) return "";
    const c = chord.parse(name);
    const flats = name[1] === "b";
    const on = new Set(shape);
    const white = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
    const kw = 11;
    let w = "";
    let b = "";
    white.forEach((n, i) => {
      w += `<rect x="${1 + i * kw}" y="1" width="${kw}" height="56" class="pk-white${on.has(n) ? " on" : ""}"/>`;
      if (![4, 11].includes(n % 12)) b += `<rect x="${1 + (i + 1) * kw - 3.5}" y="1" width="7" height="34" class="pk-black${on.has(n + 1) ? " on" : ""}"/>`;
    });
    // Nama nada ditulis di tuts yang ditekan
    const label = shape.map((n) => {
      const i = white.indexOf(n);
      const root = n % 12 === c.root ? " root" : "";
      const text = (flats ? chord.FLAT : chord.SHARP)[n % 12].replace("#", "♯").replace("b", "♭");
      return i >= 0 ? `<text class="pk-name${root}" x="${1 + (i + 0.5) * kw}" y="52">${text}</text>` : `<text class="pk-name${root}" x="${1 + (white.indexOf(n - 1) + 1) * kw}" y="30">${text}</text>`;
    }).join("");
    return `<svg class="diagram piano" viewBox="0 0 156 58" width="156" height="58" role="img" aria-label="${esc(name)} di piano, ${shape.map((n) => chord.SHARP[n % 12]).join(" ")}">${w}${b}${label}</svg>`;
  }

  const render = (name, instrument, k, tuning) => (instrument === "piano" ? keyboard(name, k) : fretboard(name, instrument, k, tuning));

  /* ---------- Dari nada ke nama chord ---------- */
  const NATURAL = [["C", 0], ["D", 2], ["E", 4], ["F", 5], ["G", 7], ["A", 9], ["B", 11]];
  const ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  // Nada ke-n semitone itu huruf ke berapa dari nada dasarnya
  const LETTER = [0, 1, 1, 2, 2, 3, 4, 4, 4, 5, 6, 6];

  /** Tulis nada sesuai chordnya, jadi E berisi G# dan Cm berisi Eb. */
  function spell(rootName, semitones) {
    const step = LETTER[chord.mod12(semitones)];
    const pc = chord.mod12(chord.noteToIdx(rootName) + semitones);
    const [letter, base] = NATURAL[(NATURAL.findIndex(([l]) => l === rootName[0]) + step) % 7];
    const off = chord.mod12(pc - base + 6) - 6;
    return off === 0 ? letter : off === 1 ? letter + "#" : off === -1 ? letter + "b" : ROOTS[pc];
  }
  const rootName = (pc, quality) => (pc === 8 && /^(m(?!aj)|dim)/.test(quality) ? "G#" : ROOTS[pc]);

  // Yang lebih umum disebut lebih dulu kalau nadanya persis sama
  const RANK = ["", "m", "7", "m7", "maj7", "sus4", "sus2", "6", "m6", "dim", "aug", "m7b5", "dim7", "mM7"];

  /**
   * Nama chord dari nada yang berbunyi, yang paling cocok dulu.
   * Nada terendah yang bukan nada dasar ditulis setelah garis miring.
   * @param {number[]} midis nomor MIDI, urutan bebas
   * @returns {Array<{ name, root, quality, bass }>} name memakai # dan b
   */
  function identify(midis) {
    if (!midis.length) return [];
    const bass = Math.min(...midis) % 12;
    const set = new Set(midis.map((n) => n % 12));
    const same = (tones, have) => tones.length === have.size && tones.every((t) => have.has(t));
    const out = [];
    const add = (root, quality, score) => {
      const r = rootName(root, quality);
      out.push({ name: r + quality + (root === bass ? "" : "/" + spell(r, bass - root)), root, quality, bass, score: score + RANK.indexOf(quality) / 100 });
    };
    const rest = new Set([...set].filter((x) => x !== bass));
    for (let root = 0; root < 12; root++) {
      const away = root === bass ? 0 : 2;
      if (same([root, (root + 7) % 12], set)) add(root, "5", away);
      for (const quality of RANK) {
        const tones = chord.TONES[quality].map((t) => (t + root) % 12);
        if (same(tones, set)) add(root, quality, away);
        // Kuint boleh tidak dibunyikan. C6 tanpa kuint juga Am/C, jadi yang 6 di belakang
        else if (tones.length === 4 && chord.TONES[quality].includes(7) && same(tones.filter((t) => t !== (root + 7) % 12), set)) add(root, quality, away + (quality.endsWith("6") ? 2.4 : 1));
        // Triad biasa dengan bas dari luar chordnya, misalnya C/D
        else if (tones.length === 3 && root !== bass && !tones.includes(bass) && same(tones, rest)) add(root, quality, 2.5);
      }
    }
    // C/A itu Am7. Nama bas luar cuma perlu kalau tidak ada nama utuhnya
    const whole = out.some((x) => x.score < 2.5);
    return out.filter((x) => !whole || x.score < 2.5 || x.score >= 3).sort((a, b) => a.score - b.score).map(({ score, ...x }) => x);
  }

  return { INSTRUMENTS, ROOTS, view, shapes, notes, fretsFor, render, spell, identify };
});
