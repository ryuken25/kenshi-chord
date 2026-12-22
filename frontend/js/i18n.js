/* =================================================================
   KENSHICHORD — I18N
   Teks aslinya bahasa Indonesia dan sekaligus jadi kuncinya.
   say("Tutup") → "Close" atau "閉じる". Baris baru cukup ditambah di ROWS.
   Tidak menyentuh DOM saat dimuat di Node, jadi bisa dites.
   ================================================================= */

(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.KC = root.KC || {};
    root.KC.i18n = api;
    root.KC.say = api.say;
    api.start();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // [Indonesia, Inggris, Jepang]
  const ROWS = [
    // Kepala, kaki, dan beranda
    ["Kenshi Chord, cari chord dari YouTube atau file lagu", "Kenshi Chord, find chords from YouTube or a song file", "Kenshi Chord YouTubeや曲ファイルからコード検索"],
    ["Tempel link YouTube atau pilih file lagu, lalu Kenshi Chord menuliskan chord, ketukan, dan liriknya. Semua dihitung di perangkatmu.", "Paste a YouTube link or pick a song file, and Kenshi Chord writes out the chords, beats and lyrics. Everything runs on your device.", "YouTubeリンクを貼るか曲ファイルを選ぶと、コードと拍と歌詞を書き出します。計算はすべてお使いの端末で行います。"],
    ["Koleksi chord, Kenshi Chord", "Chord library, Kenshi Chord", "コード一覧 Kenshi Chord"],
    ["Kumpulan lembar chord yang sudah dibuat di Kenshi Chord.", "Chord sheets made with Kenshi Chord.", "Kenshi Chordで作られたコード譜の一覧です。"],
    ["Lembar chord, Kenshi Chord", "Chord sheet, Kenshi Chord", "コード譜 Kenshi Chord"],
    ["Lembar chord yang jalan bareng lagunya.", "A chord sheet that moves along with the song.", "曲に合わせて進むコード譜です。"],
    ["Kenshi Chord, ke beranda", "Kenshi Chord, go to the home page", "Kenshi Chord トップへ"],
    ["Utama", "Main", "メイン"],
    ["Cari chord", "Find chords", "コード検索"],
    ["Koleksi", "Library", "一覧"],
    ["Bahasa", "Language", "言語"],
    ["Gelap", "Dark", "ダーク"],
    ["Terang", "Light", "ライト"],
    ["Ganti ke mode gelap", "Switch to dark mode", "ダークモードにする"],
    ["Ganti ke mode terang", "Switch to light mode", "ライトモードにする"],
    ["Mau main lagu apa?", "What do you want to play?", "何の曲を弾く？"],
    ["Link YouTube atau judul lagu", "YouTube link or song title", "YouTubeリンクまたは曲名"],
    ["Tempel link YouTube atau tulis judul", "Paste a YouTube link or type a title", "YouTubeリンクか曲名を入力"],
    ["Atau", "Or", "または"],
    ["pilih file lagu", "pick a song file", "曲ファイルを選ぶ"],
    ["dan", "and", "か、"],
    ["dengarkan lewat mikrofon", "listen through the microphone", "マイクで聞き取る"],
    [". Lagunya dibaca di perangkatmu dan tidak disimpan.", ". The song is read on your device and never stored.", "。曲は端末の中だけで読み取り、保存しません。"],
    ["Zirah samurai dari abad ke-14, helmnya kosong dan bertanduk panjang", "Samurai armour from the 14th century, with an empty helmet and long horns", "14世紀の侍の鎧。空の兜に長い鍬形がついている"],
    ["Katana di dalam sarung hitam", "A katana in a black scabbard", "黒い鞘に入った刀"],
    ["Baru masuk", "Just added", "新着"],
    ["Lihat semua", "See all", "すべて見る"],
    ["Memuat koleksi", "Loading the library", "一覧を読み込み中"],
    ["Latihan", "Practice", "練習"],
    ["Tiga putaran chord pendek untuk memanaskan jari. Temponya bisa dipelankan.", "Three short chord loops to warm up your fingers. You can slow them down.", "指ならし用の短いコード進行が3つ。テンポは落とせます。"],
    ["Kenshi Chord memakai model terbuka BTC-ISMIR19, Beat This!, Basic Pitch, dan Whisper. Lirik dicari di LRCLIB. Chord dan melodi dibuat otomatis, jadi tetap percaya telingamu kalau ada yang terdengar beda.", "Kenshi Chord uses the open models BTC-ISMIR19, Beat This!, Basic Pitch and Whisper. Lyrics come from LRCLIB. Chords and melody are detected automatically, so trust your ears if something sounds off.", "Kenshi Chordは公開モデルのBTC-ISMIR19、Beat This!、Basic Pitch、Whisperを使っています。歌詞はLRCLIBから探します。コードとメロディは自動検出なので、違うと感じたら自分の耳を信じてください。"],
    ["Foto", "Photos of the", "写真は"],
    ["zirah yoroi", "yoroi armour", "鎧"],
    ["katana", "katana", "刀"],
    ["dari The Metropolitan Museum of Art, domain publik.", "from The Metropolitan Museum of Art, public domain.", "、メトロポリタン美術館所蔵、パブリックドメイン。"],
    ["Koleksi masih kosong. Lagumu bisa jadi yang pertama.", "The library is still empty. Your song could be the first.", "まだ曲がありません。最初の1曲をどうぞ。"],
    ["Penyanyi belum diisi", "Artist not filled in", "アーティスト未入力"],

    // Koleksi
    ["Koleksi chord", "Chord library", "コード一覧"],
    ["Cari judul atau penyanyi", "Search by title or artist", "曲名かアーティストで検索"],
    ["Urutkan", "Sort", "並べ替え"],
    ["Terbaru", "Newest", "新しい順"],
    ["Judul A sampai Z", "Title A to Z", "曲名順"],
    ["Tempo paling pelan", "Slowest tempo", "テンポが遅い順"],
    ["Muat lagi", "Load more", "もっと見る"],
    ["{n} lagu", "{n} songs", "{n}曲"],
    ["Belum ada lagu yang cocok. Tekan Cari chord untuk membuatnya dari link YouTube atau file.", "No matching songs yet. Press Find chords to make one from a YouTube link or a file.", "該当する曲がまだありません。コード検索を押すと、YouTubeリンクかファイルから作れます。"],
    ["Koleksi masih kosong.", "The library is still empty.", "まだ曲がありません。"],
    ["{n} mayor", "{n} major", "{n}メジャー"],
    ["{n} minor", "{n} minor", "{n}マイナー"],
    // Dari database, untuk lagu domain publik
    ["Lagu tradisional Amerika", "American traditional", "アメリカ民謡"],
    ["Lagu tradisional Skotlandia", "Scottish traditional", "スコットランド民謡"],
    ["Lagu Natal tradisional", "Traditional Christmas carol", "クリスマスキャロル"],
    ["Lagu rakyat Jepang", "Japanese folk song", "日本古謡"],
    ["Lagu tradisional", "Traditional", "民謡"],
    ["Lirik John Newton, 1779. Lagu New Britain, 1829.", "Words by John Newton, 1779. Tune New Britain, 1829.", "作詞ジョン・ニュートン、1779年。曲ニュー・ブリテン、1829年。"],
    ["Lirik Robert Burns, 1788.", "Words by Robert Burns, 1788.", "作詞ロバート・バーンズ、1788年。"],
    ["Lagu rakyat, lirik versi tradisional.", "Folk song, traditional words.", "民謡、伝承の歌詞。"],
    ["Lagu rakyat zaman Edo, lirik versi 1888.", "Folk song from the Edo period, words from the 1888 version.", "江戸時代の歌、歌詞は1888年版。"],
    ["Lagu Franz Gruber, 1818. Lirik Inggris John Freeman Young, 1859.", "Tune by Franz Gruber, 1818. English words by John Freeman Young, 1859.", "作曲フランツ・グルーバー、1818年。英語詞ジョン・フリーマン・ヤング、1859年。"],

    // Cari chord
    ["Tutup", "Close", "閉じる"],
    ["Link YouTube", "YouTube link", "YouTubeリンク"],
    ["Tempel link YouTube", "Paste a YouTube link", "YouTubeリンクを貼る"],
    ["Buka", "Open", "開く"],
    ["Pilih file lagu", "Pick a song file", "曲ファイルを選ぶ"],
    ["MP3, M4A, WAV, OGG, atau FLAC sampai 15 menit", "MP3, M4A, WAV, OGG or FLAC, up to 15 minutes", "MP3、M4A、WAV、OGG、FLAC、15分まで"],
    ["Dengarkan lewat mikrofon", "Listen through the microphone", "マイクで聞き取る"],
    ["Putar dan dengarkan", "Play and listen", "再生して聞き取る"],
    ["Pilih file lagunya", "Pick the song file", "曲ファイルを選ぶ"],
    ["Suara YouTube tidak bisa diambil langsung oleh situs lain. Jadi videonya diputar sampai habis dan didengar lewat mikrofonmu. Pakai speaker, jangan earphone. Kalau punya filenya, hasilnya lebih cepat dan lebih rapi.", "Other sites can't take the sound from YouTube directly. So the video plays to the end and your microphone listens to it. Use speakers, not earphones. If you have the file, it's faster and cleaner.", "YouTubeの音声はほかのサイトから直接取り出せません。そのため動画を最後まで再生し、マイクで聞き取ります。イヤホンではなくスピーカーを使ってください。ファイルがあれば、そのほうが速くてきれいです。"],
    ["Mencari lirik", "Looking for lyrics", "歌詞を検索中"],
    ["Judul lagu", "Song title", "曲名"],
    ["Penyanyi", "Artist", "アーティスト"],
    ["Cari liriknya lagi", "Search lyrics again", "歌詞をもう一度探す"],
    ["Versi lirik", "Lyrics version", "歌詞のバージョン"],
    ["Geser lirik", "Shift lyrics", "歌詞のずれ"],
    ["Lirik lebih cepat", "Lyrics earlier", "歌詞を早く"],
    ["Lirik lebih lambat", "Lyrics later", "歌詞を遅く"],
    ["{n} dtk", "{n} s", "{n}秒"],
    ["Lirik", "Lyrics", "歌詞"],
    ["Lagunya belum terdengar. Pakai speaker dan naikkan volumenya.", "I can't hear the song yet. Use speakers and turn up the volume.", "まだ曲が聞こえません。スピーカーを使い、音量を上げてください。"],
    ["Selesai", "Done", "完了"],
    ["Batal", "Cancel", "キャンセル"],
    ["Kemajuan", "Progress", "進み具合"],
    ["Dicari setelah chordnya selesai.", "I'll look for them once the chords are done.", "コードができたら探します。"],
    ["Tempel lirik", "Paste lyrics", "歌詞を貼る"],
    ["Bahasa lagu", "Song language", "曲の言語"],
    ["Indonesia", "Indonesian", "インドネシア語"],
    ["Inggris", "English", "英語"],
    ["Jepang", "Japanese", "日本語"],
    ["Korea", "Korean", "韓国語"],
    ["Melayu", "Malay", "マレー語"],
    ["Jawa", "Javanese", "ジャワ語"],
    ["Dengarkan vokalnya", "Listen to the vocals", "ボーカルを聞き取る"],
    ["Bukan yang ini, pakai lirik sendiri", "Not these, use my own lyrics", "これではないので自分の歌詞を使う"],
    ["Judul, chord, dan melodi tampil di koleksi umum. File lagunya langsung dibuang.", "The title, chords and melody appear in the public library. The song file is thrown away right after.", "曲名とコードとメロディは公開の一覧に載ります。曲ファイルはすぐに破棄します。"],
    ["Simpan dan buka", "Save and open", "保存して開く"],
    ["Mulai lagi", "Start over", "やり直す"],
    ["Menyimpan", "Saving", "保存中"],
    ["Hasilnya belum disimpan. Tekan tutup sekali lagi untuk membuangnya.", "The result isn't saved yet. Press close again to throw it away.", "まだ保存されていません。破棄するにはもう一度閉じるを押してください。"],
    ["Mengunduh model chord, cukup sekali", "Downloading the chord model, only once", "コードのモデルをダウンロード中。初回だけです"],
    ["Membaca lagunya", "Reading the song", "曲を読み込み中"],
    ["Mendengarkan chord, ketukan, dan melodi", "Listening for chords, beats and melody", "コードと拍とメロディを聞き取り中"],
    ["Selesai. Ada {n} chord berbeda dan {m} nada melodi.", "Done. Found {n} different chords and {m} melody notes.", "完了。コード{n}種類とメロディ{m}音が見つかりました。"],
    ["Chordnya gagal dibaca. Coba lagi, atau pakai browser versi terbaru.", "The chords couldn't be read. Try again, or use a newer browser.", "コードを読み取れませんでした。もう一度試すか、新しいブラウザを使ってください。"],
    ["Filenya terlalu besar. Batasnya 300 MB.", "The file is too big. The limit is 300 MB.", "ファイルが大きすぎます。300MBまでです。"],
    ["Filenya gagal dibaca. Coba pilih lagi.", "The file couldn't be read. Try picking it again.", "ファイルを読み込めませんでした。もう一度選んでください。"],
    ["Ketemu, {a} oleh {b}.", "Found {a} by {b}.", "{b}の「{a}」が見つかりました。"],
    ["Tempel teks liriknya di sini.", "Paste the lyrics here.", "ここに歌詞を貼ってください。"],
    ["Berhenti", "Stop", "停止"],
    ["Menyiapkan pendengar lirik, cukup sekali. {n}% dari 77 MB", "Getting the lyrics listener, only once. {n}% of 77 MB", "歌詞の聞き取りを準備中。初回だけです。77MBの{n}%"],
    ["Lewati", "Skip", "スキップ"],
    ["Tempel teks liriknya di sini. Waktunya dipaskan otomatis.", "Paste the lyrics here. The timing is matched for you.", "ここに歌詞を貼ってください。時間は自動で合わせます。"],
    ["Tebak dari suaranya", "Guess from the sound", "音から推測する"],
    ["Isi judul dan penyanyinya, nanti liriknya dicari otomatis.", "Fill in the title and artist and the lyrics are looked up for you.", "曲名とアーティストを入れると、歌詞を自動で探します。"],
    ["Teksnya ketemu. Waktunya dipaskan begitu kamu simpan.", "Found the text. The timing is matched when you save.", "歌詞が見つかりました。保存すると時間を合わせます。"],
    ["Liriknya belum ketemu. Tempel teksnya, atau simpan saja tanpa lirik.", "No lyrics found. Paste the text, or just save without lyrics.", "歌詞が見つかりません。貼り付けるか、歌詞なしで保存してください。"],
    ["Vokalnya kurang jelas. Liriknya tetap dipakai, dan bisa kamu paskan di halaman lagunya.", "The vocals aren't clear enough. The lyrics are still used, and you can line them up on the song page.", "ボーカルがはっきりしません。歌詞はそのまま使い、曲のページで合わせられます。"],
    ["Liriknya sudah pas dengan lagumu.", "The lyrics now fit your song.", "歌詞が曲と合いました。"],
    ["Ini tebakan dari suaranya. Betulkan yang salah, lalu simpan.", "This is a guess from the sound. Fix what's wrong, then save.", "音から推測した歌詞です。間違いを直して保存してください。"],
    ["Pendengarnya gagal jalan di perangkat ini. Chord dan liriknya tetap bisa disimpan.", "Listening didn't work on this device. You can still save the chords and lyrics.", "この端末では聞き取りが動きませんでした。コードと歌詞は保存できます。"],
    ["Dilewati. Liriknya bisa kamu paskan nanti di halaman lagunya.", "Skipped. You can line up the lyrics later on the song page.", "スキップしました。あとで曲のページで合わせられます。"],
    ["Disimpan begitu liriknya pas", "Saving once the lyrics fit", "歌詞が合ったら保存します"],
    ["Lirik ini dari versi {n}, lagumu {m}. Pilih file lagunya, nanti dipaskan otomatis.", "These lyrics are from the {n} version, yours is {m}. Pick the song file and they're matched for you.", "この歌詞は{n}のバージョンのもので、この曲は{m}です。曲ファイルを選ぶと自動で合わせます。"],
    ["Liriknya meleset? Pilih file lagunya, nanti dipaskan otomatis.", "Lyrics off? Pick the song file and they're matched for you.", "歌詞がずれていますか？曲ファイルを選ぶと自動で合わせます。"],
    ["Liriknya sudah pas dengan lagumu, sampai ke tiap katanya.", "The lyrics now fit your song, word by word.", "歌詞が言葉ごとに曲と合いました。"],
    ["Vokalnya kurang jelas untuk dicocokkan. Coba paskan sendiri.", "The vocals aren't clear enough to match. Try lining it up yourself.", "ボーカルがはっきりせず合わせられませんでした。自分で合わせてみてください。"],
    ["Mendengarkan vokal, {n} dari {m} bagian selesai", "Listening to the vocals, {n} of {m} parts done", "ボーカルを聞き取り中、{m}個中{n}個が完了"],
    ["Menyiapkan model lirik", "Getting the lyrics model ready", "歌詞のモデルを準備中"],
    ["Paskan sendiri", "Line it up myself", "自分で合わせる"],
    ["File lagu untuk mencocokkan lirik", "Song file for matching the lyrics", "歌詞を合わせるための曲ファイル"],
    ["Panjang file ini beda dengan lagunya. Pilih file yang sama dengan waktu menyimpan.", "This file's length differs from the song. Pick the same file you saved it from.", "ファイルの長さが曲と違います。保存したときと同じファイルを選んでください。"],
    ["Dihentikan.", "Stopped.", "停止しました。"],
    ["Model liriknya gagal jalan di perangkat ini. Coba paskan sendiri.", "The lyrics model couldn't run on this device. Try lining it up yourself.", "この端末では歌詞のモデルが動きませんでした。自分で合わせてみてください。"],
    ["Putar lagunya, lalu pencet baris yang sedang dinyanyikan.", "Play the song, then press the line being sung.", "曲を再生して、いま歌っている行を押してください。"],
    ["Lirik digeser {n} dtk", "Lyrics moved {n} s", "歌詞を{n}秒ずらしました"],
    ["Tidak ada vokal yang terdengar jelas.", "No clear vocals were heard.", "はっきり聞こえるボーカルがありませんでした。"],
    ["Isi judul lagunya dulu.", "Fill in the song title first.", "先に曲名を入れてください。"],
    ["Link YouTube-nya belum benar. Contohnya https://youtu.be/ diikuti kode videonya.", "That YouTube link doesn't look right. It should be like https://youtu.be/ followed by the video code.", "YouTubeリンクが正しくありません。https://youtu.be/ のあとに動画のコードが続く形です。"],
    ["Membuka videonya", "Opening the video", "動画を開いています"],
    ["Chord lagu ini belum ada di koleksi. Pilih cara membuatnya.", "This song's chords aren't in the library yet. Choose how to make them.", "この曲のコードはまだありません。作り方を選んでください。"],
    ["Buka di YouTube", "Open on YouTube", "YouTubeで開く"],
    ["Pemilik video ini tidak mengizinkan diputar di situs lain. Buka di YouTube, lalu kembali ke sini dan tekan dengarkan.", "The owner of this video doesn't allow it to play on other sites. Open it on YouTube, then come back here and press listen.", "この動画はほかのサイトでの再生が許可されていません。YouTubeで開いてから、ここに戻って聞き取るを押してください。"],
    ["Isi judul dan penyanyinya supaya liriknya bisa dicari.", "Fill in the title and artist to search for lyrics.", "曲名とアーティストを入れると歌詞を探せます。"],
    ["Teksnya ada, tapi belum bertanda waktu.", "The text is there, but it has no timing yet.", "歌詞はありますが、時間の情報がありません。"],
    ["Liriknya belum ketemu. Coba betulkan judul atau penyanyinya.", "No lyrics found. Try correcting the title or artist.", "歌詞が見つかりません。曲名かアーティストを直してみてください。"],
    ["Lirik dari LRCLIB. Panjang lagunya beda dengan video ini, jadi mungkin perlu digeser.", "Lyrics from LRCLIB. The song length differs from this video, so you may need to shift them.", "歌詞はLRCLIBより。曲の長さが動画と違うので、ずらす必要があるかもしれません。"],
    ["Lirik dari LRCLIB. Pencet barisnya untuk loncat ke sana.", "Lyrics from LRCLIB. Press a line to jump there.", "歌詞はLRCLIBより。行を押すとそこへ飛びます。"],
    ["Mikrofonnya belum diizinkan atau tidak ada. Kamu masih bisa memilih file lagunya.", "The microphone isn't allowed or isn't there. You can still pick the song file.", "マイクが許可されていないか、見つかりません。曲ファイルを選ぶこともできます。"],
    ["Biarkan videonya jalan sampai habis. Selesainya otomatis, atau tekan selesai kalau sudah cukup. Kalau belum jalan, tekan putar di videonya.", "Let the video play to the end. It finishes by itself, or press done when you have enough. If it isn't playing, press play on the video.", "動画を最後まで再生してください。自動で終わります。途中でよければ完了を押してください。始まらないときは動画の再生ボタンを押してください。"],
    ["Putar lagunya di dekat mikrofon. Tekan selesai kalau lagunya sudah habis.", "Play the song near the microphone. Press done when it ends.", "マイクの近くで曲を流してください。終わったら完了を押してください。"],
    ["Videonya belum jalan. Tekan putar di videonya dulu.", "The video isn't playing yet. Press play on the video first.", "動画がまだ始まっていません。先に動画の再生ボタンを押してください。"],

    // Halaman lagu
    ["Memuat lagu", "Loading the song", "曲を読み込み中"],
    ["Lagu ini tidak ada", "This song doesn't exist", "この曲はありません"],
    ["Lagunya gagal dimuat", "The song couldn't be loaded", "曲を読み込めませんでした"],
    ["Mungkin sudah dihapus.", "It may have been deleted.", "削除された可能性があります。"],
    ["Buka koleksi", "Open the library", "一覧を開く"],
    ["Pilih file", "Pick a file", "ファイルを選ぶ"],
    ["Lembar chord", "Chord sheet", "コード譜"],
    ["Bentuk chord", "Chord shapes", "コードの押さえ方"],
    ["Alat musik", "Instrument", "楽器"],
    ["Gitar", "Guitar", "ギター"],
    ["Ukulele", "Ukulele", "ウクレレ"],
    ["Piano", "Piano", "ピアノ"],
    ["Nada dasar", "Key", "キー"],
    ["Tempo", "Tempo", "テンポ"],
    ["Birama", "Time", "拍子"],
    ["Capo", "Capo", "カポ"],
    ["fret {n}", "fret {n}", "{n}フレット"],
    ["Lagu ini disimpan sebelum ada fitur melodi. Pilih lagi file yang sama lewat Cari chord supaya melodinya ikut.", "This song was saved before melodies existed. Pick the same file again with Find chords to add the melody.", "この曲はメロディ機能ができる前に保存されました。コード検索で同じファイルをもう一度選ぶと、メロディが加わります。"],
    ["{e} Dimainkan dengan synth saja.", "{e} Playing with the synth instead.", "{e} 代わりにシンセで演奏します。"],
    ["Mainkan", "Play", "再生"],
    ["Jeda", "Pause", "一時停止"],
    ["Posisi lagu", "Song position", "曲の位置"],
    ["Transpose", "Transpose", "移調"],
    ["Nada", "Key", "キー"],
    ["Turun setengah nada", "Down a semitone", "半音下げる"],
    ["Naik setengah nada", "Up a semitone", "半音上げる"],
    ["Mode", "Mode", "モード"],
    ["Mode main", "Play mode", "演奏モード"],
    ["Mode main, sekarang {n}", "Play mode, now {n}", "演奏モード、現在は{n}"],
    ["Ulangi", "Loop", "リピート"],
    ["Sampai sini", "To here", "ここまで"],
    ["Stop", "Stop", "解除"],
    ["Atur", "Settings", "設定"],
    ["Band", "Band", "バンド"],
    ["Melodi dan chord dimainkan bareng", "Melody and chords together", "メロディとコードを一緒に"],
    ["Melodi", "Melody", "メロディ"],
    ["Cuma melodinya, chordnya kamu yang main", "Just the melody, you play the chords", "メロディだけ。コードはあなたが弾く"],
    ["Iringan", "Backing", "伴奏"],
    ["Chord dan taiko, kamu yang nyanyi", "Chords and taiko, you sing", "コードと太鼓。歌うのはあなた"],
    ["Metronom", "Metronome", "メトロノーム"],
    ["Cuma ketukan, sisanya kamu", "Just the beat, the rest is you", "拍だけ。あとはあなた次第"],
    ["Senyap", "Silent", "消音"],
    ["Lembarnya jalan tanpa suara", "The sheet moves without sound", "音なしで譜面だけ進む"],
    ["Video", "Video", "動画"],
    ["Video YouTube", "YouTube video", "YouTube動画"],
    ["Lagu aslinya dari videonya, chord tetap jalan", "The original song from the video, chords still follow", "動画の原曲に合わせてコードが進む"],
    ["Tambah metronom", "Add metronome", "メトロノームを足す"],
    ["Bisa dipakai di mode mana saja", "Works in any mode", "どのモードでも使えます"],
    ["Hitungan masuk", "Count-in", "カウントイン"],
    ["Satu bar hitungan sebelum lagunya jalan", "One bar of counting before the song starts", "曲の前に1小節数えます"],
    ["Suara melodi", "Melody sound", "メロディの音"],
    ["Suling", "Flute", "笛"],
    ["Nyala", "On", "オン"],
    ["Mati", "Off", "オフ"],
    ["Bagiannya mulai dari sini. Tekan lagi di ujung bagiannya.", "The loop starts here. Press again where it should end.", "ここから始めます。終わりの場所でもう一度押してください。"],
    ["Bagian ini diulang terus.", "This part keeps looping.", "この部分を繰り返します。"],
    ["Sekarang", "Now", "いま"],
    ["Berikutnya", "Next", "つぎ"],
    ["Bentuk sebelumnya", "Previous shape", "前の押さえ方"],
    ["Bentuk berikutnya", "Next shape", "次の押さえ方"],
    ["Dengar", "Listen", "聞く"],
    ["Posisi {n} dari {m}", "Position {n} of {m}", "ポジション {n}/{m}"],
    ["Balikan {n} dari {m}", "Inversion {n} of {m}", "転回形 {n}/{m}"],
    ["{n} {q}, nadanya {x}", "{n} {q}, notes {x}", "{n} {q}、構成音 {x}"],
    ["mayor", "major", "メジャー"],
    ["mayor 6", "major 6", "メジャー6"],
    ["mayor 7", "major 7", "メジャー7"],
    ["minor mayor 7", "minor major 7", "マイナーメジャー7"],
    ["minor 7 mol 5", "minor 7 flat 5", "マイナー7フラット5"],
    ["Browser menahan suaranya. Tekan sekali lagi.", "The browser blocked the sound. Press once more.", "ブラウザが音を止めました。もう一度押してください。"],
    ["Browser menolak memutar lagunya. Tekan sekali lagi.", "The browser refused to play the song. Press once more.", "ブラウザが再生を止めました。もう一度押してください。"],

    // Atur
    ["Atur tampilan", "Settings", "設定"],
    ["Kecepatan lagu", "Song speed", "曲の速さ"],
    ["Fret {n}", "Fret {n}", "{n}フレット"],
    ["Tidak", "None", "なし"],
    ["Paling gampang dengan capo di fret {n}", "Easiest with a capo on fret {n}", "{n}フレットにカポをつけると一番簡単"],
    ["Tanpa capo sudah paling gampang", "Already easiest without a capo", "カポなしが一番簡単"],
    ["Chord sederhana", "Simple chords", "簡単なコード"],
    ["G7 jadi G, Am7 jadi Am", "G7 becomes G, Am7 becomes Am", "G7はG、Am7はAmに"],
    ["Tampilkan chord", "Show chords", "コードを表示"],
    ["Huruf Jepang", "Japanese text", "日本語の表示"],
    ["Kanji", "Kanji", "漢字"],
    ["Keduanya", "Both", "両方"],
    ["Romaji", "Romaji", "ローマ字"],
    ["Ukuran tulisan", "Text size", "文字の大きさ"],
    ["Gulir otomatis", "Auto scroll", "自動スクロール"],
    ["Kalau lirik lebih cepat dari lagunya, tekan tambah", "If the lyrics run ahead of the song, press plus", "歌詞が曲より早いときはプラスを押す"],
    ["Geser video", "Shift video", "動画のずれ"],
    ["Kalau video punya pembuka tambahan, tekan tambah", "If the video has an extra intro, press plus", "動画に余分な前奏があるときはプラスを押す"],
    ["{n} kurang", "{n} down", "{n}を減らす"],
    ["{n} tambah", "{n} up", "{n}を増やす"],
    ["Videonya dipakai sebagai pemutar untuk orang lain.", "Other people can use the video as the player.", "ほかの人もこの動画で再生できます。"],
    ["Simpan perubahan", "Save changes", "変更を保存"],
    ["Hapus lagu", "Delete song", "曲を削除"],
    ["Tekan lagi untuk menghapus", "Press again to delete", "もう一度押すと削除"],
    ["Link YouTube-nya belum benar.", "That YouTube link doesn't look right.", "YouTubeリンクが正しくありません。"],
    ["Perubahan tersimpan", "Changes saved", "変更を保存しました"],

    // Lirik di halaman lagu
    ["Judul", "Title", "曲名"],
    ["Cari lirik", "Search lyrics", "歌詞を探す"],
    ["Tulis atau tempel lirik sendiri", "Write or paste your own lyrics", "自分で歌詞を書く、貼る"],
    ["Teks lirik", "Lyrics text", "歌詞"],
    ["Satu baris lirik per baris", "One lyric line per line", "1行に1フレーズ"],
    ["Simpan lirik", "Save lyrics", "歌詞を保存"],
    ["Ketuk waktu tiap baris", "Tap the timing of each line", "行ごとにタップして時間を合わせる"],
    ["Tersimpan di database, tapi cuma kamu yang bisa melihatnya.", "Stored in the database, but only you can see them.", "データベースに保存されますが、見られるのはあなただけです。"],
    ["Tersimpan di perangkat ini saja, karena lagu ini disimpan orang lain.", "Stored on this device only, because someone else saved this song.", "この曲はほかの人が保存したので、この端末だけに保存されます。"],
    ["Lirik lagu ini sudah terpasang dari sumber domain publik.", "This song already has public domain lyrics.", "この曲にはパブリックドメインの歌詞が入っています。"],
    ["Isi judulnya dulu.", "Fill in the title first.", "先に曲名を入れてください。"],
    ["Mencari di LRCLIB", "Searching LRCLIB", "LRCLIBで検索中"],
    ["Pilih yang panjangnya paling dekat dengan {n}.", "Pick the one closest to {n} long.", "長さが{n}に一番近いものを選んでください。"],
    ["Tidak ada lirik bertanda waktu untuk judul ini. Coba tulis judul atau penyanyinya dengan ejaan lain.", "No timed lyrics for this title. Try another spelling of the title or artist.", "この曲名の時間つき歌詞はありません。曲名やアーティストの書き方を変えてみてください。"],
    ["Tanpa lirik", "No lyrics", "歌詞なし"],
    ["Tampilkan chord per bar saja", "Only show chords per bar", "小節ごとのコードだけ表示"],
    ["Tempel liriknya dulu.", "Paste the lyrics first.", "先に歌詞を貼ってください。"],
    ["Lirik tersimpan", "Lyrics saved", "歌詞を保存しました"],
    ["Ketuk waktu lirik", "Tap lyric timing", "歌詞の時間をタップ"],
    ["Bisa juga pakai spasi", "The space bar works too", "スペースキーでもできます"],
    ["Mulai", "Start", "開始"],
    ["Ketuk", "Tap", "タップ"],
    ["Ulangi baris terakhir", "Redo last line", "最後の行をやり直す"],
    ["Simpan", "Save", "保存"],
    ["Semua baris sudah diketuk", "Every line is tapped", "すべての行が終わりました"],
    ["{n} dari {m} baris", "{n} of {m} lines", "{n}/{m}行"],
    ["Waktu lirik tersimpan", "Lyric timing saved", "歌詞の時間を保存しました"],

    // Pesan kesalahan, termasuk yang dikirim server
    ["Tidak bisa menghubungi server. Cek koneksi internetmu.", "Can't reach the server. Check your internet connection.", "サーバーにつながりません。インターネット接続を確認してください。"],
    ["Server sedang bermasalah.", "The server is having trouble.", "サーバーに問題が起きています。"],
    ["Pencarian lirik sedang tidak bisa dipakai.", "Lyrics search isn't working right now.", "いまは歌詞検索が使えません。"],
    ["Model gagal diunduh. Cek koneksi lalu coba lagi.", "The model couldn't be downloaded. Check your connection and try again.", "モデルをダウンロードできませんでした。接続を確認して、もう一度試してください。"],
    ["File ini tidak bisa dibaca. Coba MP3, M4A, WAV, atau OGG.", "This file can't be read. Try MP3, M4A, WAV or OGG.", "このファイルは読み込めません。MP3、M4A、WAV、OGGを試してください。"],
    ["Lagunya terlalu panjang. Batasnya 15 menit.", "The song is too long. The limit is 15 minutes.", "曲が長すぎます。15分までです。"],
    ["Lagunya terlalu pendek. Minimal 5 detik.", "The song is too short. It needs at least 5 seconds.", "曲が短すぎます。5秒以上必要です。"],
    ["File ini tidak ada suaranya.", "This file has no sound.", "このファイルには音がありません。"],
    ["Pemutar YouTube gagal dimuat.", "The YouTube player couldn't load.", "YouTubeプレーヤーを読み込めませんでした。"],
    ["Video YouTube ini tidak bisa diputar di sini.", "This YouTube video can't play here.", "このYouTube動画はここでは再生できません。"],
    ["Link YouTube tidak valid", "Invalid YouTube link", "YouTubeリンクが正しくありません"],
    ["YouTube sedang tidak menjawab. Coba lagi sebentar.", "YouTube isn't answering. Try again in a moment.", "YouTubeが応答しません。少し待ってからもう一度試してください。"],
    ["Videonya tidak ditemukan. Cek lagi linknya.", "Video not found. Check the link again.", "動画が見つかりません。リンクを確認してください。"],
    ["Lagu tidak ditemukan", "Song not found", "曲が見つかりません"],
    ["Hanya yang menyimpan lagu ini yang bisa mengubahnya", "Only the person who saved this song can change it", "この曲を変更できるのは保存した人だけです"],
    ["Sudah banyak lagu yang kamu simpan hari ini. Lanjut besok ya.", "You've saved a lot of songs today. Come back tomorrow.", "今日はもうたくさん保存しました。続きはまた明日。"]
  ];

  const LANGS = ["id", "en", "ja"];
  const table = { en: new Map(ROWS.map((r) => [r[0], r[1]])), ja: new Map(ROWS.map((r) => [r[0], r[2]])) };
  let lang = "id";

  /** say("Ada {n} chord", { n: 4 }). Teks yang tidak ada di daftar dikembalikan apa adanya. */
  function say(text, vars) {
    const out = (lang !== "id" && table[lang].get(text)) || text;
    return vars ? out.replace(/\{(\w)\}/g, (all, k) => (k in vars ? vars[k] : all)) : out;
  }
  /** 0.5 → "0,5" di Indonesia. */
  const num = (n) => (lang === "id" ? String(n).replace(".", ",") : String(n));

  const flat = (s) => s.replace(/\s+/g, " ").trim();
  /** Terjemahkan teks HTML yang ditulis langsung di halaman. */
  function apply(root) {
    if (lang === "id") return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const key = flat(n.data);
      if (!key || !table[lang].has(key) || n.parentElement.closest("script, style")) continue;
      const pad = lang === "ja" ? ["", ""] : [/^\s/.test(n.data) ? " " : "", /\s$/.test(n.data) ? " " : ""];
      n.data = pad[0] + say(key) + pad[1];
    }
    for (const el of root.querySelectorAll("[placeholder], [aria-label], [alt]")) {
      for (const a of ["placeholder", "aria-label", "alt"]) if (el.getAttribute(a)) el.setAttribute(a, say(el.getAttribute(a)));
    }
  }

  function start() {
    const el = document.documentElement;
    const pick = (v) => ({ id: "id", en: "en", ja: "ja", jp: "ja" })[String(v || "").toLowerCase()];
    let saved = null;
    try { saved = localStorage.getItem("kc.lang"); } catch (_) { /* mode privat */ }
    const asked = pick(new URLSearchParams(location.search).get("lang"));
    if (asked) try { localStorage.setItem("kc.lang", asked); } catch (_) { /* mode privat */ }
    lang = asked || pick(saved) || "id";
    el.lang = lang;
    // Disembunyikan sebentar supaya bahasa Indonesianya tidak sempat berkedip
    if (lang !== "id") el.style.visibility = "hidden";
  }

  /** Dipanggil tepat setelah isi halaman, sebelum skrip lain. */
  function page() {
    apply(document.body);
    document.title = say(document.title);
    const about = document.querySelector('meta[name="description"]');
    if (about) about.content = say(about.content);
    document.documentElement.style.visibility = "";
    const select = document.getElementById("lang");
    select.value = lang;
    select.addEventListener("change", () => {
      try { localStorage.setItem("kc.lang", select.value); } catch (_) { /* mode privat */ }
      const url = new URL(location.href);
      url.searchParams.set("lang", select.value);
      location.replace(url);
    });
    const url = new URL(location.href);
    if (url.searchParams.has("lang")) { url.searchParams.delete("lang"); try { if (localStorage.getItem("kc.lang")) history.replaceState(null, "", url); } catch (_) { /* mode privat */ } }
  }

  return { ROWS, LANGS, say, num, apply, page, start, get lang() { return lang; }, set lang(v) { lang = v; } };
});
