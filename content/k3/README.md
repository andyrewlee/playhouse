# Kindergarten (ages 5 to 6)

By the end of this year, your child meets every Common Core Kindergarten ELA and Math standard (all 88) and is ready for 1st grade. It runs about 34 weeks, in short 15-minute blocks.

## Start here (parents)
1. Read `entry-skills.md` and give the one-page beginning diagnostic in `assessments/diagnostic/k3-beginning-diagnostic.md`. It tells you where to start.
2. Read `scope-and-sequence.md` for the year plan and a typical day, and `daily-routines.md` for the short daily review, counting, handwriting and rereading routines.
3. Each lesson's teacher's edition is the Markdown file beside it: `units/<unit>/lessons/<lesson-id>-<slug>.md`. Print the teacher's editions, one book per unit, with `bun run printables:pdf` from the repo root (they come out under `packages/printables/out/print/k3/`).
4. Print the child's worksheet for each lesson from `printables/lessons/<lesson-id>.pdf`, and the manipulatives once from `printables/pdf/` (see `printables/README.md` for what to print on cardstock and how to cut it).
5. After each unit, give the unit check in that unit's `check.md`. At the end of the year, give the readiness check in `assessments/readiness/`.
6. For extra play, use each unit's `activities.md`, and `activities/` (`everyday-learning.md` and `play-ideas-by-week.md`).
7. The why behind it all is in `research/k3-research.md` and `research/why-this-sequence.md`.

## What is here

Kindergarten is written in the shared format ([docs/content-format.md](../../docs/content-format.md)); [FORMAT.md](FORMAT.md) has what is particular to Kindergarten and the guide for writing lessons.

| Folder or file | What it holds |
|---|---|
| `level.json` | The level, its guide files and the end-of-K readiness check items (6 days: all 88 standards, plus science and history) |
| `scope-and-sequence.md`, `entry-skills.md` | The year at a glance and a typical day; what your child can do when Kindergarten starts |
| `units/<code>-<slug>/` | 28 core units plus 1 optional extra unit (29 units, 172 lessons). Each has `unit.json` (weeks, lessons in order, unit check items), `unit-overview.md`, `check.md` (the printable unit check), `activities.md` and `lessons/`: each lesson's JSON (objectives, materials, vocabulary with meanings, app screens, quick checks, worksheet spec) and its teacher's edition in Markdown (purpose, why it matters with evidence, script with what to say, scaffold, extend, common mistakes, check for understanding, Questions to ask). Reading-writing lessons include an original read-aloud. |
| `books/` | 8 decodable books (F03 to F10), JSON, and the story world |
| `printables/pdf/` | 42 manipulatives (ten frames, number lines, hundred chart, counters, dot cards, shape nets, pattern blocks, letter tiles, sound boxes, picture and word cards, sight words, handwriting, writing paper, frames) plus the decodable mini-books |
| `printables/lessons/` | 172 child worksheets |
| `activities/` | Everyday learning and play ideas by week |
| `assessments/` | Beginning diagnostic, readiness check pages, progress tracker |
| `research/` | Kindergarten research guide, why this sequence, verified source list |
| `assets/` | Picture keys (`picture-words.json`, emoji) and cached picture PNGs |
| `tools/` | `render.py` (worksheets), `make_printables.py` (manipulatives and books), `test_render.py` |

## The strands
- **Math (M01-M10):** number sense, numbers 0-10, comparing, shapes, making numbers, addition, subtraction, counting to 100, teen numbers, measurement and data.
- **Phonics and word reading (F01-F10):** letters and sounds, print and phonemic awareness, short a/i/o/u/e, changing sounds, long vowels, sh/ch/th as a 1st-grade bridge; 34 sight words.
- **Reading, writing, speaking and language (R01-R08):** stories, books, nonfiction, opinion, informative and narrative writing, grammar, word meaning.
- **Extra, optional: Computer Science and AI (C01, Thinking Like a Computer):** 8 short lessons to use any time after the fall, about once a week: step-by-step instructions, programming with arrows, finding bugs, repeats, if-then rules, sorting and graphing data, teaching a robot with examples, and checking what a talking computer says. Mostly unplugged games. It practices K standards (position words, counting, sorting, rhyming, speaking) but nothing in 1st grade depends on it, so skip it freely.

## Rebuild

From the repo root: `bun run --cwd packages/content build`, then `bun test` in `packages/content`, then `bun run verify`. The app and the printed teacher's editions read the build, so nothing else needs rebuilding after a teacher's edition or screen change. From this folder:

```
python3 -I tools/render.py           # worksheets, after a worksheet spec changes
python3 -I tools/make_printables.py  # manipulatives and books, after a book or the catalog changes
python3 -I tools/test_render.py      # every committed worksheet matches a fresh render
```

## Notes for the app
- Screen types are in `docs/screen-types.md`. Some prompts and choices are text the app reads aloud, since your child cannot read yet at the start.
- Equation screens can put `?` anywhere (`5 = 3 + ?`, `? = 5 + 3`). Blend sounds can be chunks (`["h","en"]`).
