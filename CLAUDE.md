# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What is KenshiChord

Two independent parts:

- **`frontend/`**: the public website (Vercel + Neon). Chord and beat detection run **in the visitor's browser**; only the compact analysis is stored. This is the active product.
- **`backend/`**: the older local Python pipeline (yt-dlp, BTC-ISMIR19, faster-whisper, MMS_FA). Not deployed, and the website does not talk to it. Prefer `smartfix_auto.py`; the `smartfix_v[1-4].py` / `smart_fix.py` / `fix_song.py` / `extract_one.py` siblings are frozen snapshots.

## Commands

### Run the dev stack (two terminals)

**Backend (FastAPI on :8000):**
```bash
cd backend
# Windows:
run.bat
# Linux/macOS:
./run.sh
# Or manual:
python -m venv venv && source venv/bin/activate   # Linux/macOS  (Windows: venv\Scripts\activate)
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Swagger UI: `http://127.0.0.1:8000/docs`

**Website (:4190, static files plus `api/`):**
```bash
cd frontend && npm install
DATABASE_URL=... npm run migrate   # idempotent
DATABASE_URL=... npm run dev
npm test                           # node --test, no DB or browser needed
```

**Run the FASE 2 ML pipeline end-to-end on a single YouTube URL:**
```bash
cd backend
python smartfix_auto.py "https://www.youtube.com/watch?v=mG7lrRdm71A"   # audio only
python smartfix_auto.py "<url>" "path/to/reference_lyrics.txt"          # with ref lyrics
```
This writes audio to `data/audio/<youtube_id>.wav`, runs BTC-ISMIR19 (subprocess into `backend/BTC-ISMIR19/`), and persists a fully-aligned `render_json` to `data/kenshi.db`.

**Smoke-test endpoints:**
```bash
curl http://127.0.0.1:8000/api/health
curl -X POST -H "Content-Type: application/json" \
  -d '{"youtube_url":"https://youtu.be/mG7lrRdm71A"}' \
  http://127.0.0.1:8000/api/songs/generate
curl http://127.0.0.1:8000/api/jobs/<job_id>
curl http://127.0.0.1:8000/api/songs/<song_id>
```

### Lint / format / type-check

There is no enforced lint. `frontend/` has a small `node --test` suite (`npm test`); the Python side has none enforced. When editing Python, follow the existing style (type hints on public functions, dataclasses, f-strings, `from __future__ import annotations`). When editing JS, follow the existing IIFE-module pattern in `frontend/js/*.js` (each file is `(function () { "use strict"; ... window.KC = ... })();`).

## Reference Lyrics & Chord Override

The FASE 2 pipeline (`backend/smartfix_auto.py`) accepts optional **reference lyrics** to improve transcription accuracy and enable chord overrides.

### Basic Usage

```bash
cd backend
python smartfix_auto.py "https://www.youtube.com/watch?v=mG7lrRdm71A" samples/rain_lyrics.txt
```

Reference lyrics are a plain text file with one line per lyric line. The pipeline:
1. Skips Whisper transcription when reference lyrics are provided
2. Romanizes Japanese text (romaji) for syllable-level timing
3. Aligns each line to the audio via torchaudio MMS_FA (forced alignment)

### Chord Override Syntax

**Override BTC-detected chords** by embedding chord symbols in brackets `[...]` directly in the lyric line:

```text
[Am]肩を濡らす[G]す[Fmaj7]雨粒で
```

This tells the pipeline:
- `Am` starts at "肩を濡らす" (kata o nurasu)
- `G` starts at "す" (su, the final syllable of 濡らす)
- `Fmaj7` starts at "雨粒で" (amatsubu de)

**Format rules:**
- Chords appear in `[brackets]` before the word/syllable they attach to
- Valid chord syntax: root + quality (e.g., `C`, `Am`, `Fmaj7`, `G7`, `Dm7`)
- Slash chords supported: `C/E` (C major with E bass)
- Chords are preserved exactly as written (BTC output is replaced)
- Lines without `[chord]` markers fall back to BTC-detected chords

**Shorthand chord-only format** (one chord per line, applies to next lyric line):

```text
Am G Fmaj7
肩を濡らすす雨粒で
```

This distributes `Am`, `G`, `Fmaj7` evenly across the lyric line below it. Useful for bulk annotation.

### When to Use Reference Lyrics

