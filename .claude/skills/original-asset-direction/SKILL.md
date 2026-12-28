---
name: original-asset-direction
description: How pictures, icons, fonts and sounds get into Kenshi Chord. Use before adding, replacing or editing any image, icon, font, texture or audio, or when asked for more visual atmosphere.
---

# Original asset direction

Pictures on this site are either real objects with a known source, or drawn by code from a song's own data. Nothing else.

## Allowed
1. **Song silhouettes** from `js/strip.js`. First choice for any new picture. Also for share images.
2. **Museum photos of armour and swords**, public domain, from the museum's own site. Now in use: The Met 23025 (yoroi) and 24630 (katana).
3. **Diagrams** drawn from data: chord shapes, strings, beats.
4. **Small line icons** drawn for this site on one grid, when a word is not enough: square joins, same stroke as `.icon svg`.

## Not allowed
- People, faces, hands, or a helmet drawn to look like someone inside. atar refused these.
- Illustrated samurai, mascots, crests (mon), waves, petals, ink brush, torn paper.
- Generated images, stock photos, album covers, artist photos.
- Icon packs. Official brand marks only from the brand's own site.
- Fonts without a licence that allows web hosting.

## Adding a public domain photo
1. Open the object page of the museum. Check the object says public domain. For The Met: `https://collectionapi.metmuseum.org/public/collection/v1/objects/<number>` must show `"isPublicDomain": true`.
2. Note object number, title, date, credit line, image file name, and the day you checked.
3. Download the original from the museum. Not from Pinterest, a blog or an image search.
4. Edit honestly: cut out the background, crop, set tone. Do not add parts, merge objects or mirror a sword (mounting side and curve carry meaning).
5. Export WebP at the size shown, two times at most, with a small version for phones and `srcset`. Aim under 300 KB for the large one.
6. Give `width`, `height` and an `alt` that says what it is, in Indonesian with rows in `js/i18n.js`. If it is only repeated decoration use `alt=""`.
7. Credit it in the footer in `scripts/pages.js` with a link to the object.
8. Add the row to `frontend/docs/ASET.md`: file, source, licence, size, where used. No row, no commit.

## Fonts
- Confirm the licence at the official repository (for Google Fonts: `github.com/google/fonts/tree/main/ofl/<name>/OFL.txt`) and put the text in `assets/fonts/`.
- Subset to what is used, woff2 only, `font-display: swap`. A changed file needs a new name because of caching.

## Audio
Everything is synthesised in `js/player.js`. The visitor's file is never played, uploaded or kept. Seed songs are public domain works recorded by `scripts/make-songs.py`.

## Check
- [ ] Every file in `frontend/assets/` has a row in `docs/ASET.md`, and every row has a file.
- [ ] The picture still looks right on both themes, on white and on near black.
- [ ] Nothing was added because a space looked empty. Remove the space instead.
