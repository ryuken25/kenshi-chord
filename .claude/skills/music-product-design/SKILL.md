---
name: music-product-design
description: Product decisions for chord sheets, playback, tuner, metronome and song search, based on research from December 2026. Use when designing or changing the song page, tools, search, or practice features.
---

# Music product design

The user has a guitar in both hands and a phone on a stand, about 70 cm to 1.5 m away. Facts marked [R] come from the project research (28 Dec 2026, competitors opened or measured). The rest is our judgement.

## What rivals do badly
- [R] U-FRET on a phone shows 12px grey chord names and starts the first line about three screens down.
- [R] Transpose, capo, slow-down, loop or scroll speed are paid on Chordify and U-FRET.
- [R] Autoscroll at Ultimate Guitar jumps or stalls, and players report settings resetting between visits.
- [R] Searching U-FRET for `doraifurawa-`, or in hiragana, finds nothing.

## Chord sheet
1. First music row starts within about 330px on a 390x844 screen.
2. Chord names are at least 32px, always larger than lyrics. If a line is too long, shrink the lyric before the chord.
3. A chord sits on the beat where it changes and never wraps away from its syllable. Wrap in whole bars, never scroll sideways.
4. "Now" uses `--field` plus size or shape, not colour alone.
5. A repeated or continued chord stays at 4.5:1. No opacity.
6. State the three facts together: original key, capo, key of the shapes. One bare "Key" is ambiguous.
7. Simplify and capo are switches on the same song page, not separate song entries.
8. Diagrams stay in one fixed place. Do not repeat one at every change.
9. Section letters (`js/sections.js`) say which parts are alike. Do not guess "chorus".

## Following and hands-free
- Beat times drive the page, not pixels per second. The current line stays in the upper third with the next line visible.
- A manual scroll suspends following until the player asks to go back to now. No timer.
- Page jumps are an equal choice next to smooth following.
- Pedals act as a keyboard: PageUp, PageDown, arrows, Space, Enter. Match `event.key`, ignore `event.repeat`, never require typing in play view.
- Save text size, capo, tempo and mode per song on the device.
- Wake lock is dropped when the page is hidden. Request it again on `visibilitychange`, and work without it.

## Practice
- Loop a line, a section, or two free points. Slow down without losing pitch (the synth can, video depends on YouTube).
- Count in before playing. Never play the visitor's own file.
- Log only real playing time. No streaks, points or guilt.

## Tuner and metronome
- Microphone constraints `echoCancellation`, `noiseSuppression`, `autoGainControl` false, then read `track.getSettings()`.
- [R] A pitch difference under about 5 cents is hard to hear. Show in tune with a calm range, not a jittering needle.
- Auto string detection can pick the wrong string, so tapping a string to lock it must exist.
- Do not let the tool hear its own reference tone.
- Schedule clicks on the audio clock ahead of time, never from `setInterval` alone.

## Search
- Kana, romaji, kanji and small typos find the same song (`api/_lib/search.js`). Test with どらいふらわー, ドライフラワー, doraifurawa.
- Readings of kanji names can be wrong. Never show a guessed reading as fact.
- "Up to five chords" is a useful filter because it is about hands, not genre.

## Honesty
- Chords are detected by a model. Say so once, let people correct a chord in two taps, and never show a confidence number that is not calibrated.
- No ads or pop-ups over the sheet, no lock on transpose, capo, speed or loop.
- No sheets copied from other chord sites. No YouTube downloads.

## Test with a guitar in mind
Play a whole song with the screen 1.5 m away. Can you read the next chord before you need it? Can you find your place again after a manual scroll? Can you stop without looking for the button?
