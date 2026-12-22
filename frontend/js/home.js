/* =================================================================
   KENSHICHORD — HOME
   Pilih file, deteksi di perangkat, simpan hasilnya, buka lembarnya.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, detect } = window.KC;
  const $ = (id) => document.getElementById(id);

  let run = 0;          // naik setiap mulai atau batal, supaya hasil lama diabaikan
  let current = null;   // { file, hash, analysis }
  let youtube = null;

  const fail = (text) => { $("error").textContent = text; $("error").hidden = !text; };
  const hint = (text) => { $("hint").textContent = text; $("hint").hidden = !text; };

  function show(step) {
    $("step-pick").hidden = step !== "pick";
    $("step-run").hidden = step !== "run";
  }

  /** "01. Artis - Judul (Official Video).mp3" → { artist, title } */
  function guess(name) {
    const clean = name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/_/g, " ")
      .replace(/[([](official|lyrics?|audio|video|mv|m\/v|hd|hq|4k|visualizer|music video)[^)\]]*[)\]]/gi, "")
      .replace(/^\d{1,3}[.\s-]+(?=\D)/, "").replace(/\s+/g, " ").trim();
    const cut = clean.split(/\s+[-–—]\s+/);
    return cut.length > 1 ? { artist: cut[0], title: cut.slice(1).join(" - ") } : { artist: "", title: clean };
  }

  // Bobot tiap tahap di garis kemajuan
  const PART = { model: 0.2, audio: 0.05, beat: 0.5, chord: 0.25 };
  function progress(state) {
    const p = Object.keys(PART).reduce((s, k) => s + PART[k] * (state[k] || 0), 0);
    const pct = Math.round(p * 100);
    $("run-track").style.setProperty("--p", pct + "%");
    $("run-track").setAttribute("aria-valuenow", pct);
    $("run-status").textContent = (state.model || 0) < 1 ? "Mengunduh model chord, cukup sekali"
      : (state.audio || 0) < 1 ? "Membaca file lagu"
        : (state.chord || 0) < 1 ? "Mendengarkan chord dan ketukan" : (state.beat || 0) < 1 ? "Menghitung ketukan" : "Merapikan hasil";
  }

  async function start(file) {
    if (!file) return;
    fail(""); hint("");
    const mine = ++run;
    current = null;
    const named = guess(file.name);
    if (!$("f-title").value || !youtube) { $("f-title").value = named.title; $("f-artist").value = named.artist; }
    $("run-title").textContent = file.name;
    $("run-save").disabled = true;
    $("run-save").textContent = "Simpan dan buka";
    show("run");
    const state = {};
    progress(state);
    try {
      const buffer = await file.arrayBuffer();
      const hash = await detect.sha256(buffer);
      const known = await api.findByHash(hash).catch(() => null);
      if (mine !== run) return;
      if (known) {
        await api.audio.put(known, file);
        location.href = "/song.html?id=" + known;
        return;
      }
      const analysis = await detect.run(buffer, (stage, p) => {
        if (mine !== run) return;
        state[stage] = Math.max(state[stage] || 0, p);
        progress(state);
      });
      if (mine !== run) return;
      current = { file, hash, analysis };
      const n = new Set(analysis.chords.map((c) => c[1]).filter((c) => c !== "N")).size;
      $("run-status").textContent = `Selesai. Ada ${n} chord berbeda di lagu ini.`;
      $("run-track").style.setProperty("--p", "100%");
      $("run-save").disabled = false;
    } catch (e) {
      if (mine !== run) return;
      show("pick");
      if (!(e instanceof detect.DetectError)) console.error(e);
      fail(e instanceof detect.DetectError ? e.message : "Chordnya gagal dibaca. Coba lagi, atau pakai browser versi terbaru.");
    }
  }

  $("file").addEventListener("change", (e) => { start(e.target.files[0]); e.target.value = ""; });
  const drop = $("drop");
  for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
  for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); });
  drop.addEventListener("drop", (e) => start(e.dataTransfer.files[0]));
  // Model diunduh begitu pengunjung kelihatan mau memakai
  drop.addEventListener("pointerdown", () => detect.loadModels().catch(() => {}), { once: true });

  $("run-cancel").addEventListener("click", () => { run++; current = null; youtube = null; $("f-title").value = ""; show("pick"); hint(""); });

  $("step-run").addEventListener("submit", async (e) => {
    e.preventDefault();
    fail("");
    if (!current) return;
    const title = $("f-title").value.trim();
    if (!title) { fail("Isi judul lagunya dulu."); $("f-title").focus(); return; }
    $("run-save").disabled = true;
    $("run-save").textContent = "Menyimpan";
    try {
      const saved = await api.saveSong({ title, artist: $("f-artist").value.trim(), audio_hash: current.hash, youtube_id: youtube, analysis: current.analysis });
      await api.audio.put(saved.id, current.file);
      location.href = "/song.html?id=" + saved.id;
    } catch (err) {
      fail(err.message);
      $("run-save").disabled = false;
      $("run-save").textContent = "Simpan dan buka";
    }
  });

  $("yt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    fail(""); hint("");
    const id = api.youtubeId($("yt").value);
    if (!id) { fail("Link YouTube-nya belum benar."); $("yt").focus(); return; }
    hint("Mencari di koleksi");
    try {
      const found = await api.findByYoutube(id);
      if (found) { location.href = "/song.html?id=" + found; return; }
      const info = await api.youtube(id);
      youtube = id;
      const g = guess(info.title);
      $("f-title").value = g.title;
      $("f-artist").value = g.artist || info.channel.replace(/ - Topic$/, "");
      hint(`Chord untuk "${info.title}" belum ada. Pilih file lagunya di atas, videonya nanti dipakai sebagai pemutar.`);
    } catch (err) {
      hint("");
      fail(err.message);
    }
  });

  api.listSongs().then(({ items }) => {
    $("recent").replaceChildren(...(items.length ? items.slice(0, 8).map(ui.songRow) : [ui.h("li", { class: "empty" }, "Koleksi masih kosong. Lagumu bisa jadi yang pertama.")]));
  }).catch((e) => $("recent").replaceChildren(ui.h("li", { class: "empty" }, e.message)));
})();
