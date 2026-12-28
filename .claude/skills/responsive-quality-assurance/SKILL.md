---
name: responsive-quality-assurance
description: Phone, tablet, landscape, safe area, touch and dock checks for Kenshi Chord. Use when layout, header, dialogs, sheet or the playback dock change.
---

# Responsive quality assurance

The phone on a music stand is the main device. Desktop is second.

## Sizes that must work
| Size | Why |
|---|---|
| 320x640 | smallest phone, and 1280 at 400% zoom |
| 390x844 | normal phone |
| 844x390 | phone lying on a stand |
| 768x1024 | tablet |
| 1440x900 | laptop |
| 1920x1080 | wide screen, no lonely column in the middle |

Shared breakpoints in `css/style.css`: 760px (one column, header button hidden, dialogs become bottom sheets), 560px (brand text hidden), 350px (tighter nav). Use the same numbers before inventing new ones.

## Checks
**Width**
- [ ] No sideways scroll. `body` has `overflow-x: clip`, which can hide a problem, so look for cut text, not only `scrollWidth`.
- [ ] Grid children that hold text or a picture use `minmax(0, 1fr)`.
- [ ] A 60 character title and a 40 character artist without spaces do not push the layout.
- [ ] English and Japanese labels fit at 320.

**Height**
- [ ] Use `dvh`, not `vh`, for things that fill the screen. Give a `vh` line first as fallback.
- [ ] 844x390: header, sticky band and dock together leave at least two chord rows visible.
- [ ] With the on-screen keyboard open the input and its button stay visible.

**Safe areas** (`viewport-fit=cover` is set in `scripts/pages.js`)
- [ ] Top bar uses `env(safe-area-inset-top)`, bottom bars and sheets use `env(safe-area-inset-bottom)`.
- [ ] In landscape, controls at the edges keep `env(safe-area-inset-left)` and `-right`.
- [ ] Full-bleed colour may go under the notch, text and buttons may not.

**Touch**
- [ ] 44x44px or more for anything pressed. Buttons used while playing are bigger.
- [ ] A flex row can squeeze an icon button: set `flex: none`.
- [ ] `touch-action: manipulation` on buttons that are tapped fast (already on `button`).
- [ ] Hover styles only in `@media (hover: hover)`. Keyboard hints carry `.only-mouse`.
- [ ] Inputs have 16px text or more, or iOS zooms in. Pinch zoom stays on.
- [ ] Every drag (seek bar, loop edge) also works with buttons or keys.

**Dock and other fixed parts**
- [ ] The end of the page can scroll clear of the dock.
- [ ] Toast sits above the dock and does not cover play.
- [ ] A focused control behind a sticky bar scrolls into view (`scroll-margin` or `scroll-padding`).
- [ ] The dock fits at 320 without wrapping into three rows.

**Dialogs**
- [ ] Below 760px they rise from the bottom, scroll inside, and the page behind does not move.
- [ ] Close button is reachable without scrolling. Escape closes, focus goes back to the opener.

**Text zoom**
- [ ] At 200% browser zoom on 1280 wide nothing is lost and the dock does not cover the sheet.

## Run
```bash
node .claude/skills/visual-regression-review/shot.js http://localhost:4190 /tmp/shots/qa --matrix song=/song.html?id=latihan-hanabi
```
Look at each picture. Then use the page once with touch only and once with keyboard only.

## Limits of this check
Chromium emulation has no notch, no real keyboard, no iOS audio rules and no wake lock behaviour. Write "not tested on a real iPhone" unless someone did.
