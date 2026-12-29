/* =================================================================
   KENSHICHORD — PLAYER
   Satu antarmuka untuk dua sumber, yaitu synth dan YouTube.
   Waktu lembar chord selalu mengikuti sumber yang sedang dipakai.
   ================================================================= */

(function () {
  "use strict";

  // body = getaran badan kayu [hertz, ketajaman, kuat]
  const VOICE = {
    guitar: { gain: 0.3, spread: 0.014, release: 0.05, bright: 0.62, sustain: 4.5, body: [[105, 6, 0.5], [205, 8, 0.4]] },
    ukulele: { gain: 0.42, spread: 0.011, release: 0.04, bright: 0.4, sustain: 1.7, body: [[290, 6, 0.6], [520, 8, 0.35]] },
    piano: { gain: 0.42, spread: 0.002, release: 0.1 }
  };

  function resonate(out, rate, hz, q, amount) {
    const w = (2 * Math.PI * hz) / rate;
    const r = 1 - w / (2 * q);
    const c = 2 * r * Math.cos(w);
    let a = 0;
    let b = 0;
    for (let i = 0; i < out.length; i++) { const v = (1 - r) * out[i] + c * a - r * r * b; b = a; a = v; out[i] += v * amount * q; }
  }

  function level(out, buf) {
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    const end = out.length;
    const tail = Math.floor(end * 0.1);
    for (let i = 0; i < end; i++) out[i] *= (0.7 / peak) * Math.min(1, (end - i) / tail);
    return buf;
  }

  /** Tanpa "playback", tombol senyap iPhone ikut mematikan Web Audio. Mikrofon butuh "play-and-record". */
  function session(type) {
    const s = navigator.audioSession;
    if (s && !(type === "playback" && s.type === "play-and-record")) try { s.type = type; } catch (_) { /* belum didukung */ }
  }

  /**
   * Lagu dimainkan ulang oleh synth dari melodi dan chord yang tersimpan.
   * Chord bersuara sesuai alat musik yang dipilih, melodinya suling, ketukannya taiko.
   */
  class SynthSource {
    /** @param {{ duration, melody: [{t, d, n}], hits: [{t, d, notes, way, loud}], beats, downbeats, instrument }} song */
    constructor(song, onChange) {
      this.duration = song.duration;
      this.onChange = onChange;
      this.at = 0;
      this.started = null;
      this.r = 1;
      this.parts = { melody: true, chords: true, beats: false, click: false };
      this.lead = "flute";      // suara melodi, bisa juga nama alat musik
      this.shift = 0;
      this.setSong(song);
    }

    setSong(song) {
      const down = new Set(song.downbeats);
      this.instrument = song.instrument;
      this.events = [
        ...song.melody.map((x) => ({ ...x, part: "melody" })),
        ...song.hits.map((x) => ({ ...x, part: "chords" })),
        ...song.beats.flatMap((t, i) => [{ t, part: "beats", strong: down.has(i) }, { t, part: "click", strong: down.has(i) }])
      ].sort((a, b) => a.t - b.t);
    }

    ready() { return Promise.resolve(); }
    get playing() { return this.started !== null; }

    /** Waktu yang sedang terdengar. Speaker bluetooth bisa telat seperempat detik. */
    time() {
      const t = this.clock();
      return this.started === null ? t : Math.max(this.from, t - Math.min(0.5, this.ctx.outputLatency || 0) * this.r);
    }

    clock() {
      if (this.started === null) return this.at;
      const t = this.at + Math.max(0, this.ctx.currentTime - this.started) * this.r;
      if (t >= this.duration) { this.halt(this.duration); setTimeout(this.onChange); return this.duration; }
      return t;
    }

    /** Harus dipanggil dari sentuhan orangnya, kalau tidak browser menahan suaranya. */
    async wake() {
      session("playback");
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const squash = this.ctx.createDynamicsCompressor();
        squash.connect(this.ctx.destination);
        this.out = this.ctx.createGain();
        this.out.gain.value = 1.3;
        this.out.connect(squash);
        this.echo = this.room();
        // Telepon masuk atau layar terkunci menghentikan suara di iPhone, jadi lagunya ikut dijeda
        this.ctx.onstatechange = () => { if (this.playing && this.ctx.state !== "running") this.pause(); };
      }
      if (this.ctx.state !== "running") await this.ctx.resume();
    }

    async play() {
      await this.wake();
      if (this.playing) return;
      if (this.at >= this.duration - 0.05) this.at = 0;
      this.begin();
      this.onChange();
    }

    /** Ruang kecil supaya suaranya tidak kering. */
    room() {
      const { ctx } = this;
      const len = Math.floor(ctx.sampleRate * 1.4);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
      }
      const conv = ctx.createConvolver();
      conv.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.16;
      conv.connect(g).connect(this.out);
      return conv;
    }

    /** Bunyikan satu chord di luar lagu, untuk tombol dengar. */
    async pluck(notes, instrument) {
      await this.wake();
      if (this.solo) { const old = this.solo; old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); setTimeout(() => old.disconnect(), 300); }
      this.solo = this.ctx.createGain();
      this.solo.connect(this.out);
      this.solo.connect(this.echo);
      this.chord({ notes, way: 1, loud: 1 }, this.ctx.currentTime + 0.02, 2.6, instrument, this.solo, 0.045);
    }

    begin() {
      this.bus = this.ctx.createGain();
      this.bus.connect(this.out);
      this.bus.connect(this.echo);
      this.started = this.ctx.currentTime + 0.06;
      this.from = this.at;
      this.next = this.events.findIndex((e) => e.t >= this.at - 0.01);
      if (this.next < 0) this.next = this.events.length;
      // Chord atau nada yang sudah berbunyi sebelum titik mulai ikut dibunyikan
      for (const part of ["chords", "melody"]) {
        const held = this.events.slice(0, this.next).reverse().find((e) => e.part === part);
        const left = held ? held.t + held.d - this.at : 0;
        if (left > 0.15) this.sound({ ...held, t: this.at, d: left });
      }
      this.timer = setInterval(() => this.fill(), 60);
      this.fill();
    }

    /** Jadwalkan sedikit di depan. Timer browser boleh telat, bunyinya tidak. */
    fill() {
      // Tab di belakang layar cuma dibangunkan sekali per detik
      const until = this.clock() + (document.hidden ? 2.5 : 0.9) * this.r;
      while (this.started !== null && this.next < this.events.length && this.events[this.next].t < until) this.sound(this.events[this.next++]);
    }

    halt(at) {
      if (this.started === null) return;
      this.at = at;
      this.started = null;
      clearInterval(this.timer);
      const { bus, ctx } = this;
      bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      setTimeout(() => bus.disconnect(), 200);
    }

    pause() { this.halt(this.clock()); this.onChange(); }
    seek(t) { const on = this.playing; if (on) this.halt(t); this.at = t; if (on) this.begin(); this.onChange(); }
    /** Terapkan perubahan (kecepatan, nada, bagian yang bunyi) tanpa menghentikan lagu. */
    change(fn) { const on = this.playing; if (on) this.halt(this.clock()); fn(); if (on) this.begin(); }
    rate(r) { this.change(() => { this.r = r; }); }
    close() { this.halt(0); if (this.ctx) this.ctx.close(); }

    sound(e) {
      if (!this.parts[e.part]) return;
      const at = Math.max(this.ctx.currentTime, this.started + (e.t - this.at) / this.r);
      if (e.part === "beats") return this.taiko(at, e.strong);
      if (e.part === "click") return click(this.ctx, this.bus, at, e.strong);
      const long = e.d / this.r;
      if (e.part === "melody") {
        if (this.lead === "flute") return this.flute(at, long, e.n + this.shift);
        return this.chord({ notes: [e.n + this.shift], way: 1, loud: 1.5 }, at, long, this.lead, this.bus);
      }
      this.chord(e, at, long, this.instrument, this.bus);
    }

    flute(at, d, n) {
      const { ctx } = this;
      const f = 440 * 2 ** ((n - 69) / 12);
      const g = ctx.createGain();
      const end = at + Math.max(0.12, d);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.26, at + 0.05);
      g.gain.setTargetAtTime(0.2, at + 0.08, 0.2);
      g.gain.setTargetAtTime(0, end - 0.04, 0.035);
      g.connect(this.bus);
      const bend = ctx.createGain();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.1;
      bend.gain.setValueAtTime(0, at);
      bend.gain.linearRampToValueAtTime(f * 0.007, at + 0.5);
      lfo.connect(bend);
      for (const [mult, vol] of [[1, 1], [2, 0.22], [3, 0.09]]) {
        const o = ctx.createOscillator();
        const v = ctx.createGain();
        v.gain.value = vol;
        o.frequency.setValueAtTime(f * mult * 0.985, at);
        o.frequency.exponentialRampToValueAtTime(f * mult, at + 0.06);
        bend.connect(o.frequency);
        o.connect(v).connect(g);
        o.start(at);
        o.stop(end + 0.25);
      }
      lfo.start(at);
      lfo.stop(end + 0.25);
    }

    chord(e, at, d, instrument, bus, spread) {
      const voice = VOICE[instrument];
      // Genjrengan naik biasanya cuma kena senar atas
      const notes = e.way < 0 ? [...e.notes].reverse().slice(0, 4) : e.notes;
      const gap = spread || voice.spread;
      notes.forEach((n, k) => {
        const src = this.ctx.createBufferSource();
        src.buffer = this.note(instrument, n);
        const g = this.ctx.createGain();
        const from = at + k * gap;
        g.gain.setValueAtTime(voice.gain * e.loud, from);
        g.gain.setTargetAtTime(0, at + d, voice.release);
        src.connect(g).connect(bus);
        src.start(from);
        src.stop(Math.max(from, at + d) + voice.release * 6);
      });
    }

    /** Tiap nada dihitung sekali lalu disimpan selama halaman terbuka. */
    note(instrument, n) {
      this.notes = this.notes || new Map();
      const id = instrument + n;
      if (!this.notes.has(id)) this.notes.set(id, instrument === "piano" ? this.hammer(n) : this.string(n, VOICE[instrument]));
      return this.notes.get(id);
    }

    /** Senar petik Karplus-Strong. */
    string(n, { bright, sustain, body }) {
      const rate = this.ctx.sampleRate;
      const f = 440 * 2 ** ((n - 69) / 12);
      const total = rate / f - 0.5;
      const len = Math.floor(total);
      const frac = total - len;
      const buf = this.ctx.createBuffer(1, Math.floor(rate * 3), rate);
      const out = buf.getChannelData(0);
      const line = new Float32Array(len + 1);
      let low = 0;
      for (let i = 0; i <= len; i++) { low += ((Math.random() * 2 - 1) - low) * bright; line[i] = low; }
      // Dawai tidak meredam simpangan tetap, jadi rata-ratanya dibuang dulu. Tanpa ini nada tinggi kadang nyaris hilang
      // Sampel pertama cuma terpakai sebagian (frac), jadi bobotnya juga segitu
      let mean = (line[0] * frac) / (len + frac);
      for (let i = 1; i <= len; i++) mean += line[i] / (len + frac);
      for (let i = 0; i <= len; i++) line[i] -= mean;
      const keep = Math.pow(0.001, 1 / (f * sustain));
      let last = 0;
      for (let i = 0, p = 0; i < out.length; i++) {
        const q = p === len ? 0 : p + 1;
        const v = line[p] * frac + line[q] * (1 - frac);
        out[i] = line[p];
        line[p] = keep * 0.5 * (v + last);
        last = v;
        p = q;
      }
      // Senar dipetik di seperlima panjangnya, jadi sebagian nada atas hilang
      const pick = Math.round(total / 5);
      for (let i = out.length - 1; i >= pick; i--) out[i] -= 0.7 * out[i - pick];
      // Badan kayunya ikut bergetar
      for (const [hz, q, amount] of body) resonate(out, rate, hz, q, amount);
      return level(out, buf);
    }

    /** Senar piano. Nada atasnya sedikit melar dan padam lebih cepat. */
    hammer(n) {
      const rate = this.ctx.sampleRate;
      const f = 440 * 2 ** ((n - 69) / 12);
      const buf = this.ctx.createBuffer(1, Math.floor(rate * 3), rate);
      const out = buf.getChannelData(0);
      const hold = 1.7 * 2 ** ((60 - n) / 24);
      for (let k = 1; k <= 10; k++) {
        const hz = f * k * Math.sqrt(1 + 0.0004 * k * k);
        if (hz > 9000) break;
        const amp = Math.abs(Math.sin((Math.PI * k) / 8)) / k ** 1.15;
        // Osilator berputar, jauh lebih murah daripada sin per sampel
        for (const [detune, share, slow] of [[-0.0004, 0.6, 0.45], [0.0005, 0.4, 1.5]]) {
          const w = (2 * Math.PI * hz * (1 + detune)) / rate;
          const c = 2 * Math.cos(w);
          const fade = Math.exp(-(1 + 0.45 * k) / (hold * slow * rate));
          let a = 0;
          let b = Math.sin(w) * amp * share;
          for (let i = 0; i < out.length; i++) { out[i] += a; const next = c * fade * b - fade * fade * a; a = b; b = next; }
        }
      }
      let thud = 0;
      const soft = Math.floor(rate * 0.004);
      for (let i = 0; i < rate * 0.03; i++) { thud += ((Math.random() * 2 - 1) - thud) * 0.08; out[i] = out[i] * Math.min(1, i / soft) + thud * 0.5 * Math.exp(-i / (rate * 0.008)); }
      return level(out, buf);
    }

    taiko(at, strong) {
      const { ctx } = this;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(strong ? 150 : 320, at);
      o.frequency.exponentialRampToValueAtTime(strong ? 58 : 210, at + 0.12);
      g.gain.setValueAtTime(strong ? 0.8 : 0.22, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + (strong ? 0.32 : 0.1));
      o.connect(g).connect(this.bus);
      o.start(at);
      o.stop(at + 0.35);
    }
  }

  /** Bunyi metronom, ketukan pertama lebih tinggi. */
  function click(ctx, out, at, strong) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.value = strong ? 1760 : 1175;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(strong ? 0.55 : 0.34, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 0.08);
  }

  /** Metronom di luar synth, untuk hitungan masuk dan untuk menemani video. */
  class Clicker {
    constructor(beats, downbeats) { this.beats = beats; this.down = new Set(downbeats); }

    /** Harus dipanggil dari sentuhan orangnya. */
    async wake() {
      session("playback");
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state !== "running") await this.ctx.resume();
    }

    /** Hitung masuk. @returns {Promise<boolean>} false kalau dibatalkan */
    async count(n, gap, onBeat) {
      this.stop();
      await this.wake();
      const from = this.ctx.currentTime + 0.08;
      const bus = this.open();
      for (let i = 0; i < n; i++) click(this.ctx, bus, from + i * gap, i === 0);
      return new Promise((resolve) => {
        let said = -1;
        this.cancel = () => { clearInterval(tick); this.cancel = null; resolve(false); };
        const tick = setInterval(() => {
          const i = Math.floor((this.ctx.currentTime - from) / gap);
          if (i >= n) { clearInterval(tick); this.cancel = null; resolve(true); } else if (i > said) { said = i; onBeat(i + 1); }
        }, 15);
      });
    }

    /** Ikuti sumber yang sedang jalan. */
    follow(source, rate) {
      this.stop();
      const bus = this.open();
      let done = -1;
      this.timer = setInterval(() => {
        if (!source.playing) return;
        const t = source.time();
        while (done + 1 < this.beats.length && this.beats[done + 1] < t - 0.05) done++;
        if (done >= 0 && this.beats[done] > t + 0.5) done = -1;      // lagunya dimundurkan
        while (done + 1 < this.beats.length && this.beats[done + 1] < t + 0.15 * rate) {
          done++;
          click(this.ctx, bus, Math.max(this.ctx.currentTime, this.ctx.currentTime + (this.beats[done] - t) / rate), this.down.has(done));
        }
      }, 40);
    }

    open() { this.bus = this.ctx.createGain(); this.bus.connect(this.ctx.destination); return this.bus; }
    stop() {
      clearInterval(this.timer);
      if (this.cancel) this.cancel();
      if (this.bus) { this.bus.disconnect(); this.bus = null; }
    }
  }

  let ytApi = null;
  function loadYouTube() {
    if (!ytApi) {
      ytApi = new Promise((resolve, reject) => {
        window.onYouTubeIframeAPIReady = () => resolve(window.YT);
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = () => { ytApi = null; reject(new Error(window.KC.say("Pemutar YouTube gagal dimuat."))); };
        document.head.append(s);
      });
    }
    return ytApi;
  }

  /** offset = detik di video saat lagu versi file mulai. */
  class YouTubeSource {
    constructor(box, videoId, offset, onChange, onFail) {
      this.offset = offset;
      this.onChange = onChange;
      this.last = 0;
      this.stamp = 0;
      this.r = 1;
      const mount = document.createElement("div");
      box.replaceChildren(mount);
      this.wait = loadYouTube().then((YT) => new Promise((resolve, reject) => {
        this.p = new YT.Player(mount, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          playerVars: { playsinline: 1, rel: 0 },
          events: {
            onReady: () => resolve(),
            onError: () => {
              const e = new Error(window.KC.say("Video YouTube ini tidak bisa diputar di sini."));
              reject(e);
              onFail(e);
            },
            onStateChange: () => { this.stamp = 0; onChange(); }
          }
        });
      }));
    }
    ready() { return this.wait; }
    get playing() { return !!this.p && this.p.getPlayerState && this.p.getPlayerState() === 1; }
    get ended() { return !!this.p && this.p.getPlayerState && this.p.getPlayerState() === 0; }
    get duration() { return this.p && this.p.getDuration ? this.p.getDuration() - this.offset : 0; }
    time() {
      // getCurrentTime cuma berubah beberapa kali per detik, jadi diperhalus di antaranya
      const raw = this.p.getCurrentTime() || 0;
      const now = performance.now();
      if (raw !== this.last || !this.stamp) { this.last = raw; this.stamp = now; }
      const extra = this.playing ? Math.min(0.6, ((now - this.stamp) / 1000) * this.r) : 0;
      return Math.max(0, raw + extra - this.offset);
    }
    play() { this.p.playVideo(); }
    pause() { this.p.pauseVideo(); }
    seek(t) { this.p.seekTo(Math.max(0, t + this.offset), true); this.stamp = 0; this.onChange(); }
    rate(r) { this.r = r; this.p.setPlaybackRate(r); }
    close() { try { this.p.destroy(); } catch (_) { /* belum siap */ } }
  }

  window.KC.player = { SynthSource, YouTubeSource, Clicker, session };
})();
