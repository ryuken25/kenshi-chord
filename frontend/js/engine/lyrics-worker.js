/* =================================================================
   KENSHICHORD — ENGINE / LYRICS WORKER
   Dengarkan vokal dan tulis katanya beserta waktunya. Modelnya diunduh
   dari Hugging Face sekali, lalu disimpan browser.
   ================================================================= */

import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

env.backends.onnx.wasm.numThreads = 1;

let model = null;

self.onmessage = async (e) => {
  const { id, op, args } = e.data;
  try {
    if (!model) {
      model = pipeline("automatic-speech-recognition", "onnx-community/whisper-base_timestamped", {
        dtype: "q8", device: "wasm",
        progress_callback: (p) => { if (p.status === "progress") self.postMessage({ progress: { file: p.file, loaded: p.loaded, total: p.total } }); }
      });
    }
    const run = await model;
    if (op === "load") return self.postMessage({ id, result: true });
    const out = await run(args.audio, { return_timestamps: "word", language: args.language, task: "transcribe" });
    const words = (out.chunks || []).map((c) => ({
      w: c.text, t: args.at + c.timestamp[0], end: args.at + (c.timestamp[1] === null ? c.timestamp[0] + 0.3 : c.timestamp[1])
    }));
    self.postMessage({ id, result: words });
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : String(err) });
  }
};
