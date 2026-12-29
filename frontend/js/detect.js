/* =================================================================
   KENSHICHORD — DETECT
   File audio dari pengunjung → hasil analisis, semuanya di perangkat ini.
   Audio tidak pernah dikirim ke server dan tidak pernah disimpan.
   ================================================================= */

(function () {
  "use strict";

  const SR = 22050;
  const MAX_SECONDS = 15 * 60;
  const MIN_SECONDS = 5;
  const MODELS = {
    chord: { url: "/models/btc-chord-v1.onnx", bytes: 13068670 },
    beat:  { url: "/models/beat-this-small-v1.onnx", bytes: 9500000 },
    pitch: { url: "/models/basic-pitch-v1.onnx", bytes: 230444 }
  };
  // Hanya untuk perangkat yang kuat, lihat canSplit
  const VOCAL = { url: "/models/spleeter-vocals-v1.onnx", bytes: 19681024 };
  const VOCAL_WAIT = 60000;    // tambahan tunggu paling lama, dalam milidetik

  class DetectError extends Error {}

  const cores = navigator.hardwareConcurrency || 2;
  const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  function poolSize() {
    return Math.max(1, Math.min(phone ? 2 : 6, cores - 1));
  }

  /**
   * Memisahkan vokal membuat melodinya jauh lebih tepat, tapi butuh unduhan 20 MB,
   * memori besar dan 1 sampai 2 detik kerja per 10 detik lagu. Perangkat yang lemah,
   * atau yang tidak memberi tahu memorinya seperti iPhone, tetap memakai cara biasa.
   */
  function canSplit() {
    const ram = navigator.deviceMemory;
    if (cores < 4 || (navigator.connection && navigator.connection.saveData)) return false;
    return phone ? ram >= 8 : !(ram < 4);
  }

  /** Kumpulan worker sederhana. Pekerjaan berikutnya diambil worker yang menganggur. */
  class Pool {
    constructor(size, make = () => new Worker("/js/engine/worker.js"), onProgress = () => {}) {
      this.queue = [];
      this.pending = new Map();
      this.nextId = 1;
      this.workers = Array.from({ length: size }, () => {
        const w = make();
        w.busy = null;
        w.onmessage = (e) => {
          if (e.data.progress) return onProgress(e.data.progress);
          const job = this.pending.get(e.data.id);
          this.pending.delete(e.data.id);
          w.busy = null;
          if (job && e.data.error) job.reject(new Error(e.data.error));
          else if (job) job.resolve(e.data.result);
          this.next();
        };
        w.onerror = (e) => {
          const job = this.pending.get(w.busy);
          if (job) { this.pending.delete(w.busy); job.reject(new Error(e.message || "Worker gagal")); }
          w.busy = null;
          this.next();
        };
        return w;
      });
    }

    send(w, op, args) {
      return new Promise((resolve, reject) => {
        const id = this.nextId++;
        this.pending.set(id, { resolve, reject });
        w.busy = id;
        w.postMessage({ id, op, args });
      });
    }

    loadAll(args) {
      return Promise.all(this.workers.map((w) => this.send(w, "load", args)));
    }

    exec(op, args) {
      return new Promise((resolve, reject) => {
        // Potongan ketukan paling lama, jadi didahulukan supaya semua worker terpakai
        this.queue.push({ op, args, resolve, reject, rank: op === "mel" ? 0 : op === "beat" ? 1 : op === "vocal" ? 3 : 2 });
        this.queue.sort((a, b) => a.rank - b.rank);
        this.next();
      });
    }

    next() {
      for (const w of this.workers) {
        if (w.busy !== null || !this.queue.length) continue;
        const job = this.queue.shift();
        const from = performance.now();
        this.send(w, job.op, job.args).then((result) => {
          if (job.op === "vocal") this.checkPace(performance.now() - from);
          job.resolve(result);
        }, job.reject);
      }
    }

    /** Sisa blok vokal dibatalkan kalau perangkatnya terlalu lambat. Melodinya lalu dibaca dengan cara biasa. */
    checkPace(ms) {
      const left = this.queue.filter((job) => job.op === "vocal");
      if ((left.length * ms) / this.workers.length < VOCAL_WAIT) return;
      this.queue = this.queue.filter((job) => job.op !== "vocal");
      left.forEach((job) => job.reject(new Error("Perangkat ini terlalu lambat")));
    }

    close() { this.workers.forEach((w) => w.terminate()); }
  }

  async function fetchModel({ url, bytes }, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new DetectError(window.KC.say("Model gagal diunduh. Cek koneksi lalu coba lagi."));
    if (!res.body) { const buf = await res.arrayBuffer(); onBytes(bytes); return new Uint8Array(buf); }
    const reader = res.body.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      onBytes(value.length);
    }
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }

  let modelCache = null;
  function loadModels(onProgress = () => {}) {
    if (modelCache) return modelCache;
    const list = canSplit() ? { ...MODELS, vocal: VOCAL } : MODELS;
    const names = Object.keys(list);
    const total = names.reduce((n, k) => n + list[k].bytes, 0);
    let got = 0;
    const tick = (n) => { got += n; onProgress(Math.min(1, got / total)); };
    // Tanpa model vokal pun deteksi tetap jalan, jadi gagal unduh di situ dibiarkan
    modelCache = Promise.all(names.map((k) => fetchModel(list[k], tick).catch((e) => { if (k === "vocal") return null; throw e; })))
      .then((files) => Object.fromEntries(names.map((k, i) => [k, files[i]])))
      .catch((e) => { modelCache = null; throw e; });
    return modelCache;
  }

  /** Audio apa pun yang bisa dibaca browser → mono 22.05 kHz, dengan `lead` detik hening di depan. */
  async function decode(buffer, lead = 0) {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let audio;
    try {
      audio = await new Ctx(1, 1, SR).decodeAudioData(buffer);
    } catch (_) {
      throw new DetectError(window.KC.say("File ini tidak bisa dibaca. Coba MP3, M4A, WAV, atau OGG."));
    }
    if (audio.duration > MAX_SECONDS) throw new DetectError(window.KC.say("Lagunya terlalu panjang. Batasnya 15 menit."));
    if (audio.duration < MIN_SECONDS) throw new DetectError(window.KC.say("Lagunya terlalu pendek. Minimal 5 detik."));
    const from = Math.round(lead * SR);
    const y = new Float32Array(from + audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < ch.length; i++) y[from + i] += ch[i] / audio.numberOfChannels;
    }
    let peak = 0;
    for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
    if (peak < 1e-3) throw new DetectError(window.KC.say("File ini tidak ada suaranya."));
    return y;
  }

  async function sha256(buffer) {
    const d = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  /**
   * onProgress(tahap, 0..1) dengan tahap "model" | "audio" | "beat" | "chord" | "melody".
   * lead = detik video saat rekaman mulai, supaya waktunya sama dengan videonya.
   * @returns {{ analysis, melody, y }} y hanya hidup di memori, untuk transkrip lirik
   */
  async function run(buffer, onProgress = () => {}, lead = 0) {
    const [models, y] = await Promise.all([
      loadModels((p) => onProgress("model", p)),
      decode(buffer, lead).then((v) => { onProgress("audio", 1); return v; })
    ]);
    onProgress("model", 1);
    const pool = new Pool(poolSize());
    try {
      await pool.loadAll({ y, models });
      const exec = (op, args) => pool.exec(op, args);
      const [analysis, melody] = await Promise.all([
        window.KCAnalyze.analyze(y, exec, onProgress),
        window.KCAnalyze.runMelody(y, exec, (p) => onProgress("melody", p), !!models.vocal)
      ]);
      return { analysis, melody, y };
    } finally {
      pool.close();
    }
  }

  /* ---------- Transkrip vokal, hanya kalau diminta ---------- */
  async function to16k(y) {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Ctx(1, Math.ceil((y.length / SR) * 16000), 16000);
    const buf = ctx.createBuffer(1, y.length, SR);
    buf.copyToChannel(y, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
    return (await ctx.startRendering()).getChannelData(0);
  }

  /** Potong di titik paling pelan antara detik ke-20 dan ke-29, supaya kata tidak terbelah. */
  function cutQuiet(y, rate) {
    const out = [];
    const step = Math.round(rate * 0.1);
    let from = 0;
    while (y.length - from > rate * 29) {
      let best = from + rate * 29;
      let low = Infinity;
      for (let i = from + rate * 20; i < from + rate * 29; i += step) {
        let e = 0;
        for (let k = i; k < i + step * 2; k += 4) e += y[k] * y[k];
        if (e < low) { low = e; best = i + step; }
      }
      out.push([from, best]);
      from = best;
    }
    if (y.length - from > rate) out.push([from, y.length]);
    return out;
  }

  /** @returns {Promise<Array<{w, t, end}>>} kata yang terdengar */
  /** Modelnya sudah pernah diunduh browser ini atau belum. */
  async function hasLyricModel() {
    try {
      const keys = await (await caches.open("transformers-cache")).keys();
      return keys.filter((k) => /whisper-base_timestamped.*\.onnx/.test(k.url)).length >= 2;
    } catch (_) { return false; }
  }

  async function transcribe(y, language, onProgress = () => {}, signal) {
    const audio = await to16k(y);
    const parts = cutQuiet(audio, 16000);
    const small = poolSize() <= 2;
    const files = {};
    const pool = new Pool(Math.min(parts.length, small ? 1 : 2), () => new Worker("/js/engine/lyrics-worker.js", { type: "module" }), (p) => {
      files[p.file] = p;
      const all = Object.values(files);
      const total = all.reduce((s, x) => s + x.total, 0);
      onProgress("model", Math.min(1, all.reduce((s, x) => s + x.loaded, 0) / Math.max(total, 77e6)));
    });
    const stop = new Promise((_, reject) => signal && signal.addEventListener("abort", () => reject(new DOMException("Dibatalkan", "AbortError")), { once: true }));
    try {
      return await Promise.race([stop, (async () => {
        // Worker pertama mengunduh dulu, yang lain tinggal memakai simpanan browser
        for (const w of pool.workers) await pool.send(w, "load");
        onProgress("model", 1);
        let done = 0;
        onProgress("words", 0, { done, total: parts.length });
        const found = await Promise.all(parts.map(async ([a, b]) => {
          const words = await pool.exec("words", { audio: audio.slice(a, b), at: a / 16000, language });
          onProgress("words", ++done / parts.length, { done, total: parts.length });
          return words;
        }));
        return window.KC.align.dropLoops(found.flat().sort((p, q) => p.t - q.t));
      })()]);
    } finally {
      pool.close();
    }
  }

  /**
   * Cocokkan lirik LRCLIB dengan suara lagunya.
   * @returns {Promise<null | { times, match }>} null kalau vokalnya tidak cukup jelas
   */
  async function fitLyrics(y, { synced, made }, onProgress, signal) {
    const { align, sheet } = window.KC;
    const lrc = sheet.parseLrc(synced);
    const heard = await transcribe(y, align.language(lrc.map((l) => l.text).join(" ")), onProgress, signal);
    return align.fit(lrc, heard, y.length / SR, made);
  }

  /** Kalimat kemajuan transcribe() untuk ditampilkan. */
  const listening = (stage, p, part) => {
    const { say } = window.KC;
    if (stage === "model" && p < 1) return say("Menyiapkan pendengar lirik, cukup sekali. {n}% dari 77 MB", { n: Math.round(p * 100) });
    if (part) return say("Mendengarkan vokal, {n} dari {m} bagian selesai", { n: part.done, m: part.total });
    return say("Menyiapkan model lirik");
  };

  window.KC = window.KC || {};
  window.KC.detect = { run, decode, fitLyrics, listening, hasLyricModel, transcribe, sha256, loadModels, DetectError };
})();
