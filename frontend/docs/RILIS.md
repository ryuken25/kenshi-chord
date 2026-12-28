# Cara merilis situs

Yang boleh menyuruh rilis cuma atar. Tiap rilis butuh "ya" yang baru dari atar, juga untuk migrasi database Neon.

## Mencoba di komputer sendiri

```bash
cd frontend
npm install
npm run dev:local     # http://localhost:4190
npm test
npm run build         # hasilnya di public/
```

`dev:local` memakai Postgres kecil (PGlite) di `.local/db`, jadi Neon tidak tersentuh. Database itu cuma bisa dibuka satu proses. Jangan jalankan migrasi, reindex, atau server kedua selama servernya hidup. Kunci adminnya `lokal`.

Database lokal awalnya kosong. Lima lagu domain publik bisa diisi begini, selagi servernya mati dan setelah `dev:local` pernah jalan sekali.

```bash
python scripts/make-songs.py /tmp/lagu
for f in /tmp/lagu/*.wav; do ffmpeg -i "$f" -ac 1 -ar 22050 -f f32le "${f%.wav}.f32"; done
node -r ./scripts/local-db.js scripts/seed.js /tmp/lagu
```

Setelah itu jalankan `npm run dev:local` lagi, sekalian mengisi kolom pencariannya.

`npm run dev` memakai database dari `DATABASE_URL`. Kalau isinya alamat Neon produksi, yang kamu ubah ya data sungguhan.

## Variabel

| Nama | Dipakai untuk | Wajib |
|---|---|---|
| `DATABASE_URL` | Neon Postgres | ya |
| `IP_SALT` | Mengacak alamat IP untuk batas simpan 40 lagu sehari | ya di produksi |
| `ADMIN_TOKEN` | Kunci untuk mengubah atau menghapus lagu apa pun lewat header `X-Edit-Token`, dan dipakai `scripts/seed.js` | ya di produksi |
| `SITE_URL` | Alamat situs di tag canonical dan gambar bagikan. Bawaannya `https://kenshi-chord.vercel.app` | tidak |

Isinya ada di Vercel, Project Settings, Environment Variables. Jangan ditulis di repo atau di chat.

Kalau domainnya ganti, ubah `SITE_URL`, `robots.txt`, dan `sitemap.xml`.

## Sebelum rilis

1. `npm test` lulus semua dan `npm run build` selesai dengan tulisan `public siap`.
2. Cek tampilan dan aksesibilitas dengan `.claude/skills/production-readiness/SKILL.md`.
3. Deploy pratinjau dengan `npx vercel deploy`. Pratinjau bisa jadi memakai database produksi, jadi cek dulu variabel Preview di Vercel sebelum menyimpan lagu di sana.
4. Kirim link pratinjau ke atar dan tunggu jawabannya.

## Urutan rilis ronde 7

1. Buat cadangan di Neon (branch baru dari `main` database, atau catat jamnya untuk restore).
2. Migrasi. Aman diulang, cuma menambah kolom, indeks, dan ekstensi `pg_trgm`.
   ```bash
   DATABASE_URL=... npm run migrate
   ```
3. Isi kolom pencarian untuk lagu lama. Aman diulang.
   ```bash
   DATABASE_URL=... npm run reindex
   ```
4. Deploy, setelah atar bilang ya.
   ```bash
   npx vercel deploy --prod
   ```
5. Jalankan `npm run reindex` sekali lagi. Lagu yang disimpan di sela langkah 3 dan 4 memakai kode lama, jadi belum punya kolom pencarian.

Kalau deploy terlanjur duluan, situs tetap jalan. API melihat kolomnya belum ada lalu memakai pencarian lama. Selama itu, pencarian romaji, salah ketik, dan saringan "Sampai 5 chord" belum berlaku. Setelah migrasi tapi sebelum reindex, lagu lama belum bisa ditemukan lewat pencarian, jadi dua langkah itu dijalankan berurutan tanpa jeda.

## Sesudah rilis

- Buka beranda, koleksi, alat, dan punyamu.
- Buka satu lagu dan mainkan, di mode terang dan gelap.
- Cari `sakura` dan `さくら`, dua-duanya harus menemukan Sakura Sakura.
- Buka `/api/artists`, harus berisi daftar penyanyi.
- Lihat log error di Vercel selama beberapa menit.

## Mundur

Situsnya dulu. Di Vercel buka Deployments, pilih deployment sebelumnya, lalu Promote to Production. Bisa juga lewat terminal dengan `npx vercel rollback`. Data lagu tidak berubah.

Database biasanya tidak perlu dimundurkan, karena kode lama tidak membaca kolom baru. Kalau tetap perlu, jalankan isi `db/undo-7.sql` di SQL Editor Neon setelah situsnya mundur. Yang dihapus cuma kolom `search` dan `kinds` beserta indeksnya, dan keduanya bisa dihitung ulang. Ekstensi `pg_trgm` dibiarkan.

Mundurkan kalau lagu tidak bisa dibuka, penyimpanan gagal, atau pemutarnya tidak bunyi.
