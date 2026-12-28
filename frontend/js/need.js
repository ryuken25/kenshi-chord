/* =================================================================
   KENSHICHORD — NEED
   Pop up "Cari chord" dan mesin deteksinya besar, jadi baru diambil saat
   dibutuhkan. Setelah itu find.js mengambil alih.
   ================================================================= */

(function () {
  "use strict";
  const files = document.body.dataset.need.split(" ");
  let loading = null;

  const one = (src) => new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = ok;
    s.onerror = () => { s.remove(); no(new Error(window.KC.say("Tidak bisa menghubungi server. Cek koneksi internetmu."))); };
    document.head.append(s);
  });
  /** Muat semuanya berurutan, sekali saja. Kalau gagal, boleh dicoba lagi. */
  function need() {
    if (!loading) {
      loading = (async () => { while (files.length) { await one(files[0]); files.shift(); } })();
      loading.catch(() => { loading = null; });
    }
    return loading;
  }
  const later = (name) => (...a) => need().then(() => window.KC.find[name](...a)).catch((e) => window.KC.ui.toast(e.message));

  window.KC.need = need;
  const stub = window.KC.find = { open: later("open"), link: later("link") };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-find]");
    if (!b || window.KC.find !== stub) return;
    b.setAttribute("aria-busy", "true");
    need().then(() => b.click()).catch((x) => window.KC.ui.toast(x.message)).finally(() => b.removeAttribute("aria-busy"));
  });
  // Mulai diambil saat tombolnya didekati, supaya terasa langsung terbuka
  document.addEventListener("pointerover", (e) => { if (e.target.closest("[data-find]")) need().catch(() => {}); });
  if (new URLSearchParams(location.search).get("yt") || location.hash === "#cari") need().catch(() => {});
})();
