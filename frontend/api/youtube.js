/* GET /api/youtube?id= judul dan nama kanal lewat oEmbed resmi YouTube. */
"use strict";
const { send, handler, query, HttpError } = require("./_lib/http");
const { YOUTUBE } = require("./_lib/validate");

module.exports = handler({
  async GET(req, res) {
    const id = query(req).get("id") || "";
    if (!YOUTUBE.test(id)) throw new HttpError(400, "Link YouTube tidak valid");
    const url = "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id);
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (!r || !r.ok) throw new HttpError(404, "Video tidak ditemukan atau tidak boleh ditempel");
    const d = await r.json();
    send(res, 200, { title: String(d.title || ""), channel: String(d.author_name || "") }, "public, s-maxage=86400");
  }
});
