/* =================================================================
   KENSHICHORD — TOOLS
   Halaman Alat: tuner, metronom, kamus chord, dan latihan buatan
   sendiri. Suara mikrofon hanya lewat, tidak pernah disimpan.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, say, chord, diagram, pitch, practice, brief, player } = window.KC;
  const { h, toast } = ui;
  const $ = (id) => document.getElementById(id);
  const { num } = window.KC.i18n;

  const TABS = ["tuner", "metronom", "chord", "latihan"];
  const keep = Object.assign({
    tab: "tuner", tuning: "guitar", a4: 440,
    bpm: 96, marks: [2, 1, 1, 1], sub: 1, stop: 0,
    root: 0, kind: "", instrument: "guitar", strings: "guitar", way: "find",
    chords: ["C", "G", "Am", "F"], pace: 90, size: 4
  }, api.store.get("tools", {}));
  const save = () => api.store.set("tools", keep);
  const tuningOf = (id) => pitch.TUNINGS.find((t) => t.id === id) || pitch.TUNINGS[0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Isi simpanan bisa saja dari versi lama atau diubah orang
  if (!TABS.includes(keep.tab)) keep.tab = "tuner";
  keep.a4 = clamp(Math.round(+keep.a4) || 440, 430, 450);
  keep.bpm = clamp(Math.round(+keep.bpm) || 96, 30, 260);
  keep.pace = clamp(Math.round(+keep.pace) || 90, practice.LIMIT.slow, practice.LIMIT.fast);
  if (!Array.isArray(keep.marks) || keep.marks.length < 2 || keep.marks.length > 7) keep.marks = [2, 1, 1, 1];
  if (!(keep.kind in chord.TONES)) keep.kind = "";
  if (!diagram.ROOTS[keep.root]) keep.root = 0;
  if (!["guitar", "ukulele", "piano"].includes(keep.instrument)) keep.instrument = "guitar";
  if (!Array.isArray(keep.chords)) keep.chords = [];
  keep.chords = keep.chords.filter(chord.parse).slice(0, practice.LIMIT.chords);
  diagram.view.left = !!api.store.get("prefs", {}).left;

  /* ================= SUARA ================= */
  const voice = new player.SynthSource({ duration: 0, melody: [], hits: [], beats: [], downbeats: [], instrument: "guitar" }, () => {});
  function hear(notes, instrument) {
    voice.pluck(notes, instrument).catch(() => toast("Browser menahan suaranya. Tekan sekali lagi."));
  }

  /** Layar jangan mati saat tangan sedang di senar. */
  let wake = null;
  let awake = false;
  function stayAwake(on) {
    awake = on;
    if (on && !wake && navigator.wakeLock) {
      navigator.wakeLock.request("screen").then((w) => {
        if (!awake) return w.release();
        wake = w;
        w.addEventListener("release", () => { wake = null; });
      }).catch(() => {});
    }
    if (!on && wake) wake.release();
  }

  /* ================= PEMBANTU ================= */
  /** Deretan pilihan, satu yang menyala. @param {Array<[value, teks, label?]>} rows */
  function seg(box, rows, value, fn) {
    if (box.children.length !== rows.length) {
      box.replaceChildren(...rows.map(() => h("button", { type: "button" })));
    }
    rows.forEach(([v, text, label], i) => {
      const b = box.children[i];
      b.textContent = text;
      if (label) b.setAttribute("aria-label", label);
      b.setAttribute("aria-pressed", String(v === value));
      b.onclick = () => fn(v);
    });
  }

  const noteName = (n, flats = true) => chord.pretty((flats ? diagram.ROOTS : chord.SHARP)[((n % 12) + 12) % 12]);
  const stringNames = (t) => t.notes.map((n) => noteName(n)).join(" ");

  /** Daftar steman di dialog. */
  function chooseTuning(list, current, fn) {
    $("t-dialog-list").replaceChildren(...list.map((t) => {
      const b = h("button", { type: "button", "aria-pressed": String(t.id === current) }, h("b", null, say(t.name)), h("span", null, stringNames(t)));
      b.addEventListener("click", () => { $("t-dialog").close(); fn(t.id); });
      return b;
    }));
    $("t-dialog").showModal();
    $("t-dialog-list").querySelector('[aria-pressed="true"]').focus();
  }
  $("t-dialog-close").addEventListener("click", () => $("t-dialog").close());
  $("t-dialog").addEventListener("click", (e) => { if (e.target === $("t-dialog")) $("t-dialog").close(); });
  const paintChoice = (el, t) => el.replaceChildren(h("b", null, say(t.name)), h("span", null, stringNames(t)));

  /* ================= TUNER ================= */
  const tuner = (() => {
    const stage = $("tn-stage");
    const OK = 5;
    let mic = null;       // { stream, ctx, node, buf }
    let turn = 0;         // permintaan mikrofon yang paling baru
    let lock = null;      // senar yang dikunci
    let tone = null;      // { at, timer } nada acuan yang sedang diulang
    let trouble = "";
    let frame = 0;
    let looked = 0;
    let last = [];        // selisih sen terakhir di senar yang sama
    let on = null;        // senar yang terakhir terdengar
    let odd = 0;
    let seen = 0;
    let since = 0;        // sejak kapan pas
    let opened = 0;
    let good = new Set();
    let spoken = "";

    const tuning = () => tuningOf(keep.tuning);
    const speak = (text, small) => {
      if (spoken === text + small) return;
      spoken = text + small;
      $("tn-say").textContent = text;
      $("tn-say").classList.toggle("long", !!small);
    };

    function drawStrings() {
      const { notes } = tuning();
      const low = Math.min(...notes);
      const box = $("tn-strings");
      box.style.setProperty("--n", notes.length);
      box.replaceChildren(...notes.map((n, i) => {
        const b = h("button", { type: "button" }, h("i", { "aria-hidden": "true" }), h("b", null, noteName(n)), h("small", null, String(Math.floor(n / 12) - 1)), h("span", { class: "tn-done" }));
        // Senar tebal digambar tebal
        b.style.setProperty("--thick", (7 - Math.min(5.5, (n - low) / 4.5)).toFixed(1) + "px");
        b.addEventListener("click", () => tap(i));
        return b;
      }));
      paintStrings();
    }

    function paintStrings() {
      const { notes } = tuning();
      [...$("tn-strings").children].forEach((b, i) => {
        const here = tone ? tone.at === i : lock !== null ? lock === i : mic && on === i && performance.now() - seen < 2500;
        b.classList.toggle("here", !!here);
        b.setAttribute("aria-pressed", String(tone ? tone.at === i : lock === i));
        b.setAttribute("aria-label", say("Senar {n}", { n: noteName(notes[i]) + (Math.floor(notes[i] / 12) - 1) }) + (good.has(i) ? ", " + say("Pas") : ""));
        b.lastChild.textContent = good.has(i) ? say("Pas") : "";
      });
      $("tn-auto").hidden = !mic || lock === null;
      $("tn-off").hidden = !mic;
    }

    function showNote(n) {
      const name = noteName(n);
      $("tn-note").replaceChildren(name[0], h("span", null, h("sup", null, name.slice(1)), h("sub", null, String(Math.floor(n / 12) - 1))));
    }

    /** Tampilan saat tidak ada bacaan. */
    function rest(state) {
      stage.dataset.state = state;
      $("tn-mic").hidden = !!mic || state === "asking";
      if (state !== "tone") { $("tn-note").textContent = ""; $("tn-hz").textContent = ""; }
      $("tn-cents").textContent = "";
      if (state === "idle") speak(trouble || say("Stem lewat mikrofon, atau ketuk senar di bawah dan samakan dengan telinga."), true);
      if (state === "asking") speak(say("Izinkan mikrofonnya di browser."), true);
    }

    function tap(i) {
      if (mic) {
        lock = lock === i ? null : i;
        forget();
        return paintStrings();
      }
      const same = tone && tone.at === i;
      quiet();
      if (same) { rest("idle"); return paintStrings(); }
      const n = tuning().notes[i];
      const instrument = keep.tuning === "ukulele" ? "ukulele" : "guitar";
      // Nomor nada boleh pecahan, jadi acuannya ikut A4
      const play = () => hear([n + 12 * Math.log2(keep.a4 / 440)], instrument);
      tone = { at: i, timer: setInterval(play, 2500) };
      play();
      rest("tone");
      showNote(n);
      $("tn-hz").textContent = num(pitch.hz(n, keep.a4).toFixed(1)) + " Hz";
      speak(say("Samakan senarmu dengan nada ini."), true);
      paintStrings();
    }

    function quiet() {
      if (!tone) return;
      clearInterval(tone.timer);
      tone = null;
      if (voice.solo) voice.solo.gain.setTargetAtTime(0, voice.ctx.currentTime, 0.03);
    }

    function forget() { last = []; on = null; since = 0; odd = 0; seen = 0; opened = performance.now(); }

    async function start() {
      const mine = ++turn;
      quiet();
      trouble = "";
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail("NotSupportedError");
      rest("asking");
      let ctx = null;
      player.session("play-and-record");
      try {
        // Dibuat sebelum menunggu izin, karena Safari hanya mengizinkannya saat ditekan
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        if (mine !== turn) { stream.getTracks().forEach((t) => t.stop()); ctx.close(); return; }
        if (ctx.state !== "running") await ctx.resume();
        if (mine !== turn) { stream.getTracks().forEach((t) => t.stop()); ctx.close(); return; }
        const node = ctx.createAnalyser();
        node.fftSize = 4096;
        ctx.createMediaStreamSource(stream).connect(node);
        mic = { stream, ctx, node, buf: new Float32Array(4096) };
        stream.getAudioTracks()[0].addEventListener("ended", () => { if (mic && mic.stream === stream) { stop(); fail("NotReadableError"); } });
        good = new Set();
        forget();
        rest("wait");
        speak(say("Petik satu senar."));
        paintStrings();
        stayAwake(true);
        frame = requestAnimationFrame(loop);
        if (document.activeElement === document.body) $("tn-off").focus({ preventScroll: true });
      } catch (e) {
        if (ctx) ctx.close().catch(() => {});
        if (mine === turn) fail(e.name);
      }
    }

    function fail(name) {
      player.session("auto");
      const text = {
        NotAllowedError: "Mikrofonnya belum diizinkan. Buka izinnya di pengaturan browser, atau ketuk senar di bawah.",
        SecurityError: "Mikrofonnya belum diizinkan. Buka izinnya di pengaturan browser, atau ketuk senar di bawah.",
        NotFoundError: "Tidak ada mikrofon di sini. Ketuk senar di bawah lalu samakan dengan telinga.",
        NotSupportedError: "Browser ini tidak bisa memakai mikrofon. Ketuk senar di bawah lalu samakan dengan telinga."
      }[name] || "Mikrofonnya sedang dipakai aplikasi lain. Tutup dulu, lalu coba lagi.";
      trouble = say(text);
      rest("idle");
      paintStrings();
    }

    function stop() {
      turn++;
      player.session("auto");
      cancelAnimationFrame(frame);
      quiet();
      if (mic) {
        mic.stream.getTracks().forEach((t) => t.stop());
        mic.ctx.close();
        mic = null;
      }
      lock = null;
      stayAwake(false);
      trouble = "";
      rest("idle");
      paintStrings();
    }

    function loop(now) {
      frame = requestAnimationFrame(loop);
      if (now - looked < 45) return;
      looked = now;
      mic.node.getFloatTimeDomainData(mic.buf);
      const { notes } = tuning();
      const min = pitch.hz(Math.min(...notes) - 7, keep.a4);
      const max = pitch.hz(Math.max(...notes) + 14, keep.a4);
      const got = pitch.detect(mic.buf, mic.ctx.sampleRate, { min, max, floor: 0.003 });
      if (!got || got.clarity < 0.88) return silence(now);
      const near = lock === null ? pitch.nearest(got.hz, notes, keep.a4) : { at: lock, cents: (pitch.midi(got.hz, keep.a4) - notes[lock]) * 100 };
      // Satu bacaan nyasar tidak langsung mengganti senar
      if (on !== null && near.at !== on && ++odd < 3) return;
      if (near.at !== on) { on = near.at; last = []; since = 0; }
      odd = 0;
      last.push(near.cents);
      if (last.length > 7) last.shift();
      if (last.length < 3) return;
      seen = now;
      read([...last].sort((a, b) => a - b)[last.length >> 1], got.hz, now);
    }

    function silence(now) {
      odd = 0;
      // Bacaan terakhir ditahan sebentar, supaya sempat dilihat
      if (on !== null && now - seen < 2500) return;
      if (on !== null) { on = null; last = []; since = 0; opened = now; paintStrings(); }
      if (stage.dataset.state !== "wait") rest("wait");
      if (lock !== null) showNote(tuning().notes[lock]);
      const wait = now - opened > 9000;
      speak(say(wait ? "Belum terdengar. Dekatkan ke alat musiknya." : lock === null ? "Petik satu senar." : "Petik senar ini."), wait);
    }

    function read(cents, hz, now) {
      const c = Math.round(cents);
      const fits = Math.abs(cents) <= OK;
      stage.dataset.state = fits ? "fit" : cents < 0 ? "low" : "high";
      showNote(tuning().notes[on]);
      $("tn-hz").textContent = num(hz.toFixed(1)) + " Hz";
      $("tn-cents").replaceChildren((c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(c), h("small", null, say("sen")));
      // Pas berarti tepat menyambung, supaya mata tidak ragu
      $("tn-blade").style.setProperty("--off", fits ? 0 : (clamp(cents, -50, 50) / 50).toFixed(3));
      speak(say(fits ? "Pas" : cents < 0 ? "Kencangkan" : "Kendurkan"));
      if (!fits) { since = 0; if (Math.abs(cents) > 9) good.delete(on); } else if (!since) since = now;
      else if (now - since > 600) good.add(on);
      paintStrings();
    }

    function setA4(v) {
      keep.a4 = clamp(v, 430, 450);
      save();
      last = [];
      paintA4();
      good.clear();
      if (tone) { const i = tone.at; quiet(); tap(i); } else paintStrings();
    }
    function paintA4() {
      $("a4").textContent = "A4 " + keep.a4 + " Hz";
      $("a4-down").disabled = keep.a4 <= 430;
      $("a4-up").disabled = keep.a4 >= 450;
    }

    $("tn-mic").addEventListener("click", start);
    $("tn-off").addEventListener("click", () => { stop(); $("tn-mic").focus({ preventScroll: true }); });
    $("tn-auto").addEventListener("click", () => { lock = null; forget(); paintStrings(); });
    $("a4-down").addEventListener("click", () => setA4(keep.a4 - 1));
    $("a4-up").addEventListener("click", () => setA4(keep.a4 + 1));
    $("tn-tuning").addEventListener("click", () => chooseTuning(pitch.TUNINGS, keep.tuning, (id) => {
      keep.tuning = id;
      save();
      good.clear();
      lock = null;
      forget();
      if (tone) { quiet(); rest("idle"); }
      paintChoice($("tn-tuning"), tuning());
      drawStrings();
    }));
    paintChoice($("tn-tuning"), tuning());
    paintA4();
    drawStrings();
    rest("idle");
    return { stop, open() {} };
  })();

  /* ================= METRONOM ================= */
  const metro = (() => {
    let ctx = null;
    let bus = null;
    let timer = null;
    let frame = 0;
    let next = 0;         // kapan bunyi berikutnya
    let step = 0;         // bunyi ke berapa sejak mulai
    let ends = 0;
    let queue = [];
    let taps = [];
    let busy = false;

    const beatsBox = $("mt-beats");
    const LOUD = ["diam", "biasa", "keras"];

    /** Bunyi klik yang sama dengan metronom di lembar lagu. */
    function click(at, mark, small) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = small ? 880 : mark === 2 ? 1760 : 1175;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(small ? 0.2 : mark === 2 ? 0.9 : 0.5, at + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.06);
      o.connect(g).connect(bus);
      o.start(at);
      o.stop(at + 0.08);
    }

    /** Jadwalkan sedikit di depan, karena timer browser boleh telat tapi bunyinya tidak. */
    function fill() {
      const until = ctx.currentTime + (document.hidden ? 2.2 : 0.14);
      const gap = () => 60 / keep.bpm / keep.sub;
      // Kalau browser sempat tertidur, lompati yang sudah lewat tanpa mengubah hitungan
      while (next < ctx.currentTime - 0.05) { next += gap(); step++; }
      while (next < until) {
        if (ends && next >= ends - 0.01) { finish(); return; }
        const beat = Math.floor(step / keep.sub) % keep.marks.length;
        const inner = step % keep.sub;
        const mark = keep.marks[beat];
        if (mark) click(next, mark, inner > 0);
        if (!inner) queue.push([next, beat]);
        next += gap();
        step++;
      }
    }

    function finish() {
      const wait = Math.max(0, ends - ctx.currentTime);
      const minutes = keep.stop;
      clearInterval(timer);
      timer = setTimeout(() => { stop(); $("mt-left").textContent = say("{n} menit selesai.", { n: minutes }); }, wait * 1000);
    }

    async function start() {
      if (busy) return;
      busy = true;
      player.session("playback");
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state !== "running") await ctx.resume();
      } catch (_) { busy = false; return toast("Browser menahan suaranya. Tekan sekali lagi."); }
      busy = false;
      if (timer || $("metronom-box").hidden) return;
      bus = ctx.createGain();
      bus.connect(ctx.destination);
      step = 0;
      queue = [];
      next = ctx.currentTime + 0.08;
      ends = keep.stop ? next + keep.stop * 60 : 0;
      timer = setInterval(fill, 25);
      fill();
      frame = requestAnimationFrame(look);
      stayAwake(true);
      $("mt-play").textContent = say("Berhenti");
      $("mt-left").textContent = "";
    }

    function stop() {
      if (!timer) return;
      clearInterval(timer);
      clearTimeout(timer);
      timer = null;
      cancelAnimationFrame(frame);
      bus.disconnect();
      stayAwake(false);
      light(-1);
      $("mt-play").textContent = say("Mulai");
      $("mt-left").textContent = "";
    }
    const toggle = () => (timer ? stop() : start());

    const light = (i) => [...beatsBox.children].forEach((b, k) => b.classList.toggle("now", k === i));
    let shownLeft = "";
    function look() {
      frame = requestAnimationFrame(look);
      const now = ctx.currentTime - Math.min(0.5, ctx.outputLatency || 0);
      let hit = null;
      while (queue.length && queue[0][0] <= now) hit = queue.shift();
      if (hit) light(hit[1]);
      if (ends) {
        const left = ui.clock(Math.max(0, Math.ceil(ends - now)));
        if (left !== shownLeft) { shownLeft = left; paintStop(left); }
      }
    }

    function setBpm(v) {
      const was = keep.bpm;
      keep.bpm = clamp(Math.round(v), 30, 260);
      // Ketukan yang belum bunyi ikut tempo baru
      if (timer && ctx && was !== keep.bpm && next > ctx.currentTime) next = Math.max(ctx.currentTime + 0.01, next - 60 / was / keep.sub + 60 / keep.bpm / keep.sub);
      paintBpm();
      save();
    }
    function paintBpm() {
      $("bpm").textContent = keep.bpm;
      $("bpm-range").value = keep.bpm;
      $("bpm-range").style.setProperty("--v", (keep.bpm - 30) / 230);
      $("bpm-down").disabled = keep.bpm <= 30;
      $("bpm-up").disabled = keep.bpm >= 260;
    }

    function tapTempo() {
      const now = performance.now();
      if (taps.length && now - taps[taps.length - 1] > 2200) taps = [];
      taps.push(now);
      if (taps.length > 8) taps.shift();
      if (taps.length < 2) return;
      const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
      // Yang di tengah saja, jadi satu ketukan meleset tidak merusak
      const mid = gaps.slice(Math.floor(gaps.length / 4), Math.ceil((gaps.length * 3) / 4));
      setBpm(60000 / (mid.reduce((a, b) => a + b, 0) / mid.length));
    }

    function drawBeats() {
      if (beatsBox.children.length !== keep.marks.length) {
        beatsBox.replaceChildren(...keep.marks.map((_, i) => {
          const b = h("button", { type: "button" }, h("i"));
          b.addEventListener("click", () => { keep.marks[i] = (keep.marks[i] + 2) % 3; save(); drawBeats(); });
          return b;
        }));
      }
      [...beatsBox.children].forEach((b, i) => {
        b.dataset.mark = keep.marks[i];
        b.setAttribute("aria-label", say("Ketukan {n}", { n: i + 1 }) + ", " + say(LOUD[keep.marks[i]]));
      });
      seg($("mt-count"), [2, 3, 4, 5, 6, 7].map((n) => [n, String(n)]), keep.marks.length, (n) => {
        keep.marks = Array.from({ length: n }, (_, i) => (i < keep.marks.length ? keep.marks[i] : 1));
        save();
        drawBeats();
      });
      seg($("mt-sub"), [1, 2, 3, 4].map((n) => [n, String(n)]), keep.sub, (n) => {
        // Pindah di awal ketukan berikutnya supaya hitungannya tetap urut
        if (timer) {
          const beat = Math.ceil(step / keep.sub);
          next += ((beat * keep.sub - step) * 60) / keep.bpm / keep.sub;
          step = beat * n;
        }
        keep.sub = n;
        save();
        drawBeats();
      });
      paintStop();
    }
    function paintStop(left) {
      seg($("mt-stop"), [[0, say("Tidak usah")], ...[3, 5, 10].map((n) => [n, left && n === keep.stop ? left : say("{n} menit", { n })])], keep.stop, (n) => {
        keep.stop = n;
        save();
        if (timer) ends = n ? ctx.currentTime + n * 60 : 0;
        shownLeft = "";
        paintStop();
      });
    }

    let hold = null;
    for (const [id, d] of [["bpm-down", -1], ["bpm-up", 1]]) {
      const b = $(id);
      const end = () => { clearTimeout(hold); clearInterval(hold); };
      b.addEventListener("click", () => setBpm(keep.bpm + d));
      // Ditahan berarti jalan terus
      b.addEventListener("pointerdown", () => { end(); hold = setTimeout(() => { hold = setInterval(() => setBpm(keep.bpm + d), 60); }, 450); });
      for (const e of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(e, end);
    }
    $("bpm-range").addEventListener("input", (e) => setBpm(+e.target.value));
    $("mt-play").addEventListener("click", toggle);
    // Diketuk saat jari menyentuh, bukan saat diangkat
    $("mt-tap").addEventListener("pointerdown", (e) => { if (e.button === 0) tapTempo(); });
    $("mt-tap").addEventListener("click", (e) => { if (!e.detail) tapTempo(); });
    document.addEventListener("keydown", (e) => {
      if ($("metronom-box").hidden || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      const t = e.target;
      if (t.closest('[role="tab"]') && e.key !== "t") return;
      const typed = t.matches(":focus-visible") && t.matches("button, a");
      const jump = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (e.key === " " && !typed) { e.preventDefault(); if (!e.repeat) toggle(); }
      else if (jump && !(t.closest(".top"))) { e.preventDefault(); setBpm(keep.bpm + jump * (e.shiftKey ? 10 : 1)); }
      else if (e.key.toLowerCase() === "t" && !e.repeat) tapTempo();
    });
    document.addEventListener("visibilitychange", () => { if (timer && !document.hidden) stayAwake(true); else if (timer && ctx) fill(); });
    paintBpm();
    drawBeats();
    return { stop, open() {} };
  })();

  /* ================= KAMUS CHORD ================= */
  const dict = (() => {
    const SIX = pitch.TUNINGS.filter((t) => t.notes.length === 6);
    let k = 0;
    let frets = null;       // bentuk di papan fret, satu angka per senar
    let boardFor = "";
    let cursor = [0, 0];

    const name = () => diagram.ROOTS[keep.root] + keep.kind;
    const strings = () => (keep.instrument === "guitar" ? tuningOf(keep.strings).notes : undefined);
    const kindName = (q) => (q === "" ? "mayor" : q === "m" ? "minor" : chord.pretty("C" + q).slice(1));

    function draw() {
      const find = keep.way === "find";
      if (!find && keep.instrument === "piano") keep.instrument = "guitar";
      seg($("ch-way"), [["find", say("Cari bentuk")], ["name", say("Cari nama")]], keep.way, (v) => { keep.way = v; save(); draw(); });
      seg($("ch-instrument"), [["guitar", say("Gitar")], ["ukulele", say("Ukulele")], ...(find ? [["piano", say("Piano")]] : [])], keep.instrument, (v) => { keep.instrument = v; k = 0; save(); draw(); });
      $("ch-tuning").hidden = keep.instrument !== "guitar";
      paintChoice($("ch-tuning"), tuningOf(keep.strings));
      $("ch-left").hidden = keep.instrument === "piano";
      $("ch-left").setAttribute("aria-pressed", String(diagram.view.left));
      $("ch-find").hidden = !find;
      $("ch-name-it").hidden = find;
      if (find) drawFind(); else drawBoard();
    }

    const toneList = (rootName, quality) => chord.TONES[quality].map((t) => chord.pretty(diagram.spell(rootName, t)));

    function drawFind() {
      seg($("ch-roots"), diagram.ROOTS.map((r, i) => [i, chord.pretty(r)]), keep.root, (v) => { keep.root = v; k = 0; save(); drawFind(); });
      seg($("ch-kinds"), practice.KINDS.map((q) => [q, say(kindName(q))]), keep.kind, (v) => { keep.kind = v; k = 0; save(); drawFind(); });
      const all = diagram.shapes(name(), keep.instrument, strings());
      $("ch-name").textContent = chord.pretty(name());
      $("ch-tones").textContent = toneList(diagram.ROOTS[keep.root], keep.kind).join(" ");
      $("ch-play").hidden = !all.length;
      $("ch-find").dataset.instrument = keep.instrument;
      if (!all.length) $("ch-pic").replaceChildren(h("p", { class: "muted" }, say("Belum ada bentuk yang enak di steman ini.")));
      else $("ch-pic").innerHTML = diagram.render(name(), keep.instrument, k, strings());
      $("ch-shapes").replaceChildren(...(all.length > 1 ? all : []).map((_, i) => {
        const b = h("button", { type: "button", "aria-pressed": String(i === k) });
        b.innerHTML = diagram.render(name(), keep.instrument, i, strings());
        b.addEventListener("click", () => { k = i; drawFind(); play(); $("ch-shapes").children[i].focus({ preventScroll: true }); });
        return b;
      }));
    }
    const play = () => hear(diagram.notes(name(), keep.instrument, k, strings()), keep.instrument);

    /* ---------- Papan fret ---------- */
    const open = () => strings() || diagram.INSTRUMENTS[keep.instrument].tuning;
    const sounding = () => open().map((n, i) => (frets[i] === null ? null : n + frets[i])).filter((n) => n !== null);

    function drawBoard() {
      const base = open();
      const box = $("rv-board");
      if (boardFor !== String(base)) {
        boardFor = String(base);
        frets = [...(diagram.shapes("C", keep.instrument, strings())[0] || base.map(() => 0))];
        cursor = [0, 0];
        box.style.setProperty("--n", base.length);
        const cells = [];
        base.forEach((n, s) => {
          for (let f = 0; f <= 12; f++) {
            const b = h("button", { type: "button", tabindex: "-1" }, h("span"));
            b.dataset.s = s;
            b.dataset.f = f;
            b.style.setProperty("--s", s);
            b.style.setProperty("--f", f);
            cells.push(b);
          }
        });
        const marks = [0, 3, 5, 7, 9, 12].map((f) => { const x = h("i", { class: "rv-num", "aria-hidden": "true" }, f ? String(f) : ""); x.style.setProperty("--f", f); return x; });
        box.replaceChildren(...marks, ...cells);
      }
      box.classList.toggle("left", diagram.view.left);
      for (const b of box.querySelectorAll("button")) {
        const s = +b.dataset.s;
        const f = +b.dataset.f;
        const n = noteName(base[s] + f);
        const on = frets[s] === f;
        b.setAttribute("aria-pressed", String(on));
        b.tabIndex = cursor[0] === s && cursor[1] === f ? 0 : -1;
        b.firstChild.textContent = f === 0 && frets[s] === null ? "×" : n;
        b.classList.toggle("dead", f === 0 && frets[s] === null);
        b.setAttribute("aria-label", say("Senar {n}", { n: noteName(base[s]) }) + ", " + (f ? say("fret {n}", { n: f }) : say("lepas")) + ", " + n);
      }
      result();
    }

    function result() {
      const notes = sounding();
      const found = diagram.identify(notes);
      const [first, ...more] = found;
      const shown = (x) => chord.pretty(x.name).replace(/\/([A-G])#/, "/$1♯").replace(/\/([A-G])b/, "/$1♭");
      $("rv-name").textContent = first ? shown(first) : notes.length ? "?" : "";
      const set = [...new Set([...notes].sort((a, b) => a - b).map((n) => n % 12))];
      const r = first && /^[A-G][#b]?/.exec(first.name)[0];
      $("rv-tones").textContent = first ? set.map((pc) => chord.pretty(diagram.spell(r, pc - first.root))).join(" ") : set.map((pc) => noteName(pc)).join(" ");
      $("rv-also").textContent = more.length ? say("Bisa juga disebut {n}", { n: more.slice(0, 3).map(shown).join(", ") })
        : first ? "" : say(notes.length ? "Belum ada namanya. Coba geser satu nada." : "Ketuk fret yang kamu tekan.");
      $("rv-play").hidden = !notes.length;
    }

    $("rv-board").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const s = +b.dataset.s;
      const f = +b.dataset.f;
      cursor = [s, f];
      frets[s] = frets[s] === f ? null : f;
      drawBoard();
      if (frets[s] !== null) hear([open()[s] + f], keep.instrument);
    });
    $("rv-board").addEventListener("keydown", (e) => {
      if (!e.key.startsWith("Arrow")) return;
      const wide = getComputedStyle($("rv-board")).getPropertyValue("--wide").trim() === "1";
      const flip = diagram.view.left ? -1 : 1;
      const [along, across] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
      const [ds, df] = wide ? [-across, along * flip] : [along * flip, across];
      cursor = [clamp(cursor[0] + ds, 0, open().length - 1), clamp(cursor[1] + df, 0, 12)];
      e.preventDefault();
      for (const b of $("rv-board").querySelectorAll("button")) {
        const here = +b.dataset.s === cursor[0] && +b.dataset.f === cursor[1];
        b.tabIndex = here ? 0 : -1;
        if (here) b.focus();
      }
    });
    $("rv-play").addEventListener("click", () => hear(sounding(), keep.instrument));
    $("rv-clear").addEventListener("click", () => { frets = frets.map(() => null); drawBoard(); });
    $("ch-play").addEventListener("click", play);
    $("ch-tuning").addEventListener("click", () => chooseTuning(SIX, tuningOf(keep.strings).id, (id) => { keep.strings = id; k = 0; save(); draw(); }));
    $("ch-left").addEventListener("click", () => {
      diagram.view.left = !diagram.view.left;
      api.store.set("prefs", { ...api.store.get("prefs", {}), left: diagram.view.left });
      draw();
    });
    return { stop() {}, open: draw };
  })();

  /* ================= LATIHAN ================= */
  const maker = (() => {
    let picked = -1;
    let unknown = [];
    const text = $("lt-text");
    const ID = () => practice.encode({ chords: keep.chords, bpm: keep.pace, beats: keep.size });
    const flats = () => chord.usesFlats(practice.guess(keep.chords));
    const shown = (n) => chord.pretty(chord.display(n, { flats: flats() }));

    function paintHint() {
      const n = keep.chords.length;
      const full = n >= practice.LIMIT.chords;
      const hint = unknown.length ? say("{n} belum dikenal.", { n: unknown.slice(0, 3).join(", ") })
        : full ? say("Sudah 16 chord, itu batasnya.") : !n ? say("Tulis di atas atau ketuk chord di bawah.") : say("Satu chord satu bar.");
      if ($("lt-hint").textContent !== hint) $("lt-hint").textContent = hint;
      $("lt-hint").classList.toggle("error", unknown.length > 0);
      return full;
    }

    function draw(typing) {
      const list = keep.chords;
      const key = practice.guess(list);
      if (picked >= list.length) picked = -1;
      if (!typing) { text.value = list.map((n) => chord.display(n, { flats: flats() })).join(" "); unknown = []; }
      $("lt-bars").replaceChildren(...list.map((n, i) => {
        // Tinggi dan warnanya sama dengan siluet lagu
        const [[, level, dark]] = brief.make({ key, beats: 1, chords: [[0, n]] }).strip;
        const b = h("button", { type: "button", "aria-pressed": String(i === picked), "aria-label": say("Chord {n}, {c}", { n: i + 1, c: shown(n) }) }, h("i", { class: dark ? "mi" : "ma" }), h("b", null, shown(n)));
        b.style.setProperty("--level", (30 + level * 11.5) / 100);
        b.style.setProperty("--len", shown(n).length);
        b.addEventListener("click", () => { picked = picked === i ? -1 : i; draw(); if (picked === i) hear(diagram.notes(n, "guitar"), "guitar"); const el = $("lt-bars").children[i]; if (el) el.firstChild.focus({ preventScroll: true }); });
        return h("li", null, b);
      }));
      const full = paintHint();
      const mine = picked >= 0;
      $("lt-left").hidden = $("lt-right").hidden = $("lt-drop").hidden = !mine;
      $("lt-left").disabled = picked === 0;
      $("lt-right").disabled = picked === list.length - 1;
      $("lt-clear").hidden = mine || !list.length;
      $("lt-key").textContent = say("Chord di {n}", { n: ui.key(key) });
      $("lt-family").replaceChildren(...practice.family(key).map((n) => {
        const b = h("button", { type: "button", "aria-label": say("Tambah {n}", { n: chord.pretty(n) }) }, chord.pretty(n));
        b.disabled = full;
        b.addEventListener("click", () => { add(n); });
        return b;
      }));
      $("lt-bpm").textContent = keep.pace + " BPM";
      $("lt-slow").disabled = keep.pace <= practice.LIMIT.slow;
      $("lt-fast").disabled = keep.pace >= practice.LIMIT.fast;
      seg($("lt-size"), [[3, "3"], [4, "4"]], keep.size, (v) => { keep.size = v; save(); draw(); });
      $("lt-go").disabled = $("lt-copy").disabled = !list.length;
    }

    function add(n) {
      const i = [...$("lt-family").children].indexOf(document.activeElement);
      keep.chords = [...keep.chords, n].slice(0, practice.LIMIT.chords);
      picked = -1;
      save();
      draw();
      hear(diagram.notes(n, "guitar"), "guitar");
      if (i >= 0) $("lt-family").children[i].focus({ preventScroll: true });
    }
    const move = (d) => () => {
      const list = keep.chords;
      [list[picked], list[picked + d]] = [list[picked + d], list[picked]];
      picked += d;
      save();
      draw();
    };
    const pace = (d) => () => { keep.pace = clamp(keep.pace + d, practice.LIMIT.slow, practice.LIMIT.fast); save(); draw(); };

    text.addEventListener("input", () => {
      const got = practice.read(text.value);
      // Kata yang masih diketik belum dianggap salah
      unknown = /[\s,|]$/.test(text.value) ? got.unknown : got.unknown.filter((w) => !text.value.endsWith(w));
      keep.chords = got.chords.slice(0, practice.LIMIT.chords);
      picked = -1;
      save();
      draw(true);
    });
    // Tombolnya jangan digambar ulang di sini, nanti ketukan yang memindahkan fokus hilang
    text.addEventListener("change", () => { unknown = practice.read(text.value).unknown; paintHint(); });
    $("lt-form").addEventListener("submit", (e) => {
      e.preventDefault();
      unknown = practice.read(text.value).unknown;
      if (unknown.length) { paintHint(); text.focus(); return; }
      const id = ID();
      if (id) location.href = "/song.html?id=" + id;
    });
    $("lt-left").addEventListener("click", move(-1));
    $("lt-right").addEventListener("click", move(1));
    $("lt-drop").addEventListener("click", () => {
      const was = [...keep.chords];
      keep.chords.splice(picked, 1);
      picked = -1;
      save();
      draw();
      toast("Chordnya dihapus.", { text: "Batalkan", fn: () => { keep.chords = was; save(); draw(); } });
    });
    $("lt-clear").addEventListener("click", () => {
      const was = keep.chords;
      keep.chords = [];
      save();
      draw();
      text.focus();
      toast("Chordnya dikosongkan.", { text: "Batalkan", fn: () => { keep.chords = was; save(); draw(); } });
    });
    $("lt-slow").addEventListener("click", pace(-5));
    $("lt-fast").addEventListener("click", pace(5));
    $("lt-copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(location.origin + "/song.html?id=" + ID()); toast("Tautannya disalin."); } catch (_) { toast("Tautannya belum bisa disalin di sini."); }
    });
    $("lt-list").replaceChildren(...practice.list.map((s) => ui.songRow(s)));
    return { stop() {}, open: () => draw() };
  })();

  /* ================= TAB ================= */
  const TOOLS = { tuner, metronom: metro, chord: dict, latihan: maker };
  let now = "";
  function show(id, focus) {
    if (id === now) return;
    if (now) TOOLS[now].stop();
    now = id;
    for (const t of TABS) {
      const b = $("tab-" + t);
      b.setAttribute("aria-selected", String(t === id));
      b.tabIndex = t === id ? 0 : -1;
      $(t + "-box").hidden = t !== id;
    }
    TOOLS[id].open();
    keep.tab = id;
    save();
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
    if (focus) $("tab-" + id).focus();
  }
  document.querySelector(".t-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); });
  document.querySelector(".t-tabs").addEventListener("keydown", (e) => {
    const i = TABS.indexOf(now);
    const to = { ArrowRight: (i + 1) % 4, ArrowLeft: (i + 3) % 4, Home: 0, End: 3 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(TABS[to], true);
  });
  const fromHash = () => TABS.find((t) => "#" + t === location.hash);
  window.addEventListener("hashchange", () => { const t = fromHash(); if (t) show(t); });
  // Mikrofon dilepas begitu halamannya tidak dilihat
  document.addEventListener("visibilitychange", () => { if (document.hidden && now === "tuner") tuner.stop(); });
  window.addEventListener("pagehide", () => TOOLS[now].stop());
  show(fromHash() || keep.tab);
})();
