"use strict";
const crypto = require("crypto");

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache || "no-store");
  res.end(JSON.stringify(body));
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Bungkus handler supaya error selalu jadi JSON yang rapi. */
function handler(methods) {
  return async (req, res) => {
    const fn = methods[req.method];
    if (!fn) { res.setHeader("Allow", Object.keys(methods).join(", ")); return send(res, 405, { error: "Metode tidak didukung" }); }
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error(e);
      send(res, 500, { error: "Server sedang bermasalah. Coba lagi sebentar." });
    }
  };
}

async function readJson(req, limit) {
  if (!/^application\/json/i.test(req.headers["content-type"] || "")) throw new HttpError(415, "Kirim data sebagai JSON");
  let body;
  // Di Vercel, membaca req.body melempar error kalau JSON-nya rusak
  try { body = req.body; } catch (_) { throw new HttpError(400, "JSON tidak valid"); }
  if (body === undefined) {
    const parts = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > limit) throw new HttpError(413, "Data terlalu besar");
      parts.push(c);
    }
    try { body = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch (_) { throw new HttpError(400, "JSON tidak valid"); }
  } else if (Number(req.headers["content-length"] || 0) > limit) {
    throw new HttpError(413, "Data terlalu besar");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "JSON tidak valid");
  return body;
}

const query = (req) => new URL(req.url, "http://x").searchParams;
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

function ipHash(req) {
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "lokal").split(",")[0].trim();
  return sha((process.env.IP_SALT || "") + ip).slice(0, 32);
}

module.exports = { send, handler, readJson, query, sha, ipHash, HttpError };
