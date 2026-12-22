/* Jalankan db/schema.sql ke Neon. Aman diulang. */
"use strict";
const fs = require("fs");
const path = require("path");
const { neon } = require("@neondatabase/serverless");

(async () => {
  const sql = neon(process.env.DATABASE_URL);
  const text = fs.readFileSync(path.join(__dirname, "..", "db", "schema.sql"), "utf8").replace(/^--.*$/gm, "");
  for (const stmt of text.split(";").map((s) => s.trim()).filter(Boolean)) await sql.query(stmt);
  console.log("skema siap");
})().catch((e) => { console.error(e.message); process.exit(1); });
