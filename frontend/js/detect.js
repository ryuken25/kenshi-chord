/* =================================================================
   KENSHICHORD — DETECT
   File audio dari pengunjung → hasil analisis, semuanya di perangkat ini.
   Audio tidak pernah dikirim ke server.
   ================================================================= */

(function () {
  "use strict";

  const SR = 22050;
  const MAX_SECONDS = 15 * 60;
  const MIN_SECONDS = 5;
  const MODELS = {
    chord: { url: "/models/btc-chord-v1.onnx", bytes: 13068670 },
    beat:  { url: "/models/beat-this-small-v1.onnx", bytes: 9500000 }
  };

  class DetectError extends Error {}

  function poolSize() {
    const cores = navigator.hardwareConcurrency || 2;
    const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    return Math.max(1, Math.min(phone ? 2 : 6, cores - 1));
  }

  /** Kumpulan worker sederhana. Pekerjaan berikutnya diambil worker yang menganggur. */
  class Pool {
    constructor(size) {
      this.queue = [];
      this.pending = new Map();
      this.nextId = 1;
      this.workers = Array.from({ length: size }, () => {
        const w = new Worker("/js/engine/worker.js");
        w.busy = null;
        w.onmessage = (e) => {
          const job = this.pending.get(e.data.id);
          this.pending.delete(e.data.id);
          w.busy = null;
          if (job) e.data.error ? job.reject(new Error(e.data.error)) : job.resolve(e.data.result);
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
        this.queue.push({ op, args, resolve, reject, rank: op === "mel" ? 0 : op === "beat" ? 1 : 2 });
        this.queue.sort((a, b) => a.rank - b.rank);
        this.next();
      });
    }

    next() {
      for (const w of this.workers) {
        if (w.busy !== null || !this.queue.length) continue;
        const job = this.queue.shift();
        this.send(w, job.op, job.args).then(job.resolve, job.reject);
      }
    }

    close() { this.workers.forEach((w) => w.terminate()); }
  }

  async function fetchModel({ url, bytes }, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new DetectError("Model gagal diunduh. Cek koneksi lalu coba lagi.");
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
    const total = MODELS.chord.bytes + MODELS.beat.bytes;
    let got = 0;
    const tick = (n) => { got += n; onProgress(Math.min(1, got / total)); };
    modelCache = Promise.all([fetchModel(MODELS.chord, tick), fetchModel(MODELS.beat, tick)])
      .then(([chord, beat]) => ({ chord, beat }))
      .catch((e) => { modelCache = null; throw e; });
    return modelCache;
  }

  /** Audio apa pun yang bisa dibaca browser → mono 22.05 kHz. */
  async function decode(buffer) {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let audio;
    try {
      audio = await new Ctx(1, 1, SR).decodeAudioData(buffer);
    } catch (_) {
      throw new DetectError("File ini tidak bisa dibaca. Coba MP3, M4A, WAV, atau OGG.");
    }
    if (audio.duration > MAX_SECONDS) throw new DetectError("Lagunya terlalu panjang. Batasnya 15 menit.");
    if (audio.duration < MIN_SECONDS) throw new DetectError("Lagunya terlalu pendek. Minimal 5 detik.");
    const y = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < y.length; i++) y[i] += ch[i] / audio.numberOfChannels;
    }
    let peak = 0;
    for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
    if (peak < 1e-3) throw new DetectError("File ini tidak ada suaranya.");
    return y;
  }

  async function sha256(buffer) {
    const d = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
  }

  /** onProgress(tahap, 0..1) dengan tahap "model" | "audio" | "beat" | "chord". */
  async function run(buffer, onProgress = () => {}) {
    const [models, y] = await Promise.all([
      loadModels((p) => onProgress("model", p)),
      decode(buffer).then((v) => { onProgress("audio", 1); return v; })
    ]);
    onProgress("model", 1);
    const pool = new Pool(poolSize());
    try {
      await pool.loadAll({ y, models });
      return await window.KCAnalyze.analyze(y, (op, args) => pool.exec(op, args), onProgress);
    } finally {
      pool.close();
    }
  }

  window.KC = window.KC || {};
  window.KC.detect = { run, sha256, loadModels, DetectError };
})();
