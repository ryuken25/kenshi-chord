/* =================================================================
   KENSHICHORD — SHELF
   Punya pengunjung: favorit, daftar main, riwayat, dan lama latihan.
   Semuanya di perangkat ini saja, tidak pernah dikirim ke server.
   Penyimpanannya diberikan dari luar, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory;
  else { root.KC = root.KC || {}; root.KC.shelf = factory(root.KC.api.store); }
})(typeof self !== "undefined" ? self : this, function (store) {
  "use strict";

  const RECENT = 30;
  const DAYS = 92;         // riwayat latihan cukup tiga bulan
  const MAX = { fav: 500, lists: 50, inList: 200, strip: 2000 };

  /* ---------- Bersihkan ----------
     Isi penyimpanan dan file cadangan bisa rusak atau sengaja diubah, jadi
     disusun ulang satu per satu. Yang tidak dikenal dibuang. */
  const ID = /^[A-Za-z0-9-]{1,120}$/;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
  const arr = (x) => (Array.isArray(x) ? x : []);
  const obj = (x) => (isObj(x) ? x : {});
  const text = (x, n) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "");
  const num = (x, lo, hi, or = null) => (typeof x === "number" && x >= lo && x <= hi ? x : or);
  const isId = (x) => typeof x === "string" && ID.test(x) && !(x in {});
  const ids = (x, n) => [...new Set(arr(x).filter(isId))].slice(0, n);

  /** @returns ringkasan lagu yang aman digambar, atau null */
  function cleanSong(x) {
    if (!isObj(x) || !isId(x.id)) return null;
    const strip = arr(x.strip).slice(0, MAX.strip);
    const fine = strip.every((r) => Array.isArray(r) && num(r[0], 0, 1000) !== null && num(r[1], -1, 6) !== null);
    return {
      id: x.id, title: text(x.title, 200) || x.id, artist: text(x.artist, 200),
      key: /^[A-G][#b]? (major|minor)$/.test(x.key) ? x.key : "C major",
      bpm: num(x.bpm, 1, 400), duration: num(x.duration, 0, 86400, 0),
      strip: fine && strip.length ? strip.map((r) => [r[0], r[1], r[2] ? 1 : 0]) : null,
      preview: arr(x.preview).filter((c) => typeof c === "string" && /^[A-G][#b]?[a-zA-Z0-9]{0,8}$/.test(c)).slice(0, 6),
      kinds: num(x.kinds, 0, 200, 0)
    };
  }

  /** @returns {{ songs, fav, recent, lists, log }} selalu lengkap, apa pun isinya */
  function clean(x) {
    const raw = obj(x);
    const songs = {};
    for (const v of Object.values(obj(raw.songs))) { const c = cleanSong(v); if (c) songs[c.id] = c; }
    const seen = new Set();
    const recent = [];
    for (const r of arr(raw.recent)) {
      if (!isObj(r) || !isId(r.id) || seen.has(r.id)) continue;
      seen.add(r.id);
      recent.push({ id: r.id, at: Math.round(num(r.at, 0, 86400, 0)), when: num(r.when, 0, 8.64e15, 0) });
    }
    const names = new Set();
    const lists = [];
    for (const l of arr(raw.lists)) {
      if (!isObj(l) || !isId(l.id) || names.has(l.id) || !text(l.name, 60)) continue;
      names.add(l.id);
      lists.push({ id: l.id, name: text(l.name, 60), songs: ids(l.songs, MAX.inList) });
    }
    const log = {};
    for (const d of Object.keys(obj(raw.log)).filter((k) => DAY.test(k)).sort().slice(-DAYS)) {
      const rows = Object.entries(obj(raw.log[d])).filter(([id, s]) => isId(id) && num(s, 1, 86400) !== null).slice(0, 200);
      if (rows.length) log[d] = Object.fromEntries(rows.map(([id, s]) => [id, Math.round(s)]));
    }
    return { songs, fav: ids(raw.fav, MAX.fav), recent: recent.slice(0, RECENT), lists: lists.slice(0, MAX.lists), log };
  }

  // Yang diizinkan di kc.prefs, sama dengan yang dipakai js/song.js
  const YES = ["simple", "scroll", "chords", "click", "count", "left"];
  const ONE = {
    instrument: ["guitar", "ukulele", "piano"], romaji: ["off", "both", "only"], follow: ["line", "page", "off"],
    mode: ["band", "melody", "chords", "click", "silent"], lead: ["flute", "same"]
  };
  function cleanPrefs(x) {
    const raw = obj(x);
    const out = {};
    for (const k of YES) if (typeof raw[k] === "boolean") out[k] = raw[k];
    for (const [k, list] of Object.entries(ONE)) if (list.includes(raw[k])) out[k] = raw[k];
    if (num(raw.size, 0.8, 1.8) !== null) out.size = Math.round(raw.size * 10) / 10;
    return out;
  }
  /** Izin mengubah lagu sendiri: { id: token } */
  const cleanEdit = (x) => Object.fromEntries(Object.entries(obj(x)).filter(([id, t]) => isId(id) && typeof t === "string" && /^[A-Za-z0-9_-]{16,100}$/.test(t)).slice(0, 2000));

  const get = () => clean(store.get("shelf", {}));
  /** Ringkasan lagu yang sudah tidak dipakai di mana pun ikut dibuang. */
  function put(s) {
    const used = new Set([...s.fav, ...s.recent.map((r) => r.id), ...s.lists.flatMap((l) => l.songs), ...Object.values(s.log).flatMap((d) => Object.keys(d))]);
    for (const id of Object.keys(s.songs)) if (!used.has(id)) delete s.songs[id];
    store.set("shelf", s);
  }
  const change = (fn) => { const s = get(); const out = fn(s); put(s); return out; };
  const day = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const keep = (s, song) => { const c = cleanSong(song); if (c) s.songs[c.id] = c; };
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const pick = (s, list) => list.map((id) => s.songs[id]).filter(Boolean);

  return {
    day, clean, cleanPrefs, cleanEdit,
    song: (id) => get().songs[id] || null,
    /** Perbarui ringkasan, misalnya setelah judulnya diganti. */
    refresh: (song) => change((s) => { if (s.songs[song.id]) keep(s, song); }),
    /** Lagunya sudah dihapus dari server. */
    forget: (id) => change((s) => {
      s.fav = s.fav.filter((x) => x !== id);
      s.recent = s.recent.filter((x) => x.id !== id);
      for (const l of s.lists) l.songs = l.songs.filter((x) => x !== id);
    }),

    favorites: () => { const s = get(); return pick(s, s.fav); },
    isFavorite: (id) => get().fav.includes(id),
    toggleFavorite: (song) => change((s) => {
      const on = !s.fav.includes(song.id);
      s.fav = on ? [song.id, ...s.fav] : s.fav.filter((x) => x !== song.id);
      keep(s, song);
      return on;
    }),

    /** Catat lagu yang dibuka. `at` = detik terakhir, untuk dilanjutkan nanti. */
    visit: (song, at = 0) => change((s) => {
      s.recent = [{ id: song.id, at: Math.round(at), when: Date.now() }, ...s.recent.filter((r) => r.id !== song.id)].slice(0, RECENT);
      keep(s, song);
    }),
    recent: () => { const s = get(); return s.recent.filter((r) => s.songs[r.id]).map((r) => ({ ...s.songs[r.id], at: r.at, when: r.when })); },

    lists: () => { const s = get(); return s.lists.map((l) => ({ ...l, songs: pick(s, l.songs) })); },
    /** @returns id daftar baru, atau null kalau namanya kosong atau sudah kebanyakan */
    addList: (name) => change((s) => {
      const n = text(String(name), 60);
      if (!n || s.lists.length >= MAX.lists) return null;
      const id = newId();
      s.lists.push({ id, name: n, songs: [] });
      return id;
    }),
    renameList: (id, name) => change((s) => { const l = s.lists.find((x) => x.id === id); const n = text(String(name), 60); if (l && n) l.name = n; }),
    removeList: (id) => change((s) => { s.lists = s.lists.filter((l) => l.id !== id); }),
    /** Batal menghapus. `l` = satu isi lists(), `at` = tempat asalnya. */
    restoreList: (l, at) => change((s) => {
      if (s.lists.some((x) => x.id === l.id)) return;
      l.songs.forEach((x) => keep(s, x));
      s.lists.splice(at, 0, { id: l.id, name: l.name, songs: l.songs.map((x) => x.id) });
    }),
    toggleInList: (id, song) => change((s) => {
      const l = s.lists.find((x) => x.id === id);
      if (!l) return false;
      const on = !l.songs.includes(song.id);
      l.songs = on ? [...l.songs, song.id] : l.songs.filter((x) => x !== song.id);
      keep(s, song);
      return on;
    }),
    moveInList: (id, from, to) => change((s) => {
      const l = s.lists.find((x) => x.id === id);
      if (!l || from < 0 || from >= l.songs.length || to < 0 || to >= l.songs.length) return;
      l.songs.splice(to, 0, ...l.songs.splice(from, 1));
    }),

    /** Tambah detik latihan hari ini. */
    log: (song, seconds) => change((s) => {
      if (!(seconds > 0)) return;
      const d = day();
      s.log[d] = s.log[d] || {};
      s.log[d][song.id] = Math.round((s.log[d][song.id] || 0) + seconds);
      keep(s, song);
    }),
    /** @returns {Array<{ day: string, seconds: number }>} dari yang paling lama */
    week: (now = new Date()) => {
      const { log } = get();
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
        return { day: day(d), date: d, seconds: Object.values(log[day(d)] || {}).reduce((a, b) => a + b, 0) };
      });
    },

    dump: get,
    /**
     * Gabungkan isi file cadangan. Yang sudah ada di perangkat ini tidak hilang.
     * @returns {{ fav: number, lists: number, recent: number }} isi file yang terbaca
     */
    absorb: (raw) => {
      const add = clean(raw);
      change((s) => {
        s.songs = { ...add.songs, ...s.songs };
        const has = (id) => !!s.songs[id];
        s.fav = [...new Set([...s.fav, ...add.fav.filter(has)])].slice(0, MAX.fav);
        const last = new Map();
        for (const r of [...s.recent, ...add.recent.filter((x) => has(x.id))]) if (!last.has(r.id) || last.get(r.id).when < r.when) last.set(r.id, r);
        s.recent = [...last.values()].sort((a, b) => b.when - a.when).slice(0, RECENT);
        for (const l of add.lists) {
          const mine = s.lists.find((x) => x.id === l.id);
          const songs = l.songs.filter(has);
          if (mine) mine.songs = [...new Set([...mine.songs, ...songs])].slice(0, MAX.inList);
          else if (s.lists.length < MAX.lists) s.lists.push({ ...l, songs });
        }
        for (const [d, rows] of Object.entries(add.log)) {
          const mine = (s.log[d] = s.log[d] || {});
          for (const [id, sec] of Object.entries(rows)) mine[id] = Math.max(mine[id] || 0, sec);
        }
      });
      return { fav: add.fav.length, lists: add.lists.length, recent: add.recent.length };
    }
  };
});
