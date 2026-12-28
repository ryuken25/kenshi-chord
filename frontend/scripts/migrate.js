/* Jalankan db/schema.sql ke Neon. Aman diulang. */
"use strict";
const fs = require("fs");
const path = require("path");

/** @param {{ query }} sql @param {string} file nama file di /db */
async function run(sql, file = "schema.sql") {
  const text = fs.readFileSync(path.join(__dirname, "..", "db", file), "utf8").replace(/^--.*$/gm, "");
  for (const stmt of text.split(";").map((s) => s.trim()).filter(Boolean)) await sql.query(stmt);
}
module.exports = { run };

if (require.main === module) {
  const { neon } = require("@neondatabase/serverless");
  run(neon(process.env.DATABASE_URL)).then(() => { console.log("skema siap"); process.exit(0); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
