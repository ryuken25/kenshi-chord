/* Pasang tema sebelum halaman digambar, supaya tidak berkedip. */
(function () {
  "use strict";
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem("kc.theme"); } catch (_) { /* mode privat */ }
  const dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "dark" : "light";

  document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("theme-btn");
    const label = () => { btn.textContent = root.dataset.theme === "dark" ? "Mode terang" : "Mode gelap"; };
    label();
    btn.addEventListener("click", () => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("kc.theme", root.dataset.theme); } catch (_) { /* mode privat */ }
      label();
    });
  });
})();
