/* Rakit halaman dari pages/*.html. Kepala, kaki, dan daftar skrip cukup ditulis sekali di sini.
   Baris pertama tiap halaman berisi JSON: title, description, css, js, dan nav. */
"use strict";
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "pages");
const SITE = process.env.SITE_URL || "https://kenshi-chord.vercel.app";

const CORE = ["i18n", "page", "chord-utils", "brief", "strip", "api", "shelf", "list", "need"];
// Baru dimuat js/need.js saat "Cari chord" dibuka. Urutannya penting.
const LAZY = ["titles", "sheet", "player", "align", "engine/dsp", "engine/analyze", "detect", "find"];
const NAV = [["library", "/library.html", "Koleksi"], ["tools", "/tools.html", "Alat"], ["mine", "/mine.html", "Punyamu"]];

const names = () => fs.readdirSync(dir).filter((f) => f.endsWith(".html"));

/**
 * @param {(kind: "js" | "css", files: string[]) => string} [pack] gabungkan jadi satu file dan kembalikan alamatnya.
 *   Dipakai saat build. Tanpa ini tiap file dimuat sendiri, supaya gampang ditelusuri.
 */
function render(file, pack) {
  const raw = fs.readFileSync(path.join(dir, file), "utf8");
  const cut = raw.indexOf("\n");
  const p = JSON.parse(raw.slice(0, cut).replace(/^<!--|-->$/g, ""));
  const url = SITE + (file === "index.html" ? "/" : "/" + file);
  const own = [...CORE, ...(p.js || [])];
  const rest = LAZY.filter((x) => !own.includes(x));
  const at = (kind, list) => (pack ? [pack(kind, list)] : list.map((x) => `/${kind}/${x}.${kind}`));
  const js = at("js", own);
  const css = at("css", ["style", ...(p.css || [])]);
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${p.title}</title>
  <meta name="description" content="${p.description}" />
  <meta name="theme-color" content="#1746c7" />
${p.hidden ? '  <meta name="robots" content="noindex" />' : p.many ? "" : `  <link rel="canonical" href="${url}" />`}
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Kenshi Chord" />
  <meta property="og:title" content="${p.title}" />
  <meta property="og:description" content="${p.description}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${SITE}/assets/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg" />
  <link rel="apple-touch-icon" href="/assets/icon-180.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preload" as="font" type="font/woff2" href="/assets/fonts/DelaGothicOne-400-latin.woff2" crossorigin />
  <link rel="preload" as="font" type="font/woff2" href="/assets/fonts/ZenKakuGothicNew-500-latin.woff2" crossorigin />
${css.map((x) => `  <link rel="stylesheet" href="${x}" />`).join("\n")}
  <script src="/js/theme.js"></script>
</head>
<body class="page-${file.replace(".html", "")}" data-need="${at("js", rest).join(" ")}">
  <a class="skip" href="#main">Langsung ke isi</a>
  <header class="top">
    <div class="wrap">
      <a class="brand" href="/" aria-label="Kenshi Chord, ke beranda"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M2 29 11.5 3h6.2L8.2 29zM15.6 15.2 20 3h9.6zM14.6 17.9 21.4 14 25 29h-6.6z"/></svg><span>Kenshi Chord</span></a>
      <nav aria-label="Utama">
${NAV.map(([id, href, text]) => `        <a href="${href}"${p.nav === id ? ' aria-current="page"' : ""}>${text}</a>`).join("\n")}
      </nav>
      <button type="button" class="cta" data-find>Cari chord</button>
      <button type="button" id="theme-btn"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 2.5a7.5 7.5 0 0 1 0 15z" fill="currentColor"/></svg></button>
      <div class="lang">
        <button type="button" id="lang-btn" aria-haspopup="true" aria-expanded="false" aria-controls="lang-list">ID</button>
        <ul id="lang-list" hidden><li><button type="button" data-lang="id" lang="id">Indonesia</button></li><li><button type="button" data-lang="en" lang="en">English</button></li><li><button type="button" data-lang="ja" lang="ja">日本語</button></li></ul>
      </div>
    </div>
  </header>
${raw.slice(cut + 1).trimEnd()}
  <footer class="foot">
    <div class="wrap">
      <p>Kenshi Chord memakai model terbuka BTC-ISMIR19, Beat This!, Basic Pitch, dan Whisper. Lirik dicari di LRCLIB. Chord dan melodi dibuat otomatis, jadi tetap percaya telingamu kalau ada yang terdengar beda.</p>
      <p>Foto <a href="https://www.metmuseum.org/art/collection/search/23025">zirah yoroi</a> dan <a href="https://www.metmuseum.org/art/collection/search/24630">katana</a> dari The Metropolitan Museum of Art, domain publik.</p>
    </div>
  </footer>
${js.map((x) => `  <script src="${x}"></script>`).join("\n")}
</body>
</html>
`;
}

module.exports = { names, render, SITE };