- **Genre-specific chord corrections**: BTC (ISMIR19 baseline) struggles with complex jazz/anime progressions. Use reference lyrics when you know the correct chords.
- **Lyric accuracy**: Whisper sometimes misreads Japanese (e.g., "雨粒" → "飴玉"). Reference lyrics guarantee correct text.
- **Timing control**: Forced alignment to reference lyrics is more accurate than Whisper's timestamps for non-native speakers.

### Example: `samples/rain_lyrics.txt`

The sample file demonstrates chord overrides for "RAIN" by F/ACE (church of keito):

```text
[Am]肩を濡らす[G]す[Fmaj7]雨粒で
[C]君と出逢った[D]あの日も
...
```

Run it:
```bash
python smartfix_auto.py "https://www.youtube.com/watch?v=mG7lrRdm71A" samples/rain_lyrics.txt
```

The generated `render_json` will use `Am → G → Fmaj7` on the first line instead of BTC's detected `A:min7 → E:min`.

### Implementation Details (for developers)

Chord parsing happens in `smartfix_auto.py`:
- `_parse_chord_line(text)`: extracts `(clean_lyric, [(chord, word_index)])` from a single line
- `_is_chord_only_line(text)`: detects shorthand format (whitespace-separated chords, no lyric)
- `_parse_chord_only_line(text)`: splits shorthand into `[(chord, 0), (chord, 1), ...]` for even distribution
- `_dedupe_line_chords(chords)`: collapses consecutive identical chords (max 8 per line)

**Known limitations:**
- Chord overrides only apply when reference lyrics are provided (not Whisper-only mode)
- BTC detection still runs (for fallback on non-override lines), but overridden lines skip BTC
- Chord quality must be valid (parseable by `smartfix_auto.parse_chord`) — invalid chords are logged and skipped

## Architecture

### Two-tier rendering contract

(Backend only. The website uses the compact analysis described under Frontend.) The Python pipeline pivots on one JSON document: `render_json` stored in `songs.render_json` (TEXT column). It has this shape — see `SongDetail` in `backend/app/schemas.py`:

```jsonc
{
  "meta":     { "youtube_id", "artist", "title", "duration_sec", "bpm", "key", "capo", "time_sig", "language" },
  "beats":    [0.0, 0.45, ...],          // seconds
  "downbeats":[0.0, 1.82, ...],
  "sections": [{ "name", "start", "end", "has_lyrics" }],
  "bars":     [{ "index", "start", "end", "chords": [{ "chord", "start", "end" }] }],
  "lines":    [{ "line_index", "start", "end", "text",
                 "words":  [{ "word", "start", "end", "romaji" }],
                 "chords": [{ "chord", "start", "anchor_word_index" }] }]
}
```

Anything that produces or consumes this document is the heart of the codebase. The backend (`backend/app/pipeline.py` FASE 1 / `backend/smartfix_auto.py` FASE 2) produces it.

### Backend layering (`backend/app/`)

- **`main.py`** — FastAPI app, CORS, startup hook (`init_db`), mounts three routers.
- **`config.py`** — `pydantic-settings` `Settings`, reads `.env`. `data/` is auto-created. SQLite is default; MySQL via `DATABASE_URL` env var.
- **`db.py`** — `engine`, `SessionLocal`, `get_db` (FastAPI dep), `db_session` (context manager for scripts/BackgroundTasks), `init_db` calls `Base.metadata.create_all` (no Alembic migrations yet).
- **`models.py`** — Five tables: `songs` (cache key = `youtube_id` UNIQUE + composite UNIQUE on `(artist_norm, title_norm)`), `chords` (granular per-chord rows; cascade delete), `lyric_lines` + `lyric_words` (cascade delete), `jobs` (uuid PK, status enum: `queued|downloading|separating|detecting|transcribing|aligning|done|failed`).
- **`schemas.py`** — Pydantic v2 request/response shapes. `SongDetail` is the parsed `render_json`.
- **`cache.py`** — Artist/title normalization (lowercase, strip accents, drop "(Official Video)" / "[MV]" / "feat. X" suffixes). `find_existing_song` checks `youtube_id` first, then `(artist_norm, title_norm)`. Rapidfuzz fuzzy match wired in `requirements.txt` but not yet called.
- **`metadata.py`** — `yt-dlp` wrapper with 3-tier fallback (full extract → `process=False` raw → minimal placeholder). Never downloads audio — that's `pipeline.py`.
- **`pipeline.py`** — FASE 1 scaffold. Runs in `BackgroundTasks`; emits job status updates; calls `_build_scaffold_render` which produces a placeholder 1-bar, 1-chord document. **FASE 2 replaces this with `smartfix_auto.main`.**
- **`routes/generate.py`** — `POST /api/songs/generate`. Cache check by `youtube_id`, returns `{cached, song}` or enqueues `{job_id}`. `_safe_run_pipeline` catches exceptions so BackgroundTask can't kill the worker.
- **`routes/songs.py`** — `GET /api/songs` (list with `?search=&limit=&offset=`), `GET /api/songs/{id}`, `GET /api/songs/by-youtube/{youtube_id}`, `DELETE /api/songs/{id}`.
- **`routes/jobs.py`** — `GET /api/jobs/{job_id}` — frontend polls this every ~2s while loading.

