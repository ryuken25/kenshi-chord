/* =================================================================
   KENSHICHORD — API
   Panggilan ke server sendiri, LRCLIB untuk lirik, dan penyimpanan di
   perangkat (kunci edit dan pilihan tampilan).
   ================================================================= */

(function () {
  "use strict";

  async function call(path, options = {}) {
    let res;
    try {
      res = await fetch(path, {
        ...options,
        headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
      });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      throw new Error(window.KC.say("Tidak bisa menghubungi server. Cek koneksi internetmu."));
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error(window.KC.say((data && data.error) || "Server sedang bermasalah."));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  /* ---------- localStorage yang tidak pernah melempar error ---------- */
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem("kc." + k); return v === null ? fallback : JSON.parse(v); } catch (_) { return fallback; } },
    set(k, v) { try { localStorage.setItem("kc." + k, JSON.stringify(v)); } catch (_) { /* mode privat */ } }
  };

  const token = (id) => store.get("edit", {})[id] || "";

  /* ---------- LRCLIB, langsung dari browser. Lirik tidak disimpan di server kami. ---------- */
  const LRC = "https://lrclib.net/api";
  async function lrc(path) {
    const res = await fetch(LRC + path, { headers: { "Lrclib-Client": "KenshiChord (web)" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(window.KC.say("Pencarian lirik sedang tidak bisa dipakai."));
    return res.json();
  }
  const slim = (r) => ({ id: r.id, title: r.trackName, artist: r.artistName, album: r.albumName, duration: r.duration, synced: r.syncedLyrics || "", plain: r.plainLyrics || "" });

  /** `made` = panjang versi yang sebenarnya dipakai saat liriknya diberi waktu. */
  const rank = (found, duration) => {
    const list = found.map(slim).filter((r) => r.synced || r.plain);
    for (const r of list) r.made = r.synced ? window.KC.align.origin(list, r) : r.duration;
    const off = (r) => Math.abs(r.made - duration);
    // Satu lirik sering diunggah berkali-kali, cukup yang paling dekat panjangnya
    const seen = new Set();
    const once = (r) => { const k = r.synced ? window.KC.align.stamps(r) : "teks " + r.id; return !seen.has(k) && !!seen.add(k); };
    return list.sort((a, b) => !a.synced - !b.synced || off(a) - off(b) || Math.abs(a.duration - duration) - Math.abs(b.duration - duration)).filter(once);
  };

  const api = {
    /** Waktunya dibuat untuk versi yang sama panjangnya dengan lagu ini. */
    fits: (r, duration) => !!r.synced && Math.abs((r.made || r.duration) - duration) <= 4,
    listSongs: ({ q = "", sort = "", offset = 0, artist = "", easy = false } = {}, signal) => call("/api/songs?" + new URLSearchParams({ q, sort, offset, ...(artist ? { artist } : {}), ...(easy ? { easy: 1 } : {}) }), { signal }),
    artists: () => call("/api/artists").then((r) => r.items),
    getSong: (id) => call("/api/songs/" + encodeURIComponent(id), token(id) ? { headers: { "X-Edit-Token": token(id) } } : {}),
    findByHash: (hash) => call("/api/songs?hash=" + hash),
    findByYoutube: (id) => call("/api/songs?youtube=" + encodeURIComponent(id)).then((r) => r.id),
    youtube: (id) => call("/api/youtube?id=" + encodeURIComponent(id)),
    romaji: (lines) => call("/api/romaji", { method: "POST", body: JSON.stringify({ lines }) }).then((r) => r.lines),

    async saveSong(song) {
      const r = await call("/api/songs", { method: "POST", body: JSON.stringify(song) });
      if (r.edit_token) store.set("edit", { ...store.get("edit", {}), [r.id]: r.edit_token });
      return r;
    },
    canEdit: (id) => !!token(id),
    updateSong: (id, patch) => call("/api/songs/" + id, { method: "PATCH", body: JSON.stringify(patch), headers: { "X-Edit-Token": token(id) } }),
    deleteSong: (id) => call("/api/songs/" + id, { method: "DELETE", headers: { "X-Edit-Token": token(id) } }),

    /** Yang panjangnya paling dekat dulu. Yang tanpa tanda waktu ikut di belakang. */
    async searchLyrics({ title, artist, duration }) {
      const list = (await lrc("/search?" + new URLSearchParams({ track_name: title, ...(artist ? { artist_name: artist } : {}) }))) || [];
      return rank(list, duration);
    },
    /**
     * Coba beberapa tebakan judul dan penyanyi sampai ada lirik bertanda waktu yang panjangnya pas.
     * @param {Array<{title, artist}>} tries
     */
    async huntLyrics(tries, duration) {
      let best = [];
      for (const { title, artist } of tries) {
        const list = await api.searchLyrics({ title, artist, duration });
        if (list.some((r) => r.synced && api.fits(r, duration))) return list;
        if (list.length && (!best.length || (!best[0].synced && list[0].synced))) best = list;
      }
      if (best.length || !tries.length) return best;
      // Ejaan penyanyinya sering beda, jadi dicari bebas lalu disaring dari judulnya
      const { title, artist } = tries[0];
      const free = (await lrc("/search?" + new URLSearchParams({ q: title + " " + artist }))) || [];
      return rank(free.filter((r) => window.KC.titles.alike(r.trackName, title)), duration);
    },
    getLyrics: (id) => lrc("/get/" + id).then((r) => (r ? slim(r) : null)),

    store
  };

  /** Ambil ID dari segala bentuk link YouTube. */
  api.youtubeId = (text) => {
    const s = String(text || "").trim();
    const m = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(s);
    return m ? m[1] : null;
  };

  window.KC = window.KC || {};
  window.KC.api = api;
})();
