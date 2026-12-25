# K3 worksheet renderer (`tools/render.py`)

Draws each lesson's worksheet, from `printableSpec.worksheets` in `units/<unit>/lessons/<id>-<slug>.json` (the item types are in [../FORMAT.md](../FORMAT.md)), into `printables/lessons/<id>.pdf`. The teacher's editions are built from course.json by `packages/printables` (`bun run printables:pdf`), not here.

## Usage (run from the k3 folder)

```
python3 -I tools/render.py                        # every lesson's worksheet
python3 -I tools/render.py k3-m05-l02 k3-f03-l01  # just these lessons
python3 -I tools/test_render.py                   # fails while a committed worksheet differs from a fresh render
```

Testing options: `--units-dir DIR` reads lessons from `DIR/<unit>/lessons/*.json`, and `--out DIR` writes under `DIR` instead of the k3 folder. Use them for test lessons so they never mix with real ones.

A full run takes about 5 seconds. A file is rewritten only when its content changes, and PDFs are built in reportlab's invariant mode with pictures named by their content (not their path), so a second run, on any machine and from any folder, changes nothing and reports `unchanged`. A lesson file that fails to parse is skipped with a warning. The exit code is 1 when a lesson could not be rendered.

Each worksheet is one page, or two, with a Name/Date line, a big title in ink beside a short bar in the strand's color (from the unit code: M, F, R or C; the same header as the grade 1 to 8 worksheets) and numbered items. `instructions_parent` is printed at the bottom (9 pt), with a 12 pt key that names the pictures for each item (emoji can be ambiguous). The footer reads `Kindergarten · <subject> · <unit code> Lesson <order> · <title>` and the lesson id.

## Print rules (US Letter, home printers)

- **Margins.** Nothing on any page is closer than 0.4 in to an edge. Worksheets: 0.56 in left and right, about 0.48 in at the top, and the footer id line sits at 34 pt, so its lowest ink is about 0.45 in above the bottom edge.
- **Type sizes on worksheets.** Text she reads herself (letters, numbers, words and sentences on cards, match rows, sort headings, number lines, number boxes, frames and the title) is never under 18 pt (`CHILD_MIN_PT`). It wraps onto more lines instead of shrinking, and match-lines and cut-sort size their columns, cards and rows for that (long words get fewer cards per row, a wider column, or a second line). Number lines too crowded for 18 pt numbers drop every other number to a second row. Text for the grown-up: prompts 14 pt, word problems 15 pt, item numbers 14 pt, picture key 12 pt, the "For the grown-up" note and the footer id 9 pt, the scissors note 10 pt. A missing-picture stand-in box is at least 12 pt.

## Worksheet item types

All 16 types in [../FORMAT.md](../FORMAT.md) are drawn:

- **trace-write**: gray dashed letters on primary-ruled lines, with space to write. Tall letters reach the top line and small letters reach the dashed line (DejaVu Sans proportions).
- **count-circle**: the pictures in rows of 5 or 10, with large numbers to circle.
- **count-write**: the pictures (or, for a count of 0, an empty box), plus a box with a primary-ruled writing line.
- **circle-picture**, **word-boxes**: word-boxes are sound boxes with a dashed midline and a baseline.
- **match-lines**: two columns with dots. With 4 or more pairs, it switches to a top row and a bottom row. `"pic:key"` entries show pictures.
- **fill-frame**: a five, ten or double-ten frame next to the target number. Circles to color are printed when the prompt says "color", or when the page's instructions say it and the number fills the frame exactly.
- **equation-blanks**: `__` (or `?`) becomes a box to write in. An optional picture is shown at the left.
- **draw-box**: a box with 0 to 3 primary-ruled lines under it (30 points from line to line at least). With `start_dots`, only the lines, each with a green dot where it starts.
- **cut-sort**: a sort mat with one column per category, and dashed cut-out cards with a scissors note. All the words of one set are the same size. A card whose `text` says more than its picture's name prints both, picture above words. Each column is tall enough to hold its share of the cards.
- **number-line**: ticks and numbers, with arrows at both ends.
- **read-sentence**: the sentence on primary lines, with a box to draw in, or `stars` to color, one for each reading.
- **shapes**: all 2D and 3D shapes in the guide, drawn at the given rotation and size. 3D shapes show hidden edges as dashed lines.
- **compare-numbers**, **missing-number**: a missing number is an empty highlighted box.
- **free-text**: plain text, with optional `read` (26 pt words for the child, with pictures, wide gaps and boxes), `checks`, `choices` and `lines`; `grown_up` items sit on a gray tint.

An unknown item type prints only its prompt, with a warning.

Items share the page. Each item has a preferred size, a comfortable minimum and a hard floor. Stretchy items (drawing boxes, sort mats) give up space first. If the items cannot fit even at their floors, the worksheet continues on a second page, titled "(continued)", rather than printing too small for a 5-year-old. A drawing box is never under 1 in tall (`DRAW_MIN`), a writing row never under 44 pt (`LINE_MIN`) and a sentence to read never under 23 pt (`READ_MIN`), so about 85 of the 173 lessons take a second page. A page with room to spare gives it to the boxes to draw in and to one more row under the letters to trace.

## Pictures

Picture keys are looked up in `assets/picture-words.json`. Each one is rendered with Pillow from Noto Color Emoji (size 109, `embedded_color=True`), cropped and cached as `assets/pictures/<key>.png`. The cache is shared with another writer: an existing file is used as it is and never overwritten, and new files are written atomically (temporary file, then rename). A key with no emoji prints as a dashed box with the word in it.

## Fonts

Worksheets use DejaVu Sans.
