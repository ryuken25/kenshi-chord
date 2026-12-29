# Daftar aset

Setiap file di `assets/` ada di sini. File baru ditambahkan bersama barisnya. Aturannya ada di `.claude/skills/original-asset-direction/SKILL.md`.

## Foto

Dua benda dari The Metropolitan Museum of Art, New York. Data museum dicek 28 Desember 2026 lewat API resminya, dan dua-duanya bertanda `isPublicDomain: true`. Foto di sini sudah dibandingkan dengan foto museum dan bendanya sama. Latarnya dihapus dan ukurannya diperkecil.

| Benda | Nomor | Umur | Catatan museum | Foto asal |
|---|---|---|---|---|
| Zirah yoroi | [23025](https://www.metmuseum.org/art/collection/search/23025), 28.60.1a–s | awal abad 14 sampai awal abad 15 | Fletcher Fund, 1928 | DT305413 |
| Katana dan sarungnya | [24630](https://www.metmuseum.org/art/collection/search/24630), 36.120.417a, b | bilah 1440, sarung akhir abad 18 | The Howard Mansfield Collection, Gift of Howard Mansfield, 1936 | DT306021 |

| File | Ukuran | Berat | Dipakai di |
|---|---|---|---|
| `zirah-atas.webp` | 960 x 1260 | 156 KB | Beranda, bagian atas zirah |
| `zirah-atas-sm.webp` | 520 x 682 | 57 KB | Beranda di layar kecil |
| `katana.webp` | 1400 x 163 | 28 KB | Beranda, dan garis kemajuan saat lagu dibaca (`.draw`) |
| `katana-sm.webp` | 800 x 93 | 12 KB | Beranda di layar kecil |

Sumbernya disebut di kaki semua halaman, lewat `scripts/pages.js`.

## Gambar buatan sendiri

| File | Ukuran | Berat | Dipakai di |
|---|---|---|---|
| `favicon.svg` | vektor | 0,3 KB | Ikon tab |
| `icon-180.png` | 180 x 180 | 1,4 KB | Ikon layar utama iPhone |
| `icon-192.png` | 192 x 192 | 1,5 KB | `site.webmanifest` |
| `icon-512.png` | 512 x 512 | 4,2 KB | `site.webmanifest` |
| `og.png` | 1200 x 630 | 84 KB | Gambar saat link dibagikan. Isinya huruf Dela Gothic One, dua foto di atas, dan siluet lagu |

Logo K di kepala halaman ditulis langsung sebagai SVG di `scripts/pages.js`. Siluet lagu dan diagram chord tidak punya file, semuanya digambar dari data oleh `js/strip.js` dan `js/chord-diagram.js`.

## Huruf

Semua disimpan sendiri dan cuma berisi huruf Latin. Huruf Jepang dari keluarga yang sama diambil dari Google Fonts kalau halamannya memang memuat teks Jepang (`js/page.js`).

| File | Berat | Dipakai untuk | Lisensi |
|---|---|---|---|
| `fonts/DelaGothicOne-400-latin.woff2` | 13,5 KB | Judul, `--big` | SIL OFL 1.1, `fonts/OFL-DelaGothicOne.txt` |
| `fonts/ZenKakuGothicNew-500-latin.woff2` | 9,4 KB | Teks, `--font` | SIL OFL 1.1, `fonts/OFL-ZenKakuGothicNew.txt` |
| `fonts/ZenKakuGothicNew-700-latin.woff2` | 9,5 KB | Teks tebal | sama |
| `fonts/ZenKakuGothicNew-900-latin.woff2` | 9,3 KB | Judul lagu di daftar | sama |
| `fonts/BarlowCondensed-700-latin.woff2` | 21,9 KB | Nama chord, `--name` | SIL OFL 1.1, `fonts/OFL-BarlowCondensed.txt` |
| `tanda.woff2` | 3,9 KB | Cuma ♭ dan ♯, potongan DejaVu Sans 2.37 | Lisensi Bitstream Vera dan Arev, `fonts/LICENSE-DejaVu.txt` |

Teks OFL disalin 28 Desember 2026 dari repo resmi `google/fonts`, folder `ofl/delagothicone`, `ofl/zenkakugothicnew`, dan `ofl/barlowcondensed`. Lisensi DejaVu dari repo resmi `dejavu-fonts/dejavu-fonts`. DejaVu bukan OFL, tapi boleh dipakai dan disebarkan asal teks lisensinya ikut.

## Model

Empat model ONNX ada di `models/`, termasuk pemisah vokal Spleeter dari Deezer (MIT, 20 MB, hanya diunduh perangkat yang kuat). Asal dan lisensinya di `models/README.md`.

## Suara

Tidak ada file suara. Semuanya dibunyikan synth di `js/player.js`.
