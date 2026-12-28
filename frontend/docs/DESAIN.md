# Desain Kenshi Chord

Acuan untuk semua halaman. Sumber aslinya `css/style.css`. Kalau isi dokumen ini beda dengan kodenya, betulkan salah satunya.

## Satu ide, potongan

Pedang memotong. Karena itu tepi miring di situs ini selalu menandai sesuatu yang dipotong, yaitu chord yang berganti, bagian baru, posisi sekarang, atau tombol utama. Kalau tidak menandai apa-apa, tepinya lurus.

- Sudutnya 20 derajat. Di CSS namanya `--cut` (tangen, .364), di transform `skewX(-20deg)`.
- `.cut` memotong ujung kanan sebuah elemen. Tulis tingginya di `--h`, warnanya di `--fill`. Tinggi yang salah membuat sudutnya salah.
- Satu pengecualian ada di beranda. Bidang warnanya dipotong sepanjang katana, jadi kemiringannya ikut pedang (`--s` di `css/home.css`).
- Warna penuh `--field` berarti "di sini, sekarang".

Bahasa gambarnya siluet lagu. Tiap balok satu chord, lebarnya lama chord itu, tingginya jarak dari nada dasar, dan chord minor memakai warna kedua. Digambar `KC.strip.svg()` dari data `KC.brief`. Siluet juga jadi garis posisi lagu di pemutar. Tidak ada sampul, avatar, atau ikon pengganti.

Fotonya cuma dua benda asli, zirah yoroi dan katana. Tidak ada orang, wajah, ilustrasi, atau lambang.

## Warna

Terang itu putih dan biru, gelap itu hitam dan merah. Angka di bawah adalah kontras terhadap `--bg`, dihitung dengan rumus WCAG 2 pada 28 Desember 2026. Teks biasa butuh 4,5, teks besar dan tepi tombol butuh 3.

| Token | Terang | Kontras | Gelap | Kontras | Untuk |
|---|---|---|---|---|---|
| `--bg` | `#ffffff` |  | `#0c0c0d` |  | Latar halaman |
| `--panel` | `#ffffff` | 1,0 | `#17171a` | 1,0 | Isian dan dialog |
| `--ink` | `#10172b` | 17,8 | `#f4f2f2` | 17,5 | Teks, garis tebal, tombol garis |
| `--ink-2` | `#55607a` | 6,2 | `#aca8aa` | 8,3 | Teks kedua |
| `--line` | `#d5dceb` | 1,3 | `#313034` | 1,4 | Garis tipis |
| `--edge` | `#7f8aa6` | 3,4 | `#7a767c` | 4,3 | Tepi isian |
| `--field` | `#1746c7` | 7,6 | `#d8231c` | 3,8 | Bidang "sekarang", tombol utama |
| `--field-2` | `#0f359f` | 10,3 | `#b01a14` | 2,7 | Tombol utama saat ditunjuk |
| `--on-field` | `#ffffff` | 1,0 | `#ffffff` | 19,5 | Teks di atas `--field` |
| `--deep` | `#0e1a3f` | 16,9 | `#160405` | 1,0 | Tombol di atas `--field` |
| `--chord` | `#1746c7` | 7,6 | `#ff6257` | 6,6 | Nama chord, balok mayor |
| `--chord-2` | `#6c89dd` | 3,3 | `#b8443c` | 3,6 | Balok minor |
| `--rest` | `#d5dceb` | 1,3 | `#3a383d` | 1,6 | Siluet yang belum lewat |
| `--rest-2` | `#e6eaf4` | 1,2 | `#28272a` | 1,3 | Siluet minor yang belum lewat |
| `--now` | `#e6edff` | 1,1 | `#2b1314` | 1,1 | Latar baris aktif dan tombol ditunjuk |
| `--error` | `#b3261e` | 6,5 | `#ff9d94` | 9,7 | Pesan gagal |
| `--focus` | `#c2410c` | 5,1 | `#ffffff` | 19,5 | Garis fokus |

Pasangan yang sering dipakai

| Pasangan | Terang | Gelap |
|---|---|---|
| `--on-field` di atas `--field` | 7,6 | 5,0 |
| `--on-field` di atas `--field-2` | 10,3 | 6,9 |
| `--on-field` di atas `--deep` | 16,9 | 19,9 |
| `--ink` di atas `--now` | 15,1 | 15,6 |
| `--ink-2` di atas `--now` | 5,3 | 7,4 |
| `--chord` di atas `--now` | 6,5 | 5,9 |
| `--ink-2` di atas `--panel` | 6,2 | 7,6 |
| `--ink-2` di atas `--line` | 4,5 | 5,5 |
| `--bg` di atas `--ink` | 17,8 | 17,5 |
| `--error` di atas `--panel` | 6,5 | 8,9 |

Yang perlu diingat

- Di mode gelap `--field` cuma 3,8 di atas `--bg`. Cukup untuk bidang dan tombol, tidak cukup untuk teks. Teks merah memakai `--chord`.
- `--chord-2` dan `--edge` cuma untuk bentuk, garis, dan teks besar.
- `--line`, `--rest`, dan `--rest-2` tidak boleh jadi satu-satunya tanda sebuah tombol.
- Teks redup memakai `--ink-2`, bukan `opacity`.

