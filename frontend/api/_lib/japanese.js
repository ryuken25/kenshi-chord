/* Potong kalimat Jepang jadi kata dan beri cara bacanya. */
"use strict";
const path = require("path");
const kuromoji = require("@sglkc/kuromoji");
const wanakana = require("wanakana");

let ready = null;
function tokenizer() {
  if (!ready) {
    const dicPath = path.join(process.cwd(), "node_modules", "@sglkc", "kuromoji", "dict");
    ready = new Promise((ok, fail) => kuromoji.builder({ dicPath }).build((e, t) => (e ? fail(e) : ok(t))));
    ready.catch(() => { ready = null; });
  }
  return ready;
}

const PARTICLES = { "は": "wa", "へ": "e", "を": "o" };
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff々]/;

function split(t, line) {
  const out = [];
  for (const k of t.tokenize(line)) {
    const surface = k.surface_form;
    if (!surface.trim()) { if (out.length) out[out.length - 1].gap = true; continue; }
    // Kana dikumpulkan dulu dan baru diromajikan di akhir, supaya っ di ujung potongan tetap terbaca
    let r = surface;
    if (JAPANESE.test(surface)) {
      r = k.pos === "助詞" && PARTICLES[surface] ? PARTICLES[surface]
        : k.pronunciation && k.pronunciation !== "*" ? long(k.pronunciation) : k.reading && k.reading !== "*" ? k.reading : surface;
    }
    const prev = out[out.length - 1];
    const glue = prev && !prev.gap && (k.pos === "助動詞" || k.pos_detail_1 === "接続助詞" || k.pos_detail_1 === "接尾" || k.pos_detail_1 === "非自立" || (k.pos === "記号" && !JAPANESE.test(surface)));
    if (glue) { prev.w += surface; prev.r += k.pos === "記号" ? "" : r; }
    else out.push({ w: surface, r: k.pos === "記号" ? "" : r });
  }
  return out.map(({ w, r }) => ({ w, r: JAPANESE.test(r) ? wanakana.toRomaji(r) : r }));
}

/** ー jadi vokal sebelumnya, supaya トーキョー terbaca toukyou bukan to-kyo-. */
function long(kana) {
  const rows = { "ア": "アカサタナハマヤラワガザダバパァャヮ", "イ": "イキシチニヒミリギジヂビピィ", "ウ": "ウクスツヌフムユルグズヅブプゥュヴ", "エ": "エケセテネヘメレゲゼデベペェ", "オ": "オコソトノホモヨロヲゴゾドボポォョ" };
  let out = "";
  for (const ch of kana) {
    if (ch === "ー" && out) {
      const last = out[out.length - 1];
      const v = Object.keys(rows).find((k) => rows[k].includes(last));
      out += v === "オ" ? "ウ" : v === "エ" ? "イ" : v || "";
    } else out += ch;
  }
  return out;
}

async function words(line) {
  return split(await tokenizer(), line);
}

module.exports = { words };
