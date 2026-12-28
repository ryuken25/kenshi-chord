---
name: kenshi-frontend-design
description: House design rules of the Kenshi Chord website ("the cut"). Use before creating or changing any page, component, CSS or visible text in frontend/.
---

# Kenshi Chord frontend design

Read `frontend/css/style.css` (tokens and shared parts) and `frontend/docs/DESAIN.md` first. This file wins over the general design skills next to it.

## One idea: the cut
- Every slanted edge is 20 degrees: `--cut: .364` (tangent), `.cut` with `--h` set to the element's height, or `skewX(-20deg)`.
- One exception: the home hero is cut along the katana (`--s` in `css/home.css`), so it follows the angle of the sword.
- A slant always marks something: a chord change, a section, the current position, or the primary action. If you cannot say what it marks, make the edge straight.
- `--field` as a solid area means "here, now": the current chord, the active line, the main action. Not a background for decoration. The home hero is the one large use.
- Every song is drawn by its silhouette: `KC.strip.svg(strip)`, data from `KC.brief`. Width is chord length, height is distance from the key note, second colour is minor. No covers, no icon in a circle, no invented shapes when data is missing.

## Tokens
- Light is white and blue, dark is black and red. Use only the variables at the top of `style.css`. No new colours, no opacity to make a "lighter" text colour.
- Text: `--ink`, `--ink-2`, `--chord`, `--error`. On `--field` use `--on-field`.
- `--chord-2`, `--edge` and `--field` on the dark background reach 3:1 but not 4.5:1. Use them for shapes, borders and large type, never for normal text.
- `--line`, `--rest`, `--rest-2` are below 3:1. Never the only sign that a control exists.
- Corners are square (`--r: 0`). No shadows, no visible gradients.

## Type
- `--big` (Dela Gothic One): page titles, h2, tabs of the tools page. Never body text or long labels.
- `--name` (Barlow Condensed 700): chord names and big music numbers. Large: 32px or more on the sheet. Sharp and flat signs come from the small `Tanda` font, so print names through `KC.chord.pretty`.
- `--font` (Zen Kaku Gothic New 500, 700, 900): all other text. 16px or more in inputs, 14px or more elsewhere.
- Numbers that change get `font-variant-numeric: tabular-nums`.

## Building blocks to reuse
| Need | Use |
|---|---|
| Song in a list | `KC.ui.songRow`, with `.songs` around it |
| Elements from data | `KC.ui.h` or `textContent`, never `innerHTML` with song data |
| Favourite, message, undo | `KC.ui.heart`, `KC.ui.toast` |
| Input plus action | `.ask` |
| Two to five choices | `.seg` or `.tabs` with `aria-pressed` |
| Number up and down | `.step` |
| Long list of choices | a dialog with `.pick` rows |
| Separation | a 3px `--ink` rule on top of a list, 1px `--line` between rows |

Page files are `frontend/pages/*.html`: the first line is JSON (title, description, nav, css, js, hidden). Header, footer and script order come from `scripts/pages.js`.

## Controls
- 44px or more in both directions, visible `:focus-visible`, native `button`, `a`, `input`.
- State shows in at least two ways: fill plus `aria-pressed`, or bar plus weight. Never colour alone.
- Hover styles only inside `@media (hover: hover)`.
- Words before icons. An icon alone needs a well known meaning and an `aria-label`.

## Copy
- Source text is Indonesian, short, like a friend who plays guitar. No em or en dash, no "Label: value", no marketing words, no line that only repeats the heading.
- A button says what happens ("Pilih file lagu"), an error says what to do next.
- Every visible string gets a row `[id, en, ja]` in `js/i18n.js`. `npm test` checks it.

## Motion
- Only `transform`, `opacity`, `clip-path` or a colour change, 80 to 160 ms, and only to explain a change. Beat highlights switch at once.
- Anything started with the keyboard does not animate. `prefers-reduced-motion` already turns everything off.

## Do not
- Card grids, rounded or bordered boxes around everything, pills, badges.
- Icon plus title plus sentence, three times in a row.
- A small label above a heading. Centred marketing blocks.
- People, faces, drawn samurai, crests, brush strokes, paper texture.
- Inline scripts or `onclick=`: the CSP in `vercel.json` blocks them, also on the dev server.
- A new library, web font or remote file.

## Done when
1. `npm test` passes and `visual-regression-review` gives 0 problems for the page.
2. You looked at the screenshots, both themes, and ran `anti-ai-slop-review`.
