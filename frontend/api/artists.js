/* GET /api/artists daftar penyanyi dan jumlah lagunya, yang terbanyak dulu. */
"use strict";
const { sql } = require("./_lib/db");
const { send, handler, limit } = require("./_lib/http");

module.exports = handler({
  async GET(req, res) {
    limit(req, "penyanyi", 120);
    const items = await sql().query("SELECT artist AS name, count(*)::int AS songs FROM songs WHERE artist <> '' GROUP BY artist ORDER BY songs DESC, lower(artist) LIMIT 300");
    send(res, 200, { items }, "public, s-maxage=60, stale-while-revalidate=600");
  }
});
