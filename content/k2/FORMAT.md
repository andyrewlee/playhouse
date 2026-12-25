# K2 content format

K2 is written in the program's shared content format, described in [docs/content-format.md](../../docs/content-format.md): one folder per unit, and two files per lesson, a JSON file (standards, checks, screens, the student page) and a Markdown file (the teacher's edition). This file adds K2's own rules on top of it: the lesson plan, the headings, the student page sections and how K2 writes its screens.

The build checks every JSON file and reports a mistake with its file and field (`bun run --cwd packages/content build`). `python3 -I tools/validate_lessons.py` checks the K2 rules below.

## Folder layout

```
k2/
  level.json                level name, ages, guide files, end-of-K2 readiness checks
  README.md                 index of everything (the level guide)
  FORMAT.md                 this file
  scope-and-sequence.md     the year at a glance, every lesson id
  end-of-level-mixed-review.md   the mixed review at the end of K2
  standards-map.md          K2 skill -> Common Core K standard (+ .json)
  research/                 K2 developmental expectations and evidence
  assets/picture-library.json   picture keys usable in printables and the app
  manipulatives/            printable PDFs + generator script
  units/uNN-<slug>/
    unit.json               unit number, title, weeks, lesson order, unit checks
    unit-overview.md        unit teacher's guide (goals, weekly plan, vocab, books)
    check-for-understanding.md     unit check, the parent's guide to it (the items are in unit.json)
    activities.md           hands-on activities and play ideas for the unit
    lessons/k2-uNN-lNN-<slug>.json   one lesson: standards, checks, screens, student page
    lessons/k2-uNN-lNN-<slug>.md     its teacher's edition
  printables/uNN/           rendered student pages (PDF) made from lesson specs
  tools/                    validators and renderers
```

## Lessons

File names: `k2-uNN-lNN-<short-slug>.json` and `.md` (e.g. `k2-u01-l02-letters-m-s.json`). Literacy lessons are l01 to l04, math lessons l05 to l08. Every unit adds one more lesson, l09 (writing, speaking or math), and unit 6 adds l10, so units 1 to 8 have 73 lessons. Unit 9 is an optional extension of 6 computing lessons (l01 to l06), so K2 has 79 lessons. Each lesson id is listed, in order, in its unit's `unit.json`.

### The lesson's JSON: `<id>-<slug>.json`

