# 剣士コード KenshiChord

> Pilih file lagu, dapat lembar chord yang jalan bareng lagunya, lengkap dengan lirik dan romaji.

Ada dua bagian yang berdiri sendiri.

| Bagian | Isi | Jalan di |
|---|---|---|
| `frontend/` | Situs web. Deteksi chord dan ketukan terjadi di browser pengunjung, hasilnya disimpan di Neon | Vercel |
| `backend/` | Pipeline Python lama (yt-dlp, BTC, Whisper, MMS_FA) untuk eksperimen di komputer sendiri | Lokal |

## Situs web (`frontend/`)

```bash
cd frontend
npm install
npm run dev:local         # http://localhost:4190, database kecil di komputer sendiri
npm test
```

Untuk memakai Neon, isi `DATABASE_URL`, lalu jalankan `npm run migrate`, `npm run reindex`, dan `npm run dev`. Dua yang pertama aman diulang.

| Halaman | Isi |
|---|---|
| Beranda | Cari lagu, tempel link YouTube, atau pilih file |
| Koleksi | Semua lagu, dicari pakai kanji, kana, atau romaji, bisa disaring yang chordnya sampai lima |
| Lembar chord | Chord dan lirik yang jalan bareng lagunya, dengan mode panggung |
| Alat | Tuner, metronom, kamus chord, dan latihan buatan sendiri |
| Punyamu | Favorit, daftar main, riwayat, dan pengaturan, disimpan di perangkat sendiri |

Alurnya

1. `js/detect.js` membaca file jadi mono 22.05 kHz lalu membaginya ke beberapa Web Worker.
2. `js/engine/` menghitung CQT dan log-mel, menjalankan BTC (chord) Beat This! (ketukan), dan Basic Pitch (melodi) lewat ONNX Runtime WASM, lalu menyusun chord per ketukan, bar, nada dasar, dan tempo.
3. `POST /api/songs` menyimpan chord, ketukan, melodi, dan lirik sendiri kalau ada (puluhan KB per lagu). Audio tidak pernah dikirim atau disimpan. File yang sama langsung ketemu lewat sidik SHA-256.
4. `song.html` menampilkan lembar chord dan memainkannya ulang dengan synth. Melodinya suling, chordnya mengikuti alat musik yang dipilih. Menekan chord membuka bentuk jarinya. Video YouTube yang ditautkan bisa dipakai sebagai gantinya.
5. Lirik dicari di LRCLIB. Kalau waktunya dibuat untuk versi lain, atau teksnya ditempel sendiri, vokalnya didengarkan Whisper di browser lalu liriknya dipaskan sampai per kata. Di halaman lagu juga bisa dipaskan dengan memencet baris yang sedang dinyanyikan. Lirik sendiri hanya dikirim balik ke pemegang kunci edit.

YouTube tidak mengizinkan browser membaca suara videonya, jadi link YouTube membuka lagu yang sudah ada di koleksi. Kalau belum ada, videonya langsung tampil bareng liriknya, dan chordnya dibuat dari file lagu atau dari suara videonya yang didengar lewat mikrofon.

Mode mainnya ada band, melodi, iringan, metronom, dan senyap. Semuanya synth, file pengunjung tidak pernah diputar.

Variabel, urutan rilis, dan cara mundur ada di [frontend/docs/RILIS.md](frontend/docs/RILIS.md). Aturan desain di [frontend/docs/DESAIN.md](frontend/docs/DESAIN.md), asal semua foto dan huruf di [frontend/docs/ASET.md](frontend/docs/ASET.md).

Lima lagu awal adalah lagu domain publik. Rekamannya dibuat sendiri oleh `scripts/make-songs.py`, lalu dideteksi dan dimasukkan oleh `scripts/seed.js`.

Lisensi model ada di `frontend/models/README.md`.

---

## 📦 Struktur Repo

