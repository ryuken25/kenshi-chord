/* =================================================================
   KENSHICHORD — FIND
   Pop up "Cari chord", ada di semua halaman. File atau rekaman hanya
   hidup di memori selama pop up ini terbuka.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, detect, align, titles, player, sheet } = window.KC;
  const { h, clock } = ui;

  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="find" aria-labelledby="find-h">
    <div class="dlg">
      <div class="dlg-head"><h2 id="find-h">Cari chord</h2><button class="btn btn-small" type="button" id="find-close">Tutup</button></div>

      <div id="find-pick" class="stack">
        <form class="ask" id="yt-form" novalidate>
          <input type="url" id="yt" inputmode="url" autocomplete="off" aria-label="Link YouTube" placeholder="Tempel link YouTube" />
          <button class="btn btn-main">Buka</button>
        </form>
        <label class="drop" id="drop">
          <input type="file" id="file" accept="audio/*,video/mp4,.mp3,.m4a,.wav,.ogg,.flac,.aac" />
          <strong>Pilih file lagu</strong>
          <span class="muted">MP3, M4A, WAV, OGG, atau FLAC sampai 15 menit</span>
        </label>
        <button class="btn" type="button" id="mic">Dengarkan lewat mikrofon</button>
      </div>

      <div id="find-video" class="video" hidden>
        <div class="stack">
          <div class="yt" id="v-box"></div>
          <p class="muted small" id="v-note" role="status" hidden></p>
          <div id="v-next" class="stack">
            <p id="v-ask"></p>
            <button class="btn btn-main" type="button" id="v-hear">Putar dan dengarkan</button>
            <button class="btn" type="button" id="v-file">Pilih file lagunya</button>
            <p class="muted small">Suara YouTube tidak bisa diambil langsung oleh situs lain. Jadi videonya diputar sampai habis dan didengar lewat mikrofonmu. Pakai speaker, jangan earphone. Kalau punya filenya, hasilnya lebih cepat dan lebih rapi.</p>
          </div>
        </div>
        <div class="v-lyrics">
          <p class="small" id="v-status" role="status">Mencari lirik</p>
          <form id="v-form" class="two" novalidate>
            <label class="field">Judul lagu <input id="v-title" maxlength="200" autocomplete="off" /></label>
            <label class="field">Penyanyi <input id="v-artist" maxlength="200" autocomplete="off" /></label>
            <button class="btn btn-small">Cari liriknya lagi</button>
          </form>
          <div class="v-tools" id="v-tools" hidden>
            <select class="sort" id="v-pick" aria-label="Versi lirik"></select>
            <div class="step" role="group" aria-label="Geser lirik"><button type="button" id="v-early" aria-label="Lirik lebih cepat">−</button><output id="v-shift">0 dtk</output><button type="button" id="v-late" aria-label="Lirik lebih lambat">+</button></div>
          </div>
          <div class="v-lines" id="v-lines" tabindex="0" aria-label="Lirik"></div>
        </div>
      </div>

      <div id="find-listen" class="stack" hidden>
        <p id="mic-text"></p>
        <div class="level" id="level" aria-hidden="true"></div>
        <p class="error" id="mic-warn" hidden>Lagunya belum terdengar. Pakai speaker dan naikkan volumenya.</p>
        <p class="big-time" id="mic-time">0:00</p>
        <div class="row"><button class="btn btn-main" type="button" id="mic-done">Selesai</button><button class="btn" type="button" id="mic-cancel">Batal</button></div>
      </div>

      <form id="find-run" class="stack" hidden novalidate>
        <div>
          <p class="muted" id="run-status" role="status"></p>
          <div class="draw" id="run-track" role="progressbar" aria-label="Kemajuan" aria-valuemin="0" aria-valuemax="100"></div>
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
  let video = null;      // { id, tries, source, list, pick, lines, shift, ... } selama langkah video

  const fail = (t) => { $("find-error").textContent = t; $("find-error").hidden = !t; };
  const hint = (t) => { $("hint").textContent = t; $("hint").hidden = !t; };
  function show(...steps) {
    for (const s of ["pick", "video", "listen", "run"]) $("find-" + s).hidden = !steps.includes(s);
    $("v-next").hidden = steps.includes("listen");
    // Saat mendengarkan videonya, tombol selesai ditaruh tepat di bawah video
    if (steps.includes("video")) $("v-next").after($("find-listen")); else $("find-video").after($("find-listen"));
    box.classList.toggle("wide", steps.includes("video"));
    box.scrollTop = 0;
  }

  function reset() {
    turn++;
    if (abort) abort.abort();
    stopMic();
    closeVideo();
    song = null; youtube = null; lyric = null; filled = ""; abort = null; heardVideo = false;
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
  // Batal memilih file juga mengirim "cancel" yang naik sampai ke sini
  box.addEventListener("cancel", (e) => { if (e.target !== box) return; e.preventDefault(); close(); });
  box.addEventListener("click", (e) => { if (e.target === box && !busy()) close(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-find]");
    if (!b) return;
    e.preventDefault();
    open();
    if (b.dataset.find === "file") $("file").click();
    if (b.dataset.find === "mic") $("mic").click();
  });

  /* ================= DETEKSI ================= */
  const PART = { model: 0.15, audio: 0.05, beat: 0.4, chord: 0.2, melody: 0.2 };
  function progress(state) {
    const pct = Math.round(100 * Object.keys(PART).reduce((s, k) => s + PART[k] * (state[k] || 0), 0));
    $("run-track").style.setProperty("--p", pct / 100);
    $("run-track").setAttribute("aria-valuenow", pct);
    $("run-status").textContent = (state.model || 0) < 1 ? "Mengunduh model chord, cukup sekali"
      : (state.audio || 0) < 1 ? "Membaca lagunya" : "Mendengarkan chord, ketukan, dan melodi";
  }

  async function start(buffer, name, lead = 0) {
    fail(""); hint("");
    const mine = ++turn;
    // Lirik yang sudah dicocokkan dengan videonya ikut terbawa kalau yang didengar memang videonya
    const chosen = video && video.pick && heardVideo ? { lrclib: video.pick.id, shift: video.shift, name: video.pick } : null;
    closeVideo();
    song = null; lyric = chosen;
    const g = titles.fromFile(name);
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
      }, lead);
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
    heardVideo = false;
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
    if (lyric && lyric.name) { foundLyrics(lyric.name); lyric.name = null; return; }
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
    try { list = await api.huntLyrics([{ title, artist }], song.analysis.duration); } catch (_) { /* dianggap tidak ketemu */ }
    if (mine !== turn || !song || (lyric && lyric.own) || key !== $("f-title").value.trim() + "\n" + $("f-artist").value.trim()) return;
    const near = list.find((r) => r.synced && Math.abs(r.duration - song.analysis.duration) <= 4);
    if (near) {
      lyric = { lrclib: near.id };
      foundLyrics(near);
      return;
    }
    const plain = list.find((r) => r.plain);
    // Hasil pencarian judul sebelumnya diganti, tulisan orangnya jangan
    if ($("lyr-text").value === filled) { filled = plain ? plain.plain.replace(/\r/g, "") : ""; $("lyr-text").value = filled; }
    ownLyrics(plain ? `Teksnya ketemu dari ${plain.title} oleh ${plain.artist}, tapi waktunya belum cocok dengan lagu ini.` : "Belum ketemu. Kamu bisa menempel teksnya.");
  }
  function foundLyrics(r) {
    $("lyr-status").textContent = `Ketemu, ${r.title} oleh ${r.artist}.`;
    $("lyr-own").hidden = true;
    $("lyr-switch").hidden = false;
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
      if (heardVideo || (lyric && lyric.shift)) api.store.set("song." + saved.id, { video: heardVideo, lyricOffset: (lyric && lyric.shift) || 0, lyricId: (lyric && lyric.lrclib) || null });
      location.href = "/song.html?id=" + saved.id;
    } catch (err) {
      fail(err.message);
      $("run-save").disabled = false;
      $("run-save").textContent = "Simpan dan buka";
    }
  }
  $("find-run").addEventListener("submit", (e) => { e.preventDefault(); if (song && !abort) save(); });

  /* ================= YOUTUBE =================
     Dari link saja sudah ada video dan lirik yang jalan bareng.
     Chordnya perlu suara lagunya, jadi orangnya memilih lewat mikrofon atau file. */
  let heardVideo = false;

  $("yt-form").addEventListener("submit", (e) => { e.preventDefault(); link($("yt").value); });

  async function link(text) {
    if (!box.open) open();
    $("yt").value = text;
    fail(""); hint("");
    const id = api.youtubeId(text);
    if (!id) { fail("Link YouTube-nya belum benar. Contohnya https://youtu.be/ diikuti kode videonya."); $("yt").focus(); return; }
    const mine = turn;
    hint("Membuka videonya");
    try {
      const found = await api.findByYoutube(id);
      if (mine !== turn) return;
      if (found) { location.href = "/song.html?id=" + found; return; }
      const info = await api.youtube(id);
      if (mine !== turn) return;
      hint("");
      youtube = id;
      showVideo(id, info);
    } catch (err) { if (mine === turn) { hint(""); fail(err.message); } }
  }

  function showVideo(id, info) {
    const g = info.title ? titles.guess(info.title, info.channel) : { title: "", artist: "", tries: [] };
    const v = { id, tries: g.tries, source: null, list: [], pick: null, lines: [], shift: 0, at: -2, touched: -Infinity };
    video = v;
    $("v-title").value = g.title;
    $("v-artist").value = g.artist;
    $("v-ask").replaceChildren("Chord lagu ini belum ada di koleksi. Pilih cara membuatnya.");
    note("");
    showLines([]);
    show("video");
    const locked = info.locked;
    if (locked) noPlayer(v);
    else {
      const source = new player.YouTubeSource($("v-box"), id, 0, () => {}, () => noPlayer(v));
      source.ready().then(() => { if (video === v) v.source = source; else source.close(); }, () => {});
    }
    v.clock = setInterval(() => followVideo(v), 120);
    hunt(v);
  }
  const note = (t) => { $("v-note").textContent = t; $("v-note").hidden = !t; };

  function noPlayer(v) {
    if (video !== v) return;
    if (v.source) v.source.close();
    v.source = null;
    v.blocked = true;
    $("v-box").replaceChildren(h("a", { class: "btn", href: "https://youtu.be/" + v.id, target: "_blank", rel: "noopener" }, "Buka di YouTube"));
    note("Pemilik video ini tidak mengizinkan diputar di situs lain. Buka di YouTube, lalu kembali ke sini dan tekan dengarkan.");
    $("v-hear").textContent = "Dengarkan lewat mikrofon";
  }

  function closeVideo() {
    if (!video) return;
    clearInterval(video.clock);
    if (video.source) video.source.close();
    video = null;
    $("v-box").replaceChildren();
    $("v-hear").textContent = "Putar dan dengarkan";
  }

  /** Panjang video baru diketahui setelah pemutarnya siap. */
  async function lengthOf(v) {
    for (let i = 0; i < 40 && video === v && !v.blocked; i++) {
      const d = v.source ? v.source.duration : 0;
      if (d) return d;
      await new Promise((ok) => setTimeout(ok, 150));
    }
    return 0;
  }

  async function hunt(v) {
    const go = (v.go = (v.go || 0) + 1);
    const stale = () => video !== v || v.go !== go;
    v.pick = null;
    $("v-tools").hidden = true;
    showLines([]);
    if (!v.tries.length) { $("v-status").textContent = "Isi judul dan penyanyinya supaya liriknya bisa dicari."; return; }
    $("v-status").textContent = "Mencari lirik";
    let list = [];
    try { list = await api.huntLyrics(v.tries, await lengthOf(v)); } catch (e) { if (!stale()) $("v-status").textContent = e.message; return; }
    if (stale()) return;
    v.list = list.filter((r) => r.synced).slice(0, 12);
    if (!v.list.length) {
      $("v-status").textContent = list.length ? "Teksnya ada, tapi belum bertanda waktu." : "Liriknya belum ketemu. Coba betulkan judul atau penyanyinya.";
      showLines(list.length ? align.textLines(list[0].plain).map((text) => ({ text })) : []);
      return;
    }
    $("v-pick").replaceChildren(...v.list.map((r, i) => h("option", { value: i }, `${r.title}, ${r.artist} (${clock(r.duration)})`)));
    $("v-tools").hidden = false;
    usePick(v, 0);
  }
  function usePick(v, i) {
    v.pick = v.list[i];
    v.shift = 0;
    const total = v.source ? v.source.duration : 0;
    const far = total && Math.abs(v.pick.duration - total) > 4;
    $("v-status").textContent = far ? "Lirik dari LRCLIB. Panjang lagunya beda dengan video ini, jadi mungkin perlu digeser." : "Lirik dari LRCLIB. Pencet barisnya untuk loncat ke sana.";
    showLines(sheet.parseLrc(v.pick.synced).filter((l) => l.text));
    shiftBy(0);
  }
  function shiftBy(d) {
    if (!video) return;
    video.shift = +(video.shift + d).toFixed(1);
    video.at = -2;
    $("v-shift").textContent = (video.shift > 0 ? "+" : "") + String(video.shift).replace(".", ",") + " dtk";
  }
  function showLines(lines) {
    if (video) { video.lines = lines; video.at = -2; }
    $("v-lines").hidden = !lines.length;
    $("v-lines").scrollTop = 0;
    $("v-lines").replaceChildren(...lines.map((l, i) => (l.t === undefined ? h("p", null, l.text) : h("button", { type: "button", "data-i": i }, l.text))));
  }
  function followVideo(v) {
    if (video !== v || !v.source || !v.lines.length || v.lines[0].t === undefined) return;
    const t = v.source.time() - v.shift;
    let i = -1;
    while (i + 1 < v.lines.length && v.lines[i + 1].t <= t + 0.1) i++;
    if (i === v.at) return;
    const rows = $("v-lines").children;
    if (rows[v.at]) rows[v.at].classList.remove("on");
    v.at = i;
    const on = rows[i];
    if (!on) return;
    on.classList.add("on");
    const list = $("v-lines");
    if (performance.now() - v.touched > 3000) list.scrollTo({ top: on.offsetTop - list.clientHeight / 2 + on.offsetHeight / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  $("v-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = $("v-title").value.trim();
    const artist = $("v-artist").value.trim();
    if (!title) { $("v-title").focus(); return; }
    video.tries = [{ title, artist }];
    hunt(video);
  });
  $("v-pick").addEventListener("change", (e) => usePick(video, +e.target.value));
  $("v-early").addEventListener("click", () => shiftBy(-0.5));
  $("v-late").addEventListener("click", () => shiftBy(0.5));
  for (const ev of ["wheel", "touchmove"]) $("v-lines").addEventListener(ev, () => { if (video) video.touched = performance.now(); }, { passive: true });
  $("v-lines").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    // Saat sedang didengarkan jangan loncat, nanti chordnya ikut berantakan
    if (b && video.source && !mic) video.source.seek(Math.max(0, video.lines[+b.dataset.i].t + video.shift));
  });
  function carry() { $("f-title").value = $("v-title").value.trim(); $("f-artist").value = $("v-artist").value.trim(); }
  $("v-file").addEventListener("click", () => { carry(); $("file").click(); });
  $("v-hear").addEventListener("click", () => { carry(); listen(video); });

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
  $("mic").addEventListener("click", () => listen(null));

  /** v = video yang ikut diputar. Rekaman hanya jalan selama videonya jalan, jadi waktunya sama. */
  async function listen(v) {
    fail(""); hint("");
    const mine = turn;
    let stream;
    try {
      // Peredam bising dimatikan, karena musik dianggap bising
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (_) { fail("Mikrofonnya belum diizinkan atau tidak ada. Kamu masih bisa memilih file lagunya."); return; }
    if (mine !== turn || !box.open || mic) { stream.getTracks().forEach((t) => t.stop()); return; }
    const source = v && v.source;
    const rec = new MediaRecorder(stream);
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ear = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(ear);
    const wave = new Uint8Array(ear.fftSize);
    let from = performance.now();
    let loud = 0;
    $("mic-text").textContent = source ? "Biarkan videonya jalan sampai habis. Selesainya otomatis, atau tekan selesai kalau sudah cukup. Kalau belum jalan, tekan putar di videonya."
      : "Putar lagunya di dekat mikrofon. Tekan selesai kalau lagunya sudah habis.";
    $("mic-warn").hidden = true;
    if (v) show("video", "listen"); else show("listen");
    mic = { rec, parts, stream, ctx, video: !!source, lead: 0 };
    if (source) { source.seek(0); source.play(); } else rec.start(1000);
    mic.timer = setInterval(() => {
      ear.getByteTimeDomainData(wave);
      const now = Math.max(...wave.map((x) => Math.abs(x - 128))) / 90;
      $("level").style.setProperty("--v", Math.min(1, now).toFixed(2));
      let s = (performance.now() - from) / 1000;
      if (source) {
        s = source.time();
        // Iklan dan jeda memuat tidak ikut terekam
        const on = source.playing && s > 0.02;
        if (on && rec.state === "inactive") { mic.lead = s; rec.start(1000); from = performance.now(); }
        else if (on && rec.state === "paused") rec.resume();
        else if (!on && rec.state === "recording") rec.pause();
        if (source.ended && rec.state !== "inactive") { finish(); return; }
      }
      loud = Math.max(loud, now);
      if (rec.state === "recording" && performance.now() - from > 7000) $("mic-warn").hidden = loud > 0.06;
      $("mic-time").textContent = clock(s);
      if (s > 14.8 * 60) finish();
    }, 100);
  }
  async function finish() {
    if (!mic) return;
    const { lead, video: seen } = mic;
    if (mic.rec.state === "inactive") { fail("Videonya belum jalan. Tekan putar di videonya dulu."); return; }
    const blob = await stopMic();
    if (!blob) return;
    heardVideo = seen;
    start(await blob.arrayBuffer(), "", lead);
  }
  $("mic-done").addEventListener("click", finish);
  $("mic-cancel").addEventListener("click", () => {
    if (!video) { reset(); return; }
    stopMic();
    if (video.source) video.source.pause();
    show("video");
  });
  window.addEventListener("beforeunload", (e) => { if (busy() && song && $("run-save").textContent !== "Menyimpan") e.preventDefault(); });

  // Versi lama menaruh salinan lagu di browser. Sekarang tidak lagi, jadi dibersihkan.
  try { indexedDB.deleteDatabase("kenshichord"); } catch (_) { /* mode privat */ }

  const wanted = new URLSearchParams(location.search).get("yt");
  if (wanted) { history.replaceState(null, "", location.pathname); link(wanted); }
  if (location.hash === "#cari") { history.replaceState(null, "", location.pathname + location.search); open(); }
  window.KC.find = { open, link };
})();
