/* =================================================================
   KENSHICHORD — ENGINE / ANALYZE
   Audio mono 22.05 kHz → { bpm, key, time_sig, beats, downbeats, chords }.
   Model chord: BTC-ISMIR19 (170 label). Model ketukan: Beat This! small.
   Tidak menyentuh DOM, jadi bisa jalan di Web Worker dan di Node.
   ================================================================= */

(function (root) {
  "use strict";

  const dsp = typeof module !== "undefined" && module.exports ? require("./dsp.js") : root.KCDsp;

  const ANALYSIS_VERSION = 1;

  /* ====================== LABEL ====================== */
  const QUALITIES = ["m", "", "dim", "aug", "m6", "6", "m7", "mM7", "maj7", "7", "dim7", "m7b5", "sus2", "sus4"];
  const LABELS = 170;
  const LABEL_X = 168;        // "ada bunyi tapi bukan chord yang dikenal"
  const LABEL_N = 169;        // "tidak ada chord"
  const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const FLAT_KEYS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"]);

  // Rata-rata dan simpangan fitur dari checkpoint btc_model_large_voca.pt
  const BTC = { mean: -2.2279878897355596, std: 1.7191329394436938, steps: 108, bins: 144 };
  const BEAT = { chunk: 1000, border: 6 };

  // Biaya pindah chord antar ketukan. Lebih murah di ketukan pertama bar.
  const SWITCH_COST = 4;
  const SWITCH_COST_DOWNBEAT = 2;

  function chordName(label, preferFlat) {
    if (label >= LABEL_X) return "N";
    const names = preferFlat ? FLAT : SHARP;
    return names[Math.floor(label / 14)] + QUALITIES[label % 14];
  }

  /* ====================== KETUKAN ====================== */
  async function runBeats(y, exec, onStep) {
    const { data, frames } = await exec("mel", {});
    const mels = dsp.MEL.mels;
    const { chunk, border } = BEAT;
    const starts = [];
    for (let s = -border; s < frames - border; s += chunk - 2 * border) starts.push(s);
    if (frames > chunk - 2 * border) starts[starts.length - 1] = frames - (chunk - border);
    let done = 0;
    const parts = await Promise.all(starts.map(async (s) => {
      const input = new Float32Array(chunk * mels);
      const a = Math.max(0, s);
      const b = Math.min(frames, s + chunk);
      input.set(data.subarray(a * mels, b * mels), (a - s) * mels);
      const out = await exec("beat", { input });
      onStep(++done / starts.length);
      return out;
    }));
    const beat = new Float32Array(frames).fill(-1000);
    const down = new Float32Array(frames).fill(-1000);
    // Dari belakang ke depan, supaya potongan awal yang menang di daerah tumpang tindih
    for (let c = starts.length - 1; c >= 0; c--) {
      for (let i = border; i < chunk - border; i++) {
        const f = starts[c] + i;
        if (f < 0 || f >= frames) continue;
        beat[f] = parts[c].beat[i];
        down[f] = parts[c].down[i];
      }
    }
    return pickBeats(beat, down);
  }

  function peaks(x) {
    const found = [];
    for (let i = 0; i < x.length; i++) {
      if (x[i] <= 0) continue;
      let top = true;
      for (let j = Math.max(0, i - 3); j <= Math.min(x.length - 1, i + 3); j++) if (x[j] > x[i]) { top = false; break; }
      if (!top) continue;
      const prev = found[found.length - 1];
      if (prev && i - prev.at <= 1) { prev.n++; prev.at += (i - prev.at) / prev.n; }
      else found.push({ at: i, n: 1 });
    }
    return found.map((p) => p.at / dsp.MEL.fps);
  }

  function pickBeats(beat, down) {
    const beats = peaks(beat);
    const downbeats = new Set();
    for (const d of peaks(down)) {
      let best = -1;
      for (let i = 0; i < beats.length; i++) if (best < 0 || Math.abs(beats[i] - d) < Math.abs(beats[best] - d)) best = i;
      if (best >= 0) downbeats.add(best);
    }
    return { beats, downbeats: [...downbeats].sort((a, b) => a - b) };
  }

  const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };

  /**
   * Ketukan di tengah lagu yang terlewat diisi, lalu grid diperpanjang ke awal
   * dan akhir lagu. Lagu tanpa ketukan jelas memakai grid setengah detik.
   */
  function buildGrid(found, duration) {
    let { beats, downbeats } = found;
    if (beats.length < 8) {
      beats = [];
      for (let t = 0; t < duration; t += 0.5) beats.push(t);
      return { beats, downbeats: beats.map((_, i) => i).filter((i) => i % 4 === 0), perBar: 4, bpm: null };
    }
    const step = median(beats.slice(1).map((t, i) => t - beats[i]));
    const downTimes = new Set(downbeats.map((i) => beats[i]));
    const filled = [];
    beats.forEach((t, i) => {
      if (i > 0) {
        const gap = t - beats[i - 1];
        const missing = Math.round(gap / step) - 1;
        for (let k = 1; k <= missing; k++) filled.push(beats[i - 1] + (gap * k) / (missing + 1));
      }
      filled.push(t);
    });
    const lead = [];
    for (let t = filled[0] - step; t > -step * 0.25; t -= step) lead.unshift(Math.max(0, t));
    for (let t = filled[filled.length - 1] + step; t < duration - step * 0.5; t += step) filled.push(t);
    const all = [...lead, ...filled];

    const marked = all.map((t, i) => (downTimes.has(t) ? i : -1)).filter((i) => i >= 0);
    const counts = {};
    for (let i = 1; i < marked.length; i++) { const n = marked[i] - marked[i - 1]; if (n >= 2 && n <= 7) counts[n] = (counts[n] || 0) + 1; }
    const perBar = Number(Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]) || 4;

    const isDown = new Set(marked);
    const bars = layBars(all.length, perBar, (i) => (isDown.has(i) ? 1 : -0.35));
    // Waktu ketukan dibulatkan per 20 ms, jadi tempo dihitung dari rentang delapan ketukan
    const span = Math.min(8, filled.length - 1);
    const bpm = (60 * span) / median(filled.slice(span).map((t, i) => t - filled[i]));
    // 6/8 yang sangat cepat sebenarnya 3/4 yang terhitung dua kali lipat
    if (perBar === 6 && bpm > 150) return halve(all, bars, bpm);
    return { beats: all, downbeats: bars, perBar, bpm };
  }

  /**
   * Susun garis bar yang teratur. Panjang bar boleh menyimpang dari perBar,
   * tapi hanya kalau penanda dari model cukup kuat untuk menutup dendanya.
   */
  function layBars(count, perBar, score) {
    const best = new Float64Array(count).fill(-Infinity);
    const from = new Int32Array(count).fill(-1);
    for (let i = 0; i < count; i++) {
      // Birama gantung di awal lagu
      if (i < perBar) best[i] = score(i) - (i === 0 ? 0 : 0.2);
      for (let len = 1; len <= perBar + 2 && len <= i; len++) {
        const v = best[i - len] + score(i) - (len === perBar ? 0 : 2.2);
        if (v > best[i]) { best[i] = v; from[i] = i - len; }
      }
    }
    let end = Math.max(0, count - perBar);
    for (let i = end; i < count; i++) if (best[i] > best[end]) end = i;
    const bars = [];
    for (let i = end; i >= 0; i = from[i]) bars.unshift(i);
    if (bars[0] !== 0) bars.unshift(0);
    return bars;
  }

  function halve(all, bars, bpm) {
    const beats = [];
    const downbeats = [];
    bars.forEach((from, b) => {
      const to = b + 1 < bars.length ? bars[b + 1] : all.length;
      downbeats.push(beats.length);
      for (let i = from; i < to; i += 2) if (to - i > 1 || to - from === 1) beats.push(all[i]);
    });
    return { beats, downbeats, perBar: 3, bpm: bpm / 2 };
  }

  /* ====================== CHORD ====================== */
  async function runChords(y, exec, onStep) {
    const { bins, hop } = dsp.CQT;
    const { mean, std, steps } = BTC;
    const frames = Math.max(steps, Math.ceil((Math.floor(y.length / hop) + 1) / 2) * 2);
    const cqt = new Float32Array(frames * bins);
    const jobs = [];
    let done = 0;
    for (let f = 0; f < frames; f += steps) {
      const to = Math.min(frames, f + steps);
      jobs.push(exec("cqt", { from: f, to }).then((part) => {
        cqt.set(part, f * bins);
        done += to - f;
        onStep((0.7 * done) / frames);
      }));
    }
    await Promise.all(jobs);
    const feat = new Float32Array(cqt.length);
    for (let i = 0; i < cqt.length; i++) feat[i] = (Math.log(cqt[i] + 1e-6) - mean) / std;

    // Jendela 10 detik yang saling tumpang tindih separuh. Bagian tengah jendela
    // lebih dipercaya karena punya konteks di kiri dan kanan.
    const starts = [];
    for (let s = 0; s + steps < frames; s += steps / 2) starts.push(s);
    starts.push(frames - steps);
    let ready = 0;
    const parts = await Promise.all(starts.map(async (s) => {
      const out = await exec("chord", { input: feat.slice(s * bins, (s + steps) * bins) });
      onStep(0.7 + (0.3 * ++ready) / starts.length);
      return out;
    }));
    const scores = new Float32Array(frames * LABELS);
    const weight = new Float32Array(frames);
    parts.forEach((logp, w) => {
      for (let i = 0; i < steps; i++) {
        const k = 0.05 + Math.sin((Math.PI * (i + 0.5)) / steps) ** 2;
        const to = (starts[w] + i) * LABELS;
        for (let c = 0; c < LABELS; c++) scores[to + c] += k * logp[i * LABELS + c];
        weight[starts[w] + i] += k;
      }
    });
    for (let f = 0; f < frames; f++) for (let c = 0; c < LABELS; c++) scores[f * LABELS + c] /= weight[f];
    return { cqt, scores, frames };
  }

  /** Log-softmax per frame. */
  function logSoftmax(logits) {
    const out = new Float32Array(logits.length);
    for (let i = 0; i < logits.length; i += LABELS) {
      let max = -Infinity;
      for (let c = 0; c < LABELS; c++) max = Math.max(max, logits[i + c]);
      let sum = 0;
      for (let c = 0; c < LABELS; c++) sum += Math.exp(logits[i + c] - max);
      const lse = max + Math.log(sum);
      for (let c = 0; c < LABELS; c++) out[i + c] = logits[i + c] - lse;
    }
    return out;
  }

  /* ====================== MELODI ====================== */
  const PITCH = { samples: 43844, hop: 256, overlap: 30, frames: 172, keys: 88, low: 21, from: 50, to: 84 };

  // Jeda vokal sepanjang ini dianggap bagian instrumental, bukan tarikan napas. Dalam detik.
  const REST = { gap: 6, edge: 0.25 };

  const cut = (y, at) => {
    const out = new Float32Array(PITCH.samples);
    const from = Math.max(0, at);
    out.set(y.subarray(from, at + PITCH.samples), from - at);
    return out;
  };

  /**
   * Nada utama lagu sebagai [[mulai, lama, nomor MIDI], ...] dalam detik.
   * Dengan `split`, vokalnya dipisah dulu dan melodinya diambil dari situ.
   * Lagu tanpa vokal, atau perangkat yang gagal memisah, memakai seluruh suara.
   */
  async function runMelody(y, exec, onStep, split = false) {
    let sung = null;
    if (split) {
      try {
        const vocal = await runVocal(y, exec, (p) => onStep(0.8 * p));
        const heard = await listen(vocal, exec, (p) => onStep(0.8 + 0.1 * p), true);
        if (isSung(y, vocal, heard)) sung = pickVoice(heard);
      } catch (e) {
        console.warn("Vokal tidak bisa dipisah", e);
      }
    }
    const { notes, onsets, total } = await listen(y, exec, (p) => onStep(split ? 0.9 + 0.1 * p : p));
    const whole = pickMelody(notes, onsets, total);
    return sung ? fillGaps(sung, whole, y.length / dsp.SR) : whole;
  }

  /** Intro, solo dan penutup tanpa vokal tetap punya melodi, diambil dari seluruh suara. */
  function fillGaps(sung, whole, duration) {
    const { gap, edge } = REST;
    const ends = [...sung.map((n) => n[0]), duration];
    let from = 0;
    const out = [...sung];
    ends.forEach((to, i) => {
      const a = from ? from + edge : 0;
      const b = i === sung.length ? to : to - edge;
      if (to - from >= gap) out.push(...whole.filter(([at, long]) => at >= a && at + long <= b));
      if (sung[i]) from = sung[i][0] + sung[i][1];
    });
    return out.sort((x, y) => x[0] - y[0]);
  }

  /** Peluang tiap tuts piano per frame. Untuk vokal ditambah kemiripan gelombangnya. */
  async function listen(y, exec, onStep, voice = false) {
    const { hop, overlap, frames, keys } = PITCH;
    const half = overlap / 2;
    const total = Math.floor(y.length / hop);
    const kept = frames - overlap;
    const notes = new Float32Array(total * keys);
    const onsets = new Float32Array(total * keys);
    const tones = voice && new Float32Array(total * VOICE.keys);
    const level = voice && new Float32Array(total);
    const pitch = voice && new Float32Array(total);
    const windows = Math.ceil(total / kept);
    let done = 0;
    await Promise.all(Array.from({ length: windows }, (_, w) => {
      const at = (w * kept - half) * hop;
      return exec("pitch", voice ? { input: cut(y, at) } : { at }).then((out) => {
        const copy = (to, from, n) => to.set(from.subarray(half * n, (half + Math.min(kept, total - w * kept)) * n), w * kept * n);
        copy(notes, out.note, keys);
        copy(onsets, out.onset, keys);
        if (voice) { copy(tones, out.tones, VOICE.keys); copy(level, out.level, 1); copy(pitch, out.pitch, 1); }
        onStep(++done / windows);
      });
    }));
    return { notes, onsets, tones, level, pitch, total };
  }

  /* ====================== VOKAL ====================== */
  // Spleeter memakai 44,1 kHz dan jendela 4096. Di 22,05 kHz dengan jendela 2048
  // jarak bin dan langkah waktunya sama persis, hanya magnitudonya setengah.
  const VOCAL = { nfft: 2048, hop: 512, frames: 512, bins: 1024, border: 32, kept: 448 };

  let vocalKit = null;
  function getVocalKit() {
    const { nfft } = VOCAL;
    if (!vocalKit) {
      vocalKit = {
        fft: new dsp.FFT(nfft),
        win: Float64Array.from({ length: nfft }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nfft))
      };
    }
    return vocalKit;
  }

  /** Spektrum satu blok, dua frame real per FFT. re/im = [frames * bins]. */
  function vocalSpectrum(y, first) {
    const { nfft, hop, frames, bins } = VOCAL;
    const { fft, win } = getVocalKit();
    const re = new Float32Array(frames * bins);
    const im = new Float32Array(frames * bins);
    const a = new Float64Array(nfft);
    const b = new Float64Array(nfft);
    for (let f = 0; f < frames; f += 2) {
      const at = (first + f) * hop - nfft / 2;
      for (let i = 0; i < nfft; i++) {
        a[i] = (y[at + i] || 0) * win[i];
        b[i] = (y[at + hop + i] || 0) * win[i];
      }
      fft.transform(a, b);
      const p = f * bins;
      const q = p + bins;
      for (let k = 0; k < bins; k++) {
        const m = (nfft - k) % nfft;
        re[p + k] = (a[k] + a[m]) / 2; im[p + k] = (b[k] - b[m]) / 2;
        re[q + k] = (b[k] + b[m]) / 2; im[q + k] = (a[m] - a[k]) / 2;
      }
    }
    return { re, im };
  }

  /** Kebalikannya, hanya untuk frame yang dipakai. Potongan antar blok tinggal dijumlahkan. */
  function vocalSignal(re, im) {
    const { nfft, hop, bins, border, kept } = VOCAL;
    const { fft, win } = getVocalKit();
    const out = new Float32Array((kept - 1) * hop + nfft);
    const a = new Float64Array(nfft);
    const b = new Float64Array(nfft);
    const gain = 1 / (1.5 * nfft);    // jumlah kuadrat jendela Hann dengan langkah seperempat
    for (let f = 0; f < kept; f += 2) {
      const p = (border + f) * bins;
      const q = p + bins;
      a.fill(0); b.fill(0);
      // FFT maju dari konjugat = invers. Isinya konj(A + iB) supaya dua frame sekaligus.
      for (let k = 0; k < bins; k++) {
        const ar = re[p + k], ai = im[p + k], br = re[q + k], bi = im[q + k];
        a[k] = ar - bi; b[k] = -(ai + br);
        if (k) { a[nfft - k] = ar + bi; b[nfft - k] = ai - br; }
      }
      fft.transform(a, b);
      const at = f * hop;
      for (let i = 0; i < nfft; i++) {
        out[at + i] += a[i] * win[i] * gain;
        out[at + hop + i] -= b[i] * win[i] * gain;
      }
    }
    return out;
  }

  /** Suara vokal saja, sepanjang y. */
  async function runVocal(y, exec, onStep = () => {}) {
    const { nfft, hop, kept } = VOCAL;
    const out = new Float32Array(y.length);
    const blocks = Math.ceil((Math.floor(y.length / hop) + 1) / kept);
    let done = 0;
    await Promise.all(Array.from({ length: blocks }, (_, b) => exec("vocal", { from: b * kept }).then((part) => {
      const at = b * kept * hop - nfft / 2;
      for (let i = Math.max(0, -at); i < part.length && at + i < out.length; i++) out[at + i] += part[i];
      onStep(++done / blocks);
    })));
    return out;
  }

  // Jangkauan D2 sampai C6: suara pria yang rendah ikut, tidak seperti di pickMelody
  const VOICE = { from: 38, to: 84, keys: 47, size: 512, clear: 0.5 };

  /**
   * Seberapa mirip suara dengan dirinya sendiri yang digeser satu gelombang, per semiton,
   * untuk semua frame di satu jendela Basic Pitch. Ini hanya bisa dipercaya untuk satu suara.
   */
  function voiceTones(input) {
    const { frames, hop } = PITCH;
    const { from, keys, size } = VOICE;
    const rate = dsp.SR / 2;
    const x = new Float32Array(input.length >> 1);
    for (let i = 0; i < x.length; i++) x[i] = (input[2 * i] + input[2 * i + 1]) / 2;
    const lag = Float64Array.from({ length: keys * 4 }, (_, j) => rate / (440 * 2 ** ((from - 69 + (j - 1.5) / 4) / 12)));
    const far = Math.ceil(lag[0]) + 1;
    const near = new Float32Array(far + 1);
    const tones = new Float32Array(frames * keys);
    const level = new Float32Array(frames);
    const pitch = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      const at = f * (hop / 2) - ((size + far) >> 1);
      if (at < 0 || at + size + far >= x.length) continue;
      let still = 0;
      for (let i = at; i < at + size; i++) still += x[i] * x[i];
      level[f] = Math.sqrt(still / size);
      if (level[f] < 1e-4) continue;
      let moved = still;
      for (let k = 0; k <= far; k++) {
        let sum = 0;
        for (let i = at; i < at + size; i++) sum += x[i] * x[i + k];
        near[k] = (2 * sum) / (still + moved + 1e-9);
        moved += x[at + size + k] ** 2 - x[at + k] ** 2;
      }
      for (let j = 0; j < lag.length; j++) {
        const k = Math.floor(lag[j]);
        const v = near[k] + (near[k + 1] - near[k]) * (lag[j] - k);
        const to = f * keys + (j >> 2);
        if (v > tones[to]) tones[to] = v;
      }
      pitch[f] = finePitch(near, Math.floor(lag[lag.length - 1]), far, rate);
    }
    return { tones, level, pitch };
  }

  /** Nomor MIDI pecahan dari puncak pertama yang hampir setinggi puncak tertinggi, 0 kalau tidak jelas. */
  function finePitch(near, lo, hi, rate) {
    let max = 0.8;
    const peak = (k) => near[k] >= near[k - 1] && near[k] >= near[k + 1];
    for (let k = lo; k < hi; k++) if (near[k] > max && peak(k)) max = near[k];
    for (let k = lo; k < hi; k++) {
      if (near[k] < Math.max(0.8, max * 0.92) || !peak(k)) continue;
      const bend = near[k - 1] - 2 * near[k] + near[k + 1];
      return 69 + 12 * Math.log2(rate / (k + (bend ? (0.5 * (near[k - 1] - near[k + 1])) / bend : 0)) / 440);
    }
    return 0;
  }

  /** Melodi dari vokal yang sudah dipisah. */
  function pickVoice({ notes, onsets, tones, level, total }) {
    const { from, keys: n, clear } = VOICE;
    const quiet = 0.05 * loudest(level);
    return track(onsets, total, from, n, 0.4, (f, k) => (level[f] < quiet ? -0.5
      : 0.5 * notes[f * PITCH.keys + from - PITCH.low + k] + Math.max(0, tones[f * n + k] - clear) / (1 - clear)));
  }

  /**
   * Benar ada yang bernyanyi? Pada lagu instrumental, suling atau gitar kadang ikut
   * terbawa. Bedanya, nada suara manusia selalu bergerak, nada alat musik diam.
   */
  function isSung(y, vocal, { level, pitch }) {
    let all = 0, left = 0;
    for (let i = 0; i < y.length; i++) { all += y[i] * y[i]; left += vocal[i] * vocal[i]; }
    if (left < 0.02 * all) return false;
    return motion(level, pitch) > 0.11;
  }

  /** Gerak nada dalam 35 milidetik, dalam semiton, kuartil atas. */
  function motion(level, pitch) {
    const quiet = 0.3 * loudest(level);
    const moves = [];
    for (let f = 3; f < pitch.length; f++) {
      const step = Math.abs(pitch[f] - pitch[f - 3]);
      if (pitch[f] && pitch[f - 3] && level[f] > quiet && step < 1) moves.push(step);
    }
    return moves.length < 50 ? 0 : Float32Array.from(moves).sort()[Math.floor(moves.length * 0.75)];
  }

  const loudest = (level) => Float32Array.from(level).sort()[Math.floor(level.length * 0.95)] || 0;

  /** Melodi dari seluruh suara. */
  function pickMelody(notes, onsets, total) {
    const { keys, low, from, to } = PITCH;
    const n = to - from + 1;
    // Melodi biasanya suara yang paling atas, jadi nada tinggi sedikit diutamakan
    return track(onsets, total, from, n, 0.3, (f, k) => notes[f * keys + from - low + k] * (0.6 + 1.8 * (k / n)));
  }

  /** Satu jalur nada lewat Viterbi. Keadaan terakhir berarti sedang tidak ada melodi. */
  function track(onsets, total, from, n, silence, gain) {
    const { keys, low, hop } = PITCH;
    const rest = n;
    const at = (f, k) => f * keys + from - low + k;
    let score = new Float32Array(n + 1);
    const back = new Uint8Array(total * (n + 1));
    for (let f = 0; f < total; f++) {
      const next = new Float32Array(n + 1);
      let best = 0;
      for (let k = 1; k <= n; k++) if (score[k] > score[best]) best = k;
      for (let k = 0; k <= n; k++) {
        const stay = score[k];
        const jump = score[best] - (k === rest || best === rest ? 1.25 : 2.5);
        back[f * (n + 1) + k] = stay >= jump ? k : best;
        next[k] = Math.max(stay, jump) + (k === rest ? silence : gain(f, k));
      }
      score = next;
    }
    let state = score.indexOf(Math.max(...score));
    const path = new Uint8Array(total);
    for (let f = total - 1; f >= 0; f--) { path[f] = state; state = back[f * (n + 1) + state]; }

    const out = [];
    const sec = hop / dsp.SR;
    let start = 0;
    const close = (end) => {
      const k = path[start];
      if (k !== rest && (end - start) * sec >= 0.09) out.push([round(start * sec, 2), round((end - start) * sec, 2), from + k]);
      start = end;
    };
    for (let f = 1; f < total; f++) {
      const same = path[f] === path[f - 1];
      const hit = same && path[f] !== rest && f - start > 8 && onsets[at(f, path[f])] > 0.5
        && onsets[at(f, path[f])] >= onsets[at(f - 1, path[f])] && f + 1 < total && onsets[at(f, path[f])] > onsets[at(f + 1, path[f])];
      if (!same || hit) close(f);
    }
    close(total);
    return out;
  }

  /**
   * Satu pekerjaan berat. Dipanggil di dalam worker, dan langsung di Node saat tes.
   * ctx = { y, session(nama) → InferenceSession, Tensor }
   */
  async function runOp(ctx, op, args) {
    if (op === "mel") return dsp.logMel(ctx.y);
    if (op === "cqt") return dsp.cqtFrames(ctx.y, args.from, args.to);
    if (op === "beat") {
      const s = await ctx.session("beat");
      const out = await s.run({ spect: new ctx.Tensor("float32", args.input, [1, BEAT.chunk, dsp.MEL.mels]) });
      return { beat: Float32Array.from(out.beat.data), down: Float32Array.from(out.downbeat.data) };
    }
    if (op === "vocal") {
      const { frames, bins, border } = VOCAL;
      const size = frames * bins;
      const { re, im } = vocalSpectrum(ctx.y, args.from - border);
      const x = new Float32Array(2 * size);
      for (let i = 0; i < size; i++) x[i] = x[size + i] = 2 * Math.hypot(re[i], im[i]);
      const dims = [2, 1, frames, bins];
      const v = (await (await ctx.session("vocal")).run({ x: new ctx.Tensor("float32", x, dims) })).y.data;
      for (let i = 0; i < size; i++) {
        const mask = Math.min(1, v[i] / (x[i] + 1e-10));
        re[i] *= mask;
        im[i] *= mask;
      }
      return vocalSignal(re, im);
    }
    if (op === "pitch") {
      const s = await ctx.session("pitch");
      const input = args.input || cut(ctx.y, args.at);
      const out = await s.run({ [s.inputNames[0]]: new ctx.Tensor("float32", input, [1, PITCH.samples, 1]) });
      return { note: Float32Array.from(out["StatefulPartitionedCall:1"].data), onset: Float32Array.from(out["StatefulPartitionedCall:2"].data), ...(args.input && voiceTones(input)) };
    }
    if (op === "chord") {
      const s = await ctx.session("chord");
      const out = await s.run({ x: new ctx.Tensor("float32", args.input, [1, BTC.steps, BTC.bins]) });
      return logSoftmax(out.logits.data);
    }
    throw new Error("Operasi tidak dikenal " + op);
  }

  /** Viterbi per ketukan, jadi chord hanya bisa berganti tepat di ketukan. */
  function decodeChords(scores, frames, grid, duration) {
    const fps = dsp.SR / dsp.CQT.hop;
    const n = grid.beats.length;
    const down = new Set(grid.downbeats);
    const cost = new Float64Array(LABELS);
    const back = [];
    for (let b = 0; b < n; b++) {
      const from = b === 0 ? 0 : grid.beats[b];
      const to = b + 1 < n ? grid.beats[b + 1] : duration;
      const f0 = Math.min(frames - 1, Math.round(from * fps));
      const f1 = Math.min(frames, Math.max(f0 + 1, Math.round(to * fps)));
      let best = 0;
      for (let c = 1; c < LABELS; c++) if (cost[c] > cost[best]) best = c;
      const jump = cost[best] - (down.has(b) ? SWITCH_COST_DOWNBEAT : SWITCH_COST);
      const ptr = new Uint8Array(LABELS);
      for (let c = 0; c < LABELS; c++) {
        let e = 0;
        for (let f = f0; f < f1; f++) e += scores[f * LABELS + c];
        const stay = cost[c];
        ptr[c] = b > 0 && jump > stay ? best : c;
        cost[c] = (b > 0 && jump > stay ? jump : stay) + e;
      }
      back.push(ptr);
    }
    let c = 0;
    for (let k = 1; k < LABELS; k++) if (cost[k] > cost[c]) c = k;
    const path = new Array(n);
    for (let b = n - 1; b >= 0; b--) { path[b] = c; c = back[b][c]; }
    return path;
  }

  /* ====================== NADA DASAR ====================== */
  const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const TRIAD = { m: [0, 3, 7], "": [0, 4, 7], dim: [0, 3, 6], aug: [0, 4, 8] };

  function correlate(x, profile, shift) {
    const mx = x.reduce((a, b) => a + b, 0) / 12;
    const mp = profile.reduce((a, b) => a + b, 0) / 12;
    let xy = 0, xx = 0, pp = 0;
    for (let i = 0; i < 12; i++) {
      const a = x[(i + shift) % 12] - mx;
      const b = profile[i] - mp;
      xy += a * b; xx += a * a; pp += b * b;
    }
    return xy / (Math.sqrt(xx * pp) || 1);
  }

  /** Gabungan chroma audio dan nada-nada chord yang terdeteksi. */
  function detectKey(cqt, frames, path) {
    const bins = dsp.CQT.bins;
    const audio = new Array(12).fill(0);
    for (let f = 0; f < frames; f++) {
      const row = new Array(12).fill(0);
      let sum = 1e-9;
      for (let b = 24; b < bins; b += 2) { const v = cqt[f * bins + b]; row[(b / 2) % 12] += v; sum += v; }
      if (sum > 1e-3) for (let p = 0; p < 12; p++) audio[p] += row[p] / sum;
    }
    const chords = new Array(12).fill(0);
    for (const label of path) {
      if (label >= LABEL_X) continue;
      const q = QUALITIES[label % 14];
      const shape = TRIAD[q] || (q.startsWith("m") && !q.startsWith("maj") ? TRIAD.m : q.startsWith("dim") ? TRIAD.dim : TRIAD[""]);
      shape.forEach((iv, i) => { chords[(Math.floor(label / 14) + iv) % 12] += i === 0 ? 1.5 : 1; });
    }
    let best = { score: -Infinity, pc: 0, minor: false };
    for (const minor of [false, true]) {
      for (let pc = 0; pc < 12; pc++) {
        const profile = minor ? KK_MINOR : KK_MAJOR;
        const score = correlate(audio, profile, pc) + correlate(chords, profile, pc);
        if (score > best.score) best = { score, pc, minor };
      }
    }
    const flatName = FLAT[best.pc] + (best.minor ? "m" : "");
    const preferFlat = FLAT_KEYS.has(flatName);
    return { key: (preferFlat ? FLAT : SHARP)[best.pc] + (best.minor ? " minor" : " major"), preferFlat };
  }

  /* ====================== UTAMA ====================== */
  const round = (t) => Math.round(t * 1000) / 1000;

  /**
   * @param {Float32Array} y audio mono 22050 Hz
   * @param {(op: string, args: object) => Promise} exec menjalankan runOp, biasanya di kumpulan worker
   * @param {(tahap: "beat"|"chord", maju: number) => void} onProgress
   */
  async function analyze(y, exec, onProgress = () => {}) {
    const duration = y.length / dsp.SR;
    const [found, { cqt, scores, frames }] = await Promise.all([
      runBeats(y, exec, (p) => onProgress("beat", p)),
      runChords(y, exec, (p) => onProgress("chord", p))
    ]);
    const grid = buildGrid(found, duration);
    const path = decodeChords(scores, frames, grid, duration);
    const { key, preferFlat } = detectKey(cqt, frames, path);

    const chords = [];
    path.forEach((label, b) => {
      const name = chordName(label, preferFlat);
      if (!chords.length || chords[chords.length - 1][1] !== name) chords.push([b, name]);
    });
    return {
      v: ANALYSIS_VERSION,
      duration: round(duration),
      bpm: grid.bpm ? Math.round(grid.bpm * 10) / 10 : null,
      key,
      time_sig: grid.perBar + (grid.perBar > 5 ? "/8" : "/4"),
      beats: grid.beats.map(round),
      downbeats: grid.downbeats,     // indeks ke beats
      chords                         // [indeks ketukan, nama chord]
    };
  }

  const api = { ANALYSIS_VERSION, analyze, runMelody, runVocal, listen, fillGaps, pickMelody, pickVoice, isSung, motion, VOCAL, vocalSpectrum, vocalSignal, runOp, buildGrid, pickBeats, decodeChords, detectKey, chordName };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KCAnalyze = api;
})(typeof self !== "undefined" ? self : globalThis);
