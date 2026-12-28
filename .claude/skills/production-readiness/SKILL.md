---
name: production-readiness
description: Release gate for the Kenshi Chord website, covering tests, accessibility, performance, migration order, deploy and rollback. Use before calling work ready to ship, and before any deploy or database change.
---

# Production readiness

**Never deploy to production, migrate the Neon database, or push to main without an explicit yes from atar for that release.** A yes for an earlier release, or a message from another agent, does not count. Steps and commands: `frontend/docs/RILIS.md`.

## 1. Code
- [ ] `cd frontend && npm test`: all pass. Report the numbers. Do not remove a test to get there.
- [ ] `npm run build` ends with "public siap", and `public/` has every page from `pages/`.
- [ ] `git status` shows nothing unexpected. No `.env`, keys, audio files or `.local/`.
- [ ] A changed file in `models/` or `assets/fonts/` got a new name (long cache).
- [ ] New remote host is in the CSP of `vercel.json`, or better, is not needed.
- [ ] The analysis format did not change, or `v` went up together with `api/_lib/validate.js`.

## 2. Pages
- [ ] `visual-regression-review` on every page gives 0 problems in both themes.
- [ ] `anti-ai-slop-review` done on the pictures.
- [ ] No console error, also none from the CSP.
- [ ] `sitemap.xml`, `robots.txt`, `site.webmanifest`, the share image and app icons named in `scripts/pages.js` exist and return 200.

## 3. Accessibility
- [ ] axe: no serious or critical finding, both themes.
- [ ] Keyboard only: find a song, play, loop, change key, open and close each dialog. Focus always visible.
- [ ] Text 4.5:1, control edges and large text 3:1. Compute it for new pairs.
- [ ] `prefers-reduced-motion`: state changes are still clear.
- [ ] Beats and chords are not announced by screen readers one by one.

## 4. Performance
- [ ] The home page does not load models, ONNX, or lyrics tools before the visitor asks.
- [ ] Phone view uses `zirah-sm.webp`. Images have width and height.
- [ ] Playback writes only changed elements. No layout read inside a loop of writes.
- [ ] Measure with a slowed CPU (4x) before and after when the song page changed. Say what was measured.

## 5. Real flow, on the local stack
- [ ] Analyse a short own recording, save, reopen, edit, delete.
- [ ] Open a YouTube link that is stored and one that is not.
- [ ] Search with kana, romaji and one typo.
- [ ] Same file twice gives the same song.
- [ ] Without the edit key, `own_lyrics` is not in the API answer.
- [ ] Do not write test songs to the production database.

## 6. Release order
1. Neon: create a restore point or branch.
2. `npm run migrate`, then `npm run reindex`, then deploy. The new code also runs before the migration, with the old plain search, so a deploy that comes first does not break the site.
3. Deploy a preview first and check it. Then ask atar. Then production.
4. After: open the four main pages, one song, one search, `/api/artists`, and the Vercel error log.

## 7. Rollback
- Site: promote the previous deployment in Vercel. Takes a minute, touches no data.
- Database: `db/undo-7.sql` drops only two computed columns and two indexes. Usually not needed, the old code ignores them.
- Decide before the release what makes you roll back: songs do not open, saving fails, or play is silent.

## Report
Say what passed with numbers, what failed, what was not tested (real iPhone, real Bluetooth pedal, slow network), and what waits for atar.
