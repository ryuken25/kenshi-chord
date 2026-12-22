/* KENSHICHORD — halaman koleksi: cari, urutkan, muat lagi. */
(function () {
  "use strict";
  const { api, ui, say } = window.KC;
  const $ = (id) => document.getElementById(id);
  const list = $("list");
  let turn = 0;
  let shown = 0;

  async function load(append) {
    const mine = ++turn;
    if (!append) shown = 0;
    try {
      const { items, total } = await api.listSongs({ q: $("q").value.trim(), sort: $("sort").value, offset: shown });
      if (mine !== turn) return;
      if (!append) list.replaceChildren();
      list.append(...items.map(ui.songRow));
      shown += items.length;
      if (!shown) {
        const text = $("q").value.trim() ? "Belum ada lagu yang cocok. Tekan Cari chord untuk membuatnya dari link YouTube atau file." : "Koleksi masih kosong.";
        list.replaceChildren(ui.h("li", { class: "empty" }, say(text)));
      }
      $("count").textContent = total ? say("{n} lagu", { n: total }) : "";
      $("more").hidden = shown >= total;
    } catch (e) {
      if (mine === turn) list.replaceChildren(ui.h("li", { class: "empty" }, e.message));
    }
  }

  $("q").value = (new URLSearchParams(location.search).get("q") || "").slice(0, 100);
  let wait;
  $("q").addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(load, 250); });
  $("sort").addEventListener("change", () => load());
  $("search").addEventListener("submit", (e) => { e.preventDefault(); load(); });
  $("more").addEventListener("click", () => load(true));
  load();
})();
