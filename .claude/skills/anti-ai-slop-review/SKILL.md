---
name: anti-ai-slop-review
description: Checklist for spotting generic, AI-looking design and copy on Kenshi Chord, down to small controls. Use on screenshots after every visual change and before saying a page is done.
---

# Anti AI slop review

atar, the owner, rejects anything that looks generated. His own example of slop was a top bar with a default house icon in a rounded box, a native dropdown with a rounded border, and a plain wordmark. Small controls count as much as the hero.

## How to run
1. Take screenshots with `visual-regression-review/shot.js`: 390x844 and 1440x900, both themes, plus every open menu, dialog, empty state and error (use the `js` field of the spec to open them).
2. Open every picture with the Read tool. Do not review from the CSS.
3. Crop and enlarge the header, one list row, each kind of button and the dock (`convert in.png -crop WxH+X+Y -resize 300% out.png`), then look again.
4. Answer every line below with pass, or with the file and element that fails. Fix, take new screenshots, repeat until all pass.

## Swap test
Hide the name. Could this page belong to a bank, a to-do app or a podcast site? If yes it fails. Something on every screen must come from chords, playing, or the sword and armour photos.

## Layout
- [ ] No grid of equal cards. No repeated icon, title, sentence.
- [ ] No box around something that spacing or a rule already separates.
- [ ] No centred heading with a centred sentence and two buttons.
- [ ] Clear size contrast: the largest thing is the thing the visitor came for.
- [ ] Sections do not all have the same height, spacing and structure.
- [ ] No empty half screen on 1440 or 1920 wide.

## Small controls
- [ ] No native select, checkbox, range or file button in browser default look. Few options are visible as tabs or segments.
- [ ] No house, gear, hamburger or sun icon from a stock set in a rounded box.
- [ ] No pills, badges or chips for plain facts such as key and tempo.
- [ ] Corners square everywhere. No `border-radius` above 0 unless the shape is a real circle (diagram dots).
- [ ] Icons in one row share stroke width and optical size, and are centred.
- [ ] Focus, hover, pressed, disabled, empty and loading states were designed, not left to chance.
- [ ] The language menu, theme button and toast look like the rest of the site.

## Surface
- [ ] No shadow, glow, blur, glass or visible gradient.
- [ ] Only token colours. `--field` appears only for "here, now" and the main action.
- [ ] Every slant is 20 degrees and marks something. Only the home hero follows the sword instead.
- [ ] No drawn mascot, crest, wave, petals or brush texture. Photos are the two real objects.

## Copy
- [ ] No small label above a heading.
- [ ] No em or en dash, no "Label: value", no three-part slogans.
- [ ] No words like seamless, powerful, ultimate, praktis, terbaik, solusi, or "bukan sekadar".
- [ ] No sentence that can be deleted without losing information. Delete it.
- [ ] Numbers are real. No invented ratings, user counts or quotes.
- [ ] English and Japanese read as written by a person, not word for word.

## Quick search
Run from `frontend/`. Each hit needs a reason.
```bash
grep -nE 'border-radius: *(0?\.?[1-9]|[1-9])|box-shadow|text-shadow|backdrop-filter|gradient\(' css/*.css
grep -nE 'text-transform: *uppercase|letter-spacing: *0?\.[1-9]' css/*.css
grep -nP '[\x{2013}\x{2014}]' js/i18n.js pages/*.html
```
Known reasons: hard-stop gradients that draw a flat bar or tick marks, the tiny inset ring in `.t-flag`, comment headers in JS.

## Report
List what failed and what you changed, with picture names. Say what you did not look at. "Looks good" is not a review.
