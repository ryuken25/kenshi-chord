/* Kumpulkan file publik ke /public untuk Vercel. */
"use strict";
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pages = require("./pages.js");
require("./vendor.js");

const root = path.join(__dirname, "..");
const out = path.join(root, "public");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of ["assets", "css", "js", "models", "vendor", "robots.txt", "sitemap.xml", "site.webmanifest"]) {
  fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });
}
// Satu file JS dan satu CSS per halaman. Namanya memakai sidik isinya, jadi boleh disimpan browser selamanya.
fs.mkdirSync(path.join(out, "p"));
function pack(kind, files) {
  const text = files.map((f) => fs.readFileSync(path.join(root, kind, f + "." + kind), "utf8")).join(kind === "js" ? "\n;\n" : "\n");
  const name = crypto.createHash("sha256").update(text).digest("hex").slice(0, 12) + "." + kind;
  fs.writeFileSync(path.join(out, "p", name), text);
  return "/p/" + name;
}
for (const f of pages.names()) fs.writeFileSync(path.join(out, f), pages.render(f, pack));
console.log("public siap");
