/* GET  /api/songs?q=&sort=&offset=&artist=&easy=1   daftar lagu
   GET  /api/songs?hash= | ?youtube=  cari lagu yang sudah pernah dianalisis
   POST /api/songs                    simpan hasil analisis baru */
"use strict";
const crypto = require("crypto");
const { sql } = require("../_lib/db");
const { send, handler, readJson, query, sha, ipHash, limit, HttpError } = require("../_lib/http");
const v = require("../_lib/validate");
const { fold, indexText } = require("../_lib/search");
const brief = require("../../js/brief.js");

const PAGE = 48;
const PER_DAY = 40;
const EASY = 5;          // "sampai lima chord"
const LIST = `id, title, artist, duration, bpm, key, time_sig, youtube_id, created_at,
  analysis->'chords' AS chords, jsonb_array_length(analysis->'beats') AS beats`;

/** Chord lengkap tidak ikut dikirim, cukup siluetnya. */
function short({ chords, beats, ...song }) {
  return { ...song, ...brief.make({ key: song.key, chords, beats }) };
}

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
  limit(req, "cari", 240);
  const text = v.text(q.get("q"), 100, "Pencarian");
  const artist = v.text(q.get("artist"), 200, "Penyanyi");
  const offset = Math.max(0, Math.min(100000, parseInt(q.get("offset"), 10) || 0));
  const find = { text, artist, offset, sort: Object.hasOwn(ORDER, q.get("sort") || "") ? q.get("sort") : "", easy: q.get("easy") === "1" };
  let found;
  try {
    found = await search(find);
  } catch (e) {
    // Database belum dimigrasi ke ronde 7
    if (e.code !== "42703" && e.code !== "42883") throw e;
    found = await searchOld(find);
  }
  send(res, 200, { items: found.items.map(short), total: found.total });
}

const ORDER = { judul: "lower(title), id", tempo: "bpm NULLS LAST, id" };
const safe = (s) => s.replace(/[\\%_]/g, "\\$&");

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff々]/;

/** Dicari yang tulisannya memuat semua kata dulu. Kalau tidak ada satu pun, baru yang ejaannya mirip. */
async function search(find) {
  const found = await look(find, false);
  return found.total || !find.text ? found : look(find, true);
}

async function look({ text, artist, offset, sort, easy }, loose) {
  const args = [];
  const add = (x) => "$" + args.push(x);
  const where = [];
  let rank = "";
  if (artist) where.push(`artist = ${add(artist)}`);
  if (easy) where.push(`kinds <= ${EASY}`);
  if (text) {
    const raw = text.normalize("NFKC").toLowerCase();
    const folded = fold(text);
    const joined = folded.replace(/ /g, "");
    const words = [...new Set(folded.split(" ").filter(Boolean))].slice(0, 8);
    const has = (s) => `search LIKE ${add("%" + safe(s) + "%")}`;
    // Satu atau dua huruf ada di hampir semua judul, jadi hanya dihitung kalau di awal kata
    const starts = (s) => `(search LIKE ${add(safe(s) + "%")} OR search LIKE ${add("% " + safe(s) + "%")})`;
    const any = [];
    if (loose) {
      any.push(words.map((w) => (w.length < 4 ? starts(w) : `word_similarity(${add(w)}, search) >= ${w.length < 6 ? 0.5 : 0.4}`)).join(" AND "));
    } else {
      any.push(raw.length > 2 || JAPANESE.test(raw) || !words.length ? has(raw) : starts(raw));
      if (joined.length > 2) any.push(has(joined));
      // Satu kana seperti の jangan melebar jadi semua kata berawalan "no"
      if (words.length && raw.length > (JAPANESE.test(raw) ? 1 : 0)) any.push(words.map((w) => (w.length > 2 ? has(w) : starts(w))).join(" AND "));
    }
    where.push(any.filter(Boolean).length ? `(${any.filter(Boolean).map((x) => `(${x})`).join(" OR ")})` : "false");
    if (!sort) {
      rank = `(lower(title) = ${add(raw)}) DESC, (search || ' |' LIKE ${add("%| " + safe(joined || raw) + " |%")}) DESC,
        (lower(title) LIKE ${add(safe(raw) + "%")}) DESC, word_similarity(${add(folded || raw)}, search) DESC, `;
    }
  }
  const from = "FROM songs" + (where.length ? " WHERE " + where.join(" AND ") : "");
  const rows = await sql().query(`SELECT ${LIST}, count(*) OVER ()::int AS total ${from} ORDER BY ${rank}${ORDER[sort] || "created_at DESC, id"} LIMIT ${PAGE} OFFSET ${add(offset)}`, args);
  if (rows[0] || !offset) return { items: rows.map(({ total, ...r }) => r), total: rows[0] ? rows[0].total : 0 };
  // Lewat dari halaman terakhir.
  return { items: [], total: (await look({ text, artist, offset: 0, sort: "judul", easy }, loose)).total };
}

async function searchOld({ text, artist, offset, sort }) {
  const like = "%" + safe(text) + "%";
  const where = "(title ILIKE $1 OR artist ILIKE $1) AND ($2 = '' OR artist = $2)";
  const [items, total] = await Promise.all([
    sql().query(`SELECT ${LIST} FROM songs WHERE ${where} ORDER BY ${ORDER[sort] || "created_at DESC, id"} LIMIT ${PAGE} OFFSET $3`, [like, artist, offset]),
    sql().query(`SELECT count(*)::int AS n FROM songs WHERE ${where}`, [like, artist])
  ]);
  return { items, total: total[0].n };
}

/** Kolom pencarian diisi terpisah, supaya lagu tetap tersimpan walau ini gagal. */
async function reindex(id, title, artist, a) {
  try {
    await sql().query("UPDATE songs SET search = $2, kinds = $3 WHERE id = $1", [id, await indexText(title, artist), brief.of(a).kinds]);
  } catch (e) { console.error("indeks gagal", e.message); }
}

async function create(req, res) {
  limit(req, "simpan", 30);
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
  await reindex(id, title, artist, a);
  send(res, 201, { id, edit_token: token });
}

module.exports = handler({ GET: list, POST: create });
