# Model

| File | Asal | Lisensi |
|---|---|---|
| `btc-chord-v1.onnx` | [BTC-ISMIR19](https://github.com/jayg996/BTC-ISMIR19), kosakata besar (170 label) | MIT, Jonggwon Park |
| `beat-this-small-v1.onnx` | [Beat This!](https://github.com/CPJKU/beat_this) `small0`, potongan 1000 frame | MIT, Institute of Computational Perception, JKU Linz |
| `basic-pitch-v1.onnx` | [Basic Pitch](https://github.com/spotify/basic-pitch) | Apache-2.0, Spotify |

Dua yang pertama hanya diubah formatnya ke ONNX. Nama file ikut naik versi kalau isinya berubah, karena disimpan lama di cache browser.

Transkrip lirik memakai `onnx-community/whisper-base_timestamped` (MIT, OpenAI). Modelnya diambil browser langsung dari Hugging Face saat tombolnya ditekan, jadi tidak ada di repo ini.
