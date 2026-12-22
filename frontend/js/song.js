/* =================================================================
   KENSHICHORD — SONG
   Lembar chord yang jalan bareng lagunya.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, chord, diagram, sheet, player } = window.KC;
  const { h, clock } = ui;
  const $ = (id) => document.getElementById(id);
  const id = new URLSearchParams(location.search).get("id") || "";

  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
  };

  // Pilihan yang berlaku untuk semua lagu
  const prefs = Object.assign({ instrument: "guitar", simple: false, size: 1, scroll: true, romaji: "both", chords: true }, api.store.get("prefs", {}));
  // Pilihan per lagu
  const mine = Object.assign({ shift: 0, capo: 0, lyricId: null, noLyrics: false, lyricOffset: 0, ytOffset: 0 }, api.store.get("song." + id, {}));
  const savePrefs = () => api.store.set("prefs", prefs);
  const saveMine = () => api.store.set("song." + id, mine);

  let song = null;
  let lines = null;       // [{ t, text, words? }]
  let japanese = false;
  let model = null;       // hasil sheet.build
  let marks = null;       // elemen dan waktu untuk penanda jalan
  let source = null;
  let sourceKind = "";
  let rate = 1;
  let metro = null;
  let metroOn = false;
  let userScrolled = -Infinity;

  /* ================= MUAT ================= */
  async function init() {
    try {
      song = await api.getSong(id);
    } catch (e) {
      $("title").textContent = e.status === 404 ? "Lagu ini tidak ada" : "Lagunya gagal dimuat";
      $("artist").replaceChildren(e.status === 404 ? "Mungkin sudah dihapus. " : e.message + " ", h("a", { href: "/library.html" }, "Buka koleksi"));
      return;
    }
    head();
    metro = new player.Metronome(song.analysis.beats, song.analysis.downbeats);
    $("layout").hidden = false;
    $("dock").hidden = false;
    $("t-end").textContent = clock(song.analysis.duration);
    $("seek").max = song.analysis.duration;
    if (song.lyrics) setLines(song.lyrics.map((l) => ({ ...l, text: l.words.map((w) => w.w).join(" ") })));
    draw();
    settings();
    await Promise.all([chooseSource(), song.lyrics ? null : autoLyrics()]);
  }

  function head() {
    const a = song.analysis;
    document.title = song.title + (song.artist ? ", " + song.artist : "") + " | Kenshi Chord";
    $("title").textContent = song.title;
    $("artist").textContent = [song.artist, song.credit].filter(Boolean).join(". ").replace("..", ".");
    const fact = (label, value) => h("span", null, label + " ", h("b", null, value));
    $("meta").replaceChildren(...[
      fact("Nada dasar", chord.keyName(a.key, mine.shift)),
      a.bpm ? fact("Tempo", Math.round(a.bpm * rate) + " BPM") : null,
      fact("Birama", a.time_sig),
      mine.capo ? fact("Capo", "fret " + mine.capo) : null
    ].filter(Boolean));
  }

  /* ================= SUMBER SUARA ================= */
  function notice(text) { $("notice-text").textContent = text; $("notice").hidden = !text; }

  async function useSource(kind, make) {
    if (source) source.close();
    source = null;
    const next = make();
    await next.ready();
    source = next;
    sourceKind = kind;
    source.rate(rate);
    onState();
  }

  async function chooseSource() {
    const file = await api.audio.get(id);
    try {
      if (file) { notice(""); return await useSource("file", () => new player.AudioSource(URL.createObjectURL(file), onState)); }
      if (song.audio_url) { notice(""); return await useSource("file", () => new player.AudioSource(song.audio_url, onState)); }
      if (song.youtube_id) {
        $("yt-box").hidden = false;
        notice("");
        await useSource("youtube", () => new player.YouTubeSource($("yt-box"), song.youtube_id, mine.ytOffset, onState, noVideo));
        settings();
        return;
      }
      notice("File lagunya belum ada di perangkat ini. Chord tetap bisa jalan tanpa suara, atau pilih filenya.");
    } catch (e) {
      return noVideo(e);
    }
    await silent();
  }

  const silent = () => useSource("silent", () => new player.SilentSource(song.analysis.duration, onState));

  /** Video bisa ditolak saat dimuat, atau baru saat mulai diputar. */
  async function noVideo(e) {
    if (sourceKind === "silent") return;
    $("yt-box").hidden = true;
    notice(e.message + " Chord tetap bisa jalan tanpa suara, atau pilih file lagunya.");
    await silent();
    settings();
  }

  $("attach").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      await useSource("file", () => new player.AudioSource(URL.createObjectURL(file), onState));
      await api.audio.put(id, file);
      $("yt-box").hidden = true;
      const far = Math.abs(source.duration - song.analysis.duration) > 3;
      notice(far ? "Panjang file ini beda dengan yang dianalisis, jadi chordnya bisa meleset." : "");
    } catch (err) {
      await silent();
      notice(err.message);
    }
  });

  /* ================= LIRIK ================= */
  async function setLines(list) {
    lines = list;
    japanese = !!list && list.some((l) => /[\u3040-\u30ff]/.test(l.text));
    if (japanese && list.some((l) => !l.words)) {
      const source_ = list;
      api.romaji(list.map((l) => l.text.slice(0, 300))).then((words) => {
        if (lines !== source_) return;
        source_.forEach((l, i) => { if (words[i].length) l.words = words[i]; });
        draw();
        settings();
      }).catch(() => { /* tanpa romaji pun lembarnya tetap jalan */ });
    }
  }

  async function applyLyrics(found) {
    const list = sheet.parseLrc(found.synced);
    if (!list.length) return false;
    await setLines(list);
    draw();
    settings();
    return true;
  }

  async function autoLyrics() {
    if (mine.noLyrics) return;
    try {
      const chosen = mine.lyricId || song.lrclib_id;
      if (chosen) { const r = await api.getLyrics(chosen); if (r && await applyLyrics(r)) { mine.lyricId = chosen; return; } }
      if (!song.title) return;
      const list = await api.searchLyrics({ title: song.title, artist: song.artist, duration: song.analysis.duration });
      const best = list[0];
      // Hanya dipasang otomatis kalau panjang lagunya cocok
      if (best && song.artist && Math.abs(best.duration - song.analysis.duration) <= 4) {
        await applyLyrics(best);
        mine.lyricId = best.id;
      }
    } catch (_) { /* lirik hanya tambahan */ }
  }

  $("open-lyrics").addEventListener("click", () => {
    $("l-title").value = song.title;
    $("l-artist").value = song.artist;
    $("lyric-list").replaceChildren();
    $("lyric-status").textContent = "";
    $("lyrics").showModal();
    if (!song.lyrics) findLyrics();
    else $("lyric-status").textContent = "Lirik lagu ini sudah terpasang dari sumber domain publik.";
  });
  $("lyric-form").addEventListener("submit", (e) => { e.preventDefault(); findLyrics(); });

  async function findLyrics() {
    const title = $("l-title").value.trim();
    if (!title) { $("lyric-status").textContent = "Isi judulnya dulu."; return; }
    $("lyric-status").textContent = "Mencari di LRCLIB";
    $("lyric-list").replaceChildren();
    try {
      const list = await api.searchLyrics({ title, artist: $("l-artist").value.trim(), duration: song.analysis.duration });
      $("lyric-status").textContent = list.length ? "Pilih yang panjangnya paling dekat dengan " + clock(song.analysis.duration) + "." : "Tidak ada lirik bertanda waktu untuk judul ini. Coba tulis judul atau penyanyinya dengan ejaan lain.";
      const items = list.slice(0, 12).map((r) => pick(r.title, `${r.artist}, ${clock(r.duration)}${r.album ? ", " + r.album : ""}`, mine.lyricId === r.id && !!lines, async () => {
        await applyLyrics(r);
        Object.assign(mine, { lyricId: r.id, noLyrics: false, lyricOffset: 0 });
        saveMine();
        if (api.canEdit(id)) api.updateSong(id, { lrclib_id: r.id }).catch(() => {});
        $("lyrics").close();
      }));
      if (lines) items.push(pick("Tanpa lirik", "Tampilkan chord per bar saja", false, () => {
        lines = null;
        Object.assign(mine, { noLyrics: true, lyricId: null });
        saveMine(); draw(); settings(); $("lyrics").close();
      }));
      $("lyric-list").replaceChildren(...items);
    } catch (e) { $("lyric-status").textContent = e.message; }
  }
  function pick(title, sub, on, fn) {
    const b = h("button", { type: "button", "aria-pressed": String(on) }, title, h("small", null, sub));
    b.addEventListener("click", fn);
    return b;
  }

  /* ================= LEMBAR ================= */
  function shown(name) {
    const shift = mine.shift - mine.capo;
    return chord.display(name, { shift, simple: prefs.simple, flats: chord.usesFlats(song.analysis.key, shift) });
  }

  function chordEl(name, start) {
    const n = shown(name);
    if (!n) return null;
    const b = h("button", { type: "button", class: "ch", "data-chord": n }, chord.pretty(n));
    marks.chords.push({ start, el: b, name: n });
    return b;
  }

  function draw() {
    const offset = mine.lyricOffset;
    const moved = lines && lines.map((l) => ({
      ...l, t: l.t + offset, end: l.end && l.end + offset,
      words: l.words && l.words.map((w) => ({ ...w, ...(w.t !== undefined ? { t: w.t + offset } : {}) }))
    }));
    model = sheet.build(song.analysis, moved);
    marks = { blocks: [], bars: [], beats: [], words: [], chords: [] };
    const box = $("sheet");
    box.style.setProperty("--size", prefs.size);
    box.className = "sheet" + (japanese ? " jp" : "") + (prefs.chords ? "" : " no-chords");
    box.replaceChildren(...model.blocks.map((b) => (b.type === "bars" ? drawBars(b) : drawLine(b))));
    marks.chords.sort((a, b) => a.start - b.start);
    active = { block: -2, bar: -2, beat: -2, word: -2, chord: -2 };
    shapes();
    update(true);
  }

  function drawBars(block) {
    const changes = block.bars.map((b) => {
      let prev = null;
      return b.beats.filter((x) => { const n = shown(x.name); const c = n !== prev; prev = n; return c && n; }).length;
    });
    const el = h("div", { class: "block bars" + (changes.some((n) => n > 1) ? " dense" : "") });
    let last = null;
    block.bars.forEach((bar, i) => {
      const cells = h("div", { class: "cells" });
      let prev;
      let k = 0;
      while (k < bar.beats.length) {
        const n = shown(bar.beats[k].name);
        let to = k + 1;
        while (to < bar.beats.length && shown(bar.beats[to].name) === n) to++;
        const cell = h("div", { style: `grid-column: span ${to - k}` });
        const c = n && chordEl(bar.beats[k].name, bar.beats[k].time);
        if (c) { if (k === 0 && n === last) c.classList.add("same"); cell.append(c); }
        cells.append(cell);
        prev = n;
        k = to;
      }
      last = prev;
      const dots = bar.beats.map((b) => { const d = h("i"); marks.beats.push({ start: b.time, el: d }); return d; });
      const b = h("div", { class: "bar" + (changes[i] > 2 ? " tight" : ""), "data-t": bar.start }, cells, h("div", { class: "beats", "aria-hidden": "true" }, ...dots));
      marks.bars.push({ start: bar.start, end: bar.end, el: b });
      el.append(b);
    });
    marks.blocks.push({ start: block.start, end: block.end, el });
    return el;
  }

  function drawLine(block) {
    const el = h("div", { class: "block line", "data-t": block.start });
    for (let i = 0; i <= block.words.length; i++) {
      const w = block.words[i];
      const seen = [];
      const here = block.chords.filter((c) => c.word === i).map((c) => {
        const n = shown(c.name);
        if (!n || seen[seen.length - 1] === n) return null;
        seen.push(n);
        return chordEl(c.name, c.start);
      }).filter(Boolean);
      if (!w && !here.length) continue;
      const only = prefs.romaji === "only" && w && w.r;
      const span = h("span", { class: "w" },
        h("span", { class: "c" }, ...here),
        h("span", { class: "t" }, w ? (only ? w.r : w.w) : "\u00a0"),
        japanese && prefs.romaji === "both" ? h("span", { class: "r" }, (w && w.r) || "\u00a0") : null);
      if (w) marks.words.push({ start: w.start, end: block.end, el: span });
      el.append(span);
    }
    marks.blocks.push({ start: block.start, end: block.end, el, line: true });
    return el;
  }

  $("sheet").addEventListener("click", (e) => {
    const c = e.target.closest(".ch");
    if (c) { focusShape(c.dataset.chord); return; }
    const t = e.target.closest("[data-t]");
    if (t && !String(getSelection())) seek(+t.dataset.t);
  });

  /* ================= BENTUK JARI ================= */
  function shapes() {
    const time = new Map();
    for (const c of model.chords) { const n = shown(c.name); if (n) time.set(n, (time.get(n) || 0) + c.end - c.start); }
    const names = [...time.keys()].sort((a, b) => time.get(b) - time.get(a));
    $("shapes").classList.toggle("piano-mode", prefs.instrument === "piano");
    $("shapes").replaceChildren(...names.map((n) => {
      const el = h("figure", { class: "shape", "data-chord": n }, h("figcaption", null, chord.pretty(n)));
      el.insertAdjacentHTML("beforeend", diagram.render(n, prefs.instrument));
      return el;
    }));
    for (const b of $("instrument").children) b.setAttribute("aria-pressed", String(b.dataset.v === prefs.instrument));
  }
  function focusShape(name) {
    for (const el of $("shapes").children) {
      const on = el.dataset.chord === name;
      el.classList.toggle("on", on);
      if (on) reveal(el);
    }
  }
  function reveal(el) {
    const box = el.parentElement;
    if (box.scrollHeight > box.clientHeight + 4) {
      const top = el.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: top - 8, behavior: "smooth" });
    } else if (box.scrollWidth > box.clientWidth) box.scrollTo({ left: el.offsetLeft - box.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" });
  }
  $("instrument").addEventListener("click", (e) => {
    const v = e.target.dataset.v;
    if (!v) return;
    prefs.instrument = v; savePrefs(); shapes(); active.chord = -2; update();
  });

  /* ================= JALAN BARENG LAGU ================= */
  let active = { block: -2, bar: -2, beat: -2, word: -2, chord: -2 };
  let frame = 0;

  function mark(kind, list, t, checkEnd) {
    let i = sheet.locate(list, t);
    if (i >= 0 && checkEnd && t >= list[i].end) i = -1;
    if (i === active[kind]) return null;
    const old = list[active[kind]];
    if (old) old.el.classList.remove("on");
    active[kind] = i;
    if (i >= 0) list[i].el.classList.add("on");
    return i >= 0 ? list[i] : null;
  }

  function update(quiet) {
    const t = source ? source.time() : 0;
    const total = song.analysis.duration;
    $("t-now").textContent = clock(t);
    $("seek-track").style.setProperty("--p", (100 * Math.min(1, t / total)).toFixed(2) + "%");
    if (document.activeElement !== $("seek") || (source && source.playing)) $("seek").value = t;
    $("seek").setAttribute("aria-valuetext", clock(t));
    const started = t > 0 || (source && source.playing);
    if (!started) { for (const [k, l] of [["block", marks.blocks], ["bar", marks.bars], ["beat", marks.beats], ["word", marks.words], ["chord", marks.chords]]) mark(k, l, -1); return; }
    const block = mark("block", marks.blocks, t, true);
    const bar = mark("bar", marks.bars, t, true);
    mark("beat", marks.beats, t);
    mark("word", marks.words, t, true);
    const c = mark("chord", marks.chords, t);
    if (c) focusShape(c.name);
    if (quiet || !prefs.scroll || !source.playing || performance.now() - userScrolled < 4000) return;
    const target = bar || (block && block.line ? block : null);
    if (target) follow(target.el);
  }

  function follow(el) {
    const r = el.getBoundingClientRect();
    const view = window.innerHeight - $("dock").offsetHeight;
    if (r.top > view * 0.2 && r.bottom < view * 0.62) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: window.scrollY + r.top - view * 0.32, behavior: calm ? "auto" : "smooth" });
  }
  for (const ev of ["wheel", "touchmove"]) window.addEventListener(ev, () => { userScrolled = performance.now(); }, { passive: true });

  function loop() {
    frame = 0;
    if (!source || !source.playing) return;
    update();
    if (metroOn) metro.tick(source.time(), rate);
    frame = requestAnimationFrame(loop);
  }

  let wake = null;
  function onState() {
    if (!source) return;
    const on = source.playing;
    $("play").innerHTML = on ? ICON.pause : ICON.play;
    $("play").setAttribute("aria-label", on ? "Jeda" : "Mainkan");
    metro.reset();
    update();
    if (on && !frame) frame = requestAnimationFrame(loop);
    // Layar jangan mati saat tangan sedang di senar
    if (on && !wake && navigator.wakeLock) navigator.wakeLock.request("screen").then((w) => { wake = w; w.addEventListener("release", () => { wake = null; }); }).catch(() => {});
    if (!on && wake) wake.release();
  }

  async function toggle() {
    if (!source) return;
    if (source.playing) return source.pause();
    userScrolled = -Infinity;
    try { await source.play(); } catch (_) { toast("Browser menolak memutar lagunya. Tekan sekali lagi."); }
  }
  function seek(t) {
    if (!source) return;
    source.seek(Math.max(0, Math.min(song.analysis.duration - 0.05, t)));
    metro.reset();
    userScrolled = -Infinity;
    update();
  }

  $("play").innerHTML = ICON.play;
  $("play").addEventListener("click", toggle);
  $("seek").addEventListener("input", (e) => seek(+e.target.value));
  document.addEventListener("keydown", (e) => {
    if (!song || e.target.closest("input:not([type=range]), select, dialog, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === " " && !e.target.closest("button, a")) { e.preventDefault(); toggle(); }
    else if (e.target.id !== "seek" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); seek(source.time() + (e.key === "ArrowLeft" ? -5 : 5)); }
  });

  /* ================= PENGATURAN ================= */
  function transpose(d) {
    mine.shift = ((mine.shift + d + 6 + 12) % 12) - 6;
    redrawAll();
  }
  function redrawAll() {
    saveMine();
    $("tr-val").textContent = mine.shift > 0 ? "+" + mine.shift : mine.shift;
    head(); draw(); settings();
  }
  $("tr-down").addEventListener("click", () => transpose(-1));
  $("tr-up").addEventListener("click", () => transpose(1));

  function step(label, value, onStep, small) {
    const down = h("button", { type: "button", "aria-label": label + " kurang" }, "−");
    const up = h("button", { type: "button", "aria-label": label + " tambah" }, "+");
    down.addEventListener("click", () => onStep(-1));
    up.addEventListener("click", () => onStep(1));
    return opt(label, small, h("div", { class: "step", role: "group", "aria-label": label }, down, h("output", null, value), up));
  }
  function choice(label, options, value, onPick, small) {
    const seg = h("div", { class: "seg", role: "group", "aria-label": label }, ...options.map(([v, text]) => {
      const b = h("button", { type: "button", "aria-pressed": String(v === value) }, text);
      b.addEventListener("click", () => onPick(v));
      return b;
    }));
    return opt(label, small, seg);
  }
  const opt = (label, small, control) => h("div", { class: "opt" }, h("div", null, label, small ? h("small", null, small) : null), control);
  const onoff = [[true, "Nyala"], [false, "Mati"]];

  function settings() {
    $("tr-val").textContent = mine.shift > 0 ? "+" + mine.shift : mine.shift;
    const weighted = model.chords.map((c) => [c.name, c.end - c.start]);
    const best = chord.suggestCapo(weighted, mine.shift, prefs.simple);
    const secs = (v) => (v > 0 ? "+" : "") + v.toFixed(1).replace(".", ",") + " dtk";
    // Fokus dikembalikan ke tombol yang sama setelah digambar ulang
    const buttons = [...$("opts").querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement);
    $("opts").replaceChildren(...[
      choice("Kecepatan lagu", [[0.5, "0,5"], [0.75, "0,75"], [1, "1"], [1.25, "1,25"]], rate, (v) => { rate = v; if (source) source.rate(v); metro.reset(); head(); settings(); }),
      step("Capo", mine.capo ? "Fret " + mine.capo : "Tidak", (d) => { mine.capo = Math.max(0, Math.min(9, mine.capo + d)); redrawAll(); },
        best ? `Paling gampang dengan capo di fret ${best}` : "Tanpa capo sudah paling gampang"),
      choice("Chord sederhana", onoff, prefs.simple, (v) => { prefs.simple = v; savePrefs(); draw(); settings(); }, "G7 jadi G, Am7 jadi Am"),
      choice("Tampilkan chord", onoff, prefs.chords, (v) => { prefs.chords = v; savePrefs(); draw(); settings(); }),
      japanese ? choice("Huruf Jepang", [["off", "Kanji"], ["both", "Keduanya"], ["only", "Romaji"]], prefs.romaji, (v) => { prefs.romaji = v; savePrefs(); draw(); settings(); }) : null,
      step("Ukuran tulisan", Math.round(prefs.size * 100) + "%", (d) => { prefs.size = Math.max(0.8, Math.min(1.8, +(prefs.size + d * 0.1).toFixed(1))); savePrefs(); draw(); settings(); }),
      choice("Gulir otomatis", onoff, prefs.scroll, (v) => { prefs.scroll = v; savePrefs(); settings(); }),
      choice("Bunyi ketukan", onoff, metroOn, (v) => { metroOn = v; if (v) metro.enable(); settings(); }),
      lines && !song.lyrics ? step("Geser lirik", secs(mine.lyricOffset), (d) => { mine.lyricOffset = +(mine.lyricOffset + d * 0.2).toFixed(1); saveMine(); draw(); settings(); }, "Kalau lirik lebih cepat dari lagunya, tekan tambah") : null,
      sourceKind === "youtube" ? step("Geser video", secs(mine.ytOffset), (d) => { mine.ytOffset = +(mine.ytOffset + d * 0.2).toFixed(1); source.offset = mine.ytOffset; saveMine(); settings(); update(); }, "Kalau video punya pembuka tambahan, tekan tambah") : null
    ].filter(Boolean));
    if (at >= 0) { const again = $("opts").querySelectorAll("button")[at]; if (again) again.focus(); }
  }

  $("open-settings").addEventListener("click", () => {
    $("owner").hidden = !api.canEdit(id);
    $("e-title").value = song.title;
    $("e-artist").value = song.artist;
    $("e-yt").value = song.youtube_id ? "https://youtu.be/" + song.youtube_id : "";
    $("settings").showModal();
  });
  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
  }

  /* ---------- Untuk yang menyimpan lagu ini ---------- */
  const editError = (text) => { $("edit-error").textContent = text; $("edit-error").hidden = !text; };
  $("edit").addEventListener("submit", async (e) => {
    e.preventDefault();
    editError("");
    const link = $("e-yt").value.trim();
    const yt = link ? api.youtubeId(link) : null;
    if (link && !yt) return editError("Link YouTube-nya belum benar.");
    const patch = { title: $("e-title").value.trim(), artist: $("e-artist").value.trim(), youtube_id: yt };
    try {
      await api.updateSong(id, patch);
      Object.assign(song, patch);
      head();
      $("settings").close();
      toast("Perubahan tersimpan");
    } catch (err) { editError(err.message); }
  });
  let sure = false;
  $("delete").addEventListener("click", async () => {
    if (!sure) { sure = true; $("delete").textContent = "Tekan lagi untuk menghapus"; setTimeout(() => { sure = false; $("delete").textContent = "Hapus lagu"; }, 4000); return; }
    try { await api.deleteSong(id); await api.audio.remove(id); location.href = "/library.html"; } catch (err) { editError(err.message); }
  });

  function toast(text) {
    document.querySelectorAll(".toast").forEach((x) => x.remove());
    const el = h("div", { class: "toast", role: "status" }, text);
    document.body.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  init();
})();