Every field is described in [docs/content-format.md](../../docs/content-format.md#the-lessons-json-file). K2 lessons use them like this:

```json
{
  "id": "k2-u01-l02",
  "order": 2,
  "title": "Meet M and S",
  "strand": "literacy",
  "domain": "letters-sounds",
  "standards": ["RF.K.1.d", "RF.K.3.a"],
  "skills": ["abc-letter-names-upper", "abc-letter-names-lower", "ph-consonant-sounds"],
  "items": ["ph-consonant-sounds.m", "ph-consonant-sounds.s"],
  "foundations": ["ELOF P-LIT 4", "CA PLF RL 3.2"],
  "objective": "I can name M and S, say their sounds, and find them in words.",
  "objectiveChild": "I can name M and S, say their sounds, and find pictures that start with them.",
  "durationMin": 18,
  "sessions": 3,
  "materials": ["letter cards m s", "mirror", "small objects starting with m and s", "paper bag"],
  "manipulatives": ["letter-cards", "picture-cards"],
  "vocabulary": ["letter", "sound", "starts with"],
  "review": ["k2-u01-l01"],
  "checks": [{"id": "k2-u01-l02-check", "prompt": "...", "lookFor": "...", "ifNotYet": "...", "standards": ["RF.K.1.d"], "milestone": "Names m and s and gives both sounds on 2 different days, in 2 formats."}],
  "printablePdfs": ["printables/u01/k2-u01-l02.pdf"],
  "printableSpec": {"page_title": "M and S", "sections": []},
  "interactive": {"screenMin": 6, "screens": []}
}
```

- `domain`: literacy: `phonological-awareness`, `letters-sounds`, `books-print`, `writing`; math: `counting-cardinality`, `operations`, `geometry`, `measurement-data`, `patterns`; either strand: `computing` (unit 9 and computing extras; tag `PK.CS` in `standards`).
- `standards`: the Common Core K standards the lesson builds toward (see `standards-map.md`), in long form (`RF.K.1.d`).
- `durationMin`: 15 to 20 in all, about 12 off screen plus the app part. `interactive.screenMin`: the app part, 5 to 8 minutes, never over 10; off screen at least twice as long.
- `sessions`: 3. Day 1 teach, Day 2 practice (in the lesson), Day 3 an activity from `activities.md`.
- `checks`: one item, the lesson's check for understanding; its `milestone` is the mastery line ("on 2 different days, in 2 formats").

### The teacher's edition: `<id>-<slug>.md` (required headings, in this order)

```
# <title>

## At a glance
One or two sentences a busy parent can read in 10 seconds. Then, as its own paragraph, `**The one thing:** ...`: the single trick or trap a parent who reads nothing else must know, not said twice.

## Objective
Child-friendly "I can..." plus a parent version.

## Why it matters
3 to 5 sentences: what this builds toward (name the Kindergarten standard in plain words)
and the evidence, cited as [Author Year] keys from research/k2-evidence.md.

## Materials
Bulleted list. Household items preferred. Name any printable from manipulatives/.

## Before you start (2 minutes)
Setup steps.

## Lesson script
### Warm-up: quick review (2 min)
### I do: show (3 min)
### We do: together (4 min)
### You do: your child's turn (3 min)
### Wrap-up (1 min)

Every step gives the exact words in **Say:** lines, what to **Do:**, and what to **Listen for:**.
Use "your child" (not a name). Sounds are written between slashes, /m/, and you say the
pure sound with no "uh" on the end ("mmm", not "muh").

## Questions to ask
Five bullets with these bold labels, about 120 to 200 words: **Warm-up:** (a diagnostic question and where to go next), **Ask, don't tell:** (predict, explain, "How do you know?", and a Teddy mistake: "Is Teddy right?"), **If your child is stuck:** (narrower questions, then show, then let your child do one), **When they get it right:** ("Why...?" and a transfer to somewhere new), **Come back to it:** (an unannounced review in a day or two, and a mixed check later in the week).

## Day 2: practice in a new format
A different game or setting for the same skill (spacing + varied practice). End by naming the Day 3 activity from activities.md.

## If it's too hard (scaffold)
3+ concrete moves, from smallest help to most.

## If it's easy (extend)
2+ concrete next steps that stay inside K2 scope.

## Computer science twist
Optional, for every lesson outside unit 9: a harder, no-screen version of the same skill with one computer science or AI idea. Shape and rules in [docs/cs-twists.md](../../docs/cs-twists.md).

## Common mistakes and what to do
Table: | What you might see | Why it happens | What to do |

## Check for understanding
What to ask, what a "got it" looks like, what "not yet" looks like, and where to record it
(the unit check sheet). Never a test; observe during play.

## Words to use
Vocabulary the parent should model.

## Off-screen and everyday
1-2 ways to practice during daily life (car, bath, grocery store).
```

### The student page: `printableSpec` (required)

The lesson's student page, drawn by `python3 -I tools/render_printables.py` into the PDF named in `printablePdfs`. Pictures must be keys from `assets/picture-library.json`.

```json
"printableSpec": {
  "page_title": "M and S",
  "instructions_for_parent": "Read each line to your child.",
  "sections": [
    {"type": "letter_find", "prompt": "Circle every m.", "target": "m", "letters": "mamsmtmasmtm"},
    {"type": "draw_box", "prompt": "Make a big M and a little m all by yourself.", "lines": 0},
    {"type": "picture_choice_row", "prompt": "Circle the pictures that start with /m/.", "pictures": ["moon","sun","monkey","map"], "answer": ["moon","monkey","map"]}
  ]
}
```

Section types the renderer supports (use only these):

| type | fields | draws |
|---|---|---|
| `text` | `text` | a line of large text read aloud by the parent |
| `trace_letter` | `letter`, `case` (upper/lower), `count` | **not used in K2** (formal letter formation starts in K3); kept for K3 |
| `trace_numeral` | `numeral` (0-9), `count` | same for numerals |
| `trace_name` | `count` | blank handwriting lines with a box for the parent to write the child's name to copy |
| `picture_choice_row` | `prompt`, `pictures[]` (2-5), `answer[]` | a row of pictures to circle |
| `picture_match` | `prompt`, `left[]`, `right[]` (pictures, letters or numerals; same length) | two columns to draw lines between; prefix letters with `letter:` and numerals with `num:` (e.g. `"letter:m"`, `"num:4"`) |
| `count_and_circle` | `prompt`, `items[]`: `{picture, count, choices[3]}` | groups of pictures with 3 numerals to circle |
| `count_and_write` | `prompt`, `items[]`: `{picture, count}` | groups of pictures with a box to write or dot-stamp the number |
| `ten_frame` | `prompt`, `frames[]`: `{filled, size}` (size 5 or 10) | five or ten frames, partly filled, child fills or counts |
| `dot_card_row` | `prompt`, `cards[]` (numbers 0-10, dice layout to 6, ten-frame layout above 6) | quick-look dot cards |
| `pattern_strip` | `prompt`, `sequence[]` of `circle-red` style tokens (shape in circle/square/triangle/star/heart; color in red/blue/yellow/green/orange/purple) and `"?"` | a strip to continue |
| `shape_find` | `prompt`, `target` (circle/square/triangle/rectangle/hexagon/oval/rhombus), `count` | a scatter of shapes to color the target |
| `compare_groups` | `prompt`, `left: {picture, count}`, `right: {picture, count}`, `ask` (more/fewer/same) | two groups to compare |
| `size_compare` | `prompt`, `pictures[]`, `sizes[]` (0.4-1.0), `ask` (biggest/smallest/longest/shortest/tallest) | same picture at different sizes |
| `sort_mat` | `prompt`, `categories[]` (labels or pictures), `pictures[]`, `spaces` (for a graph: how many pictures high) | cut-and-sort sheet: pictures to cut, mat to glue |
| `sequence_cards` | `prompt`, `steps[]` (2-4 short captions, each with a `picture`) | cut-and-order story strip |
| `draw_box` | `prompt`, `lines` (0-2 handwriting lines under the box) | a drawing box |
| `letter_find` | `prompt`, `target`, `letters` (string of 12-24 letters) | a grid of letters, circle the target |
| `number_line` | `prompt`, `from`, `to`, `blanks[]` | a number path with missing numbers |

Any section can also have `key`: the answer to print for the parent. Without it the renderer prints the numbers or pictures
that are shown, which is wrong when the task changes them ("draw 3 more", "how many more make 10?", "one less").

### The app part: `interactive.screens` (required)

Screens are written exactly as the app plays them; every type and field is in [docs/screen-types.md](../../docs/screen-types.md). Every screen is spoken aloud by the app (`say` is the text-to-speech line); the child cannot read yet, so nothing depends on reading. Write phonemes in `say` as "the sound mmm" with a matching `phoneme` field so the app can play a recorded sound instead of text-to-speech.

```json
"interactive": {
  "screenMin": 6,
  "screens": [
    {"type": "show", "say": "This is the letter M. M says mmm.", "show": {"letter": "M m"}, "phoneme": "m"},
    {"type": "choose", "say": "Tap the letter that says mmm.", "phoneme": "m", "options": [{"letter": "m"}, {"letter": "s"}, {"letter": "a"}], "answer": 0},
    {"type": "choose", "say": "Which one starts with mmm?", "options": [{"picture": "moon"}, {"picture": "sun"}], "answer": 0},
    {"type": "done", "say": "You found M!"}
  ]
}
```

The types K2 uses (the older K2 names, from before the shared format, are in brackets):

| type | use it for |
|---|---|
| `show` (say) | a spoken line with something to look at: `show` is `{letter}` / `{picture}` / `{numeral}` / `{dots}` / `{shape}` |
| `say-aloud` (say with nothing to show) | the child says something out loud; `parentCard` tells you what to listen for |
| `listen` (listen_repeat) | say it with me: `phoneme` or `word`; the mic is optional and the app always moves on |
| `choose` (tap_choice) | pick one or more of `options`; `answer` is the index, or a list of indexes |
| `count` (count_tap) | count `count` pictures in an `arrangement` (line, scatter, ten-frame, circle), then pick the number; `answer` is the number itself, one of `options` |
| `flash` (subitize_flash) | a quick look at `dots` (1 to 10) in a `layout` (dice, random, ten-frame) for `flashMs` (1000 to 2000); `answer` is the number itself |
| `sort` (drag_sort) | drag `items` into `bins`; each item's `bin` is its bin's index |
| `build` (drag_build) | fill a `container` (ten-frame, five-frame, plate) with `target` copies of `item` |
| `trace` | trace `glyph` with `case` |
| `order` (sequence_order) | put `items` (`{picture, text}`) in order; write them in the right order, the app shuffles |
| `pattern` (pattern_next) | pick what comes next in `sequence` (tokens as on the student page); `answer` is the index |
| `blend` | blend `parts` and pick the picture; `answer` is the index |
| `story` | a short read-aloud, `pages` of `{say, picture}` |
| `done` (celebrate) | the last screen: one calm line naming the strategy |
| `program`, `debug`, `teach-robot`, `next-word` | computing screens (tag the lesson `PK.CS`), as in `docs/screen-types.md`: a rabbit grid to plan arrows on, a plan with one wrong step, a robot that learns from sorted examples (write it so the robot makes exactly one mistake that one more example fixes), and a rhyme whose next word the child guesses. Never say a computer is alive or always right. |

Rules for interactive screens: 6 to 12 screens; never more than 2 new ideas; the child should get about 80% right (research: retrieval helps preschoolers only when they mostly succeed), so start with a choice of 2, then 3. End with `done`.

- **`hints`** on any scored screen: the narrowing lines for a second miss, narrower questions first, never the answer (e.g. "Count the dots on this side first. How many?").
- **Wrong answers follow 3 steps.** Miss 1: a neutral line ("Hmm, let's look again") and the instruction replays; no buzzer, red X or sad sound. Miss 2: narrow it (remove a choice, highlight, or play a hint). Miss 3: show and say the answer, then the child taps it. The child always finishes the item having done it. The app logs the hint level (0-3), makes the next item easier, and does not re-ask a missed item in the same session.
- **Praise** names what your child did ("You touched each one as you counted"), never "smart" or "genius", and not after every tap. No stickers, stars, coins, points or streaks. `done` is one calm line naming the strategy.
- Keep each spoken `say` under about 12 words where possible; split longer ones across screens.

## Unit files

`unit.json` (fields in [docs/content-format.md](../../docs/content-format.md#unitjson)): `id`, `number`, `title`, `theme`, `weeks`, the `lessons` in running order, `guide`, which is `["unit-overview.md", {"heading": "Unit check for understanding", "file": "check-for-understanding.md"}]`, and the unit check items in `checks`.

`unit-overview.md` headings: `## Big ideas`, `## What your child will learn` (by strand), `## Weekly plan` (a table of days), `## Vocabulary`, `## Books to read this unit` (well-known titles plus our own story text, so nothing needs buying), `## Materials for the whole unit`, `## Spaced review this unit` (which earlier skills come back), `## Notes for parents`.

`activities.md`: 8 to 12 activities per unit. Each: `## Name`, then **Skill** (lesson ids), **Time**, **You need**, **How to play** (numbered steps with Say lines), **Make it easier**, **Make it harder**, **Why it works** (one sentence).

`check-for-understanding.md`: the parent's guide to the unit check: per skill in the unit, a task done as play, the exact prompt, a "got it / almost / not yet" description, and what to do next for each, ending with a printable record table (the child does not see it). It is shown whole under the heading "Unit check for understanding". The check items themselves are in `unit.json` `checks`, each with `id`, `prompt` (with "You need: ..."), `lookFor`, `ifNotYet`, `standards`, `milestone`, `skills` and the `lessons` it checks:

```json
{"id": "k2-u01-c02", "prompt": "What's this letter's name? ...", "lookFor": "Names at least 7 of the 8 cards on 2 days", "ifNotYet": "One letter of the day, ...", "standards": ["RF.K.1.d"], "milestone": "names uppercase and lowercase M, S, A, T", "skills": ["abc-letter-names-upper"], "lessons": ["k2-u01-l02", "k2-u01-l03"]}
```

The end-of-K2 items are written the same way in `level.json` `readiness`: the 21 readiness checks (`k2-exit-NN`, whose guide is the readiness section of unit 8's `check-for-understanding.md`) and the 15 mixed review games (`k2-mix-NN`, whose guide is `end-of-level-mixed-review.md`).

## Writing rules

- Plain, warm language for a parent with no teaching background. Short sentences.
- Child is "your child" in teacher text; the app speaks to the child as "you".
- Every lesson must work with household items plus our printables. No purchase required.
- Sessions 10-15 minutes. Stop while it's still fun.
- Cite evidence only from `research/k2-evidence.md` keys or the shared `learning-program/research/` notes. Never invent a study.
- Books: only very well-known titles, always with "or any book about ___" so a library swap works.

# Files and rebuilding

## How K2 is grounded in standards

Common Core starts at Kindergarten, so K2 (the year before) works toward it in two layers:

- **Common Core Kindergarten** is where K2 is headed. Every lesson, lesson check, unit check, end-of-K2 readiness item and hands-on activity lists the Common Core Kindergarten codes it works on (a preschool-sized step toward each one), plus a math practice code (MP1 to MP8) for patterns and program codes for what Common Core doesn't cover: `PK.MOTOR` (hand skills), `PK.SEL` (feelings and turn-taking), `PK.EF` (self-control games), `PK.SCI` (observing the world) and `PK.CS` (computing).
- **New York State Prekindergarten Learning Standards (2019)** are the year-before-kindergarten standards. Each lesson's pre-K standards follow from its Kindergarten codes, and all 44 are covered across K1 and K2 lessons and daily routines.

Where to see them:

- **Each lesson's teacher's edition** opens with "Standards this lesson works on": every code in plain words, then the New York pre-K standards it builds.
- **The app** shows the same list on each lesson's page for you.
- **Each activity** in a unit's Activities names its codes on a `**Standards:**` line, or takes them from the lesson on its `**Skill:**` line.
- **[standards-map.md](standards-map.md)**: every Common Core Kindergarten standard, the K2 lessons that build toward it and how far K2 takes it (introduced, practiced, mastered for K2, or left for K3).
- **[docs/prek-standards-map.md](../../docs/prek-standards-map.md)** and **[docs/coverage-matrix.md](../../docs/coverage-matrix.md)**: generated from the lessons, so they always match them.

The tags were checked against what each lesson, check and activity actually asks your child to do (December 2026), and the tests in `packages/content/tests/k2-standards.test.ts` keep every item tagged with real codes.

## What's in each lesson

Every lesson is two files in `units/uNN-*/lessons/`:

- **Teacher's edition** (`k2-uNN-lNN-*.md`): at a glance, objective, why it matters (with the research behind it), materials, setup, a word-for-word script (warm-up review, I do, We do, You do, wrap-up), Questions to ask (the Socratic questions for each step), a Day 2 game, how to make it easier or harder, common mistakes and what to do, how to check understanding, words to use, and everyday practice ideas.
- **Lesson data** (`k2-uNN-lNN-*.json`): Common Core codes, program skill ids (`skills`, `items`) for the app's review scheduler, minutes, materials, manipulatives, spaced-review links, the check for understanding with its mastery rule, the printable student page (rendered to `printables/uNN/<lesson id>.pdf`) and the spoken app screens.

## Everything else

| Path | What it is |
|---|---|
| [scope-and-sequence.md](scope-and-sequence.md) | Year plan, every lesson id and standard, K1→K2→K3 handoffs, daily routines, decisions |
| [standards-map.md](standards-map.md) / `.json` | Every Common Core K ELA and Math standard → the K2 lessons that build toward it, how far K2 goes, ELOF and California codes |
| [research/k2-evidence.md] | Checked citations behind the lessons (cited in lessons as [Author Year]) |
| [research/k2-developmental-expectations.md] | What 4-to-5-year-olds typically do, the normal range, when to ask the pediatrician |
| [manipulatives/](manipulatives/) | 25 print-ready PDFs: letter cards and tiles, picture/rhyme/syllable cards, sound boxes, numeral and dot cards, five and ten frames, counters, number paths, race board games, shape cards and nets, pattern tiles, position cards, part-whole mat, measuring strips, graph and sort mats, story cards, name card, alphabet chart, handwriting paper |
| [printables/](printables/) | 79 student pages (PDF), one per lesson |
| [FORMAT.md](FORMAT.md) | How K2 lessons are written (lesson files, student page and app screens); the shared format is in [docs/content-format.md](../../docs/content-format.md) |
| [assets/picture-library.json](assets/picture-library.json) | Picture keys used by printables and the app |

## Rebuilding

```
python3 -I tools/validate_lessons.py          # check every lesson against FORMAT.md
python3 -I tools/render_printables.py         # student pages -> printables/
python3 -I tools/make_manipulatives.py        # manipulatives -> manipulatives/
```

QA: `python3 -I ../qa/checks/lesson_checks.py --root units` reports 0 errors for K2 (4 warnings: Math-Practice-only pattern tags, one 7-section numeral page); `pdf_checks.py` reports 0 errors for printables and manipulatives.

## Decisions and why

- **Letter order.** The program's research notes suggest m s a t, p i n f, o d c g, h e r l k, u b j w, v x y z qu. K2 keeps its own order (above), which also starts with stretchy, high-use sounds, keeps b/d and p/q in different units, and covers every letter; K3 reviews all 26 letters from the start, so the two orders meet without gaps. The lessons were written to this order, and changing it would not change what your child can do by the end of K2.
- **Sound-play order.** K1 already clapped syllables, so K2 goes rhyme → first sounds → deeper syllable work (blending and splitting compound and 2-3 syllable words) → onset-rime → 3-sound blending, with splitting 3 sounds and letter tiles in unit 8 as a preview, not a check. k2-u08-l03 only uses letter tiles if your child knows at least 8 letter sounds and can blend spoken sounds; otherwise it stays an oral game.
- **No praise loops.** No stickers, stars, points or streaks; the app's celebrate line names what your child did ("You touched each one as you counted"). Wrong answers get a 3-step hint ladder and your child always finishes the item successfully.
