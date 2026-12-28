/* GET /api/youtube?id= judul dan nama kanal lewat oEmbed resmi YouTube. */
"use strict";
const { send, handler, query, limit, HttpError } = require("./_lib/http");
const { YOUTUBE } = require("./_lib/validate");

module.exports = handler({
  async GET(req, res) {
    limit(req, "youtube", 60);
    const id = query(req).get("id") || "";
    if (!YOUTUBE.test(id)) throw new HttpError(400, "Link YouTube tidak valid");
    const url = "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id);
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null);
    // Videonya ada, tapi pemiliknya melarang diputar di situs lain
    if (r && (r.status === 401 || r.status === 403)) return send(res, 200, { title: "", channel: "", locked: true }, "public, s-maxage=3600");
    if (!r) throw new HttpError(502, "YouTube sedang tidak menjawab. Coba lagi sebentar.");
    if (!r.ok) throw new HttpError(404, "Videonya tidak ditemukan. Cek lagi linknya.");
    const d = await r.json();
    send(res, 200, { title: String(d.title || ""), channel: String(d.author_name || "") }, "public, s-maxage=86400");
  }
});
