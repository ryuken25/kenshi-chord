/* =================================================================
   KENSHICHORD — PLAYER
   Satu antarmuka untuk tiga sumber: file audio, YouTube, atau jam diam.
   Waktu lembar chord selalu mengikuti sumber yang sedang dipakai.
   ================================================================= */

(function () {
  "use strict";

  class AudioSource {
    constructor(url, onChange) {
      this.el = new Audio();
      this.el.preload = "auto";
      this.el.src = url;
      this.el.preservesPitch = true;
      for (const ev of ["play", "pause", "ended", "seeked"]) this.el.addEventListener(ev, onChange);
    }
    ready() {
      return new Promise((resolve, reject) => {
        if (this.el.readyState >= 1) return resolve();
        this.el.addEventListener("loadedmetadata", () => resolve(), { once: true });
        this.el.addEventListener("error", () => reject(new Error("File ini tidak bisa diputar.")), { once: true });
      });
    }
    get playing() { return !this.el.paused && !this.el.ended; }
    get duration() { return this.el.duration || 0; }
    time() { return this.el.currentTime; }
    play() { return this.el.play(); }
    pause() { this.el.pause(); }
    seek(t) { this.el.currentTime = t; }
    rate(r) { this.el.playbackRate = r; }
    close() { this.el.pause(); this.el.removeAttribute("src"); this.el.load(); }
  }

  /** Jam tanpa suara, untuk lagu yang filenya tidak ada di perangkat ini. */
  class SilentSource {
    constructor(duration, onChange) { this.duration = duration; this.onChange = onChange; this.at = 0; this.since = null; this.r = 1; }
    ready() { return Promise.resolve(); }
    get playing() { return this.since !== null; }
    time() {
      const t = this.at + (this.since === null ? 0 : ((performance.now() - this.since) / 1000) * this.r);
      if (t >= this.duration && this.since !== null) { this.at = this.duration; this.since = null; setTimeout(this.onChange); }
      return Math.min(t, this.duration);
    }
    play() { if (this.at >= this.duration) this.at = 0; this.since = performance.now(); this.onChange(); }
    pause() { this.at = this.time(); this.since = null; this.onChange(); }
    seek(t) { this.at = t; if (this.since !== null) this.since = performance.now(); this.onChange(); }
    rate(r) { const p = this.playing; this.at = this.time(); this.r = r; if (p) this.since = performance.now(); }
    close() { this.since = null; }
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

  /** Bunyi ketukan, dijadwalkan sedikit di depan supaya tepat waktu. */
  class Metronome {
    constructor(beats, downbeats) { this.beats = beats; this.down = new Set(downbeats); this.next = -1; this.ctx = null; }
    enable() {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
      this.next = -1;
    }
    reset() { this.next = -1; }
    tick(t, rate) {
      if (!this.ctx) return;
      if (this.next < 0) { this.next = this.beats.findIndex((b) => b >= t - 0.02); if (this.next < 0) return; }
      while (this.next < this.beats.length && this.beats[this.next] < t + 0.15 * rate) {
        this.click(this.ctx.currentTime + Math.max(0, (this.beats[this.next] - t) / rate), this.down.has(this.next));
        this.next++;
      }
    }
    click(at, strong) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = strong ? 1600 : 1050;
      g.gain.setValueAtTime(strong ? 0.35 : 0.2, at);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
      o.connect(g).connect(this.ctx.destination);
      o.start(at);
      o.stop(at + 0.06);
    }
  }

  window.KC.player = { AudioSource, SilentSource, YouTubeSource, Metronome };
})();
