"use strict";
/* API sungguhan di atas Postgres kecil yang dibuang setelah tes. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kc-tes-"));
process.env.KC_DB_DIR = path.join(dir, "db");
process.env.ADMIN_TOKEN = "kunci-admin-tes";
const { db } = require("../scripts/local-db.js");
const migrate = require("../scripts/migrate.js");
const reindex = require("../scripts/reindex.js");
const { sql } = require("../api/_lib/db.js");

let base;
const server = http.createServer((req, res) => {
  const p = new URL(req.url, "http://x").pathname.slice(5);
  require("../api/" + (p === "songs" ? "songs/index.js" : p.startsWith("songs/") ? "songs/[id].js" : p + ".js"))(req, res);
});
test.before(async () => {
  await migrate.run(sql());
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = "http://127.0.0.1:" + server.address().port + "/api/";
});
test.after(async () => { server.closeAllConnections(); server.close(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

let visitor = 0;
/** Tiap panggilan dari alamat lain, kecuali diminta sama. */
async function call(method, url, { body, token, ip, type = "application/json" } = {}) {
  const r = await fetch(base + url, {
    method,
    headers: { "x-real-ip": ip || "10.0." + (++visitor >> 8) + "." + (visitor & 255), ...(body === undefined ? {} : { "Content-Type": type }), ...(token ? { "X-Edit-Token": token } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
}
const analysis = (names = ["C", "G", "Am", "F"], bpm = 120) => ({
  v: 1, duration: 20, bpm, key: "C major", time_sig: "4/4",
  beats: Array.from({ length: 32 }, (_, i) => i * 0.5), downbeats: [0, 4, 8, 12, 16, 20, 24, 28], chords: names.map((n, i) => [i * 4, n])
});
const song = (title, artist = "", more = {}) => ({ title, artist, analysis: analysis(), audio_hash: crypto.randomBytes(32).toString("hex"), ...more });
const save = async (...a) => { const r = await call("POST", "songs", { body: song(...a) }); assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body; };
const find = async (q, more = "") => { const r = await call("GET", "songs?q=" + encodeURIComponent(q) + more); assert.equal(r.status, 200, q); return { total: r.body.total, titles: r.body.items.map((s) => s.title), items: r.body.items }; };

test("simpan, baca, ubah, dan hapus", async () => {
  const own = [{ t: 1, words: [{ w: "rahasia" }] }];
  const input = song("Lagu Uji", "Penguji", { own_lyrics: own, melody: [[0, 1, 60]] });
  const made = await call("POST", "songs", { body: input });
  assert.equal(made.status, 201);
  const { id, edit_token: token } = made.body;
  assert.match(token, /^[\w-]{32}$/);

  const again = await call("POST", "songs", { body: { ...input, title: "Direbut" } });
  assert.deepEqual([again.status, again.body], [200, { id, existing: true }]);
  assert.deepEqual((await call("GET", "songs?hash=" + input.audio_hash)).body, { id, complete: true });

  const open = (await call("GET", "songs/" + id)).body;
  assert.equal(open.title, "Lagu Uji");
  for (const k of ["own_lyrics", "edit_hash", "ip_hash", "audio_hash", "mine"]) assert.ok(!(k in open), k);
  assert.ok(!("own_lyrics" in (await call("GET", "songs/" + id, { token: "salah" })).body));
  const mine = (await call("GET", "songs/" + id, { token })).body;
  assert.deepEqual([mine.mine, mine.own_lyrics], [true, own]);
  const listed = (await find("lagu uji")).items[0];
  for (const k of ["own_lyrics", "edit_hash", "ip_hash", "chords", "analysis"]) assert.ok(!(k in listed), k);

  for (const t of [undefined, "salah", token + "x"]) {
    assert.equal((await call("PATCH", "songs/" + id, { body: { title: "X" }, token: t })).status, 403);
    assert.equal((await call("DELETE", "songs/" + id, { token: t })).status, 403);
  }
  const patch = (body, t = token) => call("PATCH", "songs/" + id, { body, token: t });
  assert.equal((await patch({ title: "Judul Betul" })).status, 200);
  assert.equal((await patch({ chords: ["C", "C", "C", "Dm7"] })).status, 200);
  assert.equal((await patch({ own_lyrics: [{ t: 2, words: [{ w: "baru" }] }], lrclib_id: 5, lyric_timing: [[1, 1.5]] })).status, 200);
  assert.equal((await patch({ artist: "Admin" }, "kunci-admin-tes")).status, 200);
  for (const bad of [{ chords: ["C"] }, { chords: ["C", "C", "C", "<b>"] }, { title: "" }, { youtube_id: "x" }, { lrclib_id: "1" }, {}, { edit_hash: "x" }, { own_lyrics: [{ t: 1 }] }]) {
    assert.equal((await patch(bad)).status, 400, JSON.stringify(bad));
  }
  const now = (await call("GET", "songs/" + id, { token })).body;
  assert.deepEqual([now.title, now.artist, now.analysis.chords[3], now.own_lyrics[0].words[0].w, now.lrclib_id], ["Judul Betul", "Admin", [12, "Dm7"], "baru", 5]);
  assert.equal((await find("judul betul")).items[0].kinds, 2);
  assert.equal((await find("lagu uji")).total, 0);

  assert.equal((await call("DELETE", "songs/" + id, { token })).status, 200);
  assert.equal((await call("GET", "songs/" + id)).status, 404);
  assert.equal((await call("PATCH", "songs/" + id, { body: { title: "X" }, token })).status, 404);
  assert.equal((await call("GET", "songs/..%2f..%2fetc")).status, 404);
});

test("data rusak ditolak, dan pesannya tidak membocorkan isi server", async () => {
  const bad = [
    { ...song("x"), title: "  " }, { ...song("x"), title: "a".repeat(201) }, { ...song("x"), audio_hash: "zz" }, { ...song("x"), analysis: null },
    { ...song("x"), analysis: analysis(["<img>"]) }, { ...song("x"), youtube_id: "javascript:1" }, { ...song("x"), melody: [[0, 1, 999]] },
    { ...song("x"), analysis: { ...analysis(), bpm: "120" } }, { ...song("x"), analysis: { ...analysis(), key: "C major<" } }
  ];
  for (const body of bad) assert.equal((await call("POST", "songs", { body })).status, 400);
  for (const body of ["{", "[]", "null", "3"]) assert.equal((await call("POST", "songs", { body })).status, 400, body);
  assert.equal((await call("POST", "songs", { body: "{}", type: "text/plain" })).status, 415);
  assert.equal((await call("POST", "songs", { body: { ...song("x"), junk: "a".repeat(700 * 1024) } })).status, 413);
  assert.equal((await call("PUT", "songs", { body: {} })).status, 405);
  for (const u of ["songs?hash=1", "songs?youtube=%27", "youtube?id=../x", "songs?q=" + "a".repeat(101)]) assert.equal((await call("GET", u)).status, 400, u);
  assert.equal((await call("POST", "romaji", { body: { lines: [1] } })).status, 400);

  // Separuh emoji sah di JSON tapi ditolak jsonb
  const odd = await call("POST", "songs", { body: song("emoji \ud83d patah", "", { own_lyrics: [{ t: 0, words: [{ w: "a\ud83d" }] }] }) });
  assert.equal(odd.status, 201);
  await call("DELETE", "songs/" + odd.body.id, { token: odd.body.edit_token });

  const log = console.error;
  console.error = () => {};
  const real = db.query;
  db.query = async () => { throw new Error("password=rahasia host=db"); };
  try {
    const r = await call("GET", "songs?q=x");
    assert.equal(r.status, 500);
    assert.ok(!/rahasia|host|stack/.test(JSON.stringify(r.body)));
  } finally { db.query = real; console.error = log; }
});

test("badan permintaan yang sudah dibaca Vercel juga dibatasi", async () => {
  const { readJson } = require("../api/_lib/http.js");
  const headers = { "content-type": "application/json" };
  await assert.rejects(readJson({ headers, body: { a: "x".repeat(2000) } }, 1000), { status: 413 });
  await assert.rejects(readJson({ headers, get body() { throw new Error("rusak"); } }, 1000), { status: 400 });
  assert.deepEqual(await readJson({ headers, body: { a: 1 } }, 1000), { a: 1 });
});

test("alamat pengunjung digarami walau IP_SALT belum diisi", () => {
  const { ipHash, sha } = require("../api/_lib/http.js");
  const req = { headers: { "x-real-ip": "1.2.3.4" } };
  assert.notEqual(ipHash(req), sha("1.2.3.4").slice(0, 32));
  assert.equal(ipHash(req), ipHash(req));
});

test("pencarian", async (t) => {
  const songs = [
    ["ドライフラワー (cover)", "優里"], ["ドライフラワー", "優里"], ["Lemon", "米津玄師"], ["Lemon Tree", "Fools Garden"], ["Sour Lemon", "Someone"],
    ["雨上がりの恋", "春日"], ["Love Story", "Taylor Swift"], ["Lost Stars", "Adam Levine"], ["Long Road", "Tenggara"], ["100% Cinta", "Budi_Band"],
    ["Monokrom", "Tulus"], ["花に亡霊", "ヨルシカ"], ["No Surprises", "Radiohead"], ["Piano Hujan", "Rani"], ["O'Brien's Waltz", "Trad"]
  ];
  for (const [title, artist] of songs) await save(title, artist, title === "Monokrom" ? { analysis: analysis(["C", "D", "E", "F", "G", "A", "B"], 90) } : {});
  const first = async (q, title) => t.test("cari " + q, async () => assert.equal((await find(q)).titles[0], title));
  await first("ドライフラワー", "ドライフラワー");
  await first("どらいふらわー", "ドライフラワー");
  await first("doraifurawa", "ドライフラワー");
  await first("dorai furawaa", "ドライフラワー");
  await first("doraifrawa", "ドライフラワー");
  await first("lemon", "Lemon");
  await first("LEMON", "Lemon");
  await first("lemon tree", "Lemon Tree");
  await first("garden lemon", "Lemon Tree");
  await first("ameagari", "雨上がりの恋");
  await first("雨上がり", "雨上がりの恋");
  await first("恋", "雨上がりの恋");
  await first("yorushika", "花に亡霊");
  await first("yorusika", "花に亡霊");
  await first("よるしか", "花に亡霊");
  await first("monokorm", "Monokrom");
  await first("teylor swift", "Love Story");
  await first("obrien", "O'Brien's Waltz");
  await first("100%", "100% Cinta");
  await first("Budi_Band", "100% Cinta");
  await t.test("hasil sampingan tidak ikut", async () => {
    assert.deepEqual((await find("love")).titles, ["Love Story"]);
    assert.deepEqual((await find("no")).titles, ["No Surprises"]);
    assert.deepEqual((await find("の")).titles, ["雨上がりの恋"]);
    assert.equal((await find("lemon")).total, 3);
    for (const q of ["zzzzzz", "xq", "%", "_", "\\", "!!!", "%%%%", "a%b"]) {
      const { titles } = await find(q);
      assert.ok(titles.every((x) => x.includes(q)) || titles.join() === "100% Cinta" || !titles.length, q + " " + titles);
    }
    assert.deepEqual((await find("_")).titles, ["100% Cinta"]);
  });
  await t.test("isi yang mirip SQL cuma jadi teks", async () => {
    for (const q of ["'; DROP TABLE songs; --", "' OR 1=1 --", "a') OR ('1'='1", "\u0000x", "((((", "🎸"]) assert.equal((await find(q)).total, 0, q);
    for (const u of ["songs?sort=constructor", "songs?sort=__proto__", "songs?sort=id;drop", "songs?offset=-5", "songs?offset=1e9", "songs?offset=x", "songs?artist=%27"]) assert.equal((await call("GET", u)).status, 200, u);
    assert.equal((await find("")).total, songs.length);
  });
  await t.test("saringan dan urutan", async () => {
    assert.deepEqual((await find("", "&artist=" + encodeURIComponent("優里"))).total, 2);
    assert.equal((await find("", "&easy=1")).total, songs.length - 1);
    assert.equal((await find("monokrom", "&easy=1")).total, 0);
    assert.deepEqual((await find("lemon", "&sort=judul")).titles, ["Lemon", "Lemon Tree", "Sour Lemon"]);
    assert.equal((await find("", "&sort=tempo")).titles[0], "Monokrom");
    assert.equal((await find("lemon", "&sort=tempo")).total, 3);
    assert.equal((await find("monokorm", "&sort=judul")).total, 1);
  });
  await t.test("daftar penyanyi", async () => {
    const r = await call("GET", "artists");
    assert.deepEqual(r.body.items[0], { name: "優里", songs: 2 });
    assert.equal(r.body.items.length, 14);
  });
});

test("halaman berikutnya", async () => {
  await sql().query(`INSERT INTO songs (id, title, artist, duration, bpm, key, time_sig, analysis, edit_hash, search, kinds)
    SELECT 'banyak' || i, 'Banyak ' || lpad(i::text, 3, '0'), 'Pabrik', 20, 100, 'C major', '4/4', $1::jsonb, 'x', 'banyak ' || lpad(i::text, 3, '0') || ' pabrik', 4 FROM generate_series(1, 100) i`, [JSON.stringify(analysis())]);
  const seen = [];
  for (const at of [0, 48, 96]) { const r = await find("banyak", "&offset=" + at); assert.equal(r.total, 100); seen.push(...r.titles); }
  assert.equal(new Set(seen).size, 100);
  const past = await find("banyak", "&offset=200");
  assert.deepEqual([past.total, past.titles], [100, []]);
});

test("rem per alamat dan batas harian", async () => {
  const codes = [];
  for (let i = 0; i < 61; i++) codes.push((await call("GET", "youtube?id=x", { ip: "9.9.9.9" })).status);
  assert.deepEqual([codes[59], codes[60]], [400, 429]);
  assert.equal((await call("GET", "youtube?id=x", { ip: "9.9.9.8" })).status, 400);

  const { ipHash } = require("../api/_lib/http.js");
  await db.query("UPDATE songs SET ip_hash = $1 WHERE id IN (SELECT id FROM songs WHERE artist = 'Pabrik' LIMIT 40)", [ipHash({ headers: { "x-real-ip": "9.9.9.7" } })]);
  assert.equal((await call("POST", "songs", { body: song("Ke-41"), ip: "9.9.9.7" })).status, 429);
});

test("undo-7 lalu migrasi ulang mengembalikan semuanya, dan di antaranya situs tetap jalan", async () => {
  // Bacaan kanji bisa kena batas waktu saat menyimpan kalau mesinnya sibuk, jadi lengkapi dulu
  await reindex.run(sql());
  const before = [await find("doraifurawa"), await find("ameagari"), await find("", "&easy=1")];
  const all = (await db.query("SELECT id, title, analysis, search, kinds FROM songs WHERE artist <> 'Pabrik' ORDER BY id")).rows;
  const log = console.error;
  console.error = () => {};
  try {
    await migrate.run(sql(), "undo-7.sql");
    assert.equal((await db.query("SELECT 1 FROM information_schema.columns WHERE table_name = 'songs' AND column_name IN ('search', 'kinds')")).rows.length, 0);
    assert.deepEqual((await find("lemon", "&sort=judul")).titles, ["Lemon", "Lemon Tree", "Sour Lemon"]);
    assert.equal((await find("Budi_")).total, 1);
    assert.equal((await find("", "&artist=" + encodeURIComponent("優里"))).total, 2);
    const s = await save("Skema Lama", "Uji");
    assert.equal((await call("PATCH", "songs/" + s.id, { body: { title: "Tetap Bisa" }, token: s.edit_token })).status, 200);
    assert.equal((await find("tetap bisa")).total, 1);
    assert.equal((await call("DELETE", "songs/" + s.id, { token: s.edit_token })).status, 200);
  } finally { console.error = log; }
  await migrate.run(sql());
  // Belum diindeks ulang, tapi sudah bisa dicari dari tulisannya
  assert.equal((await find("lemon")).titles[0], "Lemon");
  await reindex.run(sql());
  await migrate.run(sql());
  assert.deepEqual([await find("doraifurawa"), await find("ameagari"), await find("", "&easy=1")], before);
  assert.deepEqual((await db.query("SELECT id, title, analysis, search, kinds FROM songs WHERE artist <> 'Pabrik' ORDER BY id")).rows, all);
});
