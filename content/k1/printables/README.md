# Pre-K 3 student pages (printables)

This folder holds the printed student page for every Pre-K 3 lesson: **71 lessons, 71 PDFs** (the 64 first lessons, the 3 added in round 2: k1-u03-m5 Block Towers and Puzzles, k1-u06-m5 One More, One Less, k1-u07-m5 Fair Share Snack, and the 4 computing lessons added in round 4: k1-u04-c1, k1-u05-c1, k1-u07-c1, k1-u08-c1). Each lesson's JSON file, `../units/<unit>/lessons/<lesson-id>-<slug>.json`, has a `printableSpec` that describes its page(s). A script turns those specs into ready-to-print PDFs, so the lesson plan and the page can never drift apart.

## What's here

- `pdf/<lesson-id>.pdf`: the student page(s) for one lesson. The lesson's "Materials" list names this file.
- `src/lesson_pages.py`: the generator for these lesson pages.
- `src/k1print.py`: shared drawing helpers (pictures, shapes, dots, tracing lines, fonts, footer). Other Pre-K 3 scripts use it too.
- `src/pictures-k1.json`: extra picture names for Pre-K 3 (on top of the shared Pre-K 4 picture library).

The manipulatives (picture cards, dot cards, counters, mats) live in `../manipulatives/`, not here.

Every page has:
- a big title,
- a gray **FOR YOU** box with what to do (this is for you to read, not for your child),
- big pictures, shapes, dots or letters, with at most 4 things on a page,
- small gray lines under some pictures, also for you (the task or what to say),
- a footer with the lesson id, the page's skill id(s) and a **3-box tally** for each skill: **on their own / a little help / not yet**.

Green dots mean "start here" on tracing lines. Blue dots mark the second stroke of a cross. A solid gray line is your model to copy; dashed gray lines are for tracing.

## Fonts and sizes

- Letters, numerals, names and picture labels your child looks at use **Andika** (the same letter shapes as Pre-K 4 and Kindergarten: single-storey a, simple capitals), never smaller than **24 pt**.
- Words for you (the FOR YOU box, gray task lines, "Grown-up: write your child's name here") use DejaVu Sans at 12 pt or more. Only the footer is smaller.
- A label too long to be a picture label (a whole sentence) prints in the grown-up font, because you read it to them.

## The tally footer

Each page's `skill_ids` (1 or 2 skill ids from the lesson's `skills`) print in the footer in plain words (`SKILL_WORDS` in `src/k1print.py`), each with three small boxes: **on their own**, **a little help**, **not yet**. Tick one box each time they do the page or the activity. These ticks feed the review schedule and the secure rule in each lesson's "Check for understanding" (4 of their last 5 tries on their own, across at least 3 days spanning a week or more, in at least 2 formats). Unit 1 is exposure only: you can tick, but nothing is scored.

## How to print

- Paper: US Letter, or A4 at the same size: the pages keep about 0.4 in clear at each edge. Print at **100% / Actual size** (turn off "Fit to page"), so tracing lines and cards come out the right size.
- Print anything you cut on **one side of the paper**, or you cut up the page on its back too.
- Color is best (pictures and color-sort pages), but black and white works for everything except the color pages.
- **Cardstock** for anything with dashed cut lines (cards, tiles, puzzle pieces, sorting pieces). They last longer and are easier for small hands.
- Game boards print sideways (landscape). Your printer should rotate them on its own.
- Pages are meant to be reused: slide a page into a clear sheet protector and use a dry-erase crayon, or just print again.

## How to make the PDFs again

Run these from `k1/printables/src/` (needs Python 3 with reportlab and Pillow, already installed here):

```
python3 lesson_pages.py                 # every lesson that has a printableSpec
python3 lesson_pages.py k1-u03-m2       # just one lesson
python3 lesson_pages.py k1-u03-m2 k1-u05-l2   # a few lessons
```

The script prints one line per lesson (`OK`, `SKIP` if there is no printableSpec yet, or `FAIL`), plus `WARN` lines when a printableSpec uses a key or picture name it does not know, a removed picture name, or skill ids that are missing or not in the lesson's `skills`. It never stops on a bad spec: anything it cannot draw shows as a clean labelled box, and the warning tells you which lesson to fix. `python3 -I test_pages.py` fails on any of these warnings and needs no emoji font, so GitHub runs it on each push. A full run (no lesson ids, default output folder) also deletes PDFs whose lesson id no longer has a lesson file (`DEL` lines).

## How to put your child's name on the pages

Lesson files say `{{child_name}}` and `{{name_letters}}` instead of their name. The shared PDFs leave a blank line or a "Grown-up: write your child's name here" box in those spots.

