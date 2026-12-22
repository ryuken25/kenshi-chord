/* =================================================================
   KENSHICHORD — SONG
   Lembar chord yang jalan bareng lagunya.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, chord, diagram, sheet, player, align, arrange } = window.KC;
  const { h, clock } = ui;
  const $ = (id) => document.getElementById(id);
  const id = new URLSearchParams(location.search).get("id") || "";

  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'
  };

  // Pilihan yang berlaku untuk semua lagu
  const prefs = Object.assign({ instrument: "guitar", simple: false, size: 1, scroll: true, romaji: "both", chords: true, melodySound: true, chordSound: true, beatSound: false, shapes: {} }, api.store.get("prefs", {}));
  // Pilihan per lagu
  const mine = Object.assign({ shift: 0, capo: 0, lyricId: null, noLyrics: false, lyricOffset: 0, ytOffset: 0, video: false, lines: null }, api.store.get("song." + id, {}));
  const savePrefs = () => api.store.set("prefs", prefs);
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
    $("layout").hidden = false;
    $("dock").hidden = false;
    $("t-end").textContent = clock(song.analysis.duration);
    $("seek").max = song.analysis.duration;
    const own = song.own_lyrics || mine.lines;
    if (own || song.lyrics) setLines(withText(own || song.lyrics));
    draw();
    settings();
    await Promise.all([chooseSource(), own || song.lyrics ? null : autoLyrics()]);
  }

  const withText = (list) => list.map((l) => ({ ...l, words: l.words.map((w) => ({ r: "", ...w })), text: l.words.map((w) => w.w).join(" "), own: true }));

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
    const at = source ? source.time() : 0;
    if (source) source.close();
    source = null;
    const next = make();
    await next.ready();
    source = next;
    sourceKind = kind;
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
      source.parts = { melody: prefs.melodySound, chords: prefs.chordSound, beats: prefs.beatSound };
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
    toast(e.message + " Dimainkan dengan synth saja.");
    await synth();
    settings();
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
        source_.forEach((l, i) => { if (words[i].length && !l.own) l.words = words[i]; });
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
      const best = list.find((r) => r.synced);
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
    $("l-text").value = lines ? lines.map((l) => l.text).filter(Boolean).join("\n") : "";
    $("l-own").open = false;
    $("l-tap").hidden = !lines;
    $("l-where").textContent = api.canEdit(id) ? "Tersimpan di database, tapi cuma kamu yang bisa melihatnya." : "Tersimpan di perangkat ini saja, karena lagu ini disimpan orang lain.";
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
      const list = (await api.searchLyrics({ title, artist: $("l-artist").value.trim(), duration: song.analysis.duration })).filter((r) => r.synced);
      $("lyric-status").textContent = list.length ? "Pilih yang panjangnya paling dekat dengan " + clock(song.analysis.duration) + "." : "Tidak ada lirik bertanda waktu untuk judul ini. Coba tulis judul atau penyanyinya dengan ejaan lain.";
      const items = list.slice(0, 12).map((r) => pick(r.title, `${r.artist}, ${clock(r.duration)}${r.album ? ", " + r.album : ""}`, mine.lyricId === r.id && !!lines, async () => {
        await applyLyrics(r);
        Object.assign(mine, { lyricId: r.id, noLyrics: false, lyricOffset: 0, lines: null });
        saveMine();
        song.own_lyrics = null;
        if (api.canEdit(id)) api.updateSong(id, { lrclib_id: r.id, own_lyrics: null }).catch(() => {});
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

  /* ---------- Lirik sendiri ---------- */
  async function saveOwn(list) {
    const plain = list.map((l) => ({ t: l.t, ...(l.end ? { end: l.end } : {}), words: l.words.map((w) => ({ w: w.w, ...(w.r ? { r: w.r } : {}), ...(w.t !== undefined ? { t: w.t } : {}) })) }));
    Object.assign(mine, { noLyrics: false, lyricOffset: 0, lines: api.canEdit(id) ? null : plain });
    saveMine();
    setLines(withText(plain));
    draw(); settings();
    if (api.canEdit(id)) { await api.updateSong(id, { own_lyrics: plain }); song.own_lyrics = plain; }
  }
  $("own-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = align.textLines($("l-text").value);
    if (!text.length) { $("lyric-status").textContent = "Tempel liriknya dulu."; return; }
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
    $("tap-now").textContent = i < list.length ? list[i].text : "Semua baris sudah diketuk";
    $("tap-next").textContent = i + 1 < list.length ? list[i + 1].text : "";
    $("tap-hit").textContent = !source.playing && !i ? "Mulai" : "Ketuk";
    $("tap-hit").disabled = i >= list.length;
    $("tap-save").disabled = !tap.times.length;
    $("tap-back").disabled = !i;
    $("tap-count").textContent = `${i} dari ${list.length} baris`;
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
    closeCard();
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
    savePrefs(); shapes(); tune(); settings();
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
    opened = { name, from };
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
    $("card-full").textContent = `${chord.pretty(chord.noteName(c.root, flats))} ${KIND[c.quality]}, nadanya ${chord.TONES[c.quality].map((t) => chord.pretty(chord.noteName(c.root + t, flats))).join(" ")}`;
    $("card-pic").innerHTML = diagram.render(name, prefs.instrument, k);
    $("card-pic").className = "card-pic " + prefs.instrument;
    $("card-count").textContent = `${prefs.instrument === "piano" ? "Balikan" : "Posisi"} ${k + 1} dari ${all.length}`;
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
    focusShape(opened.name);
    if (!source || !source.playing) hearChord();
  }
  $("card-prev").addEventListener("click", () => turn(-1));
  $("card-next").addEventListener("click", () => turn(1));
  $("card-play").addEventListener("click", hearChord);
  $("card-close").addEventListener("click", () => closeCard(true));
  $("card-instrument").addEventListener("click", (e) => {
    if (!e.target.dataset.v) return;
    setInstrument(e.target.dataset.v);
    showCard();
    if (!source || !source.playing) hearChord();
  });
  document.addEventListener("pointerdown", (e) => { if (opened && !e.target.closest("#card, .ch, .shape")) closeCard(); });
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
    $("t-now").textContent = clock(t);
    $("seek-track").style.setProperty("--p", Math.min(1, t / total).toFixed(4));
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
    if (opened) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: window.scrollY + r.top - view * 0.32, behavior: calm ? "auto" : "smooth" });
  }
  for (const ev of ["wheel", "touchmove"]) window.addEventListener(ev, () => { userScrolled = performance.now(); }, { passive: true });

  function loop() {
    frame = 0;
    if (!source || !source.playing) return;
    update();
    frame = requestAnimationFrame(loop);
  }

  let wake = null;
  function onState() {
    if (!source) return;
    const on = source.playing;
    $("play").innerHTML = on ? ICON.pause : ICON.play;
    $("play").setAttribute("aria-label", on ? "Jeda" : "Mainkan");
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
    userScrolled = -Infinity;
    update();
  }

  $("play").innerHTML = ICON.play;
  $("play").addEventListener("click", toggle);
  $("seek").addEventListener("input", (e) => seek(+e.target.value));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && opened) { closeCard(true); return; }
    if (tap && (e.key === " " || e.key === "Enter") && !e.repeat && (e.target.id === "tap-hit" || !e.target.closest("button"))) { e.preventDefault(); hit(); return; }
    if (!song || tap || e.target.closest("input:not([type=range]), select, dialog, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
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
    tune();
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
  function settings() {
    $("tr-val").textContent = mine.shift > 0 ? "+" + mine.shift : mine.shift;
    const weighted = model.chords.map((c) => [c.name, c.end - c.start]);
    const best = chord.suggestCapo(weighted, mine.shift, prefs.simple);
    const secs = (v) => (v > 0 ? "+" : "") + v.toFixed(1).replace(".", ",") + " dtk";
    // Fokus dikembalikan ke tombol yang sama setelah digambar ulang
    const buttons = [...$("opts").querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement);
    const sound = (key) => (v) => { prefs[key] = v; savePrefs(); tune(); settings(); };
    const isSynth = sourceKind === "synth";
    $("opts").replaceChildren(...[
      song.youtube_id ? choice("Suara dari", [[false, "Synth"], [true, "Video"]], mine.video, (v) => { mine.video = v; saveMine(); chooseSource(); }) : null,
      isSynth && song.melody ? choice("Suara melodi", onoff, prefs.melodySound, sound("melodySound"), "Suling") : null,
      isSynth ? choice("Suara chord", onoff, prefs.chordSound, sound("chordSound"), { guitar: "Gitar", ukulele: "Ukulele", piano: "Piano" }[prefs.instrument]) : null,
      isSynth ? choice("Suara ketukan", onoff, prefs.beatSound, sound("beatSound"), "Taiko") : null,
      choice("Kecepatan lagu", [[0.5, "0,5"], [0.75, "0,75"], [1, "1"], [1.25, "1,25"]], rate, (v) => { rate = v; if (source) source.rate(v); head(); settings(); }),
      step("Capo", mine.capo ? "Fret " + mine.capo : "Tidak", (d) => { mine.capo = Math.max(0, Math.min(9, mine.capo + d)); redrawAll(); },
        best ? `Paling gampang dengan capo di fret ${best}` : "Tanpa capo sudah paling gampang"),
      choice("Chord sederhana", onoff, prefs.simple, (v) => { prefs.simple = v; savePrefs(); tune(); draw(); settings(); }, "G7 jadi G, Am7 jadi Am"),
      choice("Tampilkan chord", onoff, prefs.chords, (v) => { prefs.chords = v; savePrefs(); draw(); settings(); }),
      japanese ? choice("Huruf Jepang", [["off", "Kanji"], ["both", "Keduanya"], ["only", "Romaji"]], prefs.romaji, (v) => { prefs.romaji = v; savePrefs(); draw(); settings(); }) : null,
      step("Ukuran tulisan", Math.round(prefs.size * 100) + "%", (d) => { prefs.size = Math.max(0.8, Math.min(1.8, +(prefs.size + d * 0.1).toFixed(1))); savePrefs(); draw(); settings(); }),
      choice("Gulir otomatis", onoff, prefs.scroll, (v) => { prefs.scroll = v; savePrefs(); settings(); }),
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
  for (const d of [$("settings"), $("lyrics")]) {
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
      if (!yt) mine.video = false;
      $("settings").close();
      chooseSource();
      toast("Perubahan tersimpan");
    } catch (err) { editError(err.message); }
  });
  let sure = false;
  $("delete").addEventListener("click", async () => {
    if (!sure) { sure = true; $("delete").textContent = "Tekan lagi untuk menghapus"; setTimeout(() => { sure = false; $("delete").textContent = "Hapus lagu"; }, 4000); return; }
    try { await api.deleteSong(id); location.href = "/library.html"; } catch (err) { editError(err.message); }
  });

  function toast(text) {
    document.querySelectorAll(".toast").forEach((x) => x.remove());
    const el = h("div", { class: "toast", role: "status" }, text);
    document.body.append(el);
    setTimeout(() => el.remove(), 3500);
  }

  init();
})();
