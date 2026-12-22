/* GET  /api/songs?q=&sort=&offset=   daftar lagu
   GET  /api/songs?hash= | ?youtube=  cari lagu yang sudah pernah dianalisis
   POST /api/songs                    simpan hasil analisis baru */
"use strict";
const crypto = require("crypto");
const { sql } = require("../_lib/db");
const { send, handler, readJson, query, sha, ipHash, HttpError } = require("../_lib/http");
const v = require("../_lib/validate");

const PAGE = 48;
const PER_DAY = 40;
const LIST = `id, title, artist, duration, bpm, key, time_sig, youtube_id, created_at,
  (SELECT jsonb_agg(c->1) FROM (SELECT c FROM jsonb_array_elements(analysis->'chords') WITH ORDINALITY t(c, n)
   WHERE c->>1 <> 'N' ORDER BY n LIMIT 6) s) AS preview`;

function newId() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.randomBytes(9), (b) => abc[b & 31]).join("");
}

async function list(req, res) {
  const q = query(req);
  if (q.has("hash")) {
    const rows = await sql().query("SELECT id, melody IS NOT NULL AS complete FROM songs WHERE audio_hash = $1", [v.hash(q.get("hash"))]);
    return send(res, 200, rows[0] || { id: null });
  }
  if (q.has("youtube")) {
    const rows = await sql().query("SELECT id FROM songs WHERE youtube_id = $1 ORDER BY created_at LIMIT 1", [v.youtubeId(q.get("youtube"))]);
    return send(res, 200, { id: rows[0] ? rows[0].id : null });
  }
  const text = v.text(q.get("q"), 100, "Pencarian");
  const like = "%" + text.replace(/[\\%_]/g, "\\$&") + "%";
  const offset = Math.max(0, Math.min(100000, parseInt(q.get("offset"), 10) || 0));
  const order = q.get("sort") === "judul" ? "lower(title), id" : q.get("sort") === "tempo" ? "bpm NULLS LAST, id" : "created_at DESC, id";
  const [items, total] = await Promise.all([
    sql().query(`SELECT ${LIST} FROM songs WHERE title ILIKE $1 OR artist ILIKE $1 ORDER BY ${order} LIMIT ${PAGE} OFFSET $2`, [like, offset]),
    sql().query("SELECT count(*)::int AS n FROM songs WHERE title ILIKE $1 OR artist ILIKE $1", [like])
  ]);
  send(res, 200, { items, total: total[0].n });
}

async function create(req, res) {
  const body = await readJson(req, 600 * 1024);
  const title = v.text(body.title, 200, "Judul", true);
  const artist = v.text(body.artist, 200, "Artis");
  const a = v.analysis(body.analysis);
  const hash = v.hash(body.audio_hash);
  const yt = v.youtubeId(body.youtube_id);
  const melody = v.melody(body.melody);
  const lrclib = v.lrclibId(body.lrclib_id);
  const own = v.ownLyrics(body.own_lyrics);
  const timing = lrclib ? v.lyricTiming(body.lyric_timing) : null;
  const json = (x) => (x === null ? null : JSON.stringify(x));

  const same = await sql().query("SELECT id FROM songs WHERE audio_hash = $1", [hash]);
  if (same[0]) {
    // Lagu lama yang belum punya melodi dilengkapi sekali, karena filenya persis sama
    if (melody) await sql().query("UPDATE songs SET melody = $2::jsonb WHERE id = $1 AND melody IS NULL", [same[0].id, json(melody)]);
    return send(res, 200, { id: same[0].id, existing: true });
  }

  const ip = ipHash(req);
  const recent = await sql().query("SELECT count(*)::int AS n FROM songs WHERE ip_hash = $1 AND created_at > now() - interval '1 day'", [ip]);
  if (recent[0].n >= PER_DAY) throw new HttpError(429, "Sudah banyak lagu yang kamu simpan hari ini. Lanjut besok ya.");

  const id = newId();
  const token = crypto.randomBytes(24).toString("base64url");
  const rows = await sql().query(
    `INSERT INTO songs (id, title, artist, duration, bpm, key, time_sig, analysis, audio_hash, youtube_id, edit_hash, ip_hash, melody, lrclib_id, own_lyrics, lyric_timing)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13::jsonb,$14,$15::jsonb,$16::jsonb) ON CONFLICT (audio_hash) DO NOTHING RETURNING id`,
    [id, title, artist, a.duration, a.bpm, a.key, a.time_sig, JSON.stringify(a), hash, yt, sha(token), ip, json(melody), lrclib, json(own), json(timing)]
  );
  if (!rows[0]) {
    const won = await sql().query("SELECT id FROM songs WHERE audio_hash = $1", [hash]);
    return send(res, 200, { id: won[0].id, existing: true });
  }
  send(res, 201, { id, edit_token: token });
}

module.exports = handler({ GET: list, POST: create });
