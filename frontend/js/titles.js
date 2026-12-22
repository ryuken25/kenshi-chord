/* =================================================================
   KENSHICHORD — TITLES
   Nama file atau judul video → judul lagu dan penyanyi.
   Tidak menyentuh DOM, jadi bisa dites di Node.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.KC = root.KC || {}; root.KC.titles = api; }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Tempelan yang bukan bagian dari judul
  const JUNK = "official|resmi|lyrics?|lirik|audio|video|clip|klip|mv|m\\/v|pv|hd|hq|4k|1080p|visuali[sz]er|remaster(?:ed)?|karaoke|teaser|full version|short ver|color coded|sub indo|terjemahan|ost|original soundtrack|the first take";
  const BRACKET = new RegExp(`[([{【［（][^)\\]}】］）]*(?:^|[^a-z])?(?:${JUNK})(?![a-z])[^)\\]}】］）]*[)\\]}】］）]`, "gi");
  const TAIL = new RegExp(`\\s*[|｜•-]?\\s*(?:(?:the|music|with|new)\\s+)*(?:${JUNK})(?:\\s+(?:${JUNK}|music|version|ver\\.?))*\\s*$`, "i");
  const FEAT = /\s*[([（]?\s*(?:feat|ft)\.?\s+[^)\]）]*[)\]）]?/gi;

  const trim = (s) => s.replace(/\s+/g, " ").replace(/^[\s\-–—|｜/,.:]+|[\s\-–—|｜/,:]+$/g, "").trim();

  function clean(name) {
    let s = name.replace(/_/g, " ").replace(BRACKET, " ").replace(/#[^\s#]+/g, " ");
    // "Judul | Official Video | Album" → bagian yang isinya tempelan dibuang
    const junk = new RegExp(`(?:^|[^a-z])(?:${JUNK})(?![a-z])`, "i");
    const parts = s.split(/\s*[|｜]\s*/).filter((x) => x.trim());
    s = parts.filter((x, i) => !i || !junk.test(x)).join(" | ");
    for (let i = 0; i < 3 && TAIL.test(s) && trim(s.replace(TAIL, "")); i++) s = s.replace(TAIL, "");
    return trim(s);
  }

  /** "米津玄師 (Kenshi Yonezu)" → "米津玄師" */
  const single = (s) => trim(s.replace(/[([（【][^)\]）】]*[)\]）】]/g, " ")) || trim(s);

  function channelName(channel) {
    return trim(String(channel || "").replace(/ - Topic$/i, "").replace(/VEVO$/, "").replace(/([a-z])([A-Z])/g, /VEVO$/.test(channel) ? "$1 $2" : "$1$2")
      .replace(/\b(official|channel|music|tv|youtube)\b/gi, " ").replace(/公式(?:チャンネル)?/g, " "));
  }

  /**
   * @param {string} name judul video atau nama file tanpa akhiran
   * @param {string} [channel] nama kanal YouTube
   * @returns {{ title, artist, tries: Array<{title, artist}> }} tries diurutkan dari yang paling mungkin
   */
  function guess(name, channel) {
    const by = channelName(channel);
    const s = clean(name);
    let artist = "";
    let title = s;
    let m;
    if ((m = /^(.*?)\s*[「『](.+?)[」』]/.exec(s))) { artist = m[1]; title = m[2]; }
    else if ((m = /^(.+?)\s+[-–—~]\s+(.+)$/.exec(s)) || (m = /^([^-]+?)\s*[–—]\s*(.+)$/.exec(s))) { artist = m[1]; title = m[2]; }
    else if ((m = /^(.+?)\s+['‘"“](.+?)['’"”](?:\s|$)/.exec(s))) { artist = m[1]; title = m[2]; }
    else if ((m = /^(.+?)\s+[/／]\s+(.+)$/.exec(s))) { title = m[1]; artist = m[2]; }
    else if ((m = /^(.+?)\s*\|\s*(.+)$/.exec(s))) { title = m[1]; artist = m[2]; }
    // Terjemahan judul di belakang garis miring atau garis tegak tidak dipakai
    title = trim(title.replace(FEAT, " ").split(/\s+[/／|]\s+/)[0]).replace(/^["'“‘](.+)["'”’]$/, "$1") || s;
    artist = single(artist.replace(FEAT, " "));
    const tries = [];
    const add = (t, a) => { if (t && a && !tries.some((x) => x.title === t && x.artist === a)) tries.push({ title: t, artist: a }); };
    add(title, artist);
    if (single(title) !== title) add(single(title), artist || by);
    add(title, by);
    add(artist, title);
    return { title, artist: artist || by, tries };
  }

  /** Nama file: buang akhiran dan nomor lagu di depan. */
  const fromFile = (name) => guess(name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/^\d{1,3}[.\s_-]+(?=\D)/, ""));

  const plain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  /** Judulnya sama, atau yang satu memuat yang lain. */
  function alike(a, b) {
    const x = plain(a);
    const y = plain(b);
    if (!x || !y) return false;
    return x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)));
  }

  return { guess, fromFile, alike };
});
