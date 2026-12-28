/* KENSHICHORD — beranda: kotak cari, lanjutan lagu terakhir, favorit, lagu baru, penyanyi, dan latihan. */
(function () {
  "use strict";
  const { api, ui, say, shelf, practice, search, chord } = window.KC;
  const { h, clock } = ui;
  const $ = (id) => document.getElementById(id);

  search.attach($("ask"));

  /* ---------- Punya pengunjung, langsung dari perangkat jadi tidak menggeser halaman ---------- */
  const going = shelf.recent().slice(0, 3);
  $("go-on").hidden = !going.length;
  $("go-on-list").replaceChildren(...going.map((s) => {
    // Yang baru dibuka atau sudah habis dimulai dari depan lagi
    const mid = s.at > 5 && s.at < s.duration - 8;
    const row = ui.songRow(s, { query: mid ? "&t=" + s.at : "", facts: [ui.key(s.key), mid ? say("Sampai {a} dari {b}", { a: clock(s.at), b: clock(s.duration) }) : clock(s.duration)] });
    if (mid) row.querySelector(".pic").append(h("i", { class: "here", style: `--at:${((s.at / s.duration) * 100).toFixed(1)}%` }));
    return row;
  }));
  function favourites() {
    const list = shelf.favorites();
    $("favs").hidden = !list.length;
    $("favs-list").replaceChildren(...list.slice(0, 5).map((s) => ui.songRow(s)));
  }
  favourites();
  // Hati di bagian mana pun menandai lagu yang sama
  document.querySelector(".home").addEventListener("click", (e) => { if (e.target.closest(".fav") && !e.target.closest("#favs")) favourites(); });

  /* ---------- Latihan, chordnya sendiri yang jadi gambarnya ---------- */
  $("practice").replaceChildren(...practice.list.map((p) => h("li", null, h("a", { href: "/song.html?id=" + p.id },
    h("b", null, p.title),
    h("strong", null, p.preview.slice(0, 8).map((c) => chord.pretty(c)).join(" ")),
    h("span", null, p.bpm + " BPM")))));

  /* ---------- Dari server ---------- */
  const list = $("recent");
  const ghosts = [...list.children];
  async function newest() {
    list.setAttribute("aria-busy", "true");
    list.replaceChildren(...ghosts);
    try {
      const { items } = await api.listSongs();
      if (items.length) list.replaceChildren(...items.slice(0, 5).map((s) => ui.songRow(s)));
      else list.replaceChildren(h("li", { class: "empty" }, say("Koleksi masih kosong. Lagumu bisa jadi yang pertama."), h("br"), h("button", { type: "button", class: "link", "data-find": true }, say("Cari chord"))));
    } catch (e) {
      const again = h("button", { type: "button", class: "link" }, say("Coba lagi"));
      again.addEventListener("click", () => { newest(); singers(); });
      list.replaceChildren(h("li", { class: "stop" }, h("p", { class: "error", role: "alert" }, e.message), again));
    }
    list.removeAttribute("aria-busy");
  }
  async function singers() {
    const items = await api.artists().catch(() => []);
    $("who").hidden = !items.length;
    document.querySelector(".pair").classList.toggle("alone", !items.length);
    $("names").replaceChildren(...items.slice(0, 24).map((a) => h("li", null, h("a", { href: "/library.html?artist=" + encodeURIComponent(a.name) }, say(a.name), " ", h("i", { "aria-label": say("{n} lagu", { n: a.songs }) }, String(a.songs))))));
  }
  newest();
  singers();
})();
