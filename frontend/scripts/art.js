/* Gambar samurai untuk beranda. Bentuknya simetris, jadi cukup digambar separuh.
   Pakai: node scripts/art.js  (menulis assets/samurai.svg) */
"use strict";
const fs = require("fs");
const path = require("path");

const C = { sun: "#d92b25", ink: "#0d1534", plate: "#22336e", plate2: "#1a2858", edge: "#3b4f97", lace: "#e9edf9", red: "#d92b25", brass: "#dca94a", brass2: "#a87625", skin: "#0a102a" };
const both = (s) => `${s}<g transform="matrix(-1 0 0 1 600 0)">${s}</g>`;
const pt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const n = (v) => Math.round(v * 10) / 10;

/** Satu lempeng zirah: empat titik, dengan jahitan tali di tengahnya. */
function plate(tl, tr, br, bl, fill, lace, count) {
  let s = `<path d="M${tl} Q${n((tl[0] + tr[0]) / 2)} ${n((tl[1] + tr[1]) / 2 - 4)} ${tr} L${br} Q${n((bl[0] + br[0]) / 2)} ${n((bl[1] + br[1]) / 2 + 7)} ${bl}Z" fill="${fill}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>`;
  let d = "";
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const a = pt(tl, tr, t);
    const b = pt(bl, br, t);
    const p = pt(a, b, 0.34);
    const q = pt(a, b, 0.86);
    d += `M${n(p[0])} ${n(p[1])}L${n(q[0])} ${n(q[1] + 3)}`;
  }
  return s + `<path d="${d}" stroke="${lace}" stroke-width="4.5" stroke-linecap="round"/>`;
}

// Pelindung bahu (sode), enam lapis
let sode = "";
for (let i = 5; i >= 0; i--) {
  const y = 432 + i * 33;
  const o = i * 7;
  sode += plate([92 - o, y + 12], [214 - o * 0.4, y - 6], [216 - o * 0.4, y + 32], [84 - o, y + 50], i % 2 ? C.plate2 : C.plate, i === 5 ? C.lace : C.red, 9);
}
// Pelindung leher (shikoro), lima lapis melebar
let shikoro = "";
for (let i = 4; i >= 0; i--) {
  const y = 262 + i * 30;
  const o = i * 17;
  shikoro += plate([176 - o, y + 6], [246, y - 4], [250, y + 34], [160 - o, y + 44], i % 2 ? C.plate2 : C.plate, i === 4 ? C.red : C.lace, 6 + i);
}
// Lengkung telinga helm (fukigaeshi)
const ear = `<path d="M196 236C150 226 122 240 116 276c-3 20 8 34 26 32 30-4 44-22 62-34z" fill="${C.plate}" stroke="${C.ink}" stroke-width="3"/><path d="M190 246c-34-4-56 8-60 32-1 10 5 16 14 15 22-3 36-18 50-27z" fill="none" stroke="${C.brass}" stroke-width="4"/><circle cx="158" cy="268" r="9" fill="${C.brass}"/>`;
// Tanduk (kuwagata)
const horn = `<path d="M284 214C236 196 196 150 188 74 182 50 170 34 154 22c34 4 58 20 66 48 12 52 36 92 74 116z" fill="${C.brass}"/><path d="M284 214C236 196 196 150 188 74c14 58 50 100 100 124z" fill="${C.brass2}"/>`;
// Topeng (menpo)
const mask = `<path d="M222 268C220 330 238 392 300 412V268z" fill="${C.plate2}"/><path d="M226 262h74v34c-28-6-52-4-74 8z" fill="${C.skin}"/>`
  + `<path d="M242 287q20-15 44-2-22 11-44 2z" fill="#fff"/><circle cx="268" cy="284" r="5.4" fill="${C.ink}"/><path d="M232 276q28-20 60-2l-2-12q-34-12-60 4z" fill="${C.plate}"/>`
  + `<path d="M300 340c-20-8-42-2-62 16 22-4 42-2 62 8z" fill="${C.lace}"/><path d="M236 316q22-8 38 8M234 330q18-4 30 6" stroke="${C.edge}" stroke-width="4" fill="none" stroke-linecap="round"/>`
  + `<path d="M258 374q20-12 42-10v26q-24 0-42-16z" fill="${C.red}"/><path d="M266 374l8 9 7-12 8 13 11-14" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>`;
// Badan depan (do)
let body = "";
for (let i = 0; i < 6; i++) body += plate([204 - i * 2, 440 + i * 32], [300, 446 + i * 32], [300, 484 + i * 32], [202 - i * 2, 478 + i * 32], i % 2 ? C.plate : C.plate2, i % 3 === 2 ? C.red : C.lace, 7);

const ridges = [214, 232, 252, 275].map((x) => `M300 92Q${x - 6} 120 ${x - 16} 232`).join("");

// Lilitan gagang katana
let wrap = "";
for (let y = 44; y < 176; y += 22) wrap += `M441 ${y - 9}l22 14v8l-22-14zM463 ${y - 9}l-22 14v8l22-14z`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 640" fill="none">
<circle cx="300" cy="286" r="268" fill="${C.sun}"/>
<g transform="rotate(42 452 190)"><path d="M441 182h22V20q-11-9-22 0z" fill="${C.lace}" stroke="${C.ink}" stroke-width="3"/><path d="${wrap}" fill="${C.red}"/><path d="M439 30h26V18q-13-12-26 0z" fill="${C.brass}" stroke="${C.ink}" stroke-width="3"/><rect x="424" y="178" width="56" height="13" rx="6" fill="${C.brass}" stroke="${C.ink}" stroke-width="3"/><path d="M438 191h28v150h-28z" fill="${C.plate2}" stroke="${C.ink}" stroke-width="3"/></g>
${both(sode)}
${body}<g transform="matrix(-1 0 0 1 600 0)">${body}</g>
<path d="M196 424Q300 500 404 424l-14 46q-90 50-180 0z" fill="${C.red}" stroke="${C.ink}" stroke-width="3"/><path d="M214 446q86 50 172 0" stroke="#fff" stroke-width="4" stroke-dasharray="11 8" stroke-linecap="round"/>
<path d="M300 470l-20 14 10 14-16 46 26-12 26 12-16-46 10-14z" fill="${C.red}" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/>
<path d="M232 246h136v194H232z" fill="${C.ink}"/>
${both(shikoro)}
${both(mask)}<path d="M288 296h24l6 34q-18 16-36 0z" fill="${C.plate}"/><path d="M289 330q11 7 22 0" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/>
<path d="M190 240C186 142 232 92 300 92s114 50 110 148z" fill="${C.plate}" stroke="${C.ink}" stroke-width="3"/>
<path d="${ridges}M300 92V232" stroke="${C.edge}" stroke-width="4"/><g transform="matrix(-1 0 0 1 600 0)"><path d="${ridges}" stroke="${C.edge}" stroke-width="4"/></g>
<ellipse cx="300" cy="92" rx="26" ry="9" fill="${C.brass}"/><circle cx="300" cy="83" r="9" fill="${C.brass2}"/>
${both(ear)}
<path d="M182 240Q300 190 418 240l10 26Q300 214 172 266z" fill="${C.ink}"/><path d="M188 250Q300 204 412 250" stroke="${C.brass}" stroke-width="4"/>
${both(horn)}
<circle cx="300" cy="200" r="27" fill="${C.brass}" stroke="${C.ink}" stroke-width="3"/><circle cx="300" cy="200" r="19" fill="${C.sun}"/>
</svg>
`;
fs.writeFileSync(path.join(__dirname, "..", "assets", "samurai.svg"), svg);
