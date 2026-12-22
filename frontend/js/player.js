/* =================================================================
   KENSHICHORD — PLAYER
   Satu antarmuka untuk dua sumber, yaitu synth dan YouTube.
   Waktu lembar chord selalu mengikuti sumber yang sedang dipakai.
   ================================================================= */

(function () {
  "use strict";

  /**
   * Lagu dimainkan ulang oleh synth dari melodi dan chord yang tersimpan.
   * Melodi bersuara seperti suling, chord seperti koto, ketukan seperti taiko.
   */
  class SynthSource {
    /** @param {{ duration, melody, chords: [{start, end, notes}], beats, downbeats }} song */
    constructor(song, onChange) {
      this.duration = song.duration;
      this.onChange = onChange;
      this.at = 0;
      this.started = null;
      this.r = 1;
      this.parts = { melody: true, chords: true, beats: false };
      this.shift = 0;
      this.setSong(song);
    }

    setSong(song) {
      const ev = [];
      for (const [t, d, n] of song.melody || []) ev.push({ t, d, n, part: "melody" });
      const down = new Set(song.downbeats);
      song.beats.forEach((t, i) => ev.push({ t, part: "beats", strong: down.has(i) }));
      // Chord dipetik di awal, lalu diulang tiap awal bar
      const starts = song.downbeats.map((i) => song.beats[i]);
      for (const c of song.chords) {
        const at = [c.start, ...starts.filter((t) => t > c.start + 0.3 && t < c.end - 0.3)];
        at.forEach((t, k) => ev.push({ t, d: Math.min(3.5, (at[k + 1] || c.end) - t + 0.4), notes: c.notes, part: "chords" }));
      }
      this.events = ev.sort((a, b) => a.t - b.t);
    }

    ready() { return Promise.resolve(); }
    get playing() { return this.started !== null; }

    time() {
      if (this.started === null) return this.at;
      const t = this.at + Math.max(0, this.ctx.currentTime - this.started) * this.r;
      if (t >= this.duration) { this.halt(this.duration); setTimeout(this.onChange); return this.duration; }
      return t;
    }

    async play() {
      if (!this.ctx) {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const squash = this.ctx.createDynamicsCompressor();
        squash.connect(this.ctx.destination);
        this.out = this.ctx.createGain();
        this.out.gain.value = 1.3;
        this.out.connect(squash);
        this.echo = this.room();
      }
      if (this.ctx.state !== "running") await this.ctx.resume();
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

    begin() {
      this.bus = this.ctx.createGain();
      this.bus.connect(this.out);
      this.bus.connect(this.echo);
      this.started = this.ctx.currentTime + 0.06;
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
      const until = this.time() + 0.9 * this.r;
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

    pause() { this.halt(this.time()); this.onChange(); }
    seek(t) { const on = this.playing; if (on) this.halt(t); this.at = t; if (on) this.begin(); this.onChange(); }
    /** Terapkan perubahan (kecepatan, nada, bagian yang bunyi) tanpa menghentikan lagu. */
    change(fn) { const on = this.playing; if (on) this.halt(this.time()); fn(); if (on) this.begin(); }
    rate(r) { this.change(() => { this.r = r; }); }
    close() { this.halt(0); if (this.ctx) this.ctx.close(); }

    sound(e) {
      if (!this.parts[e.part]) return;
      const at = Math.max(this.ctx.currentTime, this.started + (e.t - this.at) / this.r);
      if (e.part === "beats") return this.taiko(at, e.strong);
      const long = e.d / this.r;
      if (e.part === "melody") return this.flute(at, long, e.n + this.shift);
      e.notes.forEach((n, k) => this.koto(at + k * 0.028, Math.max(1.2, long), n + this.shift, k === 0 ? 0.5 : 0.3));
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

    koto(at, d, n, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.string(n);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, at);
      g.gain.setTargetAtTime(0, at + d, 0.12);
      src.connect(g).connect(this.bus);
      src.start(at);
      src.stop(at + d + 0.7);
    }

    /** Senar petik Karplus-Strong, dihitung sekali per nada. */
    string(n) {
      this.strings = this.strings || new Map();
      if (this.strings.has(n)) return this.strings.get(n);
      const rate = this.ctx.sampleRate;
      const f = 440 * 2 ** ((n - 69) / 12);
      const total = rate / f - 0.5;
      const len = Math.floor(total);
      const frac = total - len;
      const buf = this.ctx.createBuffer(1, Math.floor(rate * 3), rate);
      const out = buf.getChannelData(0);
      const line = new Float32Array(len + 1);
      let low = 0;
      for (let i = 0; i <= len; i++) { low += ((Math.random() * 2 - 1) - low) * 0.55; line[i] = low; }
      const keep = Math.pow(0.001, 1 / (f * 4.5));
      let last = 0;
      for (let i = 0, p = 0; i < out.length; i++) {
        const q = p === len ? 0 : p + 1;
        const v = line[p] * frac + line[q] * (1 - frac);
        out[i] = line[p];
        line[p] = keep * 0.5 * (v + last);
        last = v;
        p = q;
      }
      let peak = 0;
      for (const v of out) peak = Math.max(peak, Math.abs(v));
      for (let i = 0; i < out.length; i++) out[i] *= 0.6 / peak;
      this.strings.set(n, buf);
      return buf;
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

  let ytApi = null;
  function loadYouTube() {
    if (!ytApi) {
      ytApi = new Promise((resolve, reject) => {
        window.onYouTubeIframeAPIReady = () => resolve(window.YT);
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = () => { ytApi = null; reject(new Error("Pemutar YouTube gagal dimuat.")); };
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
              const e = new Error("Video YouTube ini tidak bisa diputar di sini.");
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

  window.KC.player = { SynthSource, YouTubeSource };
})();
