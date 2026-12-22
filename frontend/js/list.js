/* =================================================================
   KENSHICHORD — LIST
   Baris lagu untuk beranda dan koleksi, plus pembuat elemen kecil.
   ================================================================= */

(function () {
  "use strict";
  const { pretty, keyName, usesFlats, display } = window.KC.chord;

  /** h("a", { href }, "teks", elemen) */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    el.append(...kids.filter((x) => x !== null && x !== undefined));
    return el;
  }

  const clock = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

  function songRow(s) {
    const flats = usesFlats(s.key);
    const seen = [];
    for (const c of s.preview || []) {
      const name = pretty(display(c, { flats }) || c);
      if (seen[seen.length - 1] !== name) seen.push(name);
    }
    return h("li", null,
      h("a", { class: "song-row", href: "/song.html?id=" + encodeURIComponent(s.id) },
        h("div", null, h("b", null, s.title), h("span", null, s.artist || "Penyanyi belum diisi")),
        h("span", { class: "peek" }, seen.join("  ")),
        h("span", { class: "key" }, keyName(s.key)),
        h("span", { class: "num" }, s.bpm ? Math.round(s.bpm) + " BPM" : ""),
        h("span", { class: "num" }, clock(s.duration))));
  }

  window.KC.ui = { h, clock, songRow };
})();
