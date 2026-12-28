/* Server lokal: file statis plus fungsi di /api. PORT default 4190. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const pages = require("./pages.js");
const root = path.join(__dirname, "..");
const RULES = require("../vercel.json").headers.map((r) => [new RegExp("^" + r.source + "$"), r.headers]);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".m4a": "audio/mp4", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".webmanifest": "application/manifest+json" };

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  const api = pathname === "/api/songs" ? "songs/index.js" : /^\/api\/songs\/[a-z0-9]+$/.test(pathname) ? "songs/[id].js"
    : /^\/api\/(youtube|romaji|artists)$/.test(pathname) ? pathname.slice(5) + ".js" : null;
  if (api) return require(path.join(root, "api", api))(req, res);
  // Header yang sama dengan di Vercel, supaya CSP yang salah ketahuan di sini
  for (const [at, list] of RULES) if (at.test(pathname)) for (const { key, value } of list) res.setHeader(key, value);
  res.setHeader("Cache-Control", "no-cache");
  const page = pathname === "/" ? "index.html" : pathname.slice(1);
  if (pages.names().includes(page)) { res.setHeader("Content-Type", TYPES[".html"]); return res.end(pages.render(page)); }
  const file = path.normalize(path.join(root, pathname));
  // Hanya yang juga ada di /public, supaya .env dan .local tidak ikut terbuka di jaringan rumah
  if (!/^(?:(?:assets|css|js|models|vendor)\/.+|robots\.txt|sitemap\.xml|site\.webmanifest)$/.test(path.relative(root, file)) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    return res.end(pages.render("404.html"));
  }
  const size = fs.statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
  res.setHeader("Accept-Ranges", "bytes");
  if (range) {
    const from = +range[1];
    const to = range[2] ? +range[2] : size - 1;
    res.writeHead(206, { "Content-Range": `bytes ${from}-${to}/${size}`, "Content-Length": to - from + 1 });
    return fs.createReadStream(file, { start: from, end: to }).pipe(res);
  }
  res.setHeader("Content-Length", size);
  fs.createReadStream(file).pipe(res);
}).listen(process.env.PORT || 4190, () => console.log("http://localhost:" + (process.env.PORT || 4190)));
