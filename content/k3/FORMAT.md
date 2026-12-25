# K3 format and lesson writer guide

K3 is written in the shared format in [docs/content-format.md](../../docs/content-format.md): read that first. This page adds what is particular to K3: how its files are laid out, the conventions its lessons follow, the decodability rules, the worksheet spec, the decodable books and the tools.

## Who the lessons are for

A parent teaching their own daughter at home. She is 5 to 6 years old. K3 is the Kindergarten year: by the end she meets every Common Core Kindergarten ELA and Math standard and is ready for 1st grade. The parent is not a trained teacher, so the teacher's edition must tell them exactly what to do and say, why, and what to do when it goes wrong. Write warmly, plainly and concretely. Refer to the child as "she" / "her" (the user's daughter).

## Layout

```
content/k3/
  level.json                    the level, its guide files and the readiness check items
  scope-and-sequence.md         the year at a glance and a typical day (guide)
  entry-skills.md               what she can do when K3 starts (guide)
  assessments/                  the beginning diagnostic, readiness check pages and progress tracker (guide)
  units/<code>-<slug>/          one folder per unit, for example m05-making-numbers-to-10
    unit.json                   title, theme (the strand's name), weeks, lessons in order, unit check items
    unit-overview.md            overview and the unit's scope and sequence (guide)
    check.md                    the printable unit check: how to run it, the script, the record sheet (guide)
    activities.md               hands-on activities, one ## section each
    lessons/<id>-<slug>.json    the lesson: fields, screens, checks, vocabulary, worksheet spec
    lessons/<id>-<slug>.md      the lesson's teacher's edition
  books/k3-book-fNN.json        the 8 decodable books (F03 to F10)
  printables/                   manipulatives (pdf/), worksheets (lessons/) and catalog.json
  activities/                   everyday learning and play ideas by week (not in the app)
  assets/                       picture keys (picture-words.json) and cached picture PNGs
  research/                     K3 research guide and the verified source list
  tools/                        render.py (worksheets), make_printables.py (manipulatives and books)
```

Unit codes give the strand: M (math), F (foundations: phonics and word reading), R (reading, writing, speaking and language) and C (the optional computing unit). Unit numbers run M01 to M10 as 1 to 10, F01 to F10 as 11 to 20, R01 to R08 as 21 to 28, and C01 as 29.

## Shape of a lesson

- Each lesson is 2 sessions of about 15 minutes: day 1 teaches (the script), day 2 practices (the worksheet, the app, a hands-on game).
- `objectiveChild` starts with "I can ".
- `vocabulary` entries are `{"word", "meaning"}`, the meaning in words she understands. The app shows the words; the meanings stay in source.
- `printablePdfs` is `["content/k3/printables/lessons/<id>.pdf"]`, drawn from `printableSpec` (below).
- Screens follow [docs/screen-types.md](../../docs/screen-types.md). A `trace` screen traces one character, so a word or a teen number is one screen per character, each with its own `say`.
- The Markdown teacher's edition has these `##` sections, in this order, with Questions to ask after Prep (some older lessons have it last): Purpose, Why it matters, The evidence (1 to 3 modest claims, each with a source from `research/sources.md`), Prep, Questions to ask, Day 1 (4 to 6 `### Step N. Part: what (M min)` steps with Do, Say, She says or does and Tip; minutes add up to about 15), Day 2: Practice (the worksheet, how to run it and an answer key), If she needs more support (2 or more), If she is ready for more, Common mistakes and fixes (2 or more, each with a fix), Check for understanding, Quick check (3 to 5 items with answers and a mastery rule), Hands-on activities (1 to 3), Connect to life.
- A lesson may add a `## Computer science twist` section after If she is ready for more: an optional, harder, no-screen variation (about 5 minutes) built on the lesson's own skill. It opens with one italic paragraph naming the idea and the CSTA K-2 standard (Level 1A, such as 1A-AP-14) or AI4K12 big idea it builds toward, then one `### Title (M min)` activity with You need, how to run it, a Say line and Look for. It doesn't change the lesson's standards, screens or checks, so it adds no PK.CS tag (that stays with the computing sprinkles and the computing unit). Every lesson outside C01 has one; see [docs/cs-twists.md](../../docs/cs-twists.md).
- Reading-writing (R) lessons add a `## Read-aloud` section before Connect to life: a short original text (150 to 350 words) written for the lesson, so it works with no library trip, and 2 or 3 widely available picture books that also fit. Lessons that compare two texts have two.
- Foundations (F) lessons use only decodable words (below) in anything she reads herself. Words the parent reads aloud can be anything. Write sounds between slashes (/k/ /a/ /t/).

## Decodability by unit (cumulative)

