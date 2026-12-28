"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const make = require("../js/shelf.js");

/** Penyimpanan seperti api.store: isinya lewat JSON. */
function box(first) {
  const data = {};
  if (first !== undefined) data.shelf = JSON.stringify(first);
  return { get: (k, or) => (k in data ? JSON.parse(data[k]) : or), set: (k, v) => { data[k] = JSON.stringify(v); }, data };
}
const song = (id, more) => ({ id, title: "Lagu " + id, artist: "Orang", key: "G major", bpm: 90, duration: 100, strip: [[0, 0, 0], [500, 3, 1]], preview: ["G", "F#m7b5"], kinds: 2, ...more });

test("favorit masuk, keluar, dan yang terbaru di depan", () => {
  const s = make(box());
  assert.equal(s.toggleFavorite(song("a")), true);
  s.toggleFavorite(song("b"));
  assert.deepEqual(s.favorites().map((x) => x.id), ["b", "a"]);
  assert.deepEqual(s.favorites()[1], song("a"));
  assert.equal(s.isFavorite("a"), true);
  assert.equal(s.toggleFavorite(song("a")), false);
  assert.equal(s.isFavorite("a"), false);
  assert.equal(s.song("a"), null, "ringkasan yang tidak dipakai ikut dibuang");
});

test("riwayat menyimpan detik terakhir dan paling banyak 30", () => {
  const s = make(box());
  s.visit(song("a"), 12.6);
  s.visit(song("b"));
  s.visit(song("a"), 83.2);
  assert.deepEqual(s.recent().map((r) => [r.id, r.at]), [["a", 83], ["b", 0]]);
  assert.ok(Math.abs(s.recent()[0].when - Date.now()) < 5000);
  for (let i = 0; i < 40; i++) s.visit(song("x" + i));
  assert.equal(s.recent().length, 30);
});

test("ganti judul dan lagu yang sudah dihapus", () => {
  const s = make(box());
  s.toggleFavorite(song("a"));
  s.visit(song("a"));
  const id = s.addList("Manggung");
  s.toggleInList(id, song("a"));
  s.refresh(song("a", { title: "Baru" }));
  s.refresh(song("asing"));
  assert.equal(s.song("a").title, "Baru");
  assert.equal(s.song("asing"), null);
  s.forget("a");
  assert.deepEqual([s.favorites(), s.recent(), s.lists()[0].songs], [[], [], []]);
});

test("daftar: buat, ganti nama, isi, geser, hapus, dan batal menghapus", () => {
  const s = make(box());
  assert.equal(s.addList("   "), null);
  const one = s.addList("  Manggung Sabtu ");
  const two = s.addList("y".repeat(90));
  assert.equal(s.lists()[0].name, "Manggung Sabtu");
  assert.equal(s.lists()[1].name.length, 60);
  s.renameList(one, " Minggu ");
  s.renameList(one, "  ");
  s.renameList("tidak-ada", "x");
  assert.equal(s.lists()[0].name, "Minggu");
  for (const x of ["a", "b", "c"]) assert.equal(s.toggleInList(one, song(x)), true);
  assert.equal(s.toggleInList("tidak-ada", song("a")), false);
  s.moveInList(one, 0, 2);
  const order = () => s.lists()[0].songs.map((x) => x.id).join("");
  assert.equal(order(), "bca");
  for (const [from, to] of [[0, -1], [2, 3], [9, 0], [-1, 0]]) s.moveInList(one, from, to);
  assert.equal(order(), "bca");
  assert.equal(s.toggleInList(one, song("c")), false);
  const gone = s.lists()[0];
  s.removeList(one);
  assert.deepEqual(s.lists().map((l) => l.id), [two]);
  assert.equal(s.song("a"), null);
  s.restoreList(gone, 0);
  s.restoreList(gone, 0);
  assert.deepEqual(s.lists().map((l) => l.id), [one, two]);
  assert.equal(order(), "ba");
});

