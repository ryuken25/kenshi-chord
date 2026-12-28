/* =================================================================
   KENSHICHORD — PRACTICE
   Latihan bawaan dan buatan sendiri, tanpa file dan tanpa server.
   Satu chord per bar. Latihan buatan sendiri isinya ada di ID-nya.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory(require("./brief.js"), require("./chord-utils.js"));
  else { root.KC = root.KC || {}; root.KC.practice = factory(root.KC.brief, root.KC.chord); }
})(typeof self !== "undefined" ? self : this, function (brief, chord) {
  "use strict";

  const LIST = [
    { id: "latihan-last-train-home", title: "Last Train Home", style: "City pop", bpm: 96, key: "C major", bars: "C G Am F Dm Em F G" },
    { id: "latihan-blue-hour", title: "Blue Hour", style: "Indie pop", bpm: 80, key: "A minor", bars: "Am F C G Am F Dm Em" },
    { id: "latihan-hanabi", title: "Hanabi", style: "J-rock", bpm: 120, key: "G major", bars: "G D Em C G D C D" }
  ];
  // [ketukan mulai, panjang, nada ke berapa dari chordnya], bergantian tiap bar
  const TUNE = [
    [[0, 1.5, 1], [1.5, 0.5, 2], [2, 1, 2], [3, 1, 1]],
    [[0, 2, 0], [2, 1, 1], [3, 1, 2]],
    [[0, 1, 2], [1, 1, 1], [2, 1.5, 0], [3.5, 0.5, 1]],
    [[0, 3, 1]]
  ];
  const TUNE3 = [
    [[0, 1, 1], [1, 1, 2], [2, 1, 1]],
    [[0, 2, 0], [2, 1, 2]],
    [[0, 1.5, 2], [1.5, 0.5, 1], [2, 1, 0]],
    [[0, 2.5, 1]]
  ];

  /* ---------- Latihan buatan sendiri: latihan-x-<tempo>-<ketukan>-<chord> ----------
     Tiap chord dua huruf, nada dasar a sampai l lalu jenisnya. Urutan KINDS
     tidak boleh diubah, karena tautan yang sudah dibagikan bergantung padanya. */
  const KINDS = ["", "m", "7", "m7", "maj7", "sus2", "sus4", "6", "m6", "dim", "dim7", "m7b5", "aug", "mM7"];
  const LIMIT = { chords: 16, slow: 40, fast: 220 };
  const code = (n) => String.fromCharCode(97 + n);
  const REAL = /^latihan-x-([1-9]\d{1,2})-([34])-((?:[a-l][a-n]){1,16})$/;

  /** @param {{ chords: string[], bpm: number, beats: 3|4 }} p @returns {string|null} */
  function encode({ chords, bpm, beats }) {
    const list = chords.map(chord.parse);
    if (!list.length || list.length > LIMIT.chords || list.includes(null)) return null;
    if (!Number.isInteger(bpm) || bpm < LIMIT.slow || bpm > LIMIT.fast || (beats !== 3 && beats !== 4)) return null;
    return `latihan-x-${bpm}-${beats}-` + list.map((c) => code(c.root) + code(KINDS.indexOf(c.quality))).join("");
  }

  function decode(id) {
    const m = REAL.exec(String(id));
    if (!m || +m[1] < LIMIT.slow || +m[1] > LIMIT.fast) return null;
    const chords = m[3].match(/../g).map((x) => chord.SHARP[x.charCodeAt(0) - 97] + KINDS[x.charCodeAt(1) - 97]);
    return { chords, bpm: +m[1], beats: +m[2] };
  }

  const MINOR = new Set(["m", "m6", "m7", "mM7", "dim", "dim7", "m7b5"]);
  // Triad tiap langkah tangga nada mayor, dalam semitone dari nada dasarnya
  const SCALE = [[0, ""], [2, "m"], [4, "m"], [5, ""], [7, ""], [9, "m"], [11, "dim"]];

  /** Tangga nada yang paling banyak memuat chordnya. Chord pertama dan terakhir ikut menentukan. */
  function guess(chords) {
    const list = chords.map(chord.parse).filter(Boolean);
    if (!list.length) return "C major";
    let best = null;
    for (let tonic = 0; tonic < 12; tonic++) {
      for (const minor of [false, true]) {
        const major = minor ? (tonic + 3) % 12 : tonic;
        let score = 0;
        for (const c of list) {
          const far = chord.mod12(c.root - major);
          const step = SCALE.find(([x]) => x === far);
          const tones = chord.TONES[c.quality].filter((t) => SCALE.some(([x]) => x === (far + t) % 12)).length / chord.TONES[c.quality].length;
          score += step ? tones : tones * 0.4;
          // Dominan di nada minor memang keluar dari tangga nadanya
          if (minor && chord.mod12(c.root - tonic) === 7 && /^7?$/.test(c.quality)) score += 0.45;
        }
        const home = (c) => c.root === tonic && MINOR.has(c.quality) === minor;
        if (home(list[0])) score += 0.6;
        if (home(list[list.length - 1])) score += 0.4;
        if (list.some(home)) score += 0.2;
        if (!best || score > best.score + 1e-9) best = { score, key: chord.SHARP[tonic] + (minor ? " minor" : " major") };
      }
    }
    return best.key;
  }

  /** Tujuh chord dari satu nada dasar, untuk pilihan cepat. */
  function family(key) {
    const [tonic, mode] = key.split(" ");
    const root = chord.noteToIdx(tonic);
    const major = mode === "minor" ? root + 3 : root;
    const flats = chord.usesFlats(key);
    const list = SCALE.map(([x, q]) => ({ far: chord.mod12(major + x - root), name: chord.noteName(major + x, flats) + q }));
    return list.sort((a, b) => a.far - b.far).map((x) => x.name);
  }

  const ALIAS = { min: "m", "-": "m", mi: "m", maj: "", major: "", minor: "m", M7: "maj7", Maj7: "maj7", ma7: "maj7", min7: "m7", "-7": "m7", "+": "aug", o: "dim", "°": "dim", o7: "dim7", "°7": "dim7", "ø": "m7b5", "ø7": "m7b5", "m7-5": "m7b5", min7b5: "m7b5", sus: "sus4", min6: "m6", mmaj7: "mM7", mMaj7: "mM7", minmaj7: "mM7" };

  /** Baca chord yang diketik orang. @returns {{ chords: string[], unknown: string[] }} */
  function read(text) {
    const chords = [];
    const unknown = [];
    for (const word of String(text).split(/[\s,|]+/).filter(Boolean)) {
      const w = word.replace(/♯/g, "#").replace(/♭/g, "b");
      const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(w);
      const kind = m && (KINDS.includes(m[3]) ? m[3] : Object.hasOwn(ALIAS, m[3]) ? ALIAS[m[3]] : null);
      if (kind === null || kind === undefined) unknown.push(word.slice(0, 12));
      else chords.push(m[1].toUpperCase() + m[2] + kind);
    }
    return { chords, unknown };
  }

  function build(p) {
    const gap = 60 / p.bpm;
    const own = p.bars.split(" ");
    const names = Array.from({ length: p.times || 2 }, () => own).flat();
    const size = p.beats || 4;
    const beats = Array.from({ length: names.length * size }, (_, i) => +(i * gap).toFixed(4));
    const melody = names.flatMap((name, b) => {
      const c = chord.parse(name);
      const kind = chord.TONES[c.quality];
      // Chord empat nada memakai nada terakhirnya, karena di situ bedanya terdengar
      const tones = [kind[0], kind[1], kind[kind.length - 1]].map((x) => { const n = 60 + c.root + x; return n > 71 ? n - 12 : n; }).sort((a, z) => a - z);
      return (size === 3 ? TUNE3 : TUNE)[b % 4].map(([at, d, k]) => [+((b * size + at) * gap).toFixed(3), +(d * gap * 0.95).toFixed(3), tones[k] + 12]);
    });
    return {
      id: p.id, title: p.title, artist: p.style, practice: true, youtube_id: null, melody,
      analysis: { v: 1, duration: +(names.length * size * gap).toFixed(3), bpm: p.bpm, key: p.key, time_sig: size + "/4", beats, downbeats: names.map((_, i) => i * size), chords: names.map((n, i) => [i * size, n]) }
    };
  }

  /** Dari ID saja, jadi tautannya bisa dibuka siapa pun. */
  function mine(id) {
    const p = decode(id);
    if (!p) return null;
    const key = guess(p.chords);
    const flats = chord.usesFlats(key);
    const title = p.chords.slice(0, 6).map((n) => chord.pretty(chord.display(n, { flats }))).join(" ") + (p.chords.length > 6 ? " ..." : "");
    return build({ id, title, style: "Latihan buatan sendiri", bpm: p.bpm, beats: p.beats, key, bars: p.chords.join(" "), times: Math.max(2, Math.ceil(16 / p.chords.length)) });
  }

  const get = (id) => { const p = LIST.find((x) => x.id === id); return p ? build(p) : mine(id); };
  /** Bentuk ringkas untuk daftar lagu. */
  const short = (p) => ({ id: p.id, title: p.title, artist: p.style, key: p.key, bpm: p.bpm, duration: (64 * 60) / p.bpm, preview: p.bars.split(" "), ...brief.make({ key: p.key, beats: 64, chords: [...p.bars.split(" "), ...p.bars.split(" ")].map((n, i) => [i * 4, n]) }) });
  const list = LIST.map(short);
  return { get, list, encode, decode, guess, family, read, LIMIT, KINDS };
});
