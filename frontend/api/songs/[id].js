/* GET /api/songs/:id, PATCH dan DELETE butuh kunci edit milik penyimpan lagu (atau kunci admin). */
"use strict";
const crypto = require("crypto");
const { sql } = require("../_lib/db");
const { send, handler, readJson, sha, HttpError } = require("../_lib/http");
const v = require("../_lib/validate");

function idOf(req) {
  const id = (req.query && req.query.id) || new URL(req.url, "http://x").pathname.split("/").pop();
  if (!/^[a-z0-9]{6,20}$/.test(id)) throw new HttpError(404, "Lagu tidak ditemukan");
  return id;
}

const equal = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function holdsKey(req, editHash) {
  const token = String(req.headers["x-edit-token"] || "");
  if (!token) return false;
  const given = sha(token);
  const admin = process.env.ADMIN_TOKEN;
  return equal(given, editHash) || !!(admin && equal(given, sha(admin)));
}

async function authorize(req, id) {
  const rows = await sql().query("SELECT edit_hash FROM songs WHERE id = $1", [id]);
  if (!rows[0]) throw new HttpError(404, "Lagu tidak ditemukan");
  if (!holdsKey(req, rows[0].edit_hash)) {
    throw new HttpError(403, "Hanya yang menyimpan lagu ini yang bisa mengubahnya");
  }
}

async function get(req, res) {
  const rows = await sql().query(
    "SELECT id, title, artist, duration, bpm, key, time_sig, analysis, youtube_id, lrclib_id, credit, lyrics, melody, lyric_timing, own_lyrics, edit_hash, created_at FROM songs WHERE id = $1",
    [idOf(req)]
  );
  if (!rows[0]) throw new HttpError(404, "Lagu tidak ditemukan");
  const { edit_hash: editHash, own_lyrics: own, ...song } = rows[0];
  if (holdsKey(req, editHash)) Object.assign(song, { mine: true, own_lyrics: own });
  send(res, 200, song);
}

async function patch(req, res) {
  const id = idOf(req);
  const body = await readJson(req, 300 * 1024);
  await authorize(req, id);
  const set = {};
  if ("title" in body) set.title = v.text(body.title, 200, "Judul", true);
  if ("artist" in body) set.artist = v.text(body.artist, 200, "Artis");
  if ("youtube_id" in body) set.youtube_id = v.youtubeId(body.youtube_id);
  if ("lrclib_id" in body) set.lrclib_id = v.lrclibId(body.lrclib_id);
  if ("own_lyrics" in body) { const own = v.ownLyrics(body.own_lyrics); set.own_lyrics = own && JSON.stringify(own); }
  if ("lyric_timing" in body) { const at = v.lyricTiming(body.lyric_timing); set.lyric_timing = at && JSON.stringify(at); }
  const cols = Object.keys(set);
  if (!cols.length) throw new HttpError(400, "Tidak ada yang diubah");
  await sql().query(`UPDATE songs SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...cols.map((c) => set[c])]);
  send(res, 200, { ok: true });
}

async function remove(req, res) {
  const id = idOf(req);
  await authorize(req, id);
  await sql().query("DELETE FROM songs WHERE id = $1", [id]);
  send(res, 200, { ok: true });
}

module.exports = handler({ GET: get, PATCH: patch, DELETE: remove });
