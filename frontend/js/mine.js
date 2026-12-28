/* =================================================================
   KENSHICHORD — MINE
   Favorit, daftar main, riwayat, dan pengaturan. Semuanya dari
   localStorage perangkat ini. Bagiannya dipilih lewat hash.
   ================================================================= */
(function () {
  "use strict";
  const { api, ui, say, shelf, practice, i18n } = window.KC;
  const { h, clock, toast } = ui;
  const diagram = window.KC.diagram;
  const view = document.getElementById("view");
  const locale = { id: "id-ID", en: "en-GB", ja: "ja-JP" }[i18n.lang];

  const button = (text, cls, fn) => { const b = h("button", { type: "button", class: cls }, text); b.addEventListener("click", fn); return b; };
  const lead = (title, ...text) => h("div", { class: "lead" }, h("h2", null, title), ...text.map((t) => h("p", null, t)));
  const count = (n) => (n === 1 ? say("1 lagu") : say("{n} lagu", { n }));
  const minutes = (sec) => (sec > 0 && sec < 60 ? say("kurang dari semenit") : say("{n} menit", { n: Math.round(sec / 60) }));

  /* ---------- Favorit ---------- */
  function favorites() {
    const songs = shelf.favorites();
    if (songs.length) return [h("p", { class: "sum" }, count(songs.length)), h("ul", { class: "songs" }, ...songs.map((s) => ui.songRow(s)))];
    const list = h("ul", { class: "songs" });
    api.listSongs().then(({ items }) => {
      const after = () => { const n = shelf.favorites().length; if (n) toast(say("{n} lagu sudah jadi favorit.", { n })); };
      list.append(...items.slice(0, 4).map((s) => ui.songRow(s, { onHeart: after })));
    }).catch(() => list.remove());
    return [lead(say("Tekan hati di lagu yang kamu suka"), say("Lagunya langsung tersimpan di sini, tanpa akun. Coba dari yang ini.")), list,
      h("p", { class: "more" }, h("a", { href: "/library.html" }, say("Lihat semua koleksi")))];
  }

  /* ---------- Daftar main ---------- */
  function naming(value, hint, action, fn) {
    const label = say("Nama daftar");
    const input = h("input", { type: "text", maxlength: "60", autocomplete: "off", "aria-label": label, placeholder: hint });
    input.value = value;
    const form = h("form", { class: "ask" }, input, h("button", { class: "btn btn-main" }, action));
    form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim(); if (v) fn(v); else input.focus(); });
    return form;
  }

  function lists() {
    const all = shelf.lists();
    const make = naming("", say("Misalnya Manggung Sabtu"), say("Buat"), (name) => {
      const id = shelf.addList(name);
      if (id) location.hash = "daftar/" + id; else toast("Sudah 50 daftar, itu batasnya.");
    });
    if (!all.length) return [lead(say("Susun lagu yang mau kamu mainkan"), say("Beri nama, isi lagunya, lalu mainkan berurutan dari atas ke bawah.")), make];
    return [make, h("ul", { class: "sets" }, ...all.map((l) => {
      const pic = h("div", { class: "row-pic" });
      for (const s of l.songs) if (s.strip) { const one = h("div", null); one.innerHTML = window.KC.strip.svg(s.strip); pic.append(one); }
      return h("li", null, h("a", { href: "#daftar/" + l.id }, h("div", null, h("b", null, l.name), h("span", null, l.songs.length ? total(l) : say("Belum ada lagunya"))), pic));
    }))];
  }
  const total = (l) => count(l.songs.length) + ", " + clock(l.songs.reduce((a, s) => a + s.duration, 0));

  function oneList(id) {
    const l = shelf.lists().find((x) => x.id === id);
    if (!l) return [lead(say("Daftarnya sudah tidak ada")), h("p", null, h("a", { href: "#daftar" }, say("Semua daftar")))];
    const back = h("a", { class: "back", href: "#daftar" }, say("Semua daftar"));
    const title = h("h2", { tabindex: "-1" }, l.name);
    const head = h("div", { class: "set-head" }, title);
    const play = l.songs.length ? h("a", { class: "btn btn-main cut-play", href: link(l.songs[0], id) }, say("Mainkan dari atas")) : null;
    const rename = button(say("Ganti nama"), "link", () => {
      const form = naming(l.name, say("Nama daftar"), say("Simpan"), (name) => { shelf.renameList(id, name); draw("[data-k=rename]"); });
      form.addEventListener("keydown", (e) => { if (e.key === "Escape") draw("[data-k=rename]"); });
      head.replaceChildren(form);
      form.querySelector("input").select();
    });
    rename.dataset.k = "rename";
    const remove = button(say("Hapus daftar"), "link", () => {
      const at = shelf.lists().findIndex((x) => x.id === id);
      const old = shelf.lists()[at];
      shelf.removeList(id);
      location.hash = "daftar";
      toast("Daftarnya dihapus.", { text: "Batalkan", fn: () => { shelf.restoreList(old, at); if (location.hash === "#daftar") draw(); else location.hash = "daftar"; } });
    });
    const move = (from, to, key) => { shelf.moveInList(id, from, to); draw(`[data-k="${key}${to}"]`); };
    const rows = l.songs.map((s, i) => {
      const row = ui.songRow(s, { query: "&daftar=" + id, plain: true });
      const act = (key, path, label, fn, off) => {
        const b = button("", "icon", fn);
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
        b.setAttribute("aria-label", label);
        b.dataset.k = key + i;
        if (off) b.setAttribute("aria-disabled", "true");
        return b;
      };
      row.append(h("div", { class: "acts" },
        act("up", "M12 21V4M4 12l8-8 8 8", say("Naikkan {n}", { n: s.title }), () => i > 0 && move(i, i - 1, "up"), i === 0),
        act("down", "M12 3v17M4 12l8 8 8-8", say("Turunkan {n}", { n: s.title }), () => i < l.songs.length - 1 && move(i, i + 1, "down"), i === l.songs.length - 1),
        act("out", "M5 5l14 14M19 5 5 19", say("Keluarkan {n}", { n: s.title }), () => {
          const old = shelf.lists().find((x) => x.id === id);
          shelf.toggleInList(id, s);
          draw(`[data-k="out${Math.min(i, l.songs.length - 2)}"], #add`);
          toast("Lagunya dikeluarkan dari daftar.", { text: "Batalkan", fn: () => {
            const at = shelf.lists().findIndex((x) => x.id === id);
            if (at < 0) return;
            shelf.removeList(id);
            shelf.restoreList(old, at);
            draw();
          } });
        })));
      return row;
    });
    return [back, head, h("div", { class: "set-acts" }, l.songs.length ? h("span", { class: "muted" }, total(l)) : null, rename, remove), play,
      rows.length ? h("ol", { class: "songs set" }, ...rows) : null, adder(id, l)];
  }
  const link = (s, id) => "/song.html?id=" + encodeURIComponent(s.id) + "&daftar=" + id;

  /** Tambah lagu: dari favorit dan riwayat dulu, atau dicari di koleksi. */
  function adder(id, l) {
    const inside = new Set(l.songs.map((s) => s.id));
    const out = h("ul", { class: "add" });
    const input = h("input", { type: "search", id: "add", maxlength: "100", autocomplete: "off", "aria-label": say("Cari judul atau penyanyi"), placeholder: say("Cari judul atau penyanyi") });
    const show = (songs) => out.replaceChildren(...songs.filter((s) => !inside.has(s.id)).slice(0, 8).map((s) => h("li", null,
      (() => { const b = button("", "", () => { shelf.toggleInList(id, ui.slim(s)); const q = input.value; draw("#add"); toast(say("{n} masuk daftar.", { n: s.title })); const again = document.getElementById("add"); if (q && again) { again.value = q; again.dispatchEvent(new Event("input")); } });
        b.append(h("b", null, s.title), h("span", null, say(s.artist || "Penyanyi belum diisi")), h("i", null, say("Tambah"))); return b; })())));
    const known = () => { const seen = new Set(); return [...shelf.favorites(), ...shelf.recent()].filter((s) => !seen.has(s.id) && seen.add(s.id)); };
    let ctl; let wait;
    const load = async () => {
      if (ctl) ctl.abort();
      const mine = (ctl = new AbortController());
      const q = input.value.trim();
      const have = known().filter((s) => !inside.has(s.id));
      if (!q && have.length >= 4) { show(have); return; }
      try {
        const { items } = await api.listSongs({ q }, mine.signal);
        if (mine !== ctl) return;
        const found = q ? items : [...have, ...items.filter((s) => !have.some((x) => x.id === s.id))];
        show(found);
        if (!out.children.length) out.replaceChildren(h("li", { class: "empty" }, say(q ? "Tidak ada lagu lain yang cocok." : "Semua lagunya sudah masuk.")));
      } catch (e) {
        if (mine === ctl && e.name !== "AbortError") { show(have); if (!have.length) out.replaceChildren(h("li", { class: "empty" }, e.message)); }
      }
    };
    input.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(load, 220); });
    load();
    return h("section", { class: "adder" }, h("h3", null, say("Tambah lagu")), h("div", { class: "search" }, input), out);
  }

  /* ---------- Riwayat ---------- */
  function when(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    const today = new Date();
    const gap = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (gap <= 0) return say("Hari ini");
    if (gap === 1) return say("Kemarin");
    return d.toLocaleDateString(locale, { day: "numeric", month: "long" });
  }

  function week() {
    const days = shelf.week();
    const sum = days.reduce((a, d) => a + d.seconds, 0);
    if (!sum) return null;
    const top = Math.max(...days.map((d) => d.seconds));
    return h("section", { class: "week" }, h("h2", null, say("{n} dalam 7 hari", { n: minutes(sum) })),
      h("ol", null, ...days.map((d, i) => {
        const label = h("span", { "aria-hidden": "true" }, i === 6 ? say("Hari ini") : d.date.toLocaleDateString(locale, { weekday: "long" }));
        const bar = h("i", null);
        bar.style.setProperty("--p", d.seconds / top);
        return h("li", { class: i === 6 ? "today" : null },
          h("span", { class: "sr" }, d.date.toLocaleDateString(locale, { weekday: "long" }) + ", " + (d.seconds ? minutes(d.seconds) : say("tidak latihan"))),
          label, h("div", { "aria-hidden": "true" }, d.seconds ? bar : null, d.seconds ? h("b", null, d.seconds < 60 ? "<1" : String(Math.round(d.seconds / 60))) : null));
      })));
  }

  function history() {
    const songs = shelf.recent();
    if (!songs.length) return [week(), lead(say("Lagu yang kamu buka muncul di sini"), say("Kalau berhenti di tengah, nanti bisa lanjut dari detik yang sama. Pemanasan dulu dengan latihan ini.")),
      h("ul", { class: "songs" }, ...practice.list.map((s) => ui.songRow(s, { plain: true })))];
    return [week(), h("ul", { class: "songs" }, ...songs.map((s) => {
      const going = s.at >= 5 && s.at < s.duration - 5;
      const row = ui.songRow(s, { query: going ? "&t=" + s.at : "", facts: [going ? say("Lanjut dari {t}", { t: clock(s.at) }) : "", when(s.when)] });
      if (going) row.classList.add("going");
      return row;
    }))];
  }

  /* ---------- Atur ---------- */
  const DEFAULTS = { instrument: "guitar", simple: false, size: 1, scroll: true, romaji: "both", click: false, count: false, left: false };
  const prefs = () => { const p = api.store.get("prefs", {}); return Object.assign({}, DEFAULTS, shelf.cleanPrefs(p)); };
  // Isi lain di kc.prefs (misalnya bentuk chord pilihan) dibiarkan
  const save = (patch) => { const p = api.store.get("prefs", {}); api.store.set("prefs", { ...(p && typeof p === "object" && !Array.isArray(p) ? p : {}), ...patch }); };
  const ONOFF = [[true, "Nyala"], [false, "Mati"]];
  let serial = 0;

  function setting(name, options, value, fn, note) {
    const id = "set" + ++serial;
    const box = h("div", { class: "picks", role: "group", "aria-labelledby": id });
    for (const [v, text, lang] of options) {
      const b = button(lang ? text : say(text), null, () => { for (const x of box.children) x.setAttribute("aria-pressed", String(x === b)); fn(v); });
      if (lang) b.lang = lang;
      b.setAttribute("aria-pressed", String(v === value));
      box.append(b);
    }
    return h("div", { class: "set-row" }, h("div", { id }, say(name), note ? h("small", null, say(note)) : null), box);
  }

  function preview() {
    const p = prefs();
    diagram.view.left = p.left;
    const words = [["Am7", "さくら", "sakura"], ["G7", "さくら", "sakura"]];
    const box = h("div", { class: "try" });
    const line = h("div", { class: "try-line" });
    line.style.setProperty("--size", p.size);
    for (const [c, w, r] of words) {
      line.append(h("span", null, h("b", null, window.KC.chord.pretty(window.KC.chord.display(c, { simple: p.simple }))),
        p.romaji === "only" ? r : h("span", { lang: "ja" }, w), p.romaji === "both" ? h("small", null, r) : null));
    }
    const pics = h("div", { class: "try-pics" });
    pics.innerHTML = words.map(([c]) => diagram.render(window.KC.chord.display(c, { simple: p.simple }), p.instrument, 0)).join("");
    box.append(line, pics);
    return box;
  }

  function settings() {
    const p = prefs();
    let sample = preview();
    const put = (patch) => { save(patch); const next = preview(); sample.replaceWith(next); sample = next; };
    const theme = document.documentElement.dataset.theme;
    const follow = p.follow || (p.scroll ? "line" : "off");
    const size = h("output", { "aria-live": "polite" }, Math.round(p.size * 100) + "%");
    const grow = (d) => { const v = Math.max(0.8, Math.min(1.8, +(prefs().size + d * 0.1).toFixed(1))); put({ size: v }); size.textContent = Math.round(v * 100) + "%"; };
    const name = say("Ukuran tulisan");
    const less = button("−", null, () => grow(-1)); less.setAttribute("aria-label", say("{n} kurang", { n: name }));
    const more = button("+", null, () => grow(1)); more.setAttribute("aria-label", say("{n} tambah", { n: name }));

    return [h("div", { class: "atur" },
      h("div", { class: "side" }, sample),
      h("div", { class: "sets-all" },
        setting("Tampilan", [["light", "Terang"], ["dark", "Gelap"]], theme, (v) => { if (document.documentElement.dataset.theme !== v) document.getElementById("theme-btn").click(); }),
        setting("Bahasa", [["id", "Indonesia", "id"], ["en", "English", "en"], ["ja", "日本語", "ja"]], i18n.lang, (v) => { if (v !== i18n.lang) i18n.change(v); }),
        setting("Alat musik", [["guitar", "Gitar"], ["ukulele", "Ukulele"], ["piano", "Piano"]], p.instrument, (v) => put({ instrument: v })),
        setting("Kidal", ONOFF, p.left, (v) => put({ left: v }), "Gambar chordnya dibalik"),
        setting("Chord sederhana", ONOFF, p.simple, (v) => put({ simple: v }), "G7 jadi G, Am7 jadi Am"),
        setting("Huruf Jepang", [["off", "Kanji"], ["both", "Keduanya"], ["only", "Romaji"]], p.romaji, (v) => put({ romaji: v })),
        h("div", { class: "set-row" }, h("div", null, name), h("div", { class: "size", role: "group", "aria-label": name }, less, size, more)),
        setting("Lembar ikut lagunya", [["line", "Per baris"], ["page", "Per halaman"], ["off", "Diam"]], follow, (v) => save({ follow: v, scroll: v !== "off" })),
        setting("Metronom", ONOFF, p.click, (v) => save({ click: v })),
        setting("Hitungan masuk", ONOFF, p.count, (v) => save({ count: v }), "Satu bar hitungan sebelum lagunya jalan"))),
    h("section", { class: "section data" }, h("h2", null, say("Datamu")),
      h("p", null, say("Favorit, daftar main, riwayat, dan pengaturan cuma ada di browser ini. Kalau data browsernya dihapus, semuanya ikut hilang.")),
      h("p", null, say("Kalau kamu menyimpan lagu ke koleksi, judul, penyanyi, chord, melodi, dan link videonya dikirim ke server dan bisa dibuka semua orang. Lirik yang kamu tambahkan sendiri ikut tersimpan di sana, tapi cuma kamu yang bisa melihatnya.")),
      h("p", null, say("Suara lagunya tidak pernah diunggah. Deteksinya jalan di perangkatmu.")),
      dataButtons())];
  }

  function dataButtons() {
    const file = h("input", { type: "file", accept: ".json,application/json", class: "sr", tabindex: "-1", "aria-hidden": "true" });
    file.addEventListener("change", () => { const f = file.files[0]; file.value = ""; if (f) restore(f); });
    return h("div", null,
      h("div", { class: "acts-data" }, button(say("Simpan cadangan"), "btn", backup), button(say("Pakai cadangan"), "btn", () => file.click()), button(say("Hapus semuanya"), "link", wipe), file),
      h("p", { class: "muted small" }, say("Cadangan juga berisi izin mengubah lagu yang kamu simpan, jadi jangan dibagikan.")));
  }

  function backup() {
    const body = JSON.stringify({ app: "kenshi-chord", v: 1, shelf: shelf.dump(), prefs: shelf.cleanPrefs(api.store.get("prefs", {})), edit: shelf.cleanEdit(api.store.get("edit", {})) });
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    const a = h("a", { href: url, download: "kenshi-chord-" + shelf.day() + ".json" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function restore(f) {
    let data = null;
    try { if (f.size < 5e6) data = JSON.parse(await f.text()); } catch (_) { /* bukan JSON */ }
    if (!data || data.app !== "kenshi-chord" || data.v !== 1) { toast("Ini bukan file cadangan Kenshi Chord."); return; }
    const got = shelf.absorb(data.shelf);
    save(shelf.cleanPrefs(data.prefs));
    api.store.set("edit", { ...shelf.cleanEdit(data.edit), ...shelf.cleanEdit(api.store.get("edit", {})) });
    draw();
    toast(say("Cadangannya masuk. {f} favorit, {d} daftar main, {r} riwayat.", { f: got.fav, d: got.lists, r: got.recent }));
  }

  function wipe() {
    const s = shelf.dump();
    const own = Object.keys(shelf.cleanEdit(api.store.get("edit", {}))).length;
    const box = h("dialog", { "aria-labelledby": "wipe-title" });
    const close = () => box.close();
    box.append(h("div", { class: "dlg" }, h("h2", { id: "wipe-title" }, say("Hapus semuanya dari browser ini?")),
      h("p", null, say("{f} favorit, {d} daftar main, riwayat, waktu latihan, dan pengaturan akan hilang. Ini tidak bisa dibatalkan.", { f: s.fav.length, d: s.lists.length })),
      own ? h("p", null, say("{n} lagu yang kamu simpan tetap ada di koleksi, tapi kamu tidak bisa mengubah atau menghapusnya lagi.", { n: own })) : null,
      h("div", { class: "row" }, button(say("Batal"), "btn", close), button(say("Hapus semuanya"), "btn btn-main", () => {
        try { for (const k of Object.keys(localStorage)) if (k.startsWith("kc.")) localStorage.removeItem(k); } catch (_) { /* mode privat */ }
        location.reload();
      }))));
    box.addEventListener("close", () => box.remove());
    box.addEventListener("click", (e) => { if (e.target === box) close(); });
    document.body.append(box);
    box.showModal();
  }

  /* ---------- Bagian yang tampil ---------- */
  const PARTS = { favorit: favorites, daftar: lists, riwayat: history, atur: settings };
  /** @param {string} [focus] elemen yang difokus lagi setelah digambar ulang */
  function draw(focus) {
    const [name, id] = location.hash.slice(1).split("/");
    const part = Object.hasOwn(PARTS, name) ? name : "favorit";
    for (const a of document.getElementById("tabs").children) {
      if (a.hash === "#" + part) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
    view.className = part;
    view.replaceChildren(...(part === "daftar" && id ? oneList(id) : PARTS[part]()).filter(Boolean));
    const el = focus && view.querySelector(focus);
    if (el) el.focus({ preventScroll: true });
  }

  window.addEventListener("hashchange", () => {
    draw(location.hash.startsWith("#daftar/") ? "h2" : "");
  });
  // Tab lain mungkin baru menambah sesuatu. Pengaturan tidak digambar ulang supaya fokusnya tidak hilang.
  window.addEventListener("storage", (e) => { if (e.key === "kc.shelf" && !view.contains(document.activeElement)) draw(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) draw(); });
  new MutationObserver(() => {
    if (view.className !== "atur") return;
    const [light, dark] = view.querySelectorAll(".sets-all .set-row:first-child button");
    const on = document.documentElement.dataset.theme === "dark";
    light.setAttribute("aria-pressed", String(!on));
    dark.setAttribute("aria-pressed", String(on));
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  draw();
})();
