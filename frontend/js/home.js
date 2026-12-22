/* KENSHICHORD — beranda: lagu yang baru masuk. */
(function () {
  "use strict";
  const { api, ui } = window.KC;
  const list = document.getElementById("recent");
  api.listSongs().then(({ items }) => {
    list.replaceChildren(...(items.length ? items.slice(0, 8).map(ui.songRow) : [ui.h("li", { class: "empty" }, "Koleksi masih kosong. Lagumu bisa jadi yang pertama.")]));
  }).catch((e) => list.replaceChildren(ui.h("li", { class: "empty" }, e.message)));
})();
