/* Samakan tulisan supaya どらいふらわー, ドライフラワー, dan doraifurawa- ketemu lagu yang sama. */
"use strict";
const wanakana = require("wanakana");

const KANA = /[\u3040-\u30ff]/;

/** Huruf kecil, kana jadi romaji, vokal panjang dipendekkan, tanda baca dibuang. */
function fold(text) {
  let s = String(text || "").normalize("NFKC").toLowerCase();
  if (KANA.test(s)) s = wanakana.toRomaji(s.replace(/([\u3040-\u30ff])ー+/g, "$1"));
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/ou|oo/g, "o").replace(/uu/g, "u").replace(/aa/g, "a").replace(/ii/g, "i").replace(/ee|ei/g, "e")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Kamus kanji perlu sekitar satu detik saat pertama dimuat. Kalau lebih lama dari `wait`, ditinggal saja. */
async function readings(texts, wait) {
  let timer;
  const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error("kamus terlalu lama")), wait); });
  const read = async () => {
    const { words } = require("./japanese");
    return Promise.all(texts.map(async (t) => (await words(t)).map((w) => w.r || w.w).join("")));
  };
  try { return await Promise.race([read(), late]); }
  catch (e) { console.error("cara baca gagal", e.message); return []; }
  finally { clearTimeout(timer); }
}

/** Isi kolom `search`: tulisan aslinya, lipatannya, dan cara baca kanjinya. */
async function indexText(title, artist, wait = 2500) {
  const raw = title + " " + artist;
  const parts = [raw.normalize("NFKC").toLowerCase(), fold(raw)];
  const read = /[\u3400-\u9fff]/.test(raw) ? await readings([title, artist], wait) : [];
  // Tanpa spasi, supaya "dry flower" dan "dryflower" sama saja
  for (const t of [title, artist, ...read]) parts.push(fold(t).replace(/ /g, ""));
  return [...new Set(parts.filter(Boolean))].join(" | ").slice(0, 2400);
}

module.exports = { fold, indexText };