test("lama latihan dijumlah per hari", () => {
  const s = make(box());
  s.log(song("a"), 30);
  s.log(song("a"), 45.4);
  s.log(song("b"), 10);
  s.log(song("b"), NaN);
  s.log(song("b"), -5);
  const week = s.week();
  assert.equal(week.length, 7);
  assert.equal(week[6].day, s.day());
  assert.equal(week[6].seconds, 85);
  assert.equal(week[0].seconds, 0);
  assert.equal(s.week(new Date(2020, 2, 3))[0].day, "2020-02-26");
  assert.equal(s.day(new Date(2026, 0, 5)), "2026-01-05");
});

test("isi yang rusak tidak pernah membuat halaman gagal", () => {
  const bad = [null, 5, "x", [], { songs: null, fav: {}, recent: "x", lists: 3, log: [] },
    { songs: { a: null, b: { id: "<b>" }, c: { id: "c" } }, fav: [1, null, "c", "hilang"], recent: [null, { id: "c", at: "x", when: null }, { id: "c" }], lists: [null, { id: "l" }, { id: "l", name: "L", songs: "x" }, { id: "m", name: "M", songs: [{}, "c"] }], log: { x: 1, "2026-01-01": null, "2026-01-02": { c: "9" } } }];
  for (const x of bad) {
    const s = make(box(x));
    for (const f of ["favorites", "recent", "lists", "week", "dump"]) assert.doesNotThrow(() => s[f](), f);
    s.visit(song("z"));
    s.log(song("z"), 5);
    assert.equal(s.recent()[0].id, "z");
  }
  const s = make(box(bad[5]));
  assert.deepEqual(s.favorites().map((x) => x.id), ["c"]);
  assert.deepEqual(s.lists().map((l) => l.songs.length), [0, 1]);
  assert.equal(s.recent()[0].at, 0);
  assert.equal(s.favorites()[0].key, "C major");
});

test("file cadangan tidak bisa membawa HTML atau isi asing", () => {
  const s = make(box());
  const evil = '"/><img src=x onerror=alert(1)>';
  s.absorb({ songs: { a: song("a", { strip: [[evil, 0, 0]], key: evil, preview: [evil, "G"], bpm: evil, jahat: 1 }) }, fav: ["a", evil], __proto__: { x: 1 }, lain: evil });
  const got = s.song("a");
  assert.equal(got.strip, null);
  assert.deepEqual(got.preview, ["G"]);
  assert.equal(got.bpm, null);
  assert.ok(!JSON.stringify(s.dump()).includes("onerror"));
  assert.ok(!("jahat" in got) && !("lain" in s.dump()));
  assert.equal(s.clean({ songs: { a: song("a", { title: "t".repeat(999) }) } }).songs.a.title.length, 200);
});

test("cadangan digabung, bukan menimpa", () => {
  const old = make(box());
  old.toggleFavorite(song("a"));
  old.visit(song("a"), 40);
  const id = old.addList("Lama");
  old.toggleInList(id, song("a"));
  old.log(song("a"), 60);
  const now = make(box());
  now.toggleFavorite(song("b"));
  now.log(song("a"), 20);
  const file = JSON.parse(JSON.stringify(old.dump()));
  assert.deepEqual(now.absorb(file), { fav: 1, lists: 1, recent: 1 });
  now.absorb(file);
  assert.deepEqual(now.favorites().map((x) => x.id), ["b", "a"]);
  assert.equal(now.lists().length, 1);
  assert.equal(now.recent()[0].at, 40);
  assert.equal(now.week()[6].seconds, 60, "dua kali impor tidak menggandakan menit");
});

test("pengaturan dan izin ubah hanya yang dikenal", () => {
  const s = make(box());
  assert.deepEqual(s.cleanPrefs({ instrument: "piano", simple: true, size: 1.24, romaji: "x", follow: "page", left: "ya", shapes: { a: 1 }, z: 1 }), { simple: true, instrument: "piano", follow: "page", size: 1.2 });
  assert.deepEqual(s.cleanPrefs(null), {});
  assert.deepEqual(s.cleanPrefs({ size: 40 }), {});
  assert.deepEqual(s.cleanEdit({ abc: "a".repeat(32), def: "pendek", "<b>": "a".repeat(32), g: 4 }), { abc: "a".repeat(32) });
});
