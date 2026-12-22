/* Salin runtime ONNX dari node_modules ke /vendor. Dijalankan saat build. */
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const from = path.join(root, "node_modules", "onnxruntime-web", "dist");
const to = path.join(root, "vendor");
fs.mkdirSync(to, { recursive: true });
for (const f of ["ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  fs.copyFileSync(path.join(from, f), path.join(to, f));
}
console.log("vendor siap");
