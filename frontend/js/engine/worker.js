/* =================================================================
   KENSHICHORD — ENGINE / WORKER
   Satu dari beberapa worker yang berbagi pekerjaan deteksi.
   Pesan masuk { id, op, args }, pesan keluar { id, result } atau { id, error }.
   ================================================================= */

"use strict";

importScripts("/vendor/ort.wasm.min.js", "dsp.js", "analyze.js");

ort.env.wasm.wasmPaths = "/vendor/";
ort.env.wasm.numThreads = 1;    // paralelnya lewat banyak worker, jadi tidak butuh COOP/COEP

const models = {};
const sessions = {};

const ctx = {
  y: null,
  Tensor: ort.Tensor,
  session(name) {
    if (!sessions[name]) sessions[name] = ort.InferenceSession.create(models[name]);
    return sessions[name];
  }
};

self.onmessage = async (e) => {
  const { id, op, args } = e.data;
  try {
    if (op === "load") {
      ctx.y = args.y;
      Object.assign(models, args.models);
      self.postMessage({ id, result: true });
      return;
    }
    const result = await self.KCAnalyze.runOp(ctx, op, args);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : String(err) });
  }
};
