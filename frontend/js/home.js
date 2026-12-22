/* KENSHICHORD — beranda: kotak pencarian, lagu yang baru masuk, dan latihan. */
(function () {
  "use strict";
  const { api, ui, find, practice } = window.KC;
  const $ = (id) => document.getElementById(id);

  $("ask").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("ask-text").value.trim();
    if (!text) { $("ask-text").focus(); return; }
    // Bukan link berarti judul, jadi dicari di koleksi
    if (/^https?:|youtu\.?be|^www\./i.test(text)) find.link(text);
    else location.href = "/library.html?q=" + encodeURIComponent(text);
  });

  $("practice").replaceChildren(...practice.list.map(ui.songRow));
  const list = $("recent");
  api.listSongs().then(({ items }) => {
    list.replaceChildren(...(items.length ? items.slice(0, 8).map(ui.songRow) : [ui.h("li", { class: "empty" }, window.KC.say("Koleksi masih kosong. Lagumu bisa jadi yang pertama."))]));
  }).catch((e) => list.replaceChildren(ui.h("li", { class: "empty" }, e.message)));
})();
