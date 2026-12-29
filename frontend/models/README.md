# Model

| File | Asal | Lisensi |
|---|---|---|
| `btc-chord-v1.onnx` | [BTC-ISMIR19](https://github.com/jayg996/BTC-ISMIR19), kosakata besar (170 label) | MIT, Jonggwon Park |
| `beat-this-small-v1.onnx` | [Beat This!](https://github.com/CPJKU/beat_this) `small0`, potongan 1000 frame | MIT, Institute of Computational Perception, JKU Linz |
| `basic-pitch-v1.onnx` | [Basic Pitch](https://github.com/spotify/basic-pitch) | Apache-2.0, Spotify |

| `spleeter-vocals-v1.onnx` | [Spleeter](https://github.com/deezer/spleeter) 2stems, bagian vokal saja, fp16, dari [sherpa-onnx](https://huggingface.co/csukuangfj/sherpa-onnx-spleeter-2stems-fp16) | MIT, Deezer SA |

`spleeter-vocals-v1.onnx` (20 MB) hanya diunduh perangkat yang kuat, lihat `canSplit` di `js/detect.js`. Dilatih untuk 44,1 kHz dengan jendela 4096, tapi suara 22,05 kHz dengan jendela 2048 memberi bin yang sama asal magnitudonya dikali dua.

Dua yang pertama hanya diubah formatnya ke ONNX. Nama file ikut naik versi kalau isinya berubah, karena disimpan lama di cache browser.

Transkrip lirik memakai `onnx-community/whisper-base_timestamped` (MIT, OpenAI). Modelnya diambil browser langsung dari Hugging Face saat tombolnya ditekan, jadi tidak ada di repo ini.
