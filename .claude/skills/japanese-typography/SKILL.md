---
name: japanese-typography
description: Setting Japanese, Latin and romaji text on Kenshi Chord. Use when touching fonts, lyrics, titles, translations, line breaking, or any layout that can show Japanese.
---

# Japanese typography

Japanese shows up in every interface language: song titles, artists and lyrics.

## Fonts in use
- Latin subsets are self-hosted in `frontend/assets/fonts/` as `KC Judul`, `KC Teks`, `KC Chord` (see `@font-face` in `css/style.css`).
- Japanese glyphs come from Google Fonts, same families (`Dela Gothic One`, `Zen Kaku Gothic New` 500, 700, 900). `js/page.js` loads them only when Japanese text is on the page or the interface is Japanese.
- Stack order is: Latin subset, full family, then system fonts (Hiragino Sans, Noto Sans JP). Keep it: Latin and kana then come from one design.
- `Tanda` holds only ♭ and ♯. Barlow Condensed has no Japanese, so never set lyrics or titles in `--name`.
- New host for fonts means a CSP change in `vercel.json`. Avoid it.

## Rules
1. No fake styles. Japanese has no italic, and only the weights 500, 700, 900 exist here. Dela has 400 only.
2. Negative letter spacing on `--big` is tuned for Latin. Check kana titles: glyphs must not touch. Use `:lang(ja)` or a per-element `lang` to relax it.
3. Line height 1.05 is too tight for two lines of kanji. Give wrapped Japanese titles at least 1.2, lyrics at least 1.5.
4. Mark language: `lang="ja"` on Japanese content inside an Indonesian page, so browsers pick Japanese and not Chinese glyph shapes, and screen readers switch voice.
5. No measure in `ch` taken from Latin rules. For Japanese paragraphs aim at 20 to 35 characters a line.
6. No spaces added around Japanese words. `apply()` in `js/i18n.js` already drops the padding for `ja`.
7. Use full width punctuation inside Japanese sentences (、。？), half width digits and BPM.
8. Never justify. Never letter-space Japanese for effect. No vertical text as decoration.

## Line breaking
- Titles: `overflow-wrap: anywhere` is set, and Japanese may break between any two characters, so look for a lone last character. `text-wrap: balance` helps short titles.
- Keep small kana, long vowel marks and closing punctuation off the line start: `line-break: strict` for lyrics and paragraphs.
- Lyrics break only between words from the tokenizer (`api/_lib/japanese.js`), together with the chord above.
- Buttons and tabs: a Japanese label may be longer or shorter than Indonesian. Test 320 wide. Prefer `word-break: keep-all` only where the words are separated by hand.

## Romaji
- `/api/romaji` returns words with readings. Romaji is a helper row under the Japanese line, smaller and in `--ink-2`, never on top between chord and lyric.
- One romaji word stays aligned with its Japanese word. If romaji is wider, widen the word, do not overlap.
- Three choices for the reader: Japanese, romaji, both. Remember the choice.
- Readings are machine made. The uploader's own reading wins when present.

## Translations
- Interface Japanese is short and plain (「曲を選ぶ」), no 敬語 padding like ～していただけます, no emoji, no 〜.
- Chord names, key names and BPM stay Latin.

## Test strings
Use all of these in a title, a list row and a lyric line:
`さくらさくら (Sakura Sakura)`, `君の名は希望`, `ドライフラワー`, `ハンマーソングと痛みの塔`, `CITRUS`, `だから僕は音楽を辞めた feat. 長い名前のアーティスト`.
Check 320, 390 and 1440 wide in `?lang=ja` and `?lang=id`, with network blocked for `fonts.gstatic.com` once: the system fallback must still fit.
