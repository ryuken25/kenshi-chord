/* POST /api/romaji { lines: string[] } → { lines: [{ w, r }][] }
   Memotong baris Jepang jadi kata dan memberi cara bacanya. Tidak menyimpan apa pun. */
"use strict";
const { words } = require("./_lib/japanese");
const { send, handler, readJson, limit, HttpError } = require("./_lib/http");

module.exports = handler({
  async POST(req, res) {
    limit(req, "romaji", 60);
    const { lines } = await readJson(req, 64 * 1024);
    if (!Array.isArray(lines) || lines.length > 300 || lines.some((l) => typeof l !== "string" || l.length > 300)) throw new HttpError(400, "Baris tidak valid");
    send(res, 200, { lines: await Promise.all(lines.map(words)) });
  }
});