```
chord/
├── frontend/                   ← Situs web di Vercel
│   ├── pages/                  Isi tiap halaman, dirakit scripts/pages.js
│   ├── css/                    style.css untuk semua, sisanya satu per halaman
│   ├── js/                     Deteksi (engine/), lembar chord, pemutar, alat
│   ├── api/                    Fungsi Vercel (songs, artists, youtube, romaji)
│   ├── assets/                 Foto, ikon, dan huruf
│   ├── models/                 BTC, Beat This!, dan Basic Pitch dalam ONNX
│   ├── db/                     Skema Neon dan cara membatalkannya
│   ├── docs/                   Desain, aset, dan rilis
│   ├── scripts/                Rakit halaman, migrasi, isi awal, server lokal
│   └── tests/                  node --test
├── backend/                    ← Python FastAPI (FASE 1)
│   ├── app/
│   │   ├── main.py             FastAPI app + CORS + mount routes
│   │   ├── config.py           Settings (env + .env)
│   │   ├── db.py               SQLAlchemy engine + session
│   │   ├── models.py           ORM models (5 tables)
│   │   ├── schemas.py          Pydantic schemas
│   │   ├── cache.py            Normalize artist/title + cache lookup
│   │   ├── metadata.py         yt-dlp wrapper (resilient)
│   │   ├── pipeline.py         Pipeline orchestrator (placeholder FASE 2)
│   │   └── routes/
│   │       ├── songs.py        GET /api/songs, /api/songs/{id}, DELETE
│   │       ├── jobs.py         GET /api/jobs/{id}
│   │       └── generate.py     POST /api/songs/generate
│   ├── BTC-ISMIR19/            BTC chord detector (cloned, weights gitignored)
│   ├── smartfix_auto.py        FASE 2 real-ML pipeline (BTC + Whisper + MMS_FA)
│   ├── requirements.txt
│   ├── .env.example
│   ├── run.sh                  Linux/macOS dev script
│   └── run.bat                 Windows dev script
├── data/                       Created on first run (gitignored)
│   ├── kenshi.db               SQLite database
│   └── audio/                  Downloaded WAV files
├── .gitignore                  Ignores heavy models, venv, data, etc.
└── README.md
```

---

## 📥 Heavy models — what to download before running FASE 2

Repo keeps the code; the weights are too big to commit. The `.gitignore` blocks
them automatically. Download once per machine and place them in the paths
below.

### 1. BTC-ISMIR19 pretrained checkpoints (~12 MB each)
Needed by [backend/BTC-ISMIR19/](backend/BTC-ISMIR19/) (chord detector used in
FASE 2 via `backend/smartfix_auto.py`).

- **From the original repo's releases / drive** (paper authors' weights):
  - `btc_model.pt` — 12-class vocabulary (`--voca False`, default)
  - `btc_model_large_voca.pt` — 170-class vocabulary (`--voca True`)
- **Drop into:** `backend/BTC-ISMIR19/test/`
- **Verify:** files appear next to `test.py` in that folder, named exactly
  `btc_model.pt` and `btc_model_large_voca.pt`.

If a fresh clone of BTC-ISMIR19 doesn't include the weights (most mirrors
don't), grab them from the ISMIR19 paper repo's release page or the authors'
pretrained mirror and place them in `test/`.