## Huruf

| Token | Huruf | Untuk |
|---|---|---|
| `--big` | Dela Gothic One 400 | Judul halaman, h2, judul besar |
| `--name` | Barlow Condensed 700 | Nama chord dan angka musik |
| `--font` | Zen Kaku Gothic New 500, 700, 900 | Semua teks lain |
| `Tanda` | potongan DejaVu Sans | Cuma ♭ dan ♯ |

Skalanya

| Bagian | Ukuran |
|---|---|
| Judul beranda | sampai 9rem, mengikuti lebar layar, lebih kecil untuk Inggris dan Jepang |
| `.page-title` | 2.4 sampai 4.4rem |
| Judul lagu di halamannya | 1.6 sampai 2.8rem |
| `h2` | 1.5 sampai 2rem |
| Judul lagu di daftar | 1.3rem, tebal 900 |
| Teks | 1rem, tinggi baris 1.55 |
| Teks kecil | .9rem |
| Chord sekarang di halaman lagu | 5.25rem di layar lebar |
| Chord di lembar | 1.8 kali teks liriknya, sekitar 36px di ukuran biasa |

Angka yang berubah memakai `tabular-nums`. Isian minimal 16px supaya iPhone tidak memperbesar halaman.

## Komponen bersama

| Kelas | Isi |
|---|---|
| `.btn`, `.btn-main`, `.btn-small`, `.link` | Tombol teks bergaris bawah, tombol utama berbidang miring, ukuran 44px, tautan |
| `.icon` | Tombol ikon 44px, sekarang dipakai hati favorit |
| `.ask` | Isian dan tombolnya jadi satu, batasnya dipotong miring |
| `.field` | Isian formulir, label di atas dan satu garis di bawah, tanpa kotak |
| `.seg`, `.tabs`, `.pick`, `.step` | Pilihan pendek, tab, daftar pilihan panjang, naik turun angka |
| `.songs`, `.song-row` | Daftar lagu, dibuat `KC.ui.songRow` |
| `.strip` | Siluet |
| `.section-head` | Judul bagian dan tautannya di satu baris |
| `dialog`, `.dlg`, `.dlg-head` | Dialog, jadi lembar bawah di HP |
| `.toast` | Pesan singkat, bisa ada tombol batal |
| `.empty` | Daftar kosong |

Kepala, kaki, dan menu bahasa ditulis sekali di `scripts/pages.js`. Di bawah 560px tulisan namanya disembunyikan dan logonya saja yang tampil. Di bawah 760px tombol "Cari chord" di kepala hilang.

Pemisahnya garis, bukan kotak. Garis 3px warna tinta di atas daftar, garis 1px di antara baris. Sudutnya siku semua, tanpa bayangan.

## Keadaan

| Keadaan | Tampilan |
|---|---|
| Ditunjuk mouse | Garis bawah menebal, atau `--field-2` untuk tombol utama. Cuma di alat yang punya mouse |
| Ditekan | Tombol turun 1px |
| Fokus keyboard | Garis 3px `--focus`, jaraknya 2px |
| Dipilih | Bidang penuh ditambah `aria-pressed`, atau garis bawah tebal miring ditambah `aria-current` |
| Tidak bisa dipakai | Tombol utama jadi `--line` dengan teks `--ink-2` |
| Sedang memuat | Garis datar di tempat siluet, tingginya sama supaya halaman tidak melompat |
| Kosong | Satu kalimat dan satu langkah berikutnya |
| Gagal | Apa yang salah dan apa yang bisa dicoba, warna `--error` |

## Gerak

- Cuma untuk menjelaskan perubahan, 80 sampai 160 ms. Garis kemajuan boleh 250 ms.
- Yang digerakkan `transform`, `translate`, `clip-path`, atau warna.
- Sorotan ketukan dan chord berganti langsung, tanpa transisi.
- `prefers-reduced-motion` mematikan semuanya.

## Ukuran layar

Batasnya 760px, 560px, dan 350px. Halaman lagu punya batasnya sendiri di `css/song.css`. Dicek di 320, 390, 768, 844x390, 1440, dan 1920. Semua yang ditekan minimal 44px. Bagian atas dan bawah layar memakai `env(safe-area-inset-*)`.

## Tulisan

- Pendek dan santai, seperti teman yang main gitar.
- Tanpa tanda pisah panjang, tanpa pola "Label: isi", tanpa kata iklan.
- Tombol menyebut apa yang terjadi. Kalimat yang bisa dihapus tanpa kehilangan arti, dihapus.
- Tiap teks punya terjemahan Inggris dan Jepang di `js/i18n.js`.

## Tidak dipakai

Kartu berjajar, kotak membulat, pil, ikon rumah atau roda gigi bawaan, pilihan bawaan browser, label kecil di atas judul, bayangan, gradasi warna, ilustrasi samurai, lambang keluarga, ombak, dan kelopak bunga.

Daftar periksanya di `.claude/skills/anti-ai-slop-review/SKILL.md`.
