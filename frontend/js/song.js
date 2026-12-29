/* =================================================================
   KENSHICHORD — SONG
   Lembar chord yang jalan bareng lagunya.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, say, i18n, chord, diagram, sheet, player, align, arrange, practice, sections, fix, shelf, brief, strip } = window.KC;
  const { h, clock, toast } = ui;
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const id = query.get("id") || "";

  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
  };

  // Semua suara di sini buatan synth. File lagu yang dipilih orangnya tidak pernah ikut.
  const MODES = {
    band: ["Band", "Melodi dan chord dimainkan bareng", { melody: true, chords: true }],
    melody: ["Melodi", "Cuma melodinya, chordnya kamu yang main", { melody: true }],
    chords: ["Iringan", "Chord dan taiko, kamu yang nyanyi", { chords: true, beats: true }],
    click: ["Metronom", "Cuma ketukan, sisanya kamu", { click: true }],
    silent: ["Senyap", "Lembarnya jalan tanpa suara", {}]
  };

  // Pilihan yang berlaku untuk semua lagu
  const prefs = Object.assign({ instrument: "guitar", simple: false, size: 1, follow: "line", left: false, romaji: "both", chords: true, mode: "band", click: false, count: false, lead: "flute", shapes: {} }, api.store.get("prefs", {}));
  // Dulu cuma ada nyala dan mati
  if (prefs.scroll === false) prefs.follow = "off";
  delete prefs.scroll;
  diagram.view.left = !!prefs.left;
  // Pilihan per lagu
  const mine = Object.assign({ shift: 0, capo: 0, lyricId: null, noLyrics: false, lyricOffset: 0, timing: null, ytOffset: 0, video: false, lines: null, climb: false, notes: {}, fixes: null }, api.store.get("song." + id, {}));
  const savePrefs = () => api.store.set("prefs", prefs);
  if (!MODES[prefs.mode]) prefs.mode = "band";
  const saveMine = () => api.store.set("song." + id, mine);

  let song = null;
  let lines = null;       // [{ t, text, words? }]
  let japanese = false;
  const onoff = [[true, "Nyala"], [false, "Mati"]];
  let model = null;       // hasil sheet.build
  let marks = null;       // elemen dan waktu untuk penanda jalan
  let source = null;
  let sourceKind = "";
  let rate = 1;
  let base = null;        // chord hasil deteksi, sebelum dibetulkan di perangkat ini
  let parts = [];         // bagian berhuruf dari sections.find
  let adrift = false;     // orangnya menggulir sendiri, jadi lembarnya jangan ikut-ikut
  let stage = false;
  let chase = false;      // cari posisi sekarang di layar sekali lagi
  let clicker = null;
  let part = null;        // bagian yang diulang { from, to }

  /* ================= MUAT ================= */
  async function init() {
    try {
      song = practice.get(id) || await api.getSong(id);
    } catch (e) {
      const gone = e.status === 404;
      if (gone) shelf.forget(id);
      $("title").textContent = say(gone ? "Lagu ini tidak ada" : "Lagunya gagal dimuat");
      const again = h("button", { type: "button", class: "link" }, say("Coba lagi"));
      again.addEventListener("click", () => { $("title").textContent = say("Memuat lagu"); $("artist").textContent = ""; init(); });
      $("artist").replaceChildren((gone ? say("Mungkin sudah dihapus.") : e.message) + " ", gone ? h("a", { href: "/library.html" }, say("Buka koleksi")) : again);
      gig();
      return;
    }
    base = song.analysis.chords;
    if (mine.fixes) song.analysis.chords = fix.apply(base, mine.fixes);
    head();
    gig();
    $("fav").replaceChildren(ui.heart(slim()));
    $("credit").textContent = say(song.credit || "");
    for (const el of ["layout", "dock", "now", "head-row"]) $(el).hidden = false;
    $("t-end").textContent = clock(song.analysis.duration);
    $("seek").max = song.analysis.duration;
    const own = song.own_lyrics || mine.lines;
    if (own || song.lyrics) setLines(withText(own || song.lyrics));
    drawStrip();
    draw();
    settings();
    $("open-lyrics").hidden = !!song.practice;
    clicker = new player.Clicker(song.analysis.beats, song.analysis.downbeats);
    const at = Math.max(0, Math.min(song.analysis.duration - 1, parseFloat(query.get("t")) || 0));
    shelf.visit(slim(), at);
    await Promise.all([chooseSource().then(() => { if (at) seek(at); }), own || song.lyrics || song.practice ? null : autoLyrics()]);
  }

  /** Ringkasan lagu untuk favorit, daftar main, dan riwayat. */
  const slim = () => ui.slim({ ...song, key: song.analysis.key, bpm: song.analysis.bpm, duration: song.analysis.duration, ...brief.of(song.analysis) });

  /* ---------- Lagu sebelum dan sesudahnya di daftar main ---------- */
  function gig() {
    const list = query.get("daftar") && shelf.lists().find((l) => l.id === query.get("daftar"));
    const i = list ? list.songs.findIndex((x) => x.id === id) : -1;
    $("gig").hidden = i < 0;
    if (i < 0) return;
    const to = (x, rel, text) => (x ? h("a", { href: "/song.html?" + new URLSearchParams({ id: x.id, daftar: list.id }), rel }, h("span", { class: "sr" }, say(text) + ", "), x.title) : h("span"));
    $("gig").replaceChildren(to(list.songs[i - 1], "prev", "Lagu sebelumnya"), h("span", { class: "at" }, say("{n} dari {m} di {x}", { n: i + 1, m: list.songs.length, x: list.name })), to(list.songs[i + 1], "next", "Lagu berikutnya"));
  }

  const withText = (list) => list.map((l) => ({ ...l, words: l.words.map((w) => ({ r: "", ...w })), text: l.words.map((w) => w.w).join(" "), own: true }));

  /** "F# minor" jadi F♯m, cukup untuk satu baris. */
  const shortKey = (shift) => { const [n, mode] = chord.keyName(song.analysis.key, shift).split(" "); return n + (mode === "minor" ? "m" : ""); };

  function head() {
    const a = song.analysis;
    document.title = song.title + (song.artist ? ", " + say(song.artist) : "") + " | Kenshi Chord";
    if (!song.practice) document.head.append(h("link", { rel: "canonical", href: location.origin + "/song.html?id=" + encodeURIComponent(id) }));
    $("title").textContent = song.title;
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(song.title)) $("title").lang = "ja"; else $("title").removeAttribute("lang");
    const by = say(song.artist || "Penyanyi belum diisi");
    $("artist").replaceChildren(song.artist && !song.practice ? h("a", { href: "/library.html?" + new URLSearchParams({ artist: song.artist }) }, by) : by);
    const moved = mine.shift || mine.capo;
    $("meta").replaceChildren(...[
      moved ? say("Aslinya {n}", { n: shortKey(0) }) : say("Nada dasar {n}", { n: shortKey(0) }),
      mine.capo ? say("capo {n}", { n: mine.capo }) : null,
      moved ? say("mainnya di {n}", { n: shortKey(mine.shift - mine.capo) }) : null,
      a.bpm ? Math.round(a.bpm * rate) + " BPM" : null,
      a.time_sig
    ].filter(Boolean).map((x) => h("span", null, x)));
  }

  /* ---------- Siluet lagu sebagai garis waktu ---------- */
  function drawStrip() {
    const pic = strip.svg(brief.of(song.analysis).strip);
    $("strip-rest").innerHTML = pic;
    $("strip-gone").innerHTML = pic;
  }
  function drawLetters() {
    const total = song.analysis.duration;
    let last = -1;
    $("letters").replaceChildren(...parts.filter((x) => {
      const at = x.start / total;
      if (!x.name || at - last < 0.03) return false;
      last = at;
      return true;
    }).map((x) => { const el = h("span", null, x.name); el.style.left = (x.start / total) * 100 + "%"; return el; }));
  }

  /* ================= SUMBER SUARA ================= */
  function notice(text) { $("notice-text").textContent = say(text); $("notice").hidden = !text; }

  async function useSource(kind, make) {
    const at = source ? source.time() : 0;
    if (source) source.close();
    source = null;
    const next = make();
    await next.ready();
    source = next;
    sourceKind = kind;
    if (kind === "youtube") rate = Math.max(0.5, Math.min(1.5, Math.round(rate * 4) / 4));
    source.rate(rate);
    if (at) source.seek(at);
    onState();
  }

  /** Yang berbunyi adalah bentuk jari yang sedang tampil, ditambah capo. */
  const shapeOf = (name) => prefs.shapes[prefs.instrument + name] || 0;
  const soundOf = (name) => (name ? diagram.notes(name, prefs.instrument, shapeOf(name)).map((n) => n + mine.capo) : []);

  function synthSong() {
    const { beats, downbeats } = song.analysis;
    const { chords } = sheet.expand(song.analysis);
    return {
      duration: song.analysis.duration, beats, downbeats, instrument: prefs.instrument,
      melody: arrange.tidyMelody(song.melody, beats),
      hits: arrange.comp(chords, beats, downbeats, prefs.instrument).map((x) => ({ ...x, notes: soundOf(shown(x.name)) })).filter((x) => x.notes.length)
    };
  }

  /** Samakan synth dengan pilihan di layar. */
  function tune() {
    if (sourceKind !== "synth") return;
    source.change(() => {
      source.shift = mine.shift;
      source.parts = { ...MODES[prefs.mode][2], ...(prefs.click ? { click: true } : {}) };
      source.lead = prefs.lead === "flute" ? "flute" : prefs.instrument;
      source.setSong(synthSong());
    });
  }

  const synth = async () => { await useSource("synth", () => new player.SynthSource(synthSong(), onState)); tune(); };

  async function chooseSource() {
    $("yt-box").hidden = !(mine.video && song.youtube_id);
    notice(song.melody ? "" : "Lagu ini disimpan sebelum ada fitur melodi. Pilih lagi file yang sama lewat Cari chord supaya melodinya ikut.");
    if (mine.video && song.youtube_id) {
      try {
        await useSource("youtube", () => new player.YouTubeSource($("yt-box"), song.youtube_id, mine.ytOffset, onState, noVideo));
        settings();
      } catch (e) { noVideo(e); }
      return;
    }
    await synth();
    settings();
  }

  /** Video bisa ditolak saat dimuat, atau baru saat mulai diputar. */
  async function noVideo(e) {
    if (sourceKind === "synth" && source) return;
    $("yt-box").hidden = true;
    mine.video = false;
    toast(say("{e} Dimainkan dengan synth saja.", { e: e.message }));
    await synth();
    settings();
  }

  /* ================= MODE MAIN ================= */
  const modeName = () => (say(sourceKind === "youtube" ? "Video" : MODES[prefs.mode][0]));
  function drawModes() {
    $("mode-now").textContent = modeName();
    $("open-mode").setAttribute("aria-label", say("Mode main, sekarang {n}", { n: modeName() }));
    const video = sourceKind === "youtube";
    const list = Object.entries(MODES).filter(([key]) => song.melody || key !== "melody").map(([key, [name, about]]) => pick(say(name), say(about), !video && prefs.mode === key, () => {
      prefs.mode = key;
      savePrefs();
      $("mode").close();
      if (video) { mine.video = false; saveMine(); chooseSource(); } else { tune(); drawModes(); }
    }));
    if (song.youtube_id) list.push(pick(say("Video YouTube"), say("Lagu aslinya dari videonya, chord tetap jalan"), video, () => {
      $("mode").close();
      if (!video) { mine.video = true; saveMine(); chooseSource(); }
    }));
    $("mode-list").replaceChildren(...list);
    const flip = (key, after) => (v) => { prefs[key] = v; savePrefs(); if (after) after(); drawModes(); };
    $("mode-extra").replaceChildren(...[
      choice("Tambah metronom", onoff, prefs.click, flip("click", () => { tune(); if (source.playing) keepClick(); }), "Bisa dipakai di mode mana saja"),
      choice("Hitungan masuk", onoff, prefs.count, flip("count"), "Satu bar hitungan sebelum lagunya jalan"),
      video || !song.melody ? null : choice("Suara melodi", [["flute", "Suling"], ["same", { guitar: "Gitar", ukulele: "Ukulele", piano: "Piano" }[prefs.instrument]]], prefs.lead, flip("lead", tune))
    ].filter(Boolean));
  }
  $("open-mode").addEventListener("click", () => { drawModes(); $("mode").showModal(); });

  /** Video tidak punya metronom sendiri, jadi ditemani dari luar. */
  function keepClick() {
    if (sourceKind === "youtube" && prefs.click && source.playing) clicker.wake().then(() => clicker.follow(source, rate)).catch(() => {});
    else if (!counting) clicker.stop();
  }

  /* ---------- Tempo ---------- */
  // YouTube cuma mengenal kelipatan seperempat
  const rateStep = () => (sourceKind === "youtube" ? 0.25 : 0.05);
  function setRate(v) {
    rate = +Math.max(0.5, Math.min(1.5, v)).toFixed(2);
    if (source) source.rate(rate);
    keepClick(); head(); settings();
  }
  $("rate-down").addEventListener("click", () => { climbFrom = null; setRate(rate - rateStep()); });
  $("rate-up").addEventListener("click", () => { climbFrom = null; setRate(rate + rateStep()); });

  /* ---------- Ulangi satu bagian ---------- */
  let climbFrom = null;   // tempo sebelum dinaikkan tiap ulangan
  function wrapLoop() {
    source.seek(part.from);
    if (mine.climb && rate < 1) { if (climbFrom === null) climbFrom = rate; setRate(Math.min(1, rate + rateStep())); }
  }
  function endLoop() {
    part = null;
    if (climbFrom !== null) { const v = climbFrom; climbFrom = null; setRate(v); }
  }
  const barAt = (t) => model.bars[Math.max(0, sheet.locate(model.bars, t + 0.02))];
  $("loop").addEventListener("click", () => {
    if (!source) return;
    const bar = barAt(source.time());
    if (!part) { part = { from: bar.start }; toast("Bagiannya mulai dari sini. Tekan lagi di ujung bagiannya."); }
    else if (!part.to) {
      // Boleh juga ditandai dari belakang ke depan
      part = bar.end > part.from + 0.1 ? { from: part.from, to: bar.end } : { from: bar.start, to: barAt(part.from).end };
      toast("Bagian ini diulang terus.");
      seek(part.from);
    } else endLoop();
    drawLoop();
  });
  function drawLoop() {
    const total = song.analysis.duration;
    $("loop").textContent = say(!part ? "Ulangi" : part.to ? "Stop" : "Sampai sini");
    $("loop").classList.toggle("lit", !!part);
    $("seek-track").classList.toggle("looping", !!part);
    $("seek-track").style.setProperty("--a", part ? part.from / total : 0);
    $("seek-track").style.setProperty("--b", part ? (part.to || part.from + total * 0.006) / total : 0);
    for (const b of marks.bars.length ? [...marks.bars, ...marks.blocks.filter((x) => x.line)] : marks.blocks) b.el.classList.toggle("in-loop", !!(part && part.to && b.start < part.to - 0.1 && b.end > part.from + 0.1));
  }

  /* ================= LIRIK ================= */
  async function setLines(list) {
    lines = list;
    japanese = !!list && list.some((l) => /[\u3040-\u30ff]/.test(l.text));
    if (japanese && list.some((l) => !l.words || l.words.every((w) => !w.r))) {
      for (const l of list) if (l.own && l.words.every((w) => w.t === undefined)) l.own = false;
      const source_ = list;
      api.romaji(list.map((l) => l.text.slice(0, 300))).then((words) => {
        if (lines !== source_) return;
        source_.forEach((l, i) => { if (words[i].length && !l.own) l.words = l.times ? align.stamp(words[i], l.times) : words[i]; });
        draw();
        settings();
      }).catch(() => { /* tanpa romaji pun lembarnya tetap jalan */ });
    }
  }

  let current = null;     // lirik LRCLIB yang sedang dipakai
  const timingOf = (r) => (mine.timing && mine.timing.id === r.id ? mine.timing.at : song.lrclib_id === r.id ? song.lyric_timing : null);

  async function applyLyrics(found) {
    const list = sheet.parseLrc(found.synced);
    if (!list.length) return false;
    const at = timingOf(found);
    const fitted = !!at && at.length === list.length;
    if (fitted) {
      list.forEach((l, i) => {
        l.t = at[i][0];
        l.times = at[i];
        if (l.text && l.times.length > 1) l.words = align.stamp(sheet.splitWords(l.text), l.times);
      });
    }
    current = found;
    await setLines(list);
    draw();
    settings();
    // Lirik untuk versi lain hampir pasti meleset, jadi bilang dari awal
    const off = !fitted && !mine.lyricOffset && found.made && !api.fits(found, song.analysis.duration);
    $("sync-text").textContent = off ? say("Lirik ini dari versi {n}, lagumu {m}. Pilih file lagunya, nanti dipaskan otomatis.", { n: clock(found.made), m: clock(song.analysis.duration) }) : "";
    $("sync").hidden = !off;
    return true;
  }

  async function autoLyrics() {
    if (mine.noLyrics) return;
    try {
      const chosen = mine.lyricId || song.lrclib_id;
      if (chosen && timingOf({ id: chosen })) { const r = await api.getLyrics(chosen); if (r && await applyLyrics(r)) return; }
      if (!song.title) return;
      const list = await api.huntLyrics([{ title: song.title, artist: song.artist }], song.analysis.duration);
      const best = chosen ? list.find((r) => r.id === chosen) || await api.getLyrics(chosen) : song.artist && list[0];
      if (best && best.synced && await applyLyrics(best)) mine.lyricId = best.id;
    } catch (_) { /* lirik hanya tambahan */ }
  }

  /* ---------- Memaskan waktu lirik ---------- */
  /** Yang menyimpan lagunya memperbaiki untuk semua orang, yang lain untuk perangkatnya sendiri. */
  async function saveTiming(at) {
    Object.assign(mine, { noLyrics: false, lyricId: current.id, lyricOffset: 0, timing: { id: current.id, at } });
    if (api.canEdit(id)) {
      try {
        await api.updateSong(id, { lrclib_id: current.id, lyric_timing: at, own_lyrics: null });
        Object.assign(song, { lrclib_id: current.id, lyric_timing: at, own_lyrics: null });
        mine.timing = null;
      } catch (e) { toast(e.message); }
    }
    saveMine();
    await applyLyrics(current);
  }

  let fitting = null;
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-fit]")) { if (fitting) fitting.abort(); else $("fit-file").click(); }
    if (e.target.closest("[data-pin]")) { $("lyrics").close(); pin(true); }
  });
  $("fit-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !current || fitting) return;
    const stop = (fitting = new AbortController());
    const tell = (t) => { $("lyric-status").textContent = say(t); };
    const buttons = document.querySelectorAll("[data-fit]");
    if (!$("lyrics").open) { $("open-lyrics").click(); }
    $("lyric-list").replaceChildren();
    tell("Membaca lagunya");
    for (const b of buttons) b.textContent = say("Berhenti");
    try {
      await window.KC.need();
      const y = await window.KC.detect.decode(await file.arrayBuffer());
      if (Math.abs(y.length / 22050 - song.analysis.duration) > 1.5) { tell("Panjang file ini beda dengan lagunya. Pilih file yang sama dengan waktu menyimpan."); return; }
      const done = await window.KC.detect.fitLyrics(y, current, (...at) => tell(window.KC.detect.listening(...at)), stop.signal);
      if (!done) { tell("Vokalnya kurang jelas untuk dicocokkan. Coba paskan sendiri."); return; }
      await saveTiming(done.times);
      $("lyrics").close();
      toast("Liriknya sudah pas dengan lagumu, sampai ke tiap katanya.");
    } catch (err) {
      if (err.name === "AbortError") tell("Dihentikan.");
      else if (window.KC.detect && err instanceof window.KC.detect.DetectError) tell(err.message);
      else { console.error(err); tell("Model liriknya gagal jalan di perangkat ini. Coba paskan sendiri."); }
    } finally {
      fitting = null;
      for (const b of buttons) b.textContent = say("Pilih file lagunya");
    }
  });
  $("lyrics").addEventListener("close", () => { if (fitting) fitting.abort(); });

  /** Putar lagunya, lalu pencet baris yang sedang dinyanyikan. Semua baris ikut bergeser. */
  let pinning = false;
  function pin(on) {
    pinning = on;
    $("sheet").classList.toggle("pinning", on);
    if (!on) return;
    $("sync").hidden = true;
    toast("Putar lagunya, lalu pencet baris yang sedang dinyanyikan.");
    if (source && !source.playing) $("play").click();
  }
  function pinTo(start) {
    pin(false);
    mine.lyricOffset = +(mine.lyricOffset + source.time() - start).toFixed(2);
    const moved = mine.lyricOffset;
    if (current && api.canEdit(id)) {
      const put = (t) => Math.max(0, +(t + moved).toFixed(2));
      saveTiming(lines.map((l) => (l.times || [l.t]).map(put)));
    } else { saveMine(); draw(); settings(); }
    toast(say("Lirik digeser {n} dtk", { n: (moved > 0 ? "+" : "") + i18n.num(moved.toFixed(1)) }));
  }

  $("open-lyrics").addEventListener("click", () => {
    $("l-title").value = song.title;
    $("l-artist").value = song.artist;
    $("lyric-list").replaceChildren();
    $("lyric-status").textContent = "";
    $("lyrics").showModal();
    $("l-text").value = lines ? lines.map((l) => l.text).filter(Boolean).join("\n") : "";
    $("l-own").open = false;
    $("l-tap").hidden = !lines;
    $("l-sync").hidden = !current;
    $("l-where").textContent = say(api.canEdit(id) ? "Tersimpan di database, tapi cuma kamu yang bisa melihatnya." : "Tersimpan di perangkat ini saja, karena lagu ini disimpan orang lain.");
    if (fitting) return;
    if (!song.lyrics) findLyrics();
    else $("lyric-status").textContent = say("Lirik lagu ini sudah terpasang dari sumber domain publik.");
  });
  $("lyric-form").addEventListener("submit", (e) => { e.preventDefault(); findLyrics(); });

  async function findLyrics() {
    const title = $("l-title").value.trim();
    if (!title) { $("lyric-status").textContent = say("Isi judulnya dulu."); return; }
    $("lyric-status").textContent = say("Mencari di LRCLIB");
    $("lyric-list").replaceChildren();
    try {
      const list = (await api.huntLyrics([{ title, artist: $("l-artist").value.trim() }], song.analysis.duration)).filter((r) => r.synced);
      $("lyric-status").textContent = say(list.length ? "Pilih yang panjangnya paling dekat dengan {n}." : "Tidak ada lirik bertanda waktu untuk judul ini. Coba tulis judul atau penyanyinya dengan ejaan lain.", { n: clock(song.analysis.duration) });
      const items = list.slice(0, 12).map((r) => pick(r.title, `${r.artist}, ${clock(r.duration)}${r.album ? ", " + r.album : ""}`, mine.lyricId === r.id && !!lines, async () => {
        const same = current && current.id === r.id;
        Object.assign(mine, { lyricId: r.id, noLyrics: false, lines: null }, same ? {} : { lyricOffset: 0, timing: null });
        saveMine();
        song.own_lyrics = null;
        if (api.canEdit(id) && song.lrclib_id !== r.id) {
          Object.assign(song, { lrclib_id: r.id, lyric_timing: null });
          api.updateSong(id, { lrclib_id: r.id, lyric_timing: null, own_lyrics: null }).catch(() => {});
        }
        await applyLyrics(r);
        $("lyrics").close();
      }));
      if (lines) items.push(pick(say("Tanpa lirik"), say("Tampilkan chord per bar saja"), false, () => {
        lines = null;
        current = null;
        $("sync").hidden = true;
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

  /* ---------- Lirik sendiri ---------- */
  async function saveOwn(list) {
    const plain = list.map((l) => ({ t: l.t, ...(l.end ? { end: l.end } : {}), words: l.words.map((w) => ({ w: w.w, ...(w.r ? { r: w.r } : {}), ...(w.t !== undefined ? { t: w.t } : {}) })) }));
    Object.assign(mine, { noLyrics: false, lyricOffset: 0, lines: api.canEdit(id) ? null : plain });
    saveMine();
    current = null;
    $("sync").hidden = true;
    setLines(withText(plain));
    draw(); settings();
    if (api.canEdit(id)) { await api.updateSong(id, { own_lyrics: plain }); song.own_lyrics = plain; }
  }
  $("own-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = align.textLines($("l-text").value);
    if (!text.length) { $("lyric-status").textContent = say("Tempel liriknya dulu."); return; }
    // Baris yang teksnya tidak berubah tetap memakai waktunya yang lama
    const guess = align.toMelody(text, song.melody, song.analysis.duration);
    const slide = (t) => (t === undefined ? t : Math.max(0, +(t + mine.lyricOffset).toFixed(2)));
    const old = (lines || []).filter((l) => l.text).map((l) => ({ ...l, t: slide(l.t), end: slide(l.end), words: l.words && l.words.map((w) => ({ ...w, t: slide(w.t) })) }));
    const list = old.length === text.length
      ? text.map((t, i) => (old[i].text === t && old[i].words ? { t: old[i].t, end: old[i].end, words: old[i].words } : { ...guess[i], t: old[i].t }))
      : guess;
    try { await saveOwn(list); $("lyrics").close(); toast("Lirik tersimpan"); if (old.length !== text.length) startTap(); } catch (err) { $("lyric-status").textContent = err.message; }
  });

  /* ---------- Ketuk waktu tiap baris ---------- */
  let tap = null;
  function startTap() {
    const list = lines.filter((l) => l.text).map((l) => ({ t: l.t, words: l.words ? l.words.map((w) => ({ w: w.w, r: w.r })) : sheet.splitWords(l.text), text: l.text }));
    tap = { list, i: 0, times: [] };
    if (source.playing) source.pause();
    seek(0);
    $("tap").hidden = false;
    document.body.classList.add("tapping");
    showTap();
    $("tap-hit").focus();
  }
  function showTap() {
    const { list, i } = tap;
    $("tap-now").textContent = i < list.length ? list[i].text : say("Semua baris sudah diketuk");
    $("tap-next").textContent = i + 1 < list.length ? list[i + 1].text : "";
    $("tap-hit").textContent = say(!source.playing && !i ? "Mulai" : "Ketuk");
    $("tap-hit").disabled = i >= list.length;
    $("tap-save").disabled = !tap.times.length;
    $("tap-back").disabled = !i;
    $("tap-count").textContent = say("{n} dari {m} baris", { n: i, m: list.length });
  }
  function hit() {
    if (!tap || tap.i >= tap.list.length) return;
    if (!source.playing) { toggle().then(() => tap && showTap()); return; }
    const last = tap.times.length ? tap.times[tap.times.length - 1] : 0;
    // Jari selalu sedikit terlambat dari telinga
    tap.times.push(Math.max(last + 0.05, +(source.time() - 0.12 * rate).toFixed(2), 0));
    tap.i++;
    showTap();
  }
  function endTap() { tap = null; $("tap").hidden = true; document.body.classList.remove("tapping"); if (source.playing) source.pause(); }
  $("tap-hit").addEventListener("click", hit);
  $("tap-back").addEventListener("click", () => {
    const t = tap.times.pop();
    tap.i--;
    seek(Math.max(0, t - 3));
    showTap();
  });
  $("tap-stop").addEventListener("click", endTap);
  $("tap-save").addEventListener("click", async () => {
    const { list, times } = tap;
    const shift = times[times.length - 1] - list[times.length - 1].t;
    const out = list.map((l, i) => ({ t: i < times.length ? times[i] : Math.max(times[times.length - 1] + 0.1 * (i - times.length + 1), Math.min(song.analysis.duration - 0.1, l.t + shift)), words: l.words }));
    for (let i = 1; i < out.length; i++) out[i].t = Math.max(out[i].t, out[i - 1].t);
    endTap();
    try { await saveOwn(out); toast("Waktu lirik tersimpan"); } catch (e) { toast(e.message); }
  });
  $("l-tap").addEventListener("click", () => { $("lyrics").close(); startTap(); });

  /* ================= LEMBAR ================= */
  function shown(name) {
    const shift = mine.shift - mine.capo;
    return chord.display(name, { shift, simple: prefs.simple, flats: chord.usesFlats(song.analysis.key, shift) });
  }

  function chordEl(name, start, beat) {
    const n = shown(name);
    if (!n) return null;
    const b = h("button", { type: "button", class: "ch", "data-chord": n, "data-i": fix.indexAt(song.analysis.chords, beat) }, chord.pretty(n));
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
    parts = sections.find(model);
    marks = { blocks: [], bars: [], beats: [], words: [], chords: [] };
    const box = $("sheet");
    box.style.setProperty("--size", prefs.size);
    box.className = "sheet" + (japanese ? " jp" : "") + (prefs.chords ? "" : " no-chords");
    const rows = [];
    if (parts.length && parts[0].first < 0) {
      // Tanpa lirik, bar panjangnya dipecah per bagian
      parts.forEach((x, k) => {
        const bars = model.bars.slice(x.bar, k + 1 < parts.length ? parts[k + 1].bar : undefined);
        rows.push(drawTag(x), drawBars({ start: x.start, end: x.end, bars }));
      });
    } else {
      model.blocks.forEach((b, i) => {
        const x = parts.find((y) => y.first === i && y.name);
        if (x) rows.push(drawTag(x));
        rows.push(b.type === "bars" ? drawBars(b) : drawLine(b));
      });
    }
    box.replaceChildren(...rows);
    closeCard();
    for (const k of ["chords", "beats", "words"]) marks[k].sort((a, b) => a.start - b.start);
    active = { block: -2, bar: -2, beat: -2, word: -2, chord: -2 };
    shapes();
    drawLetters();
    $("now").dataset.key = "";
    update(true);
    drawLoop();
  }

  /* ---------- Huruf bagian ---------- */
  // Catatan ditempel ke nomor bar, jadi tidak pindah waktu waktu liriknya digeser
  const noteBar = (x) => Object.keys(mine.notes).map(Number).find((n) => { const b = model.bars[n]; return b && b.start >= x.start - 0.1 && b.start < x.end - 0.1; });
  function drawTag(x) {
    const b = h("button", { type: "button", class: "let", "aria-label": say("Bagian {n}", { n: x.name }), "aria-haspopup": "dialog" }, h("span", null, x.name));
    b.addEventListener("click", () => openPart(x));
    const n = noteBar(x);
    return h("div", { class: "tag" }, b, n === undefined ? null : h("p", null, mine.notes[n]));
  }
  let chosen = null;
  const looped = (x) => !!(part && part.to && Math.abs(part.from - x.start) < 0.1 && Math.abs(part.to - x.end) < 0.1);
  function openPart(x) {
    chosen = x;
    $("part-h").textContent = say("Bagian {n}", { n: x.name });
    $("part-loop").textContent = say(looped(x) ? "Berhenti mengulang" : "Ulangi bagian ini");
    const n = noteBar(x);
    $("part-note").value = n === undefined ? "" : mine.notes[n];
    $("part").showModal();
  }
  $("part-play").addEventListener("click", () => {
    $("part").close();
    if (part && (chosen.start < part.from - 0.1 || chosen.start >= part.to)) { endLoop(); drawLoop(); }
    seek(chosen.start);
    if (!source.playing) toggle();
  });
  $("part-loop").addEventListener("click", () => {
    $("part").close();
    if (looped(chosen)) { endLoop(); drawLoop(); return; }
    part = { from: chosen.start, to: chosen.end };
    drawLoop();
    seek(part.from);
    if (!source.playing) toggle();
  });
  $("part-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("part-note").value.trim().replace(/\s+/g, " ");
    const old = noteBar(chosen);
    if (old !== undefined) delete mine.notes[old];
    const at = model.bars.findIndex((b) => b.start >= chosen.start - 0.1);
    if (text && at >= 0) mine.notes[at] = text;
    saveMine();
    $("part").close();
    draw();
  });

  function drawBars(block) {
    const changes = block.bars.map((b) => {
      let prev = null;
      return b.beats.filter((x) => { const n = shown(x.name); const c = n !== prev; prev = n; return c && n; }).length;
    });
    // Nama yang panjang juga butuh tempat, jadi di HP cukup dua bar sebaris
    const wide = block.bars.some((b) => b.beats.some((x) => (shown(x.name) || "").length > 4));
    const el = h("div", { class: "block bars" + (wide || changes.some((n) => n > 1) ? " dense" : "") });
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
        const c = n && chordEl(bar.beats[k].name, bar.beats[k].time, bar.beats[k].index);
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

  /** Baris lirik per birama. Chord di ketukan tempatnya berganti, garis ketukan, lalu kata yang mulai di situ. */
  function drawLine(block) {
    const el = h("div", { class: "block line", "data-t": block.start });
    let last;
    for (const bar of block.bars) {
      const box = h("div", { class: "lb" + (bar.beats[0].down ? " down" : "") });
      const at = (k, n = 1) => `grid-column: ${k + 1} / span ${n}`;
      bar.beats.forEach((beat, k) => {
        const n = shown(beat.name);
        const c = n && n !== last && chordEl(beat.name, beat.time, beat.index);
        // Chord yang masih berlanjut dari baris sebelumnya ditulis garis tepinya saja
        if (c && last === undefined && !beat.change) c.classList.add("same");
        last = n;
        box.append(h("span", { class: "c", style: at(k) }, c || null));
        if (beat.time !== null) {
          const tick = h("i", { style: at(k), "aria-hidden": "true" });
          marks.beats.push({ start: beat.time, el: tick });
          box.append(tick);
        }
        if (!beat.words.length) return;
        let to = k + 1;
        while (to < bar.beats.length && !bar.beats[to].words.length) to++;
        box.append(h("span", { class: "ws", style: at(k, to - k) }, ...beat.words.map((w) => {
          const span = h("span", { class: "w" },
            h("span", { class: "t" }, prefs.romaji === "only" && w.r ? w.r : w.w),
            japanese && prefs.romaji === "both" ? h("span", { class: "r" }, w.r || "\u00a0") : null);
          marks.words.push({ start: w.start, end: block.end, el: span });
          return span;
        })));
      });
      el.append(box);
    }
    marks.blocks.push({ start: block.start, end: block.end, el, line: true });
    return el;
  }

  $("sheet").addEventListener("click", (e) => {
    const row = pinning && e.target.closest(".line");
    if (row) { pinTo(+row.dataset.t); return; }
    const c = e.target.closest(".ch");
    if (c) { openChord(c.dataset.chord, c); return; }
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
      const el = h("button", { type: "button", class: "shape", "data-chord": n }, h("b", null, chord.pretty(n)));
      el.insertAdjacentHTML("beforeend", diagram.render(n, prefs.instrument, shapeOf(n)));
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
    if (e.target.dataset.v) setInstrument(e.target.dataset.v);
  });
  function setInstrument(v) {
    prefs.instrument = v;
    savePrefs(); shapes(); tune(); settings(); drawModes();
    active.chord = -2;
    update();
  }
  $("shapes").addEventListener("click", (e) => { const b = e.target.closest(".shape"); if (b) openChord(b.dataset.chord, b); });

  /* ---------- Kartu chord ---------- */
  const KIND = {
    "": "mayor", m: "minor", dim: "dim", aug: "augmented", m6: "minor 6", 6: "mayor 6", m7: "minor 7", mM7: "minor mayor 7",
    maj7: "mayor 7", 7: "7", dim7: "dim 7", m7b5: "minor 7 mol 5", sus2: "sus 2", sus4: "sus 4"
  };
  let opened = null;      // { name, from }
  let preview = null;     // dipakai kalau sumbernya video

  function openChord(name, from) {
    // Dari lembar tempatnya pasti. Dari pita atas, yang dimaksud chord yang sedang tampil di situ.
    const at = from.dataset.i;
    opened = { name, from, i: at === undefined ? -1 : +at };
    focusShape(name);
    showCard();
    const card = $("card");
    card.hidden = false;
    // Ditaruh di bawah chordnya, atau di atasnya kalau tidak muat
    const r = from.getBoundingClientRect();
    const roof = $("dock").getBoundingClientRect().top;
    const w = card.offsetWidth;
    const tall = card.offsetHeight;
    const below = r.bottom + 8;
    const top = below + tall < roof - 8 ? below : Math.max(8, r.top - tall - 8 > 8 ? r.top - tall - 8 : roof - tall - 8);
    card.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    card.style.top = top + "px";
    if (!source || !source.playing) hearChord();
  }
  function showCard() {
    const { name } = opened;
    const c = chord.parse(name);
    const flats = name[1] === "b";
    const all = diagram.shapes(name, prefs.instrument);
    const k = Math.min(shapeOf(name), all.length - 1);
    $("card-name").textContent = chord.pretty(name);
    $("card-full").textContent = say("{n} {q}, nadanya {x}", {
      n: chord.pretty(chord.noteName(c.root, flats)), q: say(KIND[c.quality]),
      x: chord.TONES[c.quality].map((t) => chord.pretty(chord.noteName(c.root + t, flats))).join(" ")
    });
    $("card-pic").innerHTML = diagram.render(name, prefs.instrument, k);
    $("card-pic").className = "card-pic " + prefs.instrument;
    $("card-count").textContent = say(prefs.instrument === "piano" ? "Balikan {n} dari {m}" : "Posisi {n} dari {m}", { n: k + 1, m: all.length });
    $("card-prev").disabled = $("card-next").disabled = all.length < 2;
    for (const b of $("card-instrument").children) b.setAttribute("aria-pressed", String(b.dataset.v === prefs.instrument));
  }
  function closeCard(back) {
    if (!opened) return;
    const { from } = opened;
    opened = null;
    $("card").hidden = true;
    if (back && from.isConnected) from.focus();
  }
  async function hearChord() {
    if (!opened) return;
    const notes = soundOf(opened.name);
    let voice = source;
    if (sourceKind !== "synth") voice = preview = preview || new player.SynthSource({ duration: 1, melody: [], hits: [], beats: [], downbeats: [] }, () => {});
    try { await voice.pluck(notes, prefs.instrument); } catch (_) { toast("Browser menahan suaranya. Tekan sekali lagi."); }
  }
  function turn(d) {
    const n = diagram.shapes(opened.name, prefs.instrument).length;
    const key = prefs.instrument + opened.name;
    prefs.shapes[key] = (shapeOf(opened.name) + d + n) % n;
    if (!prefs.shapes[key]) delete prefs.shapes[key];
    savePrefs(); shapes(); tune(); showCard();
    if (active.chord >= 0) showNow(active.chord); else showNow(0);
    focusShape(opened.name);
    if (!source || !source.playing) hearChord();
  }
  $("card-prev").addEventListener("click", () => turn(-1));
  $("card-next").addEventListener("click", () => turn(1));
  $("card-play").addEventListener("click", hearChord);

  /* ---------- Betulkan chord ---------- */
  let fixing = null;      // { old, i, root, quality }
  const shiftNow = () => mine.shift - mine.capo;
  const flatsNow = () => chord.usesFlats(song.analysis.key, shiftNow());
  $("card-fix").addEventListener("click", () => {
    const c = chord.parse(opened.name);
    fixing = { old: opened.name, i: opened.i, root: c.root, quality: c.quality };
    closeCard();
    if (source && source.playing) source.pause();
    const n = fix.same(song.analysis.chords, fixing.old, shown).length;
    $("fix-old").textContent = chord.pretty(fixing.old);
    $("fix-text").value = "";
    $("fix-one").hidden = fixing.i < 0 || n < 2;
    $("fix-all").textContent = n > 1 ? say("Semua {c}, ada {n}", { c: chord.pretty(fixing.old), n }) : say("Simpan");
    $("fix-undo").hidden = !mine.fixes;
    $("fix-where").textContent = say(api.canEdit(id) ? "Berubah untuk semua orang yang membuka lagu ini." : "Tersimpan di perangkat ini saja.");
    showFix();
    $("fix").showModal();
  });
  function showFix() {
    const flats = flatsNow();
    const name = chord.noteName(fixing.root, flats) + fixing.quality;
    $("fix-new").textContent = chord.pretty(name);
    $("fix-pic").innerHTML = diagram.render(name, prefs.instrument, shapeOf(name));
    $("fix-error").hidden = true;
    $("fix-one").disabled = $("fix-all").disabled = name === fixing.old;
    const row = (box, list, on, label, set) => {
      const focus = [...box.children].indexOf(document.activeElement);
      box.replaceChildren(...list.map((v) => {
        const b = h("button", { type: "button", "aria-pressed": String(v === on) }, label(v));
        b.addEventListener("click", () => { set(v); $("fix-text").value = ""; showFix(); });
        return b;
      }));
      if (focus >= 0) box.children[focus].focus();
    };
    row($("fix-root"), chord.SHARP.map((_, k) => k), fixing.root, (v) => chord.pretty(chord.noteName(v, flats)), (v) => { fixing.root = v; });
    row($("fix-kind"), practice.KINDS, fixing.quality, (v) => (v ? chord.pretty("C" + v).slice(1) : say("mayor")), (v) => { fixing.quality = v; });
  }
  $("fix-text").addEventListener("input", (e) => {
    const { chords, unknown } = practice.read(e.target.value);
    if (chords.length === 1 && !unknown.length) { const c = chord.parse(chords[0]); fixing.root = c.root; fixing.quality = c.quality; showFix(); }
    else {
      $("fix-error").textContent = unknown.length ? say("{n} belum dikenal.", { n: unknown[0] }) : say("Tulis satu chord saja.");
      $("fix-error").hidden = !e.target.value.trim();
    }
  });
  /** Yang menyimpan lagunya membetulkan untuk semua orang, yang lain untuk perangkatnya sendiri. */
  async function putChords(names) {
    const next = song.analysis.chords.map(([beat], i) => [beat, names[i]]);
    if (api.canEdit(id)) {
      await api.updateSong(id, { chords: names });
      base = next;
      mine.fixes = null;
    } else {
      const d = fix.diff(base, next);
      mine.fixes = Object.keys(d).length ? d : null;
    }
    song.analysis = { ...song.analysis, chords: next };
    saveMine();
    shelf.refresh(slim());
    drawStrip(); tune(); draw(); settings();
  }
  async function saveFix(all) {
    const { chords } = song.analysis;
    const before = chords.map((c) => c[1]);
    const name = fix.toOriginal(chord.noteName(fixing.root) + fixing.quality, shiftNow());
    const spots = all ? fix.same(chords, fixing.old, shown) : [fixing.i];
    try {
      await putChords(before.map((x, i) => (spots.includes(i) ? name : x)));
      $("fix").close();
      toast("Chordnya sudah dibetulkan.", { text: "Batalkan", fn: () => putChords(before).catch((e) => toast(e.message)) });
    } catch (e) { $("fix-error").textContent = e.message; $("fix-error").hidden = false; }
  }
  $("fix-one").addEventListener("click", () => saveFix(false));
  $("fix-all").addEventListener("click", () => saveFix(true));
  $("fix-undo").addEventListener("click", () => { $("fix").close(); putChords(base.map((c) => c[1])); });
  $("card-close").addEventListener("click", () => closeCard(true));
  $("card-instrument").addEventListener("click", (e) => {
    if (!e.target.dataset.v) return;
    setInstrument(e.target.dataset.v);
    showCard();
    if (!source || !source.playing) hearChord();
  });
  document.addEventListener("pointerdown", (e) => { if (opened && !e.target.closest("#card, .ch, .shape, #now")) closeCard(); });
  window.addEventListener("resize", () => closeCard());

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
    if (part && part.to && source && source.playing && t >= Math.min(part.to, total - 0.05) - 0.02 && t < part.to + 1) { wrapLoop(); return; }
    $("t-now").textContent = clock(t);
    $("seek-track").style.setProperty("--p", Math.min(1, t / total).toFixed(4));
    if (document.activeElement !== $("seek") || (source && source.playing)) $("seek").value = t;
    $("seek").setAttribute("aria-valuetext", clock(t));
    const started = t > 0 || (source && source.playing);
    if (!started) { showNow(0); for (const [k, l] of [["block", marks.blocks], ["bar", marks.bars], ["beat", marks.beats], ["word", marks.words], ["chord", marks.chords]]) mark(k, l, -1); return; }
    const block = mark("block", marks.blocks, t, true);
    const bar = mark("bar", marks.bars, t, true);
    mark("beat", marks.beats, t);
    mark("word", marks.words, t, true);
    const c = mark("chord", marks.chords, t);
    if (c) { focusShape(c.name); showNow(active.chord); }
    if (quiet || (!source.playing && !chase) || adrift || prefs.follow === "off") return;
    // Setelah tombol putar ditekan atau posisinya dipindah, barisnya dicari walau belum berganti
    const target = bar || (block && block.line ? block : null) || (chase && here());
    chase = false;
    if (target) follow(target.el);
  }
  const here = () => marks.bars[active.bar] || marks.blocks[active.block] || marks.blocks[0];

  /** Chord sekarang dan berikutnya, selalu kelihatan walau lembarnya digulir. */
  function showNow(i) {
    const now = marks.chords[i];
    if (!now) return;
    const next = marks.chords.slice(i + 1).find((x) => x.name !== now.name);
    const key = [now.name, next && next.name, prefs.instrument, shapeOf(now.name), prefs.left, now.el.dataset.i].join();
    if ($("now").dataset.key === key) return;
    $("now").dataset.key = key;
    const cell = (label, x) => {
      const long = x.name.length;
      const b = h("button", { type: "button", class: long > 5 ? "longer" : long > 3 ? "long" : null, "data-chord": x.name, "data-i": x.el.dataset.i, "aria-label": say(label) + ", " + chord.pretty(x.name) }, h("b", null, chord.pretty(x.name)));
      b.insertAdjacentHTML("beforeend", diagram.render(x.name, prefs.instrument, shapeOf(x.name)));
      return b;
    };
    $("now").replaceChildren(...[cell("Sekarang", now), next && cell("Berikutnya", next)].filter(Boolean));
  }
  $("now").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) openChord(b.dataset.chord, b); });

  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Bawa baris ke tempat yang enak dibaca. `force` = pindah walau barisnya masih kelihatan. */
  function follow(el) {
    if (opened) return;
    const r = el.getBoundingClientRect();
    const roof = $("now").offsetHeight;
    const floor = window.innerHeight - $("dock").offsetHeight;
    const room = floor - roof;
    const page = prefs.follow === "page";
    if (r.top >= roof && r.bottom <= roof + room * (page ? 0.85 : 0.55)) return;
    window.scrollTo({ top: window.scrollY + r.top - roof - (page ? 12 : room * 0.16), behavior: calm() ? "instant" : "smooth" });
  }
  function setAdrift(on) {
    adrift = on;
    $("back-now").hidden = !on;
  }
  /** Menggulir sendiri menghentikan lembarnya sampai orangnya minta kembali. */
  function drift(e) {
    if (e.target.closest && e.target.closest("dialog, .dock, .card, .tap, .shapes")) return;
    if (!adrift && source && source.playing && prefs.follow !== "off") setAdrift(true);
  }
  for (const ev of ["wheel", "touchmove"]) window.addEventListener(ev, drift, { passive: true });
  $("back-now").addEventListener("click", () => { setAdrift(false); $("play").focus({ preventScroll: true }); recenter(); });

  /* ---------- Baris sebelum dan sesudah, untuk pedal dan keyboard ---------- */
  function stops() {
    const out = [];
    let top = null;
    const rows = [...marks.blocks.filter((b) => b.line), ...marks.bars].sort((a, b) => a.start - b.start);
    for (const x of rows) {
      const y = x.el.offsetTop;
      if (!x.line && y === top) continue;
      top = x.line ? null : y;
      out.push(x);
    }
    return out;
  }
  function jump(d) {
    if (!source) return;
    const list = stops();
    const i = sheet.locate(list, source.time() + 0.05);
    const to = list[Math.max(0, Math.min(list.length - 1, i + d))];
    if (!to) return;
    seek(to.start);
    if (prefs.follow === "off") follow(to.el);
  }
  $("line-prev").addEventListener("click", () => jump(-1));
  $("line-next").addEventListener("click", () => jump(1));

  /* ---------- Panggung ---------- */
  function setStage(on) {
    stage = on;
    closeCard();
    document.body.classList.toggle("stage", on);
    const el = document.documentElement;
    if (on && el.requestFullscreen) el.requestFullscreen().catch(() => { /* tetap jalan tanpa layar penuh */ });
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setAdrift(false);
    keepAwake();
    (on ? $("play") : $("open-stage")).focus({ preventScroll: true });
    recenter();
  }
  const recenter = () => { const x = here(); if (x) follow(x.el); };
  // Layar penuh dan memutar HP mengubah tinggi layarnya belakangan
  window.addEventListener("resize", () => { if (song && marks && (stage || (source && source.playing)) && !adrift) recenter(); });
  $("open-stage").addEventListener("click", () => setStage(true));
  $("stage-out").addEventListener("click", () => setStage(false));
  document.addEventListener("fullscreenchange", () => { if (stage && !document.fullscreenElement) setStage(false); });

  function loop() {
    frame = 0;
    if (!source || !source.playing) return;
    update();
    frame = requestAnimationFrame(loop);
  }

  let wake = null;
  function onState() {
    if (!source) return;
    keepClick();
    drawModes();
    const on = source.playing;
    $("play").innerHTML = on ? ICON.pause : ICON.play;
    $("play").setAttribute("aria-label", say(on ? "Jeda" : "Mainkan"));
    update();
    if (on && !frame) frame = requestAnimationFrame(loop);
    practiced(on);
    keepAwake();
  }

  /** Layar jangan mati saat tangan sedang di senar. */
  function keepAwake() {
    const need = stage || (source && source.playing);
    if (need && !wake && navigator.wakeLock && !document.hidden) {
      wake = "minta";
      navigator.wakeLock.request("screen").then((w) => {
        wake = w;
        w.addEventListener("release", () => { wake = null; });
        if (!stage && !(source && source.playing)) w.release();
      }).catch(() => { wake = null; });
    }
    if (!need && wake && wake.release) wake.release();
  }

  /* ---------- Lama latihan dan posisi terakhir ---------- */
  let since = 0;
  function practiced(on) {
    const now = performance.now();
    if (since) {
      const sec = (now - since) / 1000;
      if (!on || sec > 30) { if (sec >= 1) { shelf.log(slim(), sec); shelf.visit(slim(), source.time()); } since = 0; }
    }
    if (on && !since) since = now;
  }
  function leave() {
    if (!song || !source) return;
    if (since) practiced(false);
    else shelf.visit(slim(), source.time());
    if (source.playing) since = performance.now();
  }
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); else keepAwake(); });

  let counting = false;
  async function countIn() {
    const a = song.analysis;
    counting = true;
    $("play").setAttribute("aria-label", say("Batal"));
    try {
      return await clicker.count(parseInt(a.time_sig, 10) || 4, 60 / (a.bpm || 100) / rate, (n) => { $("play").textContent = n; });
    } catch (_) { return true; } finally { counting = false; onState(); }
  }

  async function toggle() {
    if (!source) return;
    if (counting) { clicker.stop(); return; }
    if (source.playing) return source.pause();
    setAdrift(false);
    chase = true;
    // Setelah hitungan masuk sentuhannya sudah lewat, padahal Safari hanya membuka suara saat disentuh
    if (prefs.count && !tap && source.wake) source.wake().catch(() => {});
    if (prefs.count && !tap && !(await countIn())) return;
    try { await source.play(); } catch (_) { toast("Browser menolak memutar lagunya. Tekan sekali lagi."); }
  }
  function seek(t) {
    if (!source) return;
    source.seek(Math.max(0, Math.min(song.analysis.duration - 0.05, t)));
    setAdrift(false);
    chase = true;
    update();
  }

  $("play").innerHTML = ICON.play;
  $("play").addEventListener("click", toggle);
  $("seek").addEventListener("input", (e) => seek(+e.target.value));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && opened) { closeCard(true); return; }
    if (tap && (e.key === " " || e.key === "Enter") && !e.repeat && (e.target.id === "tap-hit" || !e.target.closest("button"))) { e.preventDefault(); hit(); return; }
    if (!song || !source || tap || e.target.closest("input:not([type=range]), select, dialog, textarea, .lang") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape" && stage) { setStage(false); return; }
    const control = e.target.closest("button, a, input");
    const next = ["ArrowRight", ...(stage ? ["ArrowDown", "PageDown"] : [])].includes(e.key);
    const prev = ["ArrowLeft", ...(stage ? ["ArrowUp", "PageUp"] : [])].includes(e.key);
    if (next || prev) {
      if (e.target.id === "seek" || opened) return;
      e.preventDefault();
      if (!e.repeat) jump(next ? 1 : -1);
    } else if ((e.key === " " || e.key === "Enter") && (!control || e.target.id === "seek")) {
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) && e.target.id !== "seek") drift(e);
  });

  /* ================= PENGATURAN ================= */
  function transpose(d) {
    mine.shift = ((mine.shift + d + 6 + 12) % 12) - 6;
    redrawAll();
  }
  function redrawAll() {
    saveMine();
    tune();
    $("tr-val").textContent = mine.shift > 0 ? "+" + mine.shift : mine.shift;
    head(); draw(); settings();
  }
  $("tr-down").addEventListener("click", () => transpose(-1));
  $("tr-up").addEventListener("click", () => transpose(1));

  function step(label, value, onStep, small) {
    const down = h("button", { type: "button", "aria-label": say("{n} kurang", { n: say(label) }) }, "−");
    const up = h("button", { type: "button", "aria-label": say("{n} tambah", { n: say(label) }) }, "+");
    down.addEventListener("click", () => onStep(-1));
    up.addEventListener("click", () => onStep(1));
    return opt(label, small, h("div", { class: "step", role: "group", "aria-label": say(label) }, down, h("output", null, value), up));
  }
  function choice(label, options, value, onPick, small) {
    const seg = h("div", { class: "seg", role: "group", "aria-label": say(label) }, ...options.map(([v, text]) => {
      const b = h("button", { type: "button", "aria-pressed": String(v === value) }, say(text));
      b.addEventListener("click", () => onPick(v));
      return b;
    }));
    return opt(label, small, seg);
  }
  const opt = (label, small, control) => h("div", { class: "opt" }, h("div", null, say(label), small ? h("small", null, say(small)) : null), control);
  function settings() {
    $("tr-val").textContent = mine.shift > 0 ? "+" + mine.shift : mine.shift;
    const weighted = model.chords.map((c) => [c.name, c.end - c.start]);
    const best = chord.suggestCapo(weighted, mine.shift, prefs.simple);
    const secs = (v) => say("{n} dtk", { n: (v > 0 ? "+" : "") + i18n.num(v.toFixed(1)) });
    const percent = Math.round(rate * 100) + "%";
    $("rate-val").textContent = percent;
    $("rate-down").disabled = rate <= 0.5;
    $("rate-up").disabled = rate >= 1.5;
    const flip = (key, after) => (v) => { prefs[key] = v; savePrefs(); after(); settings(); };
    const group = (title, ...rows) => { const list = rows.filter(Boolean); return list.length ? h("section", { class: "group" }, h("h3", null, say(title)), ...list) : null; };
    const key = (names, text) => h("div", null, h("dt", null, names), h("dd", null, say(text)));
    // Fokus dikembalikan ke tombol yang sama setelah digambar ulang
    const buttons = [...$("opts").querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement);
    $("opts").replaceChildren(...[
      group("Main",
        step("Nada", mine.shift > 0 ? "+" + mine.shift : mine.shift, transpose, say("Terdengar di {n}", { n: shortKey(mine.shift) })),
        step("Tempo", percent, (d) => { climbFrom = null; setRate(rate + d * rateStep()); }),
        choice("Pelan dulu, naik tiap ulangan", onoff, mine.climb, (v) => { mine.climb = v; saveMine(); if (v && rate >= 1) setRate(0.7); else settings(); }, "Saat mengulang bagian, temponya naik sedikit sampai 100%"),
        step("Capo", mine.capo ? say("Fret {n}", { n: mine.capo }) : say("Tidak"), (d) => { mine.capo = Math.max(0, Math.min(9, mine.capo + d)); redrawAll(); },
          best ? say("Paling gampang dengan capo di fret {n}", { n: best }) : "Tanpa capo sudah paling gampang"),
        choice("Chord sederhana", onoff, prefs.simple, flip("simple", () => { tune(); draw(); }), "G7 jadi G, Am7 jadi Am"),
        choice("Kidal", onoff, prefs.left, flip("left", () => { diagram.view.left = prefs.left; draw(); }), "Diagramnya dibalik")),
      group("Lembar",
        step("Ukuran tulisan", Math.round(prefs.size * 100) + "%", (d) => { prefs.size = Math.max(0.8, Math.min(1.8, +(prefs.size + d * 0.1).toFixed(1))); savePrefs(); draw(); settings(); }),
        choice("Ikuti lagunya", [["line", "Per baris"], ["page", "Per halaman"], ["off", "Diam"]], prefs.follow, flip("follow", () => setAdrift(false))),
        choice("Tampilkan chord", onoff, prefs.chords, flip("chords", draw)),
        japanese ? choice("Huruf Jepang", [["off", "Kanji"], ["both", "Keduanya"], ["only", "Romaji"]], prefs.romaji, flip("romaji", draw)) : null),
      group("Lirik",
        lines && !song.lyrics ? step("Geser lirik", secs(mine.lyricOffset), (d) => { mine.lyricOffset = +(mine.lyricOffset + d * 0.2).toFixed(1); saveMine(); draw(); settings(); }, "Kalau lirik lebih cepat dari lagunya, tekan tambah") : null,
        sourceKind === "youtube" ? step("Geser video", secs(mine.ytOffset), (d) => { mine.ytOffset = +(mine.ytOffset + d * 0.2).toFixed(1); source.offset = mine.ytOffset; saveMine(); settings(); update(); }, "Kalau video punya pembuka tambahan, tekan tambah") : null)
    ].filter(Boolean), h("section", { class: "group only-mouse" }, h("h3", null, say("Keyboard dan pedal")), h("dl", { class: "keys-list" },
      key(say("Spasi"), "mulai dan jeda"), key("← →", "pindah baris"), key("PgUp PgDn", "pindah baris di Panggung"), key("Esc", "keluar dari Panggung"))));
    if (at >= 0) { const again = $("opts").querySelectorAll("button")[at]; if (again) again.focus(); }
  }

  $("open-settings").addEventListener("click", () => {
    $("owner").hidden = !api.canEdit(id);
    $("e-title").value = song.title;
    $("e-artist").value = song.artist;
    $("e-yt").value = song.youtube_id ? "https://youtu.be/" + song.youtube_id : "";
    $("settings").showModal();
  });
  for (const d of document.querySelectorAll("#settings, #lyrics, #mode, #part, #lists, #fix")) {
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
  }

  /* ---------- Untuk yang menyimpan lagu ini ---------- */
  const editError = (text) => { $("edit-error").textContent = say(text); $("edit-error").hidden = !text; };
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
      shelf.refresh(slim());
      head();
      if (!yt) mine.video = false;
      $("settings").close();
      chooseSource();
      toast("Perubahan tersimpan");
    } catch (err) { editError(err.message); }
  });
  let sure = false;
  $("delete").addEventListener("click", async () => {
    if (!sure) { sure = true; $("delete").textContent = say("Tekan lagi untuk menghapus"); setTimeout(() => { sure = false; $("delete").textContent = say("Hapus lagu"); }, 4000); return; }
    try { await api.deleteSong(id); song = null; shelf.forget(id); location.href = "/library.html"; } catch (err) { editError(err.message); }
  });

  /* ---------- Daftar main ---------- */
  function drawLists() {
    const all = shelf.lists();
    $("list-pick").replaceChildren(...all.map((l) => {
      const on = l.songs.some((x) => x.id === id);
      return pick(l.name, on ? say("Sudah ada di sini, tekan untuk mengeluarkan") : say("{n} lagu", { n: l.songs.length }), on, () => { shelf.toggleInList(l.id, slim()); drawLists(); gig(); });
    }));
  }
  $("open-lists").addEventListener("click", () => { drawLists(); $("list-name").value = ""; $("lists").showModal(); });
  $("list-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("list-name").value.trim();
    if (!name) { $("list-name").focus(); return; }
    shelf.toggleInList(shelf.addList(name), slim());
    $("list-name").value = "";
    drawLists();
    toast(say("Masuk ke {n}.", { n: name }));
  });

  init();
})();
