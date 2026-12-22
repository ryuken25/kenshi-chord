/* =================================================================
   KENSHICHORD — ENGINE / DSP
   FFT, constant-Q (fitur BTC) dan log-mel (fitur Beat This!).
   Dipakai di Web Worker (importScripts) dan di Node (require) untuk tes.
   Hasilnya harus cocok dengan librosa.cqt dan torchaudio MelSpectrogram,
   karena kedua model dilatih dengan fitur itu.
   ================================================================= */

(function (root) {
  "use strict";

  const SR = 22050;

  /** FFT kompleks radix-2 in-place dengan tabel yang dipakai ulang. */
  class FFT {
    constructor(n) {
      this.n = n;
      this.cos = new Float64Array(n / 2);
      this.sin = new Float64Array(n / 2);
      for (let i = 0; i < n / 2; i++) {
        this.cos[i] = Math.cos((2 * Math.PI * i) / n);
        this.sin[i] = Math.sin((2 * Math.PI * i) / n);
      }
      const bits = Math.log2(n);
      this.rev = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        this.rev[i] = (this.rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
      }
    }

    transform(re, im) {
      const { n, rev, cos, sin } = this;
      for (let i = 0; i < n; i++) {
        const j = rev[i];
        if (j > i) {
          let t = re[i]; re[i] = re[j]; re[j] = t;
          t = im[i]; im[i] = im[j]; im[j] = t;
        }
      }
      for (let size = 2; size <= n; size <<= 1) {
        const half = size >> 1;
        const step = n / size;
        for (let start = 0; start < n; start += size) {
          for (let k = 0, t = 0; k < half; k++, t += step) {
            const a = start + k;
            const b = a + half;
            const wr = cos[t];
            const wi = -sin[t];
            const xr = re[b] * wr - im[b] * wi;
            const xi = re[b] * wi + im[b] * wr;
            re[b] = re[a] - xr; im[b] = im[a] - xi;
            re[a] += xr; im[a] += xi;
          }
        }
      }
    }
  }

  /* ====================== CONSTANT-Q ====================== */
  const CQT = { bins: 144, perOctave: 24, fmin: 32.70319566257483, hop: 2048, nfft: 32768 };

  let cqtKernel = null;

  /** Filter konstan-Q di domain frekuensi, disimpan jarang (sparse). */
  function getCqtKernel() {
    if (cqtKernel) return cqtKernel;
    const { bins, perOctave, fmin, nfft } = CQT;
    const fft = new FFT(nfft);
    const r = Math.pow(2, 1 / perOctave);
    const alpha = (r * r - 1) / (r * r + 1);
    const rows = [];
    for (let b = 0; b < bins; b++) {
      const freq = fmin * Math.pow(2, b / perOctave);
      const length = SR / (alpha * freq);
      const from = Math.floor(-length / 2);
      const to = Math.floor(length / 2);
      const n = to - from;
      const re = new Float64Array(nfft);
      const im = new Float64Array(nfft);
      const win = new Float64Array(n);
      let sum = 0;
      for (let i = 0; i < n; i++) {
        win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        sum += win[i];
      }
      // Norm L1 lalu skala akar panjang filter, seperti librosa (scale=True)
      const gain = Math.sqrt(length) / sum / nfft;
      for (let i = 0; i < n; i++) {
        const t = from + i;
        const ph = (2 * Math.PI * freq * t) / SR;
        const at = (t + nfft) % nfft;
        re[at] = win[i] * Math.cos(ph) * gain;
        im[at] = win[i] * Math.sin(ph) * gain;
      }
      fft.transform(re, im);
      let max = 0;
      for (let k = 0; k <= nfft / 2; k++) max = Math.max(max, Math.hypot(re[k], im[k]));
      let lo = nfft / 2;
      let hi = 0;
      for (let k = 0; k <= nfft / 2; k++) {
        if (Math.hypot(re[k], im[k]) > max * 1e-4) { if (k < lo) lo = k; hi = k; }
      }
      rows.push({ lo, re: Float64Array.from(re.subarray(lo, hi + 1)), im: Float64Array.from(im.subarray(lo, hi + 1)) });
    }
    cqtKernel = { fft, rows };
    return cqtKernel;
  }

  /**
   * |CQT| untuk frame `from` sampai `to` (eksklusif, jumlahnya genap).
   * Ujung lagu dipantulkan (reflect), sama seperti librosa versi pelatihan BTC.
   * Mengembalikan Float32Array [(to - from) * bins].
   */
  function cqtFrames(y, from, to) {
    const { fft, rows } = getCqtKernel();
    const { bins, hop, nfft } = CQT;
    const out = new Float32Array((to - from) * bins);
    const half = nfft / 2;
    const last = y.length - 1;
    const sample = (i) => {
      if (i < 0) i = -i;
      if (i > last) i = 2 * last - i;
      return i >= 0 && i <= last ? y[i] : 0;
    };
    const re = new Float64Array(nfft);
    const im = new Float64Array(nfft);
    const top = Math.max(...rows.map((r) => r.lo + r.re.length));
    const ar = new Float64Array(top), ai = new Float64Array(top);
    const br = new Float64Array(top), bi = new Float64Array(top);
    // Dua frame real sekaligus dalam satu FFT kompleks
    for (let f = from; f < to; f += 2) {
      for (let i = 0; i < nfft; i++) {
        const t = i < half ? i : i - nfft;
        re[i] = sample(f * hop + t);
        im[i] = sample((f + 1) * hop + t);
      }
      fft.transform(re, im);
      for (let k = 0; k < top; k++) {
        const m = (nfft - k) % nfft;
        ar[k] = (re[k] + re[m]) / 2; ai[k] = (im[k] - im[m]) / 2;
        br[k] = (im[k] + im[m]) / 2; bi[k] = (re[m] - re[k]) / 2;
      }
      const at = (f - from) * bins;
      for (let b = 0; b < bins; b++) {
        const { lo, re: kr, im: ki } = rows[b];
        let sar = 0, sai = 0, sbr = 0, sbi = 0;
        for (let j = 0, k = lo; j < kr.length; j++, k++) {
          sar += ar[k] * kr[j] + ai[k] * ki[j]; sai += ai[k] * kr[j] - ar[k] * ki[j];
          sbr += br[k] * kr[j] + bi[k] * ki[j]; sbi += bi[k] * kr[j] - br[k] * ki[j];
        }
        out[at + b] = Math.sqrt(sar * sar + sai * sai);
        if (f + 1 < to) out[at + bins + b] = Math.sqrt(sbr * sbr + sbi * sbi);
      }
    }
    return out;
  }

  /* ====================== LOG-MEL ====================== */
  const MEL = { nfft: 1024, hop: 441, mels: 128, fmin: 30, fmax: 11000, fps: 50 };

  function hzToMel(f) {
    return f >= 1000 ? 15 + Math.log(f / 1000) / (Math.log(6.4) / 27) : f / (200 / 3);
  }
  function melToHz(m) {
    return m >= 15 ? 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)) : (200 / 3) * m;
  }

  /** Log-mel [frames * 128] yang diharapkan Beat This!. */
  function logMel(y) {
    const { nfft, hop, mels, fmin, fmax } = MEL;
    const fft = new FFT(nfft);
    const half = nfft / 2;
    const frames = Math.floor(y.length / hop) + 1;
    const out = new Float32Array(frames * mels);

    const lo = hzToMel(fmin);
    const hi = hzToMel(fmax);
    const pts = Array.from({ length: mels + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (mels + 1)));
    const filters = [];
    for (let m = 0; m < mels; m++) {
      const w = [];
      let start = -1;
      for (let k = 0; k <= half; k++) {
        const f = (k * SR) / nfft;
        const v = Math.max(0, Math.min((f - pts[m]) / (pts[m + 1] - pts[m]), (pts[m + 2] - f) / (pts[m + 2] - pts[m + 1])));
        if (v > 0) { if (start < 0) start = k; w.push(v); }
      }
      filters.push({ start: Math.max(0, start), w });
    }

    const win = Float64Array.from({ length: nfft }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nfft));
    const norm = 1 / Math.sqrt(nfft);
    const re = new Float64Array(nfft);
    const im = new Float64Array(nfft);
    const last = y.length - 1;
    const sample = (i) => {
      if (i < 0) i = -i;
      if (i > last) i = 2 * last - i;
      return i >= 0 && i <= last ? y[i] : 0;
    };
    const magA = new Float64Array(half + 1);
    const magB = new Float64Array(half + 1);
    const write = (f, mag) => {
      for (let m = 0; m < mels; m++) {
        const { start, w } = filters[m];
        let s = 0;
        for (let j = 0; j < w.length; j++) s += w[j] * mag[start + j];
        out[f * mels + m] = Math.log1p(1000 * s);
      }
    };
    for (let f = 0; f < frames; f += 2) {
      for (let i = 0; i < nfft; i++) {
        re[i] = sample(f * hop - half + i) * win[i];
        im[i] = sample((f + 1) * hop - half + i) * win[i];
      }
      fft.transform(re, im);
      for (let k = 0; k <= half; k++) {
        const m = (nfft - k) % nfft;
        magA[k] = Math.hypot(re[k] + re[m], im[k] - im[m]) * 0.5 * norm;
        magB[k] = Math.hypot(im[k] + im[m], re[m] - re[k]) * 0.5 * norm;
      }
      write(f, magA);
      if (f + 1 < frames) write(f + 1, magB);
    }
    return { data: out, frames };
  }

  const api = { SR, CQT, MEL, FFT, cqtFrames, logMel };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KCDsp = api;
})(typeof self !== "undefined" ? self : globalThis);
