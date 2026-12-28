/* =================================================================
   KENSHICHORD — LIBRARY
   Cari, urutkan, saring, dan halaman per penyanyi. Keadaannya ada di
   alamat: ?q, ?artist, ?sort, ?easy, jadi bisa dibagikan dan di-back.
   ================================================================= */
(function () {
  "use strict";
  const { api, ui, say } = window.KC;
  const { h } = ui;
  const $ = (id) => document.getElementById(id);
  const list = $("list");
  const count = (n) => (n === 1 ? say("1 lagu") : say("{n} lagu", { n }));
  const SORTS = ["", "judul", "tempo"];

  let state;
  let ctl = null;
  let shown = 0;
  let typing = false;      // ketikan berturut-turut cukup jadi satu langkah back

  const cut = (s, n) => (s || "").slice(0, n);
  function read() {
    const p = new URLSearchParams(location.search);
    const sort = p.get("sort") || "";
    return { q: cut(p.get("q"), 100), artist: cut(p.get("artist"), 200), sort: SORTS.includes(sort) ? sort : "", easy: p.get("easy") === "1" };
  }
  const address = (s) => {
    const p = new URLSearchParams();
    if (s.artist) p.set("artist", s.artist);
    else if (s.q) p.set("q", s.q);
    if (s.sort) p.set("sort", s.sort);
    if (s.easy) p.set("easy", "1");
    return location.pathname + (p.size ? "?" + p : "");
  };

  function go(patch, fromTyping) {
    state = { ...state, ...patch };
    history[fromTyping && typing ? "replaceState" : "pushState"](null, "", address(state));
    typing = !!fromTyping;
    paint();
    load();
  }

  function paint() {
    const { artist, sort, easy } = state;
    $("title").textContent = say(artist || "Koleksi chord");
    document.title = artist ? say(artist) + ", Kenshi Chord" : say("Koleksi chord, Kenshi Chord");
    $("about").hidden = !artist;
    $("search").hidden = !!artist;
    if (document.activeElement !== $("q") || $("q").value.trim() !== state.q) $("q").value = state.q;
    for (const b of $("sort").children) b.setAttribute("aria-pressed", String(b.dataset.v === sort));
    $("easy").setAttribute("aria-pressed", String(easy));
    names();
  }

  /* ---------- Daftar lagu ---------- */
  function waiting() {
    const rows = Array.from({ length: 6 }, (_, i) => {
      const pic = h("div", { class: "pic" });
      pic.innerHTML = window.KC.strip.svg([[0, 0, 0], [180 + i * 30, 4, 0], [420, 3, 0], [600 + i * 20, 0, 0], [830, 2, 0]]);
      return h("li", { class: "wait", "aria-hidden": "true" }, h("div", { class: "song-row" },
        h("div", null, h("b", null, h("span", null, "Judul lagu " + "x".repeat(i % 3 * 4))), h("span", { class: "by" }, h("span", null, "Penyanyi")),
          h("span", { class: "facts" }, h("strong", null, "C G Am F"))), pic));
    });
    list.replaceChildren(...rows);
  }

  function nothing() {
    const { q, artist, easy } = state;
    const li = h("li", { class: "none" });
    const wide = () => { const b = h("button", { type: "button", class: "link" }, say("Cari juga yang chordnya lebih banyak")); b.addEventListener("click", () => go({ easy: false })); return b; };
    if (q) li.append(h("b", null, say("Belum ada {q} di sini.", { q: "“" + q + "”" })), h("span", null, say("Bikin saja chordnya. Tempel link YouTube atau pakai file lagunya.")));
    else li.append(h("b", null, say(artist || easy ? "Belum ada lagu yang cocok." : "Koleksi masih kosong.")));
    if (easy) li.append(wide());
    if (!artist) li.append(h("button", { type: "button", class: "btn btn-main", "data-find": true }, say("Cari chord")));
    list.replaceChildren(li);
  }

  function failed(e, append) {
    const again = h("button", { type: "button", class: "btn" }, say("Coba lagi"));
    again.addEventListener("click", () => load(append));
    const text = navigator.onLine === false ? say("Kamu sedang offline.") : e.message;
    if (append) { ui.toast(text); return; }
    shown = 0;
    $("count").textContent = "";
    list.replaceChildren(h("li", { class: "none" }, h("b", { role: "alert" }, say("Koleksinya gagal dimuat.")), h("span", null, text), again));
  }

  function facts(items, total) {
    const keys = [...new Set(items.map((s) => ui.key(s.key)))];
    // Nada dasar hanya disebut kalau semua lagunya sudah kelihatan
    $("facts").textContent = count(total) + (items.length === total && total ? ", " + say("main di {k}", { k: keys.slice(0, 8).join(", ") }) : "");
  }

  async function load(append) {
    if (ctl) ctl.abort();
    const mine = (ctl = new AbortController());
    list.setAttribute("aria-busy", "true");
    if (!append) { $("after").hidden = true; if (!list.querySelector(".song-row:not(.wait *)")) waiting(); }
    $("more").disabled = true;
    try {
      const { items, total } = await api.listSongs({ ...state, q: state.artist ? "" : state.q, offset: append ? shown : 0 }, mine.signal);
      if (mine !== ctl) return;
      const rows = items.map((s) => ui.songRow(s));
      if (append) list.append(...rows); else list.replaceChildren(...rows);
      shown = append ? shown + items.length : items.length;
      if (!shown) nothing();
      if (append && rows[0]) rows[0].querySelector("a").focus({ preventScroll: true });
      if (!append) facts(items, total);
      $("count").textContent = state.artist && shown ? "" : count(total);
      $("after").hidden = !items.length || shown >= total;
    } catch (e) {
      if (mine !== ctl || e.name === "AbortError") return;
      failed(e, append);
    } finally {
      if (mine === ctl) { list.removeAttribute("aria-busy"); $("more").disabled = false; }
    }
  }

  /* ---------- Penyanyi ---------- */
  let people = null;
  function names() {
    const on = !!people && people.length > 0 && !state.artist && !state.q;
    $("penyanyi").hidden = $("jump").hidden = !on;
    if (!on || $("names").children.length) return;
    $("jump").textContent = $("people").textContent = say("{n} penyanyi", { n: people.length });
    const by = new Intl.Collator(window.KC.i18n.lang);
    $("names").replaceChildren(...people.map((p) => ({ ...p, text: say(p.name) })).sort((a, b) => by.compare(a.text, b.text))
      .map((p) => h("li", null, h("a", { href: "/library.html?" + new URLSearchParams({ artist: p.name }) }, p.text, p.songs > 1 ? h("span", { "aria-label": count(p.songs) }, String(p.songs)) : null))));
  }

  let wait;
  const type = () => { clearTimeout(wait); const q = $("q").value.trim(); if (q !== state.q) go({ q }, true); };
  $("q").addEventListener("input", (e) => { clearTimeout(wait); if (!e.isComposing) wait = setTimeout(type, 220); });
  $("q").addEventListener("compositionend", () => { wait = setTimeout(type, 60); });
  $("search").addEventListener("submit", (e) => { e.preventDefault(); type(); $("q").blur(); });
  $("sort").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.v !== state.sort) go({ sort: b.dataset.v }); });
  $("easy").addEventListener("click", () => go({ easy: !state.easy }));
  $("more").addEventListener("click", () => load(true));
  window.addEventListener("popstate", () => {
    const next = read();
    typing = false;
    if (address(next) === address(state)) return;      // cuma #penyanyi yang berubah
    clearTimeout(wait);
    state = next;
    paint();
    load();
  });

  state = read();
  paint();
  load();
  api.artists().then((x) => { people = x; names(); }).catch(() => { /* daftarnya tidak wajib */ });
})();
