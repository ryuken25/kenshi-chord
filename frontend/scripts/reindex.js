/* Isi kolom search dan kinds untuk lagu yang sudah ada. Aman diulang.
   Pakai: DATABASE_URL=... node scripts/reindex.js */
"use strict";
const { indexText } = require("../api/_lib/search.js");
const brief = require("../js/brief.js");

async function run(sql) {
  const rows = await sql.query("SELECT id, title, artist, key, analysis->'chords' AS chords, jsonb_array_length(analysis->'beats') AS beats FROM songs");
  for (const r of rows) {
    await sql.query("UPDATE songs SET search = $2, kinds = $3 WHERE id = $1", [r.id, await indexText(r.title, r.artist, 60000), brief.make(r).kinds]);
  }
  return rows.length;
}
module.exports = { run };

if (require.main === module) {
  const { neon } = require("@neondatabase/serverless");
  run(neon(process.env.DATABASE_URL)).then((n) => { console.log(n + " lagu siap dicari"); process.exit(0); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