### 2. faster-whisper (`base` int8) — ~150 MB
Auto-downloaded on first run by the `faster-whisper` package into your user
cache (e.g. `%LOCALAPPDATA%\faster-whisper\models\` on Windows,
`~/.cache/huggingface/hub/` on Linux/macOS). No manual step needed — just run
the pipeline once and the weights will be fetched and cached.

If you want to pre-fetch (saves ~2 min on first run), set
`HF_HOME=/path/to/cache` in `.env` and download with:
```bash
python -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"
```

### 3. torchaudio MMS_FA (force-aligner) — ~700 MB
Auto-downloaded by `torchaudio.pipelines.MMS_FA` into torch's hub cache the
first time `_mms()` is called. Same locations as faster-whisper. No manual
step needed.

### 4. demucs v4 (`htdemucs`) — ~80 MB per stem
Used implicitly if you wire demucs into the pipeline. Auto-downloaded on first
run into the same torch hub cache.

### Cache locations (for reference)
- **Windows:** `%LOCALAPPDATA%\torch\hub\`, `%LOCALAPPDATA%\huggingface\hub\`
- **Linux/macOS:** `~/.cache/torch/hub/`, `~/.cache/huggingface/hub/`

To reclaim disk space later, delete those folders — the pipeline will re-fetch
on the next run.

---

## ⚡ FASE 1 — Backend Skeleton ✅

**Stack:** FastAPI + SQLAlchemy 2.0 + Pydantic v2 + yt-dlp + BackgroundTasks
**DB:** SQLite (dev) — switch ke MySQL via `DATABASE_URL` di `.env`
**Cache key:** `youtube_id` primary, `(artist_norm, title_norm)` secondary

### Cara Menjalankan (FASE 1)

#### 1. Install dependencies
```bash
cd backend
python -m pip install -r requirements.txt
```

#### 2. Start backend
```bash
# Windows
run.bat

# Linux/macOS
./run.sh

# Atau manual
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Backend listen di `http://127.0.0.1:8000`. Swagger UI: `http://127.0.0.1:8000/docs`

### API Endpoints

| Method | Path | Fungsi |
|---|---|---|
| `GET`  | `/api/health` | Health check |
| `POST` | `/api/songs/generate` | Submit YouTube URL → cache check, return cached atau enqueue job |
| `GET`  | `/api/jobs/{job_id}` | Job status (poll tiap ~2s pas loading) |
| `GET`  | `/api/songs` | Library list, query `?search=...&limit=50&offset=0` |
| `GET`  | `/api/songs/{id}` | Full render_json untuk song view |
| `GET`  | `/api/songs/by-youtube/{youtube_id}` | Lookup by YouTube ID |
| `DELETE` | `/api/songs/{id}` | Admin delete (cascade) |

### Database Schema (5 tables)

```sql
songs       ──── 1 row per lagu unik. Cache key: youtube_id (UNIQUE) + (artist_norm, title_norm) UNIQUE
              Fields: meta (artist/title/bpm/key/duration/etc), render_json (TEXT), status, source
chords      ──── Optional: granular chord-level data. Cascade delete dari song.
lyric_lines ──── Lirik per-baris. Cascade delete.
lyric_words ──── Per-kata dengan timestamp. Cascade delete dari line.
jobs        ──── Async job tracking. uuid PK. Status: queued|downloading|separating|detecting|transcribing|aligning|done|failed
```

Lihat [backend/app/models.py](backend/app/models.py) untuk full SQLAlchemy definitions.

### Pipeline (FASE 1 placeholder)

1. **Fetch metadata** (yt-dlp, dengan fallback 3-tier: full → raw → minimal)
2. **Cache check** (youtube_id first, then artist+title)
3. **Download audio** (best audio → WAV 44.1kHz via ffmpeg)
4. **Estimate BPM** (librosa kalau ada, else null)
5. **Detect language** (heuristic)
6. **Build scaffold render_json** (placeholder — FASE 2 replace)
7. **Persist ke DB**

FASE 2 akan replace step 6 dengan real ML:
- Demucs (source separation)
- madmom/allin1 (beat & downbeat)
- autochord/BTC (chord recognition)
- WhisperX (lyric transcription + alignment)

### Cache Logic

```python
# Normalization rules:
# - Lowercase
# - Strip accents (café → cafe)
# - Remove punctuation
# - Remove "(Official Video)", "[MV]", "(Lyrics)", etc
# - Remove "feat. X" di luar parens
# - Whitespace collapse

# Lookup:
# 1. by youtube_id (UNIQUE)
# 2. by (artist_norm, title_norm) UNIQUE
# 3. (FASE 2) rapidfuzz untuk fuzzy match dengan threshold configurable
```

---

## 🛣️ Build Order & Roadmap

- [x] **FASE 0** — Frontend samurai dengan mock data ← **selesai**
- [x] **FASE 1** — Backend skeleton (FastAPI + SQLAlchemy + cache + scaffold pipeline) ← **selesai**
- [x] **FASE 2** — Real ML pipeline (yt-dlp → BTC → Whisper → MMS_FA → DB) ← **wired, see [smartfix_auto.py](backend/smartfix_auto.py)**
- [ ] **FASE 3** — Integrasi polish: fuzzy cache match, transposer server-side, error states
- [ ] **FASE 4** — Production hardening: MySQL, RQ+Redis queue, auth, rate limit
- [ ] **FASE 5** — Tes nyata pertama dengan `https://youtu.be/mG7lrRdm71A` end-to-end

> **Engineering decision (FASE 1):** NO training from scratch. Pakai pretrained (BTC, faster-whisper, MMS_FA, demucs). Fine-tune HANYA kalau akurasi kurang di genre tertentu. Weights are downloaded once per machine — see [Heavy models](#-heavy-models--what-to-download-before-running-fase-2).

> **Pipeline selection:** default mode is FASE 2 (real ML). Set `PIPELINE_MODE=fase1` in `backend/.env` to fall back to the scaffold pipeline.

---

## 🧪 Test End-to-End (FASE 1 verified)

```bash
# 1. Health check
curl http://127.0.0.1:8000/api/health
# {"status":"ok","version":"0.1.0-fase1","fase":"1"}

# 2. Submit URL
curl -X POST -H "Content-Type: application/json" \
  -d '{"youtube_url":"https://youtu.be/mG7lrRdm71A"}' \
  http://127.0.0.1:8000/api/songs/generate
# {"cached":false,"job_id":"5737ca04-...","song_id":null}

# 3. Poll job (cache miss → pipeline runs → done in ~10-30s)
curl http://127.0.0.1:8000/api/jobs/5737ca04-...
# {"status":"done","progress":100,"song_id":1}

# 4. Get song
curl http://127.0.0.1:8000/api/songs/1
# {meta, beats, sections, bars, lines}

# 5. Cache hit (submit same URL again)
curl -X POST -H "Content-Type: application/json" \
  -d '{"youtube_url":"https://youtu.be/mG7lrRdm71A"}' \
  http://127.0.0.1:8000/api/songs/generate
# {"cached":true,"song_id":1,"song":{...}}
```

---

## 🎵 Reference Lyrics & Chord Override (FASE 2)

The pipeline accepts reference lyrics to **skip Whisper transcription** and **improve alignment accuracy**. You can also **override BTC-detected chords** with your own:

```bash
python smartfix_auto.py "https://www.youtube.com/watch?v=mG7lrRdm71A" samples/rain_lyrics.txt
```

**Chord Override Syntax** (`samples/rain_lyrics.txt`):
```text
[Am]肩を濡らす[G]す[Fmaj7]雨粒で
[C]君と出逢った[D]あの日も
```

- `[Chord]` in brackets attaches to the following word/syllable
- Overrides BTC's detected chords for that line only
- Lines without overrides fall back to BTC

**Shorthand format** (chord-only line above lyric):
```text
Am G Fmaj7
肩を濡らすす雨粒で
```

See `CLAUDE.md` → "Reference Lyrics & Chord Override" for full documentation.

---

## ⚔️ 一言

> *"剣士のように、コードを見つける。一音一音に、心を込めて。"*
> *Seperti seorang kenshi, menemukan chord. Di setiap nada, dengan segenap hati.*

⚔ **KenshiChord** — 耳で聴き、コードを見つけ、奏でる。
