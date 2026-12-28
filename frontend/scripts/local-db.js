/* Database Postgres kecil di folder .local, untuk mencoba situs tanpa menyentuh Neon.
   Dipasang lewat `node -r ./scripts/local-db.js ...`, jadi kode di /api tetap sama persis. */
"use strict";
const fs = require("fs");
const path = require("path");
const { PGlite } = require("@electric-sql/pglite");
const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm");

// KC_DB_DIR dipakai tes, supaya tidak menyentuh database lokal yang sedang dipakai
const dir = process.env.KC_DB_DIR || path.join(__dirname, "..", ".local", "db");
fs.mkdirSync(dir, { recursive: true });
const db = new PGlite(dir, { extensions: { pg_trgm } });

process.env.DATABASE_URL = "local";
process.env.ADMIN_TOKEN = process.env.ADMIN_TOKEN || "lokal";
const id = require.resolve("@neondatabase/serverless");
require.cache[id] = { id, filename: id, loaded: true, exports: { neon: () => ({ query: async (text, values) => (await db.query(text, values)).rows }) } };
module.exports = { db };
