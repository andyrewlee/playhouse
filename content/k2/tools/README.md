# K2 tools

Scripts that check K2 lesson files and turn them into printable PDFs. They need only Python 3 with
`reportlab` and `Pillow`. Run them with `python3 -I` from any folder.
Pictures come from the Noto Color Emoji font: set `K2_EMOJI_FONT` to the path of `NotoColorEmoji.ttf` if it is
not in `/usr/share/fonts/truetype/noto/`, and use the same file for every page so the pictures match. Where the emoji shows something else (a hut for igloo, a sprout for seed), `assets/pictures/<key>.png` is used instead; those two are the app's own drawings from `packages/art`. Joined emoji such as the teacher and the doctor also need `fonttools`, unless Pillow has raqm. Paths below are relative to `k2/`.
Each lesson is two files, `lessons/<id>-<slug>.json` and the `.md` beside it (see `FORMAT.md` and
`docs/content-format.md`).

| Tool | What it does | Writes |
|---|---|---|
| `validate_lessons.py` | Checks lessons against K2's own rules in `FORMAT.md` | nothing (prints OK or errors) |
| `render_printables.py` | Draws each lesson's printable student page | `printables/uNN/<lesson id>.pdf` |
| `make_manipulatives.py` | Makes the printable manipulatives (cards, mats, frames) | `manipulatives/<id>.pdf` |
| `k2draw.py` | Drawing helpers used by `make_manipulatives.py` (not run directly) | nothing |
| `fonts/` | Andika Regular and Bold (single-story a and g, made for early readers); SIL Open Font License in `fonts/OFL.txt` | |

## validate_lessons.py

```
python3 -I tools/validate_lessons.py                 # every lesson under units/
python3 -I tools/validate_lessons.py units/u01-...   # one unit folder or one file
```

The build already checks every field and screen against the schema; this checks K2's own rules: the
lesson JSON's keys, skill and item ids, that every required teacher's edition heading is in the `.md` and
in order, that the printable section types are known, that the interactive lesson has 6 to 12 screens
(it allows up to 14) ending with `done`, and that every picture key is in
`assets/picture-library.json` (the app part may also use two-picture scene keys such as `cat-on-bed` or `hen-and-egg`, made of library pictures). Prints `OK: N lesson file(s) valid` or one line per problem, and exits 1
on any error.

## render_printables.py

```
python3 -I tools/render_printables.py                    # every lesson under units/
python3 -I tools/render_printables.py units/u01-all-about-me          # one unit
python3 -I tools/render_printables.py units/u01-.../lessons/k2-u01-l02-letters-m-s.json   # one lesson
python3 -I tools/render_printables.py --sample           # sample of every section type
python3 -I tools/render_printables.py --out /tmp/test units/u01-...   # write somewhere else
```

For each lesson file `units/uNN-*/lessons/k2-uNN-lNN-*.json` it reads `printableSpec` and draws a US
Letter PDF to `printables/uNN/<id>.pdf`. `--sample` draws a built-in spec
that uses every section type to `printables/_samples/all-section-types.pdf`; look at it to see what
each type looks like.

It prints one line per PDF written, then `N rendered, M with errors`. It exits 1 and names the
lesson, the section number and the problem when:

- a section `type` is not one of the types in `FORMAT.md`;
- a picture key is not in `assets/picture-library.json`;
- a required field is missing or out of range (for example a five frame with `"filled": 7`);
- one section is too tall to fit on a page (split it into two sections or use fewer items).

A lesson with errors gets no PDF; the other lessons still render.

### What a page looks like

- **Header:** the `page_title` in large Andika Bold, a "Name ____" line, and a rainbow rule. Long
  titles shrink a little and then wrap to two lines.
- **For grown-ups box** (page 1 only): `instructions_for_parent` in small print in a yellow box.
- **Sections** in order, each with a colored number badge (1, 2, 3 ...) so you can say "now number
  2", and its prompt in large print for you to read aloud. A `text` section has no number.
- **Footer:** lesson id, "Pre-K 4", and "page 1 of 2". Just above it, in tiny gray print, an
  **answer key for grown-ups** for the sections on that page (pictures to circle, counts, missing
  numbers, the next items in a pattern, the right order of sequence cards).
- Sections flow onto a second page when the first page is full; a section is never split across
  pages. A `text` line stays on the same page as the section after it. A drawing box shrinks a
  little to fit the space left on a page, or grows to fill a page's empty bottom. The script notes
  any lesson that runs past 2 pages.
- Everything is cheerful in color but also reads on a gray-scale printer: pattern colors have
  different gray values, and blue, green and purple shapes carry stripes, dots and cross-hatching.

### Section types and how they are drawn