To print a personal copy with your child's name filled in, add `--name` and send the files to their own folder, so the shared copies stay blank:

```
python3 lesson_pages.py --name AVA --out ../pdf-named
python3 lesson_pages.py k1-u08-l4 --name AVA --out ../pdf-named
```

Use the spelling you want them to see. Name tracing is always printed in capital letters. You can also set it once with `export K1_CHILD_NAME=AVA`. With a name, "a letter not in your child's name" becomes a real letter that is not in your child's name (M, S, A, T, P or I when one of them is free).

## Notes for lesson writers

- Layouts: `pairs`, `grid`, `trace`, `cut-out`, `mat`, `sequence`, `board`, `free-draw` (see `../FORMAT.md`). Other names fall back cleanly: `blocks`, `tower`, `puzzle`, `spatial`, `plates`, `share`, `five-frame`, `ten-frame`, `shapes` draw as a grid; `one-more`, `one-less`, `more-less` as pairs; `number-road` as a board. An unknown layout draws as a grid with a warning.
- Every page needs `"skill_ids": [...]` (1 or 2 ids from the lesson's `skills`). Only the first 2 print in the tally.
- Picture names come from `src/pictures-k1.json` and `../../k2/assets/picture-library.json`. Simple plurals and a few common words (bunny, puppy, plate, bridge, grass, stop sign, thumbs up, cracker) also work. Shape names like `triangle-turned`, `circle-small`, `triangle-open`, `rounded-triangle`, `thin-triangle`, `wavy-circle`, `square-45` draw as shapes.
- **Removed picture names** (the picture showed something else): mat, rug, mop, bun, wagon, watering-can, whistle, man, socks, seed. They print as labelled boxes and the script warns. Use broom, bagel, cart, bucket, horn, yarn, sprout, sock, dad or another word.
- Keys the generator understands include: `pictures`, `sizes`/`lengths`, `counts`, `count`, `arrangement` (dice, line), `numeral`, `numeral_choices`, `letter`, `letters` (a phrase like "a letter not in your child's name" becomes a grown-up box, or a real letter with `--name`), `names` (with `decoy-short`, `decoy-long`, `decoy-other`) and `case` (upper, as-written), `shape`, `shapes`, `color`/`colors`, `stroke` (vertical, horizontal, circle, cross, dots), `start_dots`, `guides` (dotted, dots-only or none), `model_lines` (solid model strokes to copy), `min_length_cm` (warns if a stroke prints shorter), `pattern`, `segments` (a snake to color part by part), `position` or `<noun>_places`, `orientation` (upside-down), `rhyme` (adds thumbs up and down), `frame`/`boxes`/`spots`, `text`, `label`, `task`, `scene`, `caption_for_parent`, `group` (sorting mats), `spaces`/`squares`/`spinner` (boards), `picture_frame`, `writing_lines_for_parent`, `dictation_line`, `date_line`, and the page key `cut_outs`.
- Round 2 keys:
  - Shapes in many turns, with non-examples: `rotate` (degrees, or a `rotations` list), `examples`, `non_examples` (mixed in with the examples; each non-example gets a small gray "not a triangle" line for you), or `"non_example": true` on one choice.
  - Five- and ten-frames: `"five_frame": true` (empty), `"five_frame": 3` (3 counters in it), `ten_frame`, `filled`, `five_frames: [2, 4]` (a row of frames). `picture` + `count` with a frame puts the pictures in the boxes. A `five-frame` layout gives every item a frame.
  - Block models: `blocks` (a list of colors, bottom first, or a number with `colors`), `tower`, `stack`, with `model` or `arrangement` saying tower, line/row, "two and one on top" or bridge. `build_here` (or a task with copy/build) adds an empty dashed space beside it.
  - Puzzles: `"puzzle": "cat"` or `picture` + `pieces` (2 to 9). A `guide` about a faint picture makes the board; `cut_lines` makes the pieces page (solid lines, plus dotted lines for a harder cut such as 6). Both together give board on top, pieces below. `"puzzle": "square", "shapes": [...]` is a shape puzzle outline.
  - One more, one less: `picture` with `start`/`before`/`count`, and `change` ("one more", "one less") or `add`/`take_away`. `after` (or `"show_after": true`) shows the new group; otherwise a ? box.
  - Fair share: `plates` (a number, or a list of how many are already on each plate), `snack` and `count`/`snacks` (the pile to share), `per_plate`, `"shared": true`.
  - Cut-and-glue patterns: `pictures` + `pieces_each` makes the cut pieces; `boxes` adds the glue strip above them.
  - Empty balloons to color (one per clap or per letter): `"balloons": 2`.
- More than 4 items on a page are split evenly over two or more pages (cut-out cards too). Sorting mats and boards stay on one page.

## Generated PDFs

| Lesson | Title | Pages |
|---|---|---|
| k1-u01-l1 | Book Buddies | 1 |
| k1-u01-l2 | Listening Ears | 1 |
| k1-u01-l3 | My Name Is Special | 1 |
| k1-u01-l4 | Rain Lines | 1 |
| k1-u01-m1 | Same or Different | 1 |
| k1-u01-m2 | Color Sort | 1 |
| k1-u01-m3 | One and Two | 1 |
| k1-u01-m4 | Counting Songs | 1 |
| k1-u02-l1 | Nursery Rhyme Time | 1 |
| k1-u02-l2 | Print Says Something | 2 |
| k1-u02-l3 | Clap the Words | 2 |
| k1-u02-l4 | Road Lines | 1 |
| k1-u02-m1 | Circles All Around | 1 |
| k1-u02-m2 | Square Hunt | 2 |
| k1-u02-m3 | In, On, Under | 1 |
| k1-u02-m4 | How Many? Up to 3 | 1 |
| k1-u03-l1 | Clap the Animal Names | 2 |
| k1-u03-l2 | My Name Letters | 2 |
| k1-u03-l3 | Who and Where? | 1 |
| k1-u03-l4 | Round and Round | 2 |
| k1-u03-m1 | Triangle Time | 2 |
| k1-u03-m2 | Big and Little | 2 |
| k1-u03-m3 | Quick Look 1 to 3 | 4 |
| k1-u03-m4 | Count the Animals | 2 |
| k1-u03-m5 | Block Towers and Puzzles | 2 |
| k1-u04-l1 | Rhyme or Not? | 1 |
| k1-u04-l2 | Meet M and S | 1 |
| k1-u04-l3 | First, Next, Last | 1 |
| k1-u04-l4 | Plus Signs | 1 |
| k1-u04-m1 | Shape Sort | 1 |
| k1-u04-m2 | More or Fewer? | 1 |
| k1-u04-m3 | Snack Patterns | 1 |
| k1-u04-m4 | Give Me 3 | 1 |
| k1-u04-c1 | Picture Recipe | 1 |
| k1-u05-l1 | Rhyme Finish | 1 |
| k1-u05-l2 | Meet A and T | 2 |
| k1-u05-l3 | Wonderful Words | 2 |
| k1-u05-l4 | Build a Snowman | 2 |
| k1-u05-m1 | Quick Look 4 | 2 |
| k1-u05-m2 | Numerals 1, 2, 3 | 3 |
| k1-u05-m3 | What Comes Next? | 4 |
| k1-u05-m4 | Long and Short | 1 |
| k1-u05-c1 | Guess the Next Word | 1 |
| k1-u06-l1 | Clap 3 Syllables | 2 |
| k1-u06-l2 | Meet P and I | 2 |
| k1-u06-l3 | Tell It With Toys | 2 |
| k1-u06-l4 | My First Letter | 2 |
| k1-u06-m1 | Numerals 4 and 5 | 2 |
| k1-u06-m2 | Number Road Game | 1 |
| k1-u06-m3 | Same Number? | 1 |
| k1-u06-m4 | Heavy and Light | 1 |
| k1-u06-m5 | One More, One Less | 1 |
| k1-u07-l1 | Which One Rhymes? | 1 |
| k1-u07-l2 | Letter Hunt | 1 |
| k1-u07-l3 | Beginning, Middle, End | 1 |
| k1-u07-l4 | Draw and Tell | 1 |
| k1-u07-m1 | Shape Hunt | 1 |
| k1-u07-m2 | Next To, Behind, In Front | 1 |
| k1-u07-m3 | Sort and Count | 2 |
| k1-u07-m4 | Count to 10, Touch to 5 | 1 |
| k1-u07-m5 | Fair Share Snack | 1 |
| k1-u07-c1 | Teach the Robot to Sort | 1 |
| k1-u08-l1 | Letter Parade | 2 |
| k1-u08-l2 | Rhyme and Clap Party | 2 |
| k1-u08-l3 | My Book About Me | 2 |
| k1-u08-l4 | My Name Marks | 2 |
| k1-u08-m1 | Count and Show | 2 |
| k1-u08-m2 | Shape Pictures | 2 |
| k1-u08-m3 | Pattern Maker | 2 |
| k1-u08-m4 | Compare It! | 2 |
| k1-u08-c1 | Find the Silly Step | 1 |

All 71 Pre-K 3 lessons have a page. If a lesson file changes, run the generator again and this list stays the same (one PDF per lesson id).
