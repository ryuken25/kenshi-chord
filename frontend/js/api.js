/* =================================================================
   KENSHICHORD — API
   Panggilan ke server sendiri, LRCLIB untuk lirik, dan penyimpanan di
   perangkat (file audio, kunci edit, pilihan tampilan).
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
    } catch (_) {
      throw new Error("Tidak bisa menghubungi server. Cek koneksi internetmu.");
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.error) || "Server sedang bermasalah.");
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

  /* ---------- File audio di IndexedDB ---------- */
  function db() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open("kenshichord", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("audio");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  async function tx(mode, fn) {
    const d = await db();
    try {
      return await new Promise((resolve, reject) => {
        const t = d.transaction("audio", mode);
        const req = fn(t.objectStore("audio"));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      });
    } finally { d.close(); }
  }
  const audio = {
    put: (id, file) => tx("readwrite", (s) => s.put(file, id)).catch(() => null),
    get: (id) => tx("readonly", (s) => s.get(id)).catch(() => null),
    remove: (id) => tx("readwrite", (s) => s.delete(id)).catch(() => null)
  };

  const token = (id) => store.get("edit", {})[id] || "";

  /* ---------- LRCLIB, langsung dari browser. Lirik tidak disimpan di server kami. ---------- */
  const LRC = "https://lrclib.net/api";
  async function lrc(path) {
    const res = await fetch(LRC + path, { headers: { "Lrclib-Client": "KenshiChord (web)" } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("Pencarian lirik sedang tidak bisa dipakai.");
    return res.json();
  }
  const slim = (r) => ({ id: r.id, title: r.trackName, artist: r.artistName, album: r.albumName, duration: r.duration, synced: r.syncedLyrics || "" });

  const api = {
    listSongs: ({ q = "", sort = "", offset = 0 } = {}) => call("/api/songs?" + new URLSearchParams({ q, sort, offset })),
    getSong: (id) => call("/api/songs/" + encodeURIComponent(id)),
    findByHash: (hash) => call("/api/songs?hash=" + hash).then((r) => r.id),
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

    async searchLyrics({ title, artist, duration }) {
      const list = (await lrc("/search?" + new URLSearchParams({ track_name: title, ...(artist ? { artist_name: artist } : {}) }))) || [];
      return list.filter((r) => r.syncedLyrics).map(slim)
        .sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration));
    },
    getLyrics: (id) => lrc("/get/" + id).then((r) => (r ? slim(r) : null)),

    audio, store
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