Fields are as in `FORMAT.md` (`printableSpec`). Picture fields take keys from `assets/picture-library.json`, drawn from
the Noto Color Emoji font: about 1.1 to 1.3 in across in picture rows, smaller (0.5 to 0.7 in) inside
counting groups. In picture rows, matching columns and cut-out squares the renderer prints each
picture's key under it in small gray letters, so you name it the way the lesson means ("map", not
"picture").

| type | drawn as | notes for authors |
|---|---|---|
| `text` | a line of large print with a blue bar | for you to read aloud |
| `trace_letter` | primary handwriting lines (top line, dashed midline, red baseline). First a solid black model letter in a yellow box with a green start dot and an orange arrow for the first stroke, then `count` gray letters with a dashed outline and a green start dot | `count` 1 to 14; `case` upper or lower (the letter is changed to that case); rows wrap and are balanced. Lowercase letters fill to the midline or top line as they should |
| `trace_numeral` | same, for one digit 0-9 | |
| `trace_name` | a yellow box with handwriting lines where you write your child's name, then `count` blank rows with a green start dot | `count` 1 to 5 |
| `picture_choice_row` | 2 to 5 pictures in a row, spaced for circling | `answer` (keys or 0-based indexes) goes into the answer key |
| `picture_match` | two columns with a dot beside each item; draw lines between dots | write `left[i]` and `right[i]` as the matching pair; the renderer **shuffles the right column** so no pair sits straight across. Items may be pictures, `letter:m`, `num:4`, or shape tokens like `circle-red`. 2 to 5 rows |
| `count_and_circle` | each group of pictures in a rounded box (rows of 5, like a ten frame), then three numerals on gray tiles to circle | `count` 0 to 20; `choices` must hold exactly 3 numbers including the count. 1 to 6 groups |
| `count_and_write` | the same groups with an arrow to an empty box to write in or dot-stamp | |
| `ten_frame` | five frames (1 x 5) or ten frames (2 x 5) with red counters filled left to right, top row first; two frames per row | `size` 5 or 10 (default 10); `filled` 0 to size; 1 to 6 frames |
| `dot_card_row` | rounded cards: dice patterns for 0-6, a ten-frame pattern (wider card) for 7-10 | 1 to 10 cards |
| `pattern_strip` | tokens in a strip; `"?"` is a dashed empty box to draw in | tokens are `shape-color` (shapes circle, square, triangle, star, heart; colors red, blue, yellow, green, orange, purple) or a picture key. 3 to 16 items. The answer key fills in the `?` when the pattern repeats at least twice |
| `shape_find` | a filled model of the target on the left, then a scatter of outline shapes to color: `count` targets plus other shapes, in different sizes and turns (so your child sees that a turned triangle is still a triangle) | `target` circle, square, triangle, rectangle, hexagon, oval or rhombus; `count` 1 to 10 |
| `compare_groups` | two boxes side by side with pictures in matching rows of 5, so they can be lined up one to one | `count` 0 to 15 each; `ask` more, fewer or same |
| `size_compare` | pictures standing on one ground line at the given sizes | `sizes` 0.4 to 1.0, 2 to 5 of them; `pictures` may be one key or a list; `ask` biggest, smallest, longest, shortest or tallest |
| `sort_mat` | a mat with one column per category (a heading word, a picture, a letter or a shape token), a scissors cut line, then dashed picture squares to cut out (shuffled) | 2 to 4 categories, 2 to 12 pictures. `spaces` (up to 5) makes each column a graph: that many spaces, one on top of another, for one picture each. Put cut-and-paste sections last on a page so cutting does not cut up other work |
| `sequence_cards` | numbered "glue first / next / last here" boxes, a cut line, then the cards (picture + caption) in shuffled order | list `steps` in the correct order (2 to 4); the renderer shuffles them |
| `draw_box` | a large drawing box, then `lines` (0 to 2) handwriting rows for a label | |
| `letter_find` | the target letter in a yellow box, then a grid of the letters (8 per row) to circle | `letters` 12 to 24 letters (spaces ignored) and must contain the target |
| `number_line` | a number path: numbered boxes, 10 per row; blanks are white boxes with a short write line | `from` < `to`, at most 30 numbers; `blanks` inside the range |

A field the renderer does not draw is an error. `python3 -I tools/test_render.py` checks every lesson's sections and
needs no emoji font, so GitHub runs it on each push.

Every section except `text` has a `prompt` (the three trace types make one if you leave it out). Shuffles are the
same every time a lesson is rendered, so a reprint matches the answer key.

### Checking the output

To look at pages as pictures: `pdftoppm -r 60 -png printables/u01/k2-u01-l02.pdf /tmp/page`.
To see what a gray-scale printer gives, add `-gray`.

## make_manipulatives.py

```
python3 -I tools/make_manipulatives.py
```

Makes the printable manipulatives that lessons list in `manipulatives` (letter cards, picture cards,
ten frames, number paths and so on) as PDFs in `manipulatives/`. Written by the manipulatives author;
see the top of the script for options.
