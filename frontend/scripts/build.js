/* Kumpulkan file publik ke /public untuk Vercel. */
"use strict";
const fs = require("fs");
const path = require("path");
require("./vendor.js");

const root = path.join(__dirname, "..");
const out = path.join(root, "public");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of ["index.html", "library.html", "song.html", "assets", "css", "js", "models", "vendor"]) {
  fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
}
console.log("public siap");
