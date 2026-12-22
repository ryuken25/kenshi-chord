/* Server lokal: file statis plus fungsi di /api. PORT default 4190. */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".m4a": "audio/mp4" };

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  const api = pathname === "/api/songs" ? "songs/index.js" : /^\/api\/songs\/[a-z0-9]+$/.test(pathname) ? "songs/[id].js"
    : /^\/api\/(youtube|romaji)$/.test(pathname) ? pathname.slice(5) + ".js" : null;
  if (api) return require(path.join(root, "api", api))(req, res);
  const file = path.normalize(path.join(root, pathname === "/" ? "index.html" : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end("Tidak ada"); }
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
