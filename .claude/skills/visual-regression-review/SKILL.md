---
name: visual-regression-review
description: Playwright before and after screenshots of the Kenshi Chord site with overflow, console, touch size and accessibility checks. Use for every visual change, and when asked to check or screenshot a page.
---

# Visual regression review

## Start
```bash
cd frontend
npm run dev:local        # http://localhost:4190, local Postgres in .local/, no Neon needed
```
The local database takes one process at a time. If port 4190 already answers, use it. Pages and CSS are read on each request, files in `api/` need a restart. Do not stop a server you did not start.

## Loop
Keep pictures outside the repo.
```bash
S=.claude/skills/visual-regression-review/shot.js
node $S http://localhost:4190 /tmp/shots/before --matrix home=/ library=/library.html tools=/tools.html
# change something
node $S http://localhost:4190 /tmp/shots/after --matrix home=/ library=/library.html tools=/tools.html
```
`--matrix` covers eight size and theme pairs per page. One picture is `"name|path|width|height|light or dark|full|js"`, where `full` = 1 takes the whole page and `js` runs before the picture, for example to open a dialog:
```bash
node $S http://localhost:4190 /tmp/shots/after "lang|/|390|844|dark||document.querySelector('#lang-btn').click()"
AXE=/path/to/axe-core/axe.min.js node $S http://localhost:4190 /tmp/shots/after --matrix tools=/tools.html
```
The script prints `FAIL` for a bad status, page error, console error, sideways overflow, text past the right edge, or a serious axe finding, and exits 1. `small` lists controls under 44px. A nav link that is narrow but 44px high is fine when its neighbours are far enough away.

Playwright is found through `NODE_PATH` or the global npm folder. Do not add it, or axe, to `frontend/package.json`.

With `AXE` set the CSP is bypassed so axe can load. Run once without it too, otherwise CSP errors stay hidden.

## Compare
```bash
compare -metric AE before/home-390x844-dark.png after/home-390x844-dark.png diff.png   # ImageMagick
```
A number only says that something changed. Read before, after and diff as pictures, and explain every difference. A difference you did not intend is a bug, also on pages you did not touch, because `style.css` is shared.

## What to cover
- Sizes: 320, 390, 768, 844x390 landscape, 1440, 1920.
- Themes: both, always.
- Languages: `?lang=id`, `?lang=en`, `?lang=ja` at 390 and 1440. `?lang=` is remembered in a normal browser, the script starts fresh each time.
- States: loading, empty, error, one item, many items, dialog open, menu open, playing, end of song, offline.
- Song page: a song with Japanese lyrics, a song without lyrics (`/song.html?id=latihan-hanabi`), very long title, one with many chords.

## What to look for in the pictures
1. Text cut off, overlapping, or one word alone on the last line.
2. Things that should share an edge but are off by some pixels.
3. Slanted edges that are not 20 degrees because `--h` does not match the real height.
4. Wrong font: Japanese in a system font, ♯ or ♭ from another font.
5. Song rows with no silhouette, or a flat one.
6. Sticky bars that hide content or the focused control.
7. Dark mode: photos with a light halo, borders that vanish.
8. A jump between first paint and the finished page.

Then run `anti-ai-slop-review`.

## Report
Name the pages, sizes, themes and languages you really looked at, the number of problems left, and what was not tested. Emulated phones are not real phones, so say so.
