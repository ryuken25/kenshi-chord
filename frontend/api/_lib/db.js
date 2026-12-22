"use strict";
const { neon } = require("@neondatabase/serverless");

let client = null;
function sql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum diisi");
  if (!client) client = neon(process.env.DATABASE_URL);
  return client;
}

module.exports = { sql };