- F01-F02: oral work only; she reads no words yet except her name.
- F03: all single consonants + short a (CVC: cat, map, Sam). Sight words: I, a, the, see.
- F04: + short i. + like, is, to, and.
- F05: + short o. + go, can, we, my.
- F06: + short u. + you, said, look, have.
- F07: + short e. + me, here, for, come.
- F08: all short vowels, CVC only. + play, little, down, was.
- F09: + long vowels in open syllables (me, he, we, be, go, no, so, hi) and silent e (a_e, i_e, o_e, u_e). + she, they, are, what.
- F10: + sh, ch, th, and the -s ending (cats). + where, do, one, two, three, with.

`packages/content/tests/k3books.test.ts` checks the books against these rules.

## Unit checks and the readiness check

Each unit's check items are in `unit.json` under `checks`: each standard the unit teaches has at least 2 items, nothing outside the unit is checked (PK.CS only in the computing unit), and `lessons` names the lessons that teach each item. Mixed items put two standards from different lessons together. `check.md` is the printable page with the same items, the script and the record sheet: if you change an item in `unit.json`, change `check.md` to match. The readiness items are in `level.json` under `readiness` and cover all 88 standards; `assessments/readiness/k3-readiness-check.md` is its printable page.

## Worksheet spec (`printableSpec`)

`{"worksheets": [{"title", "instructions_parent", "items": [...]}]}`: one worksheet with 4 to 6 items, on one page or two. `instructions_parent` tells the parent how to run it (she cannot read yet at the start of the year). Item types (`tools/render.py` draws exactly these; `tools/render-README.md` says how):

- `trace-write`: `{"glyphs": ["a","a","a"], "prompt"?}` trace gray glyphs then write
- `count-circle`: `{"picture", "count", "choices": [n,n,n]}` circle how many
- `count-write`: `{"picture", "count"}` write how many
- `circle-picture`: `{"prompt", "pictures": [keys]}`
- `match-lines`: `{"prompt", "left": [...], "right": [...]}` strings, or "pic:cat" for pictures
- `fill-frame`: `{"number", "frame": "five|ten|double-ten", "prompt"}`
- `equation-blanks`: `{"expression": "3 + 2 = __", "picture"?}` (`__` is a blank)
- `draw-box`: `{"prompt", "lines": 0-3, "start_dots"?}` drawing box with optional writing lines; `start_dots` leaves out the box and starts each line with a green dot
- `word-boxes`: `{"picture", "boxes": 3}` write one letter per sound box
- `cut-sort`: `{"prompt", "categories": [...], "cards": [{"text"?, "picture"?}]}`
- `number-line`: `{"from", "to", "prompt"}`
- `read-sentence`: `{"sentence", "prompt"?, "stars"?}` she reads and draws, or with `stars` colors one for each time she reads it
- `shapes`: `{"prompt", "shapes": [{"shape", "rotation", "size"}]}`
- `compare-numbers`: `{"left", "right", "prompt"}`
- `missing-number`: `{"sequence": [1, 2, null, 4], "prompt"?}`
- `free-text`: `{"text", "read"?, "choices"?, "checks"?, "lines"?, "grown_up"?}`. `text` is said by the grown-up. `read` is printed large, for the child: `\n` starts a line, two spaces leave a wide gap, `pic:cat` is a picture and `__` a box. `choices` are words to circle, `checks` a list with boxes to tick, `lines` a number of rows to write on. `grown_up` puts the item on a gray tint: it is the grown-up's to do

In a prompt, `__` (two underscores) prints a box for a number. Three or more print a line, for words said aloud.

Picture keys come from `assets/picture-words.json`. Printable ids come from `printables/catalog.json`.

## Decodable books

`books/k3-book-fNN.json`: `{"id", "unit", "title", "decodable_patterns", "sight_words", "pages": [{"text", "picture_idea", "picture"}], "questions"}`. The F unit's story screens read the pages, and `tools/make_printables.py` draws each book as a fold-and-staple mini-book. The characters and places are in `books/story-world.md`.

## Checking your work

From the repo root: `bun run --cwd packages/content build` (read the warnings: a warning means something was dropped), `bun test` in `packages/content`, then `bun run verify`. After changing a worksheet spec, run `python3 -I tools/render.py <id>` from this folder; after changing a book or the printable catalog, run `python3 -I tools/make_printables.py`. `python3 -I tools/test_render.py` (also run by `bun test` in `packages/printables`) fails while a committed worksheet differs from a fresh render.

## Assessments, for builders

- Format: each unit's check items are in its `unit.json` (`checks`), and the readiness items are in `level.json` (`readiness`); see FORMAT.md.
- Coverage: `bun test` in `packages/content` confirms every unit check covers each of its unit's standards with at least 2 items and nothing outside the unit, its items name lessons in the unit, and the readiness check covers all 88 standards.
- The .md pages are the printable versions of those items. If you edit an item, update its .md page to match.
- Read-aloud texts inside the checks (Pip and the Rainy Day, Benny and the Red Scarf, All About Frogs, Sea Turtles and others) are original and written for these checks.
