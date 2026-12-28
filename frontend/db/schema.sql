-- KenshiChord. Yang disimpan hanya hasil analisis. Audio tidak pernah masuk sini.
-- Kolom lyrics hanya untuk lagu domain publik dari scripts/seed.js.
CREATE TABLE IF NOT EXISTS songs (
  id           text PRIMARY KEY,
  title        text NOT NULL,
  artist       text NOT NULL DEFAULT '',
  duration     real NOT NULL,
  bpm          real,
  key          text NOT NULL,
  time_sig     text NOT NULL,
  analysis     jsonb NOT NULL,
  audio_hash   text UNIQUE,
  youtube_id   text,
  lrclib_id    integer,
  audio_url    text,
  credit       text,
  lyrics       jsonb,
  edit_hash    text NOT NULL,
  ip_hash      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS songs_created_idx ON songs (created_at DESC);
CREATE INDEX IF NOT EXISTS songs_youtube_idx ON songs (youtube_id) WHERE youtube_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS songs_ip_idx ON songs (ip_hash, created_at);

-- Ronde 2. Suara dimainkan synth dari melodi dan chord. Kolom audio_url tidak dipakai lagi.
ALTER TABLE songs ADD COLUMN IF NOT EXISTS melody jsonb;
-- Lirik yang ditempel atau ditranskrip penyimpan lagu. Hanya dikirim ke pemegang kunci edit.
ALTER TABLE songs ADD COLUMN IF NOT EXISTS own_lyrics jsonb;
-- Ronde 5. Waktu lirik LRCLIB yang sudah dicocokkan dengan rekaman ini. Isinya angka saja, tanpa teks.
ALTER TABLE songs ADD COLUMN IF NOT EXISTS lyric_timing jsonb;

-- Ronde 7. Pencarian kana, romaji, dan salah ketik. Diisi saat menyimpan, yang lama lewat scripts/reindex.js.
-- Dibatalkan dengan db/undo-7.sql. Selama kolomnya belum ada, situs memakai pencarian yang lama.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
ALTER TABLE songs ADD COLUMN IF NOT EXISTS search text;
ALTER TABLE songs ADD COLUMN IF NOT EXISTS kinds smallint;
-- Supaya lagu lama tetap ketemu sebelum scripts/reindex.js selesai
UPDATE songs SET search = lower(title || ' ' || artist) WHERE search IS NULL;
CREATE INDEX IF NOT EXISTS songs_search_idx ON songs USING gin (search gin_trgm_ops);
CREATE INDEX IF NOT EXISTS songs_artist_idx ON songs (artist);
