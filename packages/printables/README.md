# @playhouse/printables

Makes the program's PDFs: the child's worksheets and cut-out manipulatives, and a Teacher's Edition
for the grown-up. Every worksheet in the curriculum (`PrintableSpec` in `@playhouse/curriculum`) has one
renderer here. Pictures come from `@playhouse/art`, and the
handwriting letters and numbers are drawn from our own stroke data, so tracing pages show where each
stroke starts and which way it goes.

## Make the PDFs

From the repo root, `bun run printables:pdf` (here, `bun run print`):

```sh
bun run printables:pdf                                   # every level
bun run printables:pdf -- --level k1                     # one level
bun run printables:pdf -- --profile learner.local.json   # personalized for your child
bun run printables:pdf -- --out ~/Desktop/printables     # somewhere else
bun run tests/render-all.ts                              # every worksheet kind and manipulative once per level, into out/all-pages
```

### Everything a family prints: `bun run print`

`bun run printables:pdf` (repo root) builds the course and writes `out/print/<level>/`: each unit's
student pages (the level teams' PDFs merged in lesson order), its Teacher's Edition, the level guide,
flashcards and progress checklist (skills and sight words taken from the course: each unit's
end-of-unit checks, or each lesson's "I can" goal), and `<level>-practice-pages.pdf` when the level's
lessons use the newer screens: missing-number equations (taken from the lessons' own equation
screens, the hidden part drawn as outlines), a double ten frame mat, and two-color counters with a
shake-and-spill mat, and paper versions of the computing screens (`src/computing.ts`): arrow cards
(with repeat cards when a lesson uses loops) and grids with a row of boxes for the plan (program),
"find the wrong step" strips with the answers in the grown-up line (debug), a sorting mat and its cards
(teach-robot), and finish-the-line cards (next-word). Each kind is sampled across the level's
lessons, without repeats. Pictures named by key use the full `PICTURES` map and fall back to
`scenePicture`, so new single pictures and scenes print without changes here.

A family's own changes (`personal/family.local.json`, written by their agent through `packages/family`;
see [docs/architecture.md](../../docs/architecture.md)) are laid over the course first (`src/family.ts`),
so every book shows the family's wording, and the family's own worksheets (`pages` on a lesson) and
manipulatives (`pages` on a unit) are drawn from their specs into the unit's student pages, right
after that lesson's PDFs or after the unit's manipulatives. The teacher's edition lists their page
numbers as "your family's pages". `--family <file>` (or `PLAYHOUSE_FAMILY_FILE`) uses another
file and `--no-family` leaves them out. A file that can't be read stops the run with why.

Every lesson's **Questions to ask** (`src/questions.ts`) is drawn as a box right under the lesson's
goal in the unit's teacher's edition: each of the five parts (Warm-up, Ask, don't tell, If your child
is stuck, When they get it right, Come back to it) on the left, what to ask on the right. Each unit's
edition also has a one-page **Questions to ask card** after the unit guide (the routine, then each
lesson's "Ask, don't tell" questions), and the level guide ends with every lesson's questions, unit
by unit. The flashcards add **Computer words** cards from the computing lessons' vocabulary, and the
checklist puts computing skills under "World, science and computers". A unit whose checks share
one scoring rule ("Secure: 3 of 4 points") lists its lessons' "I can" goals instead.

## Teacher's Edition

So the grown-up knows why each thing is there and how to teach it. `src/course.ts` draws each unit's
book and the level guide from the course, using the flowing-layout engine in `src/teacher.ts`: body
text is 11pt, every block is measured before it is drawn, so long sections continue on the next page
instead of being cut off, and running headers make it easy to find your place. The level guide's
**standards index** lists every Common Core Kindergarten code (plus the program's PK codes) with the
units that practice it, or "Not in this level".

## Manipulatives

`{ kind: "manipulative", item, numbers?, letters?, words? }` makes a print-and-cut tool. Cards and
tiles have dashed cut lines with scissors; most look best on card stock. Units list them in
`unit.manipulatives`; any with a `printable` go into the student pack.

| `item` | What prints | Custom contents |
| --- | --- | --- |
| `ten-frame-mat` / `five-frame-mat` | 2 ten frames / 3 five frames, big boxes for counters | |
| `part-part-whole-mat` | whole circle over two part circles | `numbers[0]` writes the whole |
| `number-line` | 0-10 and 10-20 strips to tape together, plus a blank one to fill in | `numbers` sets the range (strips of 10) |
| `hundred-chart` | 1-100 with the tens column shaded | `numbers` shows only those, for fill-in |
| `number-cards` | 0-10, 12 to a page | `numbers` |
| `dot-cards` | 1-10: die patterns to 6, ten frames above | `numbers` (one ten frame per ten) |
| `counters` | 48 colored circles | `numbers[0]` = how many |
| `letter-tiles` | a-z, vowels red | `letters` (a short list repeats to fill the page) |
| `word-cards` | I, a, the, see, can, is, go, my in model handwriting | `words` (a short list repeats) |
| `sound-boxes` | pictures with one box per sound, plus counters | `words` = picture names |
| `picture-sort-cards` | Animals / Food / Toys headers and pictures | `words` = picture names |
| `shape-cards` | circle, square, triangle, rectangle: big, small and turned | |
| `pattern-blocks` | hexagons, trapezoids, rhombi, triangles, squares | |
| `dice-net` | fold-up die with dots 1-6 | `numbers`, `letters` or `words` for the faces |
| `feelings-wheel` | six feelings faces and an arrow to pin on | |
| `story-sequence-cards` | three 3-step stories to put in order | |

The footer codes come from `MANIPULATIVE_CODES` in `src/standards-map.ts`, per item.

## Personalizing with a learner profile

Copy `learner.example.json` at the repo root to `learner.local.json` (git ignores `*.local.json`) and pass it with `--profile`.

| Field | What it changes |
| --- | --- |
| `name` | Printed on the Name line and the record sheets, and used for the name-tracing page. Any name works: letters without stroke data (accents, hyphens, apostrophes) fall back to the font. Leave it empty to get a blank Name line and a name page you write in with a highlighter. |
| `favoritePictures` | Used wherever a page can pick its own picture (counting, adding, comparing). |
| `pace` | `gentle` puts fewer items on a page (and pre-crosses take-away items), `stretch` puts more. `steady` is the default. |

## What every page has

- Letter size, big pictures, and child-facing words at 28pt or bigger.
- A "Name: ____" line (filled in when the profile has a name) and a Date line.
- A gray **For grown-ups:** line at the bottom with how to run the page.
- A footer with the Common Core codes the page builds toward and the level, unit and week.
  K1 and K2 say "Builds toward Common Core", K3 says "Common Core".
- Cut-and-paste pages have a dashed cut line with scissors. Flashcards are 6 per page with dashed cut lines.

## Layout

```
src/
  print.ts           the print command (bun run printables:pdf)
  course.ts          unit Teacher's Editions and level guides, from the course
  pack.ts            level flashcards and progress checklist
  teacher.ts         a small flowing-layout engine over pdfkit, and the record sheet
  page.ts            page setup, header (Name/Date/title), footer, pace helpers
  draw.ts            drawing helpers: @playhouse/art pictures, guide lines, glyphs, arrows, cut lines, boxes
  glyphs.ts          stroke data for A-Z, a-z (ball-and-stick, single-story a and g) and 0-9
  standards-map.ts   Common Core codes for each worksheet kind and each manipulative
  util.ts            seeded random numbers, picture choices, colors
  renderers/         one function per worksheet kind (literacy, math, visual, flashcards, manipulatives)
tests/
  fixture.ts         an example of every worksheet kind and manipulative
  render-all.ts      renders them all, once per level, for looking at
  printables.test.ts
assets/fonts/        DejaVu Sans (see LICENSE-DejaVu.txt)
```

Pages are deterministic: each one is seeded from its level and position, so regenerating gives the same pages.

### Glyph units

Glyphs are drawn on 4-line handwriting guides. In `glyphs.ts`, y = 0 is the top line, 1 the dashed
midline, 2 the baseline and 3 the descender line; x runs right from 0 to the glyph's `width`. Each
stroke is a list of points in writing order, and the first point is where the green start dot goes.
A stroke with one point is a dot (as on i and j).

## Adding a new worksheet kind

1. Add the kind to the `PrintableSpec` union in `packages/curriculum/src/types.ts`.
2. Write a renderer in `src/renderers/` with the type `Renderer<"your-kind">`. Start it with
   `newPage(ctx, spec, title, grownUpTip)`, keep child-facing text at 28pt or bigger, and draw between
   `CONTENT_TOP` and `CONTENT_BOTTOM`. Use `byPace(ctx, gentle, steady, stretch)` for item counts and
   `rng(ctx.seed + ...)` for any randomness.
3. Register it in `RENDERERS` in `src/renderers/index.ts`. TypeScript will complain until you do,
   because that map must cover every kind.
4. Add its Common Core codes to `KIND_CODES` in `src/standards-map.ts`.
5. Add an example to `ALL_SPECS` in `tests/fixture.ts` (the test fails if a kind is missing), then run
   `bun test` and `bun run tests/render-all.ts`, and look at the pages. A quick way to look:
   `pdftoppm -png -r 50 out/all-pages/k1/k1-all-pages.pdf /tmp/page`.

## Checks

```sh
bun test           # every kind and manipulative renders, at every pace; glyphs exist; flashcards, checklists, Teacher's Editions and guides render and paginate; print flags
bun run typecheck
```

## Font license

DejaVu Sans and DejaVu Sans Bold are free fonts (Bitstream Vera license with DejaVu changes in the
public domain). The license is in `assets/fonts/LICENSE-DejaVu.txt`.
