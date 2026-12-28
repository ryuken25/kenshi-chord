/* =================================================================
   KENSHICHORD — LIST
   Baris lagu untuk beranda dan koleksi, plus pembuat elemen kecil.
   ================================================================= */

(function () {
  "use strict";
  const { say } = window.KC;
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

  /** "F mayor" dalam bahasa yang dipilih. */
  function key(name, shift) {
    const [n, mode] = keyName(name, shift).split(" ");
    return say(mode === "minor" ? "{n} minor" : "{n} mayor", { n });
  }

  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 3.6 12a5.2 5.2 0 0 1 0-7.4 5.2 5.2 0 0 1 7.4 0l1 1 1-1a5.2 5.2 0 0 1 7.4 0 5.2 5.2 0 0 1 0 7.4z"/></svg>';
  /** Yang disimpan di perangkat supaya favorit dan riwayat bisa tampil tanpa server. */
  const slim = (s) => ({ id: s.id, title: s.title, artist: s.artist, key: s.key, bpm: s.bpm, duration: s.duration, strip: s.strip, preview: s.preview, kinds: s.kinds });

  /** Tombol hati untuk satu lagu. */
  function heart(s, after) {
    const { shelf } = window.KC;
    const b = h("button", { type: "button", class: "icon fav" });
    b.innerHTML = HEART;
    const paint = (on) => { b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", say("Favorit, {n}", { n: s.title })); };
    paint(shelf.isFavorite(s.id));
    b.addEventListener("click", () => { const on = shelf.toggleFavorite(slim(s)); paint(on); if (after) after(on); });
    return b;
  }

  /**
   * Satu lagu di daftar, dengan siluetnya.
   * @param {{ query?: string, facts?: string[], plain?: boolean }} o query ditambahkan ke tautan, plain = tanpa tombol hati
   */
  function songRow(s, o = {}) {
    const flats = usesFlats(s.key);
    const names = [];
    for (const c of s.preview || []) {
      const name = pretty(display(c, { flats }) || c);
      if (!names.includes(name)) names.push(name);
    }
    const facts = o.facts || [key(s.key), s.bpm ? Math.round(s.bpm) + " BPM" : "", clock(s.duration)];
    const pic = h("div", { class: "pic" });
    if (s.strip) pic.innerHTML = window.KC.strip.svg(s.strip);
    return h("li", null,
      h("a", { class: "song-row", href: "/song.html?id=" + encodeURIComponent(s.id) + (o.query || "") },
        h("div", null, h("b", null, s.title), h("span", { class: "by" }, say(s.artist || "Penyanyi belum diisi")),
          h("span", { class: "facts" }, h("strong", null, names.slice(0, 5).join(" ")), ...facts.filter(Boolean).map((f) => h("span", null, f)))),
        pic),
      o.plain ? null : heart(s, o.onHeart));
  }

  let sinking = 0;
  /** Pesan singkat di bawah layar. `act` = { text, fn } untuk membatalkan. */
  function toast(text, act) {
    document.querySelectorAll(".toast").forEach((x) => x.remove());
    clearTimeout(sinking);
    const el = h("div", { class: "toast", role: "status" }, say(text));
    if (act) { const b = h("button", { type: "button" }, say(act.text)); b.addEventListener("click", () => { el.remove(); act.fn(); }); el.append(b); }
    (document.querySelector("dialog[open]") || document.body).append(el);
    sinking = setTimeout(() => el.remove(), act ? 7000 : 3500);
  }

  window.KC.ui = { h, clock, key, songRow, heart, slim, toast };
})();
