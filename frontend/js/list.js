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

  /** Lambang keluarga (kamon) yang selalu sama untuk lagu yang sama. */
  function kamon(id) {
    let seed = 2166136261;
    for (const c of String(id)) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    const next = (n) => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0; return (seed >>> 8) % n; };
    const petals = [
      [5, '<path d="M0-6C-13-14-12-30-5-35L0-31 5-35C12-30 13-14 0-6Z"/>'],
      [6, '<path d="M0-5-8-20 0-35 8-20Z"/>'],
      [4, '<path d="M0-5-13-20 0-35 13-20Z"/><path d="M0-12-6-20 0-28 6-20Z" class="cut"/>'],
      [3, '<path d="M0-4C-18-10-17-32 0-36 17-32 18-10 0-4Z"/><path d="M0-10V-29M-6-15-9-24M6-15 9-24" class="vein"/>'],
      [6, '<circle cy="-25" r="9"/>'],
      [3, '<path d="M-2-35A17 17 0 1 0 9-9C2-6-3-2-7 6-24-2-24-28-2-35Z"/>'],
      [8, '<path d="M0-9C-7-16-7-30 0-36 7-30 7-16 0-9Z"/>'],
      [8, '<path d="M-3-9-8-34H8L3-9Z"/>']
    ];
    const [n, petal] = petals[next(petals.length)];
    const ring = ['<circle r="44" class="ring"/>', '<circle r="45" class="ring thin"/><circle r="40" class="ring thin"/>', '<path d="M0-46 40-23V23L0 46-40 23V-23Z" class="ring"/>'][next(3)];
    const core = n > 3 ? ['<circle r="5"/>', '<circle r="6" class="cut"/><circle r="3.4"/>', ""][next(3)] : "";
    const around = Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i})">${petal}</g>`).join("");
    return `<svg class="kamon" viewBox="-50 -50 100 100" aria-hidden="true">${ring}${around}${core}</svg>`;
  }

  function songRow(s) {
    const flats = usesFlats(s.key);
    const seen = [];
    for (const c of s.preview || []) {
      const name = pretty(display(c, { flats }) || c);
      if (seen[seen.length - 1] !== name) seen.push(name);
    }
    const facts = [keyName(s.key), s.bpm ? Math.round(s.bpm) + " BPM" : null, clock(s.duration)].filter(Boolean).join(", ");
    const crest = h("span", { class: "crest" });
    crest.innerHTML = kamon(s.id);
    return h("li", null,
      h("a", { class: "song-row", href: "/song.html?id=" + encodeURIComponent(s.id) }, crest,
        h("div", null, h("b", null, s.title), h("span", null, s.artist || "Penyanyi belum diisi")),
        h("span", { class: "peek" }, seen.join("  ")),
        h("span", { class: "facts-line" }, facts)));
  }

  window.KC.ui = { h, clock, kamon, songRow };
})();
