/* Terjemahkan halaman sebelum digambar, dan ambil huruf Jepang hanya kalau memang ada. */
(function () {
  "use strict";
  window.KC.i18n.page();
  const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
  let done = false;
  function load() {
    if (done) return;
    done = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Zen+Kaku+Gothic+New:wght@500;700;900&display=swap";
    document.head.append(link);
  }
  const main = document.querySelector("main");
  if (window.KC.i18n.lang === "ja" || CJK.test(main.textContent)) { load(); return; }
  const watch = new MutationObserver((list) => {
    if (!list.some((m) => [...m.addedNodes].some((n) => !n.closest || !n.closest(".top") ? CJK.test(n.textContent) : false))) return;
    watch.disconnect();
    load();
  });
  watch.observe(document.body, { childList: true, subtree: true });
})();