### FASE 2 real-ML pipeline (`backend/smartfix_auto.py`)

This is the active development target. 8 stages, run sequentially in `main(url, reference_lyrics=None, save=True)`:

1. `download_audio` — yt-dlp → WAV via ffmpeg postprocessor.
2. `btc_detect` — shells out to `python test.py` in `backend/BTC-ISMIR19/` (subprocess, GPU if available). Returns `.lab` file with `(start, end, chord_root:modifier)` tuples. Parse via `parse_btc_lab`. Consolidate via `consolidate_btc` (merge adjacent identical chords only, drop <0.8s noise; Am then A stays two chords).
3. `transcribe_whisper` — `faster_whisper.WhisperModel("base", device=cpu|cuda, compute_type="int8")` with `word_timestamps=True` and `vad_filter=True`. Returns `[{start, end, text, words:[{word, start, end}]}]`.
4. `try_fetch_reference_lyrics` — best-effort web fetch (kazelyrics → genius). Currently bypassed in `main()`.
5. **Forced alignment** — `forced_align(wav, romaji_list, window_ranges=...)` using `torchaudio.pipelines.MMS_FA` (MMS Force-Aligner, vocab is a-z + `-`). This is where the active debugging lives. The function:
   - Caps each window to 25s (MMS_FA's optimal range).
   - Distributes `romaji_list` tokens across windows proportional to window duration.
   - For each window: build a flat token list by mapping each romaji char through `bundle.get_dict()`, run `forced_align(emission, targets, blank=0)`, `merge_tokens`, then map back to `(start, end)` in absolute song time using `ratio = chunk_samples / emission_T`.
   - `romaji()` helper uses Janome for tokenization + pykakasi for kana→romaji. **Always returns `list[str]`** (one romaji per tokenized word). Critical: callers must pass a *flat* list of romaji strings, not a list of lists.
6. `interpolate_missing` — fills `None` slots from known neighbors (used when some windows fail).
7. `detect_sections` — auto-labels Intro/Interlude/Verse/Chorus/Outro from vocal gaps (`>2.5s`).
8. Bar grid + beats derived from consolidated BTC segments, then write to DB.

### Frontend (`frontend/`)

Vanilla HTML/CSS/JS, no bundler. `npm run build` only copies the pinned onnxruntime-web files into `/vendor` (gitignored). Pages: `index.html`, `library.html`, `song.html?id=`. "Cari chord" is a dialog, `js/find.js`, injected on all three; any `[data-find]` element opens it.

- **`js/engine/`** (UMD, runs in workers and in Node): `dsp.js` = CQT and log-mel matching the features the models were trained on; `analyze.js` = `runOp` (one unit of heavy work) and `analyze(y, exec, onProgress)`; `worker.js` = thin wrapper. `runMelody` turns Basic Pitch output into one melody line. `lyrics-worker.js` is a module worker running Whisper through transformers.js from jsdelivr. `js/detect.js` decodes audio and spreads ops over a worker pool. ONNX runs single-threaded per worker on purpose: threaded WASM needs COOP/COEP headers, which would break the YouTube embed.
- **Analysis format** (stored in `songs.analysis`): `{v:1, duration, bpm, key:"F# major", time_sig, beats:[sec], downbeats:[beat index], chords:[[beat index, name]]}`. Chord names use sharps and the 14 qualities in `TONES` (`chord-utils.js`), or `N`. `api/_lib/validate.js` rebuilds it field by field; change both together and bump `v`.
- **Melody** (`songs.melody`): `[[start sec, length sec, midi], ...]` or null for songs saved before it existed. Posting the same file again fills it in.
- **Own lyrics** (`songs.own_lyrics`): `[{t, end?, words:[{w, r?, t?}]}]`, pasted, transcribed or tapped by the uploader. They may be copyrighted, so the API returns them only with the edit key. `js/align.js` (no DOM) times them.
- **`js/sheet.js`**: analysis + timed lyrics → blocks (`line` or `bars`). Both hold bars of beats, and every beat belongs to exactly one block. A lyric line's beats carry the words that start there, so `drawLine` puts each chord name on the beat where it changes. No DOM.
- **`js/song.js`** renders and follows playback, **`js/player.js`** has `SynthSource` (flute melody, chords voiced as guitar, ukulele or piano, taiko beats, scheduled in Web Audio). `js/arrange.js` (no DOM) cleans the melody and decides when chords are strummed. The chosen instrument and chord shape drive the diagram, the chord card and the sound together, through `diagram.shapes` and `diagram.notes`. Play modes (`MODES` in `song.js`: band, melody, chords, click, silent) are presets of `SynthSource.parts`; YouTube is a separate source. `Clicker` in `player.js` does the count-in and the metronome over a video. Everything except the YouTube video is synth: never play the visitor's file.
- **YouTube links** (`find.js`): a stored song opens directly; otherwise the dialog embeds the video, `js/titles.js` (no DOM) guesses title and artist, and LRCLIB lyrics follow the video. Chords need audio, so the visitor picks a file or lets the page listen through the microphone while the video plays. The recording pauses with the video and `lead` pads its start, so beat times equal video times.
- **Languages** (`js/i18n.js`): Indonesian source strings are the keys, `say(text, vars)` gives English or Japanese, `apply(root)` translates static HTML. Every new visible string needs a row in `ROWS`; `tests/i18n.test.js` checks. Choice in `localStorage["kc.lang"]`, `?lang=en|ja|id` also works, default Indonesian.
- **Lyric timing**: LRCLIB copies the same stamps onto versions of other lengths, so `align.origin` finds the version a lyric was really timed for. If it differs from the song (or the Whisper model is already cached) the vocals are transcribed and `align.fit` finds the shift, which may change mid-song but never moves a line before the previous one (repeated choruses used to swap), plus word times. `songs.lyric_timing` stores numbers only, one row per LRC line. The Save button may be pressed while this runs, saving then waits for it. atar wants as few steps as possible here.
- **`js/practice.js`**: three built-in progressions, opened as `song.html?id=latihan-...`, no database.
- **`js/chord-diagram.js`** finds fingerings by search, so every detectable chord has a shape; `COMMON` holds the customary ones.
- **`api/`**: Vercel functions. Anyone can POST a song (40 per IP hash per day); PATCH/DELETE need the edit token kept in the uploader's localStorage, or `ADMIN_TOKEN`.
- **Models** are immutable-cached: a changed model needs a new file name.

Rules: audio is never uploaded or kept, not even in IndexedDB. LRCLIB lyrics are fetched live; only public-domain ones (`scripts/seed.js`) are shown to everyone from our DB. No YouTube downloading. Do not import chord sheets from other chord sites. Copy is casual Indonesian without em-dashes. Look: white and blue in light mode, black and red in dark mode (tokens at the top of `css/style.css`; `--field` is the solid colour and means "here, now"), Dela Gothic One for titles, Zen Kaku Gothic New for the rest. Real museum photos of a yoroi armour and a katana (The Met, public domain, credited in the footer). atar asked for armour and sword only, never a person or face, and rejected illustrated samurai and generic layouts as AI slop. No card grids, crests or decorative fills.

### Key gotchas

- **Job state is updated by `_update_job` in `pipeline.py` / `smartfix_auto.main`** — each phase commits to the DB so the polled `/api/jobs/{id}` sees fresh `status` and `progress`.
- **Cache uniqueness**: `songs.youtube_id` is the primary cache key, but `(artist_norm, title_norm)` is also UNIQUE — uploading the same song from a re-uploaded video still hits cache.
- **`romaji()` always returns `list[str]`** (never a single string). Anywhere it feeds into `forced_align`, you must flatten any list-of-lists into a flat `list[str]` *after* `romaji()` runs, **not** before.
- **MMS_FA expects lowercase a-z + `-` only.** Kanji/hiragana must be converted to romaji first; chars not in `bundle.get_dict()` (29 entries) are silently skipped and produce `None` spans, which `interpolate_missing` then has to fill.
- **Windows are capped at 25s.** Anything longer gets split; the last window can be <25s and that's fine.
- **GPU vs CPU**: `_mms()` forces `.to("cpu")` because the aligner is small and CPU is fast enough; demucs/BTC still auto-select GPU when available.
- **Deprecated pipeline files**: `smartfix_v[1-4].py`, `smart_fix.py`, `fix_song.py`, `extract_one.py` are snapshots from prior debugging sessions. Do not edit them — `smartfix_auto.py` is the canonical FASE 2 entry point.
