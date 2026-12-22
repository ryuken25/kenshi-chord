/* =================================================================
   KENSHICHORD — FIND
   Pop up "Cari chord", ada di semua halaman. File atau rekaman hanya
   hidup di memori selama pop up ini terbuka.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, detect, align } = window.KC;
  const { h, clock } = ui;

  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="find" aria-labelledby="find-h">
    <div class="dlg">
      <div class="dlg-head"><h2 id="find-h">Cari chord</h2><button class="btn btn-small" type="button" id="find-close">Tutup</button></div>

      <div id="find-pick" class="stack">
        <label class="drop" id="drop">
          <input type="file" id="file" accept="audio/*,video/mp4,.mp3,.m4a,.wav,.ogg,.flac,.aac" />
          <strong>Pilih file lagu</strong>
          <span class="muted">MP3, M4A, WAV, OGG, atau FLAC sampai 15 menit</span>
        </label>
        <button class="btn" type="button" id="mic">Dengarkan lewat mikrofon</button>
        <form class="or" id="yt-form" novalidate>
          <label class="field">Atau cari dari link YouTube <input type="url" id="yt" inputmode="url" autocomplete="off" placeholder="https://youtu.be/..." /></label>
          <button class="btn">Cari</button>
        </form>
      </div>

      <div id="find-listen" class="stack" hidden>
        <p>Putar lagunya di dekat mikrofon. Tekan selesai kalau lagunya sudah habis.</p>
        <div class="level" id="level" aria-hidden="true"></div>
        <p class="big-time" id="mic-time">0:00</p>
        <div class="row"><button class="btn btn-main" type="button" id="mic-done">Selesai</button><button class="btn" type="button" id="mic-cancel">Batal</button></div>
      </div>

      <form id="find-run" class="stack" hidden novalidate>
        <div>
          <p class="muted" id="run-status" role="status"></p>
          <div class="blade" id="run-track" role="progressbar" aria-label="Kemajuan" aria-valuemin="0" aria-valuemax="100"></div>
        </div>
        <div class="two">
          <label class="field">Judul lagu <input id="f-title" maxlength="200" autocomplete="off" /></label>
          <label class="field">Penyanyi <input id="f-artist" maxlength="200" autocomplete="off" /></label>
        </div>
        <fieldset class="lyr" id="lyr">
          <legend>Lirik</legend>
          <p id="lyr-status" role="status">Dicari setelah chordnya selesai.</p>
          <div id="lyr-own" class="stack" hidden>
            <label class="field"><span class="sr">Tempel lirik</span><textarea id="lyr-text" rows="5" placeholder="Tempel teks lirik di sini, atau biarkan kosong"></textarea></label>
            <div class="row">
              <select id="lyr-lang" class="sort" aria-label="Bahasa lagu"><option value="indonesian">Indonesia</option><option value="english">Inggris</option><option value="japanese">Jepang</option><option value="korean">Korea</option><option value="malay">Melayu</option><option value="javanese">Jawa</option></select>
              <button class="btn" type="button" id="lyr-listen">Dengarkan vokalnya</button>
            </div>
            <small class="muted" id="lyr-note">Perlu unduh model 77 MB sekali. Kalau teksnya kamu tempel, waktunya dicocokkan. Kalau kosong, kata-katanya ditebak dan bisa banyak yang salah.</small>
          </div>
          <button class="link" type="button" id="lyr-switch" hidden>Bukan yang ini, pakai lirik sendiri</button>
        </fieldset>
        <p class="muted small">Judul, chord, dan melodi tampil di koleksi umum. File lagunya langsung dibuang.</p>
        <div class="row"><button class="btn btn-main" id="run-save" disabled>Simpan dan buka</button><button class="btn" type="button" id="run-cancel">Mulai lagi</button></div>
      </form>

      <p id="hint" role="status" hidden></p>
      <p class="error" id="find-error" role="alert" hidden></p>
    </div>
  </dialog>`);

  const $ = (id) => document.getElementById(id);
  const box = $("find");
  let turn = 0;          // naik setiap mulai atau batal, supaya hasil lama diabaikan
  let song = null;       // { hash, analysis, melody, y }
  let youtube = null;
  let lyric = null;      // { lrclib } atau { own }
  let filled = "";       // teks yang diisi oleh pencarian, bukan oleh orangnya
  let abort = null;      // transkrip yang sedang jalan

  const fail = (t) => { $("find-error").textContent = t; $("find-error").hidden = !t; };
  const hint = (t) => { $("hint").textContent = t; $("hint").hidden = !t; };
  function show(step) { for (const s of ["pick", "listen", "run"]) $("find-" + s).hidden = s !== step; }

  function reset() {
    turn++;
    if (abort) abort.abort();
    stopMic();
    song = null; youtube = null; lyric = null; filled = ""; abort = null;
    for (const f of ["f-title", "f-artist", "lyr-text", "yt"]) $(f).value = "";
    fail(""); hint(""); show("pick");
  }

  function open() { if (!box.open) { reset(); box.showModal(); } }
  const busy = () => !$("find-run").hidden || !$("find-listen").hidden;
  let sure = 0;
  function close() {
    // Hasil yang belum disimpan jangan hilang karena salah pencet
    if (busy() && Date.now() - sure > 4000) { sure = Date.now(); hint("Hasilnya belum disimpan. Tekan tutup sekali lagi untuk membuangnya."); return; }
    reset(); box.close();
  }
  $("find-close").addEventListener("click", close);
  box.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  box.addEventListener("click", (e) => { if (e.target === box && !busy()) close(); });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-find]")) { e.preventDefault(); open(); } });

  /** "01. Artis - Judul (Official Video).mp3" → { artist, title } */
  function guess(name) {
    const clean = name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/_/g, " ")
      .replace(/[([](official|lyrics?|audio|video|mv|m\/v|hd|hq|4k|visualizer|music video)[^)\]]*[)\]]/gi, "")
      .replace(/^\d{1,3}[.\s-]+(?=\D)/, "").replace(/\s+/g, " ").trim();
    const cut = clean.split(/\s+[-–—]\s+/);
    return cut.length > 1 ? { artist: cut[0], title: cut.slice(1).join(" - ") } : { artist: "", title: clean };
  }

  /* ================= DETEKSI ================= */
  const PART = { model: 0.15, audio: 0.05, beat: 0.4, chord: 0.2, melody: 0.2 };
  function progress(state) {
    const pct = Math.round(100 * Object.keys(PART).reduce((s, k) => s + PART[k] * (state[k] || 0), 0));
    $("run-track").style.setProperty("--p", pct / 100);
    $("run-track").setAttribute("aria-valuenow", pct);
    $("run-status").textContent = (state.model || 0) < 1 ? "Mengunduh model chord, cukup sekali"
      : (state.audio || 0) < 1 ? "Membaca lagunya" : "Mendengarkan chord, ketukan, dan melodi";
  }

  async function start(buffer, name) {
    fail(""); hint("");
    const mine = ++turn;
    song = null; lyric = null;
    const g = guess(name);
    if (!$("f-title").value) { $("f-title").value = g.title; $("f-artist").value = $("f-artist").value || g.artist; }
    $("run-save").disabled = true;
    $("run-save").textContent = "Simpan dan buka";
    $("lyr-status").textContent = "Dicari setelah chordnya selesai.";
    $("lyr-own").hidden = true;
    $("lyr-switch").hidden = true;
    show("run");
    const state = {};
    progress(state);
    try {
      const hash = await detect.sha256(buffer);
      const known = await api.findByHash(hash).catch(() => ({}));
      if (mine !== turn) return;
      if (known.id && known.complete) { location.href = "/song.html?id=" + known.id; return; }
      const found = await detect.run(buffer, (stage, p) => {
        if (mine !== turn) return;
        state[stage] = Math.max(state[stage] || 0, p);
        progress(state);
      });
      if (mine !== turn) return;
      song = { hash, ...found };
      const n = new Set(found.analysis.chords.map((c) => c[1]).filter((c) => c !== "N")).size;
      $("run-status").textContent = `Selesai. Ada ${n} chord berbeda dan ${found.melody.length} nada melodi.`;
      $("run-track").style.setProperty("--p", 1);
      $("run-save").disabled = false;
      if (known.id) { await save(); return; }
      lookup();
    } catch (e) {
      if (mine !== turn) return;
      show("pick");
      if (!(e instanceof detect.DetectError)) console.error(e);
      fail(e instanceof detect.DetectError ? e.message : "Chordnya gagal dibaca. Coba lagi, atau pakai browser versi terbaru.");
    }
  }

  async function take(file) {
    if (!file) return;
    if (file.size > 300 * 1024 * 1024) return fail("Filenya terlalu besar. Batasnya 300 MB.");
    try { await start(await file.arrayBuffer(), file.name); } catch (_) { fail("Filenya gagal dibaca. Coba pilih lagi."); }
  }
  $("file").addEventListener("change", (e) => { const f = e.target.files[0]; take(f); e.target.value = ""; });
  $("run-cancel").addEventListener("click", reset);

  // File boleh dijatuhkan di mana saja
  const hasFile = (e) => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragover", (e) => { if (!hasFile(e)) return; e.preventDefault(); open(); $("drop").classList.add("over"); });
  window.addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("drop").classList.remove("over"); });
  window.addEventListener("drop", (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    $("drop").classList.remove("over");
    if (!busy()) take(e.dataTransfer.files[0]);
  });

  /* ================= LIRIK ================= */
  async function lookup() {
    const mine = turn;
    const title = $("f-title").value.trim();
    const artist = $("f-artist").value.trim();
    if (!song || (lyric && lyric.own)) return;
    lyric = null;
    $("lyr-switch").hidden = true;
    // Judul saja sering mengenai lagu lain
    if (!title || !artist) { ownLyrics("Isi judul dan penyanyinya supaya liriknya bisa dicari, atau pakai lirik sendiri."); return; }
    $("lyr-status").textContent = "Mencari lirik";
    const key = title + "\n" + artist;
    let list = [];
    try { list = await api.searchLyrics({ title, artist, duration: song.analysis.duration }); } catch (_) { /* dianggap tidak ketemu */ }
    if (mine !== turn || !song || (lyric && lyric.own) || key !== $("f-title").value.trim() + "\n" + $("f-artist").value.trim()) return;
    const near = list.find((r) => r.synced && Math.abs(r.duration - song.analysis.duration) <= 4);
    if (near) {
      lyric = { lrclib: near.id };
      $("lyr-status").textContent = `Ketemu, ${near.title} oleh ${near.artist}.`;
      $("lyr-own").hidden = true;
      $("lyr-switch").hidden = false;
      return;
    }
    const plain = list.find((r) => r.plain);
    // Hasil pencarian judul sebelumnya diganti, tulisan orangnya jangan
    if ($("lyr-text").value === filled) { filled = plain ? plain.plain.replace(/\r/g, "") : ""; $("lyr-text").value = filled; }
    ownLyrics(plain ? `Teksnya ketemu dari ${plain.title} oleh ${plain.artist}, tapi waktunya belum cocok dengan lagu ini.` : "Belum ketemu. Kamu bisa menempel teksnya.");
  }
  function ownLyrics(text) {
    $("lyr-status").textContent = text;
    $("lyr-own").hidden = false;
    $("lyr-switch").hidden = true;
  }
  $("lyr-switch").addEventListener("click", () => { lyric = null; ownLyrics("Tempel teks liriknya di sini."); $("lyr-text").focus(); });
  for (const f of ["f-title", "f-artist"]) $(f).addEventListener("change", lookup);
  $("lyr-text").addEventListener("input", () => {
    if (lyric && lyric.own) { lyric = null; $("lyr-status").textContent = "Teksnya berubah, jadi waktunya perlu dicocokkan lagi."; }
    if (/[\u3040-\u30ff]/.test($("lyr-text").value)) $("lyr-lang").value = "japanese";
  });

  $("lyr-listen").addEventListener("click", async () => {
    if (abort) { abort.abort(); return; }
    if (!song) return;
    fail("");
    const mine = turn;
    const text = align.textLines($("lyr-text").value);
    abort = new AbortController();
    $("lyr-listen").textContent = "Berhenti";
    $("run-save").disabled = true;
    try {
      const heard = await detect.transcribe(song.y, $("lyr-lang").value, (stage, p) => {
        if (mine === turn) $("lyr-status").textContent = (stage === "model" && p < 1 ? "Mengunduh model lirik " : "Mendengarkan vokal ") + Math.round((stage === "model" && p >= 1 ? 0 : p) * 100) + "%";
      }, abort.signal);
      if (mine !== turn) return;
      if (text.length) {
        const { lines, match } = align.toWords(text, heard, song.analysis.duration);
        if (match >= 0.2) {
          lyric = { own: lines };
          $("lyr-status").textContent = `Waktunya sudah dicocokkan. ${Math.round(match * 100)}% kata terdengar sama dengan teksnya.`;
        } else {
          $("lyr-status").textContent = "Vokalnya kurang jelas untuk dicocokkan. Teksnya tetap dipakai, waktunya bisa kamu ketuk sendiri nanti.";
        }
      } else {
        const lines = align.fromHeard(heard);
        if (lines.length) {
          $("lyr-text").value = lines.map((l) => l.words.map((w) => w.w).join(" ")).join("\n");
          lyric = { own: lines };
          $("lyr-status").textContent = "Ini tebakan dari suaranya. Perbaiki yang salah, lalu tekan dengarkan lagi supaya waktunya pas.";
        } else $("lyr-status").textContent = "Tidak ada vokal yang terdengar jelas.";
      }
    } catch (e) {
      if (mine !== turn) return;
      if (e.name !== "AbortError") console.error(e);
      $("lyr-status").textContent = e.name === "AbortError" ? "Dihentikan. Chordnya tetap bisa disimpan." : "Model liriknya gagal jalan di perangkat ini. Chordnya tetap bisa disimpan.";
    } finally {
      if (mine === turn) { abort = null; $("lyr-listen").textContent = "Dengarkan vokalnya"; $("run-save").disabled = false; }
    }
  });

  /* ================= SIMPAN ================= */
  async function save() {
    const title = $("f-title").value.trim();
    fail("");
    if (!title) { fail("Isi judul lagunya dulu."); $("f-title").focus(); return; }
    $("run-save").disabled = true;
    $("run-save").textContent = "Menyimpan";
    const text = align.textLines($("lyr-text").value);
    // Teks yang belum dicocokkan tetap disimpan, dibagi mengikuti melodi
    const own = lyric && lyric.own ? lyric.own : !lyric && text.length ? align.toMelody(text, song.melody, song.analysis.duration) : null;
    try {
      const saved = await api.saveSong({
        title, artist: $("f-artist").value.trim(), audio_hash: song.hash, youtube_id: youtube,
        analysis: song.analysis, melody: song.melody, lrclib_id: (lyric && lyric.lrclib) || null, own_lyrics: own
      });
      location.href = "/song.html?id=" + saved.id;
    } catch (err) {
      fail(err.message);
      $("run-save").disabled = false;
      $("run-save").textContent = "Simpan dan buka";
    }
  }
  $("find-run").addEventListener("submit", (e) => { e.preventDefault(); if (song && !abort) save(); });

  /* ================= YOUTUBE ================= */
  $("yt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    fail(""); hint("");
    const id = api.youtubeId($("yt").value);
    if (!id) { fail("Link YouTube-nya belum benar."); $("yt").focus(); return; }
    const mine = turn;
    hint("Mencari di koleksi");
    try {
      const found = await api.findByYoutube(id);
      if (mine !== turn) return;
      if (found) { location.href = "/song.html?id=" + found; return; }
      const info = await api.youtube(id);
      if (mine !== turn) return;
      youtube = id;
      const g = guess(info.title);
      $("f-title").value = g.title;
      $("f-artist").value = g.artist || info.channel.replace(/ - Topic$/, "");
      hint(`Chord untuk "${info.title}" belum ada. Pilih file lagunya di atas, dan videonya nanti ikut terpasang.`);
    } catch (err) { if (mine === turn) { hint(""); fail(err.message); } }
  });

  /* ================= MIKROFON ================= */
  let mic = null;
  function stopMic() {
    if (!mic) return null;
    const m = mic;
    mic = null;
    clearInterval(m.timer);
    const done = new Promise((resolve) => { m.rec.onstop = () => resolve(new Blob(m.parts, { type: m.rec.mimeType })); });
    if (m.rec.state !== "inactive") m.rec.stop();
    m.stream.getTracks().forEach((t) => t.stop());
    m.ctx.close();
    return done;
  }
  $("mic").addEventListener("click", async () => {
    fail(""); hint("");
    const mine = turn;
    let stream;
    try {
      // Peredam bising dimatikan, karena musik dianggap bising
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (_) { fail("Mikrofonnya belum diizinkan atau tidak ada."); return; }
    if (mine !== turn || !box.open) { stream.getTracks().forEach((t) => t.stop()); return; }
    const rec = new MediaRecorder(stream);
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.start(1000);
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ear = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(ear);
    const wave = new Uint8Array(ear.fftSize);
    const from = performance.now();
    show("listen");
    mic = { rec, parts, stream, ctx, timer: setInterval(() => {
      const s = (performance.now() - from) / 1000;
      $("mic-time").textContent = clock(s);
      ear.getByteTimeDomainData(wave);
      $("level").style.setProperty("--v", Math.min(1, Math.max(...wave.map((v) => Math.abs(v - 128))) / 90).toFixed(2));
      if (s > 14.8 * 60) finish();
    }, 100) };
  });
  async function finish() {
    const blob = await stopMic();
    if (blob) start(await blob.arrayBuffer(), "");
  }
  $("mic-done").addEventListener("click", finish);
  $("mic-cancel").addEventListener("click", reset);
  window.addEventListener("beforeunload", (e) => { if (busy() && song && $("run-save").textContent !== "Menyimpan") e.preventDefault(); });

  // Versi lama menaruh salinan lagu di browser. Sekarang tidak lagi, jadi dibersihkan.
  try { indexedDB.deleteDatabase("kenshichord"); } catch (_) { /* mode privat */ }

  if (location.hash === "#cari") { history.replaceState(null, "", location.pathname + location.search); open(); }
  window.KC.find = { open };
})();
