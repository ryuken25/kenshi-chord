/* =================================================================
   KENSHICHORD — SEARCH
   Kotak cari dengan hasil langsung. Judul, penyanyi, kana, romaji, dan
   salah ketik dicocokkan server. Link YouTube diserahkan ke find.js.
   KC.search.attach(form), form berisi satu input teks dan satu tombol.
   ================================================================= */

(function () {
  "use strict";
  const { api, ui, say } = window.KC;
  const { h } = ui;
  const LINK = /^https?:|youtu\.?be|^www\./i;
  let count = 0;

  /** @param {HTMLFormElement} form @param {{ max?: number }} o */
  function attach(form, o = {}) {
    const input = form.querySelector("input");
    const id = "found-" + ++count;
    const list = h("ul", { class: "found", id, role: "listbox", "aria-label": say("Hasil pencarian"), hidden: true });
    const live = h("p", { class: "sr", role: "status" });
    form.append(list, live);
    for (const [k, v] of Object.entries({ role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id })) input.setAttribute(k, v);

    const seen = new Map();   // hasil yang sudah pernah diambil di halaman ini
    let acts = [];            // apa yang terjadi kalau baris ke-n dipilih
    let at = -1;
    let wait = 0;
    let abort = null;

    const rows = () => [...list.querySelectorAll('[role="option"]')];
    function open(on) {
      list.hidden = !on;
      input.setAttribute("aria-expanded", String(on));
      if (!on) mark(-1);
    }
    function mark(i) {
      at = i;
      rows().forEach((r, n) => r.setAttribute("aria-selected", String(n === i)));
      const r = rows()[i];
      if (r) { input.setAttribute("aria-activedescendant", r.id); r.scrollIntoView({ block: "nearest" }); }
      else input.removeAttribute("aria-activedescendant");
    }
    /** @param {Array<{ el: HTMLElement, act?: Function }>} items baris tanpa act cuma keterangan */
    function draw(items) {
      acts = items.filter((x) => x.act).map((x) => x.act);
      let n = 0;
      for (const { el, act } of items) {
        if (act) { el.id = id + "-" + n++; el.setAttribute("role", "option"); el.setAttribute("aria-selected", "false"); } else el.setAttribute("role", "presentation");
      }
      list.replaceChildren(...items.map((x) => x.el));
      list.scrollTop = 0;
      open(items.length > 0);
      mark(-1);
    }

    const go = (url) => { location.href = url; };
    const all = (q) => go("/library.html?q=" + encodeURIComponent(q));
    const video = () => { const text = input.value.trim(); open(false); window.KC.find.link(text); };
    const make = () => { open(false); window.KC.find.open(); };
    const line = (text) => h("li", { class: "do" }, h("span", null, text));

    function songLine(s) {
      const pic = h("div", { class: "pic" });
      if (s.strip) pic.innerHTML = window.KC.strip.svg(s.strip);
      return { el: h("li", null, h("div", null, h("b", null, s.title), h("small", null, say(s.artist || "Penyanyi belum diisi"))), pic), act: () => go("/song.html?id=" + encodeURIComponent(s.id)) };
    }
    function results(q, { items, total }) {
      if (!items.length) {
        const none = say("Belum ada lagu yang cocok dengan {q}.", { q });
        draw([{ el: h("li", { class: "none" }, none) }, { el: line(say("Buat chordnya dari YouTube, file, atau mikrofon")), act: make }]);
        live.textContent = none;
        return;
      }
      draw([...items.slice(0, o.max || 5).map(songLine), { el: line(say("Cari semua yang cocok dengan {q}", { q })), act: () => all(q) }]);
      live.textContent = say("{n} lagu", { n: total });
    }

    async function look() {
      clearTimeout(wait);
      if (abort) abort.abort();
      const q = input.value.trim().slice(0, 100);
      if (!q) { draw([]); live.textContent = ""; return; }
      if (LINK.test(q)) { draw([{ el: line(say("Buka link YouTube ini")), act: video }]); return; }
      const key = q.toLowerCase();
      if (seen.has(key)) { results(q, seen.get(key)); return; }
      const mine = (abort = new AbortController());
      try {
        const r = await api.listSongs({ q }, mine.signal);
        if (mine !== abort) return;
        seen.set(key, r);
        if (document.activeElement === input) results(q, r);
      } catch (e) {
        if (e.name === "AbortError" || mine !== abort) return;
        draw([{ el: h("li", { class: "none" }, e.message) }]);
        live.textContent = e.message;
      }
    }

    input.addEventListener("input", (e) => {
      clearTimeout(wait);
      // Kata Jepang yang masih diketik belum dicari
      if (!e.isComposing) wait = setTimeout(look, LINK.test(input.value) || !input.value.trim() ? 0 : 160);
    });
    input.addEventListener("compositionend", () => { clearTimeout(wait); wait = setTimeout(look, 60); });
    input.addEventListener("focus", () => { if (input.value.trim() && list.hidden) look(); });
    input.addEventListener("click", () => { if (input.value.trim() && list.hidden) look(); });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Escape" && !list.hidden) { e.preventDefault(); open(false); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (!input.value.trim()) return;
      e.preventDefault();
      if (list.hidden) { look(); return; }
      if (!acts.length) return;
      // -1 berarti kembali ke tulisannya sendiri
      const n = acts.length + 1;
      mark(((at + 1 + (e.key === "ArrowDown" ? 1 : -1) + n) % n) - 1);
    });
    list.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") e.preventDefault(); });
    list.addEventListener("click", (e) => { const i = rows().indexOf(e.target.closest('[role="option"]')); if (i >= 0) acts[i](); });
    document.addEventListener("pointerdown", (e) => { if (!form.contains(e.target)) open(false); });
    form.addEventListener("focusout", (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) open(false); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!list.hidden && acts[at]) { acts[at](); return; }
      const q = input.value.trim();
      if (!q) input.focus();
      else if (LINK.test(q)) video();
      else all(q);
    });
    return { look, close: () => open(false) };
  }

  window.KC.search = { attach, isLink: (t) => LINK.test(String(t).trim()) };
})();
