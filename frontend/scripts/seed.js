/* Isi awal koleksi dengan lagu domain publik dari scripts/make-songs.py.
   Pakai: node scripts/seed.js <folder>   (butuh DATABASE_URL dan ADMIN_TOKEN)
   Tiap lagu butuh <slug>.json dan <slug>.f32 (mono 22.05 kHz float32).
   Chordnya hasil deteksi sungguhan oleh mesin yang sama dengan di browser.
   Melodinya dari skrip, karena nadanya memang sudah diketahui. */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const ort = require("onnxruntime-web");
const { neon } = require("@neondatabase/serverless");
const { analyze, runOp } = require("../js/engine/analyze.js");
const { words } = require("../api/_lib/japanese.js");

const root = path.join(__dirname, "..");
const MODEL = { chord: "btc-chord-v1.onnx", beat: "beat-this-small-v1.onnx" };
const sessions = {};
const session = (n) => (sessions[n] = sessions[n] || ort.InferenceSession.create(fs.readFileSync(path.join(root, "models", MODEL[n]))));

async function detect(file) {
  const b = fs.readFileSync(file);
  const ctx = { y: new Float32Array(b.buffer, b.byteOffset, b.length / 4), Tensor: ort.Tensor, session };
  let queue = Promise.resolve();
  return analyze(ctx.y, (op, args) => (queue = queue.then(() => runOp(ctx, op, args))));
}

(async () => {
  ort.env.wasm.numThreads = 1;
  const dir = process.argv[2];
  const sql = neon(process.env.DATABASE_URL);
  const editHash = crypto.createHash("sha256").update(process.env.ADMIN_TOKEN).digest("hex");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json") && !x.endsWith(".f32.json"))) {
    const info = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, info.slug + ".f32"))).digest("hex");
    const a = await detect(path.join(dir, info.slug + ".f32"));
    for (const line of info.lyrics) {
      for (const w of line.words) {
        if (/[\u3040-\u30ff\u3400-\u9fff]/.test(w.w)) w.r = (await words(w.w)).map((x) => x.r).join(" ");
      }
    }
    const id = "lagu" + info.slug.replace(/[^a-z0-9]/g, "").slice(0, 14);
    await sql.query(
      `INSERT INTO songs (id, title, artist, duration, bpm, key, time_sig, analysis, audio_hash, melody, credit, lyrics, edit_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10::jsonb,$11,$12::jsonb,$13)
       ON CONFLICT (id) DO UPDATE SET title=$2, artist=$3, duration=$4, bpm=$5, key=$6, time_sig=$7, analysis=$8::jsonb, audio_hash=$9, melody=$10::jsonb, credit=$11, lyrics=$12::jsonb`,
      [id, info.title, info.artist, a.duration, a.bpm, a.key, a.time_sig, JSON.stringify(a), hash, JSON.stringify(info.melody), info.credit, JSON.stringify(info.lyrics), editHash]
    );
    console.log(id, a.key, a.bpm, a.time_sig);
  }
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
