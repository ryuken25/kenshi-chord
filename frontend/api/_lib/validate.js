"use strict";
const { HttpError } = require("./http");

const CHORD = /^(N|[A-G][#b]?(m|dim|aug|m6|6|m7|mM7|maj7|7|dim7|m7b5|sus2|sus4)?)$/;
const KEY = /^[A-G][#b]? (major|minor)$/;
const YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

const bad = (m) => { throw new HttpError(400, m); };
const isNum = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function text(v, max, name, required) {
  const s = typeof v === "string" ? v.toWellFormed().replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
  if (required && !s) bad(name + " wajib diisi");
  if (s.length > max) bad(name + " terlalu panjang");
  return s;
}

function youtubeId(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !YOUTUBE.test(v)) bad("Link YouTube tidak valid");
  return v;
}

function lrclibId(v) {
  if (v === null || v === undefined) return null;
  if (!isInt(v, 1, 2147483647)) bad("Pilihan lirik tidak valid");
  return v;
}

/** Hasil analisis dari browser tidak dipercaya begitu saja, jadi dibangun ulang per kolom. */
function analysis(a) {
  if (!a || typeof a !== "object") bad("Hasil analisis tidak ada");
  if (a.v !== 1) bad("Versi analisis tidak dikenal");
  if (!isNum(a.duration, 1, 1000)) bad("Durasi tidak valid");
  if (a.bpm !== null && !isNum(a.bpm, 20, 400)) bad("BPM tidak valid");
  if (typeof a.key !== "string" || !KEY.test(a.key)) bad("Nada dasar tidak valid");
  if (typeof a.time_sig !== "string" || !/^[2-7]\/[48]$/.test(a.time_sig)) bad("Birama tidak valid");
  const { beats, downbeats, chords } = a;
  if (!Array.isArray(beats) || beats.length < 1 || beats.length > 6000) bad("Ketukan tidak valid");
  for (let i = 0; i < beats.length; i++) {
    if (!isNum(beats[i], 0, a.duration + 1) || (i && beats[i] < beats[i - 1])) bad("Ketukan tidak valid");
  }
  if (!Array.isArray(downbeats) || downbeats.length > beats.length) bad("Bar tidak valid");
  downbeats.forEach((d, i) => { if (!isInt(d, 0, beats.length - 1) || (i && d <= downbeats[i - 1])) bad("Bar tidak valid"); });
  if (!Array.isArray(chords) || chords.length < 1 || chords.length > beats.length) bad("Chord tidak valid");
  chords.forEach((c, i) => {
    if (!Array.isArray(c) || c.length !== 2 || !isInt(c[0], 0, beats.length - 1) || (i && c[0] <= chords[i - 1][0])) bad("Chord tidak valid");
    if (typeof c[1] !== "string" || !CHORD.test(c[1])) bad("Chord tidak valid");
  });
  return {
    v: 1, duration: a.duration, bpm: a.bpm, key: a.key, time_sig: a.time_sig,
    beats: beats.map((b) => Math.round(b * 1000) / 1000),
    downbeats: [...downbeats],
    chords: chords.map((c) => [c[0], c[1]])
  };
}

/** Melodi = [[mulai, lama, nomor MIDI], ...] */
function melody(m) {
  if (m === null || m === undefined) return null;
  if (!Array.isArray(m) || m.length > 5000) bad("Melodi tidak valid");
  return m.map((n, i) => {
    if (!Array.isArray(n) || n.length !== 3 || !isNum(n[0], 0, 1000) || !isNum(n[1], 0.01, 60) || !isInt(n[2], 21, 108) || (i && n[0] < m[i - 1][0])) bad("Melodi tidak valid");
    return [Math.round(n[0] * 100) / 100, Math.round(n[1] * 100) / 100, n[2]];
  });
}

/** Lirik sendiri = [{ t, end?, words: [{ w, r?, t? }] }] */
function ownLyrics(list) {
  if (list === null || list === undefined) return null;
  if (!Array.isArray(list) || list.length > 400) bad("Lirik terlalu panjang");
  let last = 0;
  return list.map((l) => {
    if (!l || !isNum(l.t, last, 1000) || !Array.isArray(l.words) || !l.words.length || l.words.length > 80) bad("Lirik tidak valid");
    last = l.t;
    const out = { t: Math.round(l.t * 100) / 100, words: l.words.map((w) => {
      const word = { w: text(w && w.w, 80, "Kata", true) };
      if (w.r) word.r = text(w.r, 120, "Romaji");
      if (w.t !== undefined) { if (!isNum(w.t, 0, 1000)) bad("Lirik tidak valid"); word.t = Math.round(w.t * 100) / 100; }
      return word;
    }) };
    if (l.end !== undefined) { if (!isNum(l.end, l.t, 1000)) bad("Lirik tidak valid"); out.end = Math.round(l.end * 100) / 100; }
    return out;
  });
}

/** Waktu lirik LRCLIB = [[mulai baris, mulai tiap potongan...], ...], satu isi per baris LRC */
function lyricTiming(list) {
  if (list === null || list === undefined) return null;
  if (!Array.isArray(list) || !list.length || list.length > 500) bad("Waktu lirik tidak valid");
  let last = 0;
  return list.map((row) => {
    if (!Array.isArray(row) || !row.length || row.length > 300 || !row.every((t) => isNum(t, 0, 1000)) || row[0] < last) bad("Waktu lirik tidak valid");
    last = row[0];
    return row.map((t) => Math.round(t * 100) / 100);
  });
}

function hash(v) {
  if (typeof v !== "string" || !/^[0-9a-f]{64}$/.test(v)) bad("Sidik file tidak valid");
  return v;
}

module.exports = { text, youtubeId, lrclibId, analysis, melody, ownLyrics, lyricTiming, hash, YOUTUBE };
