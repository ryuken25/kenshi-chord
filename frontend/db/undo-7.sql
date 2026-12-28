-- Batalkan ronde 7. Tidak ada data lagu yang hilang, dua kolom ini bisa dihitung ulang kapan saja.
DROP INDEX IF EXISTS songs_search_idx;
DROP INDEX IF EXISTS songs_artist_idx;
ALTER TABLE songs DROP COLUMN IF EXISTS search;
ALTER TABLE songs DROP COLUMN IF EXISTS kinds;
