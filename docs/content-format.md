# The content format

How a level's lessons are written on disk, and how to add one by hand. All eleven levels are written this way: K1, K2 and K3 (each adds its own rules in `content/<level>/FORMAT.md`) and the grade levels G1 to G8 (`content/g1` to `content/g8`, with the grade level rules in [elementary-format.md](elementary-format.md)).

The level ids, in order, are `k1`, `k2`, `k3`, `g1`, `g2`, `g3`, `g4`, `g5`, `g6`, `g7` and `g8` (`LEVEL_IDS` in `packages/curriculum/src/levels.ts`). The build imports each level whose `content/<id>/level.json` exists and quietly skips the rest, so a grade level appears in the course, the app and the printables as soon as its folder is added.

Each lesson is two files side by side: a JSON file for everything the app, the printables and the standards maps read (standards, checks, screens), and a Markdown file for the teacher's edition you read as the parent. The build checks every JSON file against a schema, so a typo is reported with its file and field instead of quietly changing what your child sees.

The schemas are in `packages/content/src/canonical/schema.ts` and are built from the course model in `@playhouse/curriculum`, so a screen or a check is written exactly as the app plays it. The importer is `packages/content/src/import/canonical.ts`; it has no code for any one level.

## Layout

```
content/<level>/
  level.json                         the level: name, ages, guide files, end-of-level readiness checks
  README.md, scope-and-sequence.md   the level guide (whatever level.json's "guide" lists)
  printables/, manipulatives/        PDFs named by the lessons and units
  units/
    <unit folder>/                   any folder name; units are sorted by "number"
      unit.json                      the unit: title, weeks, lesson order, guide files, end-of-unit checks
      unit-overview.md, ...          the unit guide (whatever unit.json's "guide" lists)
      activities.md                  hands-on activities, one ## section each (optional)
      lessons/
        <lesson id>-<slug>.json      the lesson
        <lesson id>-<slug>.md        its teacher's edition
```

Word work (`content/words/<level>.json`, Grades 1 to 8), the weekly math mix (`content/mix/<level>.json`, Grades 2 to 8) and whole books with a long piece of writing (`content/reading/<level>.json`, Grades 1 to 8) are 36 weeks for a level; `check` on a mix problem is a sum the tests work out and no page shows. Two problems in every week of the mix come from the grade before. Books and weekly art, music and moving ideas are for a whole level, not a unit: `content/books/<level>.json` and `content/weekly/<band>.json`, in the shapes in `packages/curriculum/src/together.ts`.

For example `content/k2/units/u01-all-about-me/lessons/k2-u01-l01-rhyme-time.json` and `k2-u01-l01-rhyme-time.md`.

Paths written inside the JSON files (`printablePdfs`, `manipulativePdfs`, the level's `guide`) are relative to the level's folder, with forward slashes: `"printables/u01/k2-u01-l01.pdf"`. A unit's `guide` paths are relative to the unit's folder.

## JSON rules

- Plain JSON: double quotes, no comments, no trailing commas. A file that doesn't parse is skipped with a warning.
- An unknown key is an error, so `"titel"` is caught. Leave a key out rather than writing `null`.
- Ids use lower case letters, digits and dashes (`k2-u01-l02`), and are unique across the level. Grade levels and Kindergarten name units by a letter and a number (`m` math, `f` phonics, `r` reading, `w` writing, `l` language, `s` science, `h` history, `c` computing): unit `g1-m01`, lesson `g1-m01-l01`, unit check `g1-m01-check-01`, end-of-level check `g1-exit-01`.
- Standard codes are in canonical long form, as `packages/curriculum/src/standards.ts` writes them: `RF.K.1.d`, `K.CC.B.4.a`, `MP7`, `PK.CS`. Grade levels use their grade's codes the same way (`1.OA.A.1`, `RF.1.2.b`, `3.NF.A.1`). Another spelling is an error that names the right one (`write "RF.K.1d" as "RF.K.1.d"`). Pre-K codes are not written by hand: the build adds them from the Kindergarten codes.
- Text never starts or ends with spaces, and required text is never empty.
- Two-space indent, and short lists on one line, keeps diffs small. `packages/content/src/canonical/write.ts formatJson` writes files this way.

## level.json

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | `k1`, `k2`, `k3`, or `g1` to `g8`, the same as the folder name |
| `name`, `ages` | yes | as the app shows them (`"K2"`, `"4 to 5"`; `"Grade 1"`, `"6 to 7"`) |
| `summary` | yes | one paragraph about the level |
| `guide` | yes | the level guide, in order (see [Guides](#guides)) |
| `readiness` | no | end-of-level check items (see [Checks](#checks)) |
| `extra` | no | facts the level keeps for its own writers and tools (see [Extra facts](#extra-facts)) |

## unit.json

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | `k2-u01`; `g1-m01` in a grade level |
| `number` | yes | sorts the units |
| `title` | yes | `"All About Me"` |
| `theme` | no | one line |
| `weeks` | no | the program weeks the unit runs, `[1, 2, 3, 4]` |
| `lessons` | yes | the unit's lesson ids **in the order they run**. Every lesson file in `lessons/` must be listed, and every listed id must have a file. |
| `guide` | yes | the unit guide, in order (see [Guides](#guides)); `[]` for none |
| `checks` | no | end-of-unit check items |
| `manipulativePdfs` | no | paths of the manipulative PDFs the unit uses |
| `extra` | no | facts the level keeps for its own writers and tools (see [Extra facts](#extra-facts)) |

## The lesson's JSON file

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | `k2-u01-l02` (`g1-m01-l01` in a grade level); the file name starts with it |
| `order` | yes | the lesson's number in its unit, as the course shows it. The running order comes from unit.json. |
| `title` | yes | must match the `# ` heading of the Markdown file, if it has one |
| `strand` | yes | `literacy`, `math`, `social`, `motor` or `world` |
| `domain` | no | the level's own grouping (`phonological-awareness`) |
| `week` | no | program week |
| `standards` | yes | Common Core K, math practice or program codes; at least one |
| `skills` | no | skill ids from `docs/research/standards-map.md` |
| `items` | no | per-item review cards (`"abc-letter-names-upper.M"`); kept for the review scheduler, not in the course yet |
| `foundations` | no | preschool framework codes as written (`"ELOF P-LIT 1"`) |
| `objective` | yes | the goal, for you |
| `objectiveChild` | no | the "I can" line for your child |
| `durationMin` | yes | minutes, a whole number |
| `sessions` | no | how many days the lesson runs over |
| `materials` | no | what to gather, one item per entry |
| `manipulatives` | no | manipulative ids (files in the level's `manipulatives/`) |
| `vocabulary` | no | words to use. An entry is a word, or `{"word", "meaning"}` with a child-friendly meaning. The lesson's page shows both. The first meaning a unit gives a word goes to the unit (`words`), for its crossword, its games and agents; a lesson that means something else by the word says so in its own entry |
| `review` | no | earlier lesson ids revisited in the warm-up |
| `prerequisites` | no | lesson ids to do first |
| `checks` | no | the lesson's check for understanding (see [Checks](#checks)) |
| `printablePdfs` | no | the student page PDFs, in print order |
| `printableSpec` | no | what the level's own page renderer draws (K2: `content/k2/FORMAT.md`, K3: `content/k3/FORMAT.md`); kept as written, not checked by the build |
| `interactive` | no | the on-screen part: `screenMin`, `offscreenMin`, `parentIntro`, `screens` |

### Screens

`interactive.screens` is the list of screens your child plays, written exactly as the app plays them: each has a `type` and that type's fields, as listed in [screen-types.md](screen-types.md) and defined by `ScreenSchema` in `packages/curriculum/src/schema.ts`.

```json
"interactive": {
  "screenMin": 6,
  "screens": [
    {"type": "show", "say": "Rhyming words sound the same at the end. Cat, hat.", "show": {"picture": "cat"}},
    {"type": "choose", "say": "Which one rhymes with cat?", "options": [{"picture": "hat"}, {"picture": "sun"}], "answer": 0},
    {"type": "done", "say": "You found the rhymes!"}
  ]
}
```

A screen that doesn't match its type, or fails the build's screen checks (an answer out of range, too many options), is dropped with a warning naming the lesson and the screen's number; the rest of the lesson still imports. Picture keys come from `packages/art`; an unknown key falls back to an emoji and the spoken word.

Leave `offscreenMin` out unless it differs from `durationMin` less `screenMin`; the build fills it in.

### Checks

A check item is the course's `CheckItem` plus one source-only field:

| Field | Required | What it is |
| --- | --- | --- |
| `id` | yes | unique in the level (`k2-u01-l01-check`, `k2-u01-c01`, `k2-exit-01`, `g1-m01-check-01`, `g1-exit-01`) |
| `prompt` | yes | what you say or do |
| `lookFor` | yes | what "got it" looks like |
| `ifNotYet` | yes | what to do next |
| `standards` | yes | codes, as above |
| `ifEasy`, `milestone`, `skills` | no | |
| `lessons` | no | the lesson ids the check covers. Checked to exist; not copied into the course. |

The same shape is used for a lesson's `checks`, a unit's `checks` and the level's `readiness`.

## The lesson's Markdown file

The teacher's edition, in plain Markdown with no front matter and no fenced JSON. Each `## ` heading starts a section, in the order you want them shown; `###` and deeper stay inside their section. Anything before the first `##`, such as the `# Title` line, is for people reading the file and is not shown in the app.

A `##` heading may end with an anchor, `## Book Nest Picnic {#k1-act-u01-01}`: an id of lower case letters, digits and dashes that other files can refer to. The anchor stays in the file and is left out of the heading the app shows. This holds in every Markdown file the build splits at `##`: teacher's editions, guide files and `activities.md`.

Every lesson needs a `## Questions to ask` section with its five parts, each starting with its label (`Warm-up:`, `Ask, don't tell:`, `If your child is stuck:`, `When they get it right:`, `Come back to it:`), and at least 3 scored screens; `packages/content/tests/lesson-bar.test.ts` checks both. See [socratic-teaching.md](socratic-teaching.md). A level may ask for more sections; K2's list is in `content/k2/FORMAT.md`.

## Guides

A `guide` list says which Markdown files make up a level's or unit's guide, in order. Each entry is either:

- a file name (`"unit-overview.md"`): the file is split into one section per `##` heading, or
- `{"heading": "Unit check for understanding", "file": "check-for-understanding.md"}`: the whole file is one section under that heading.
- `{"heading": "Scope and sequence", "file": "scope-and-sequence.md", "nest": true}`: the same, for a file that is a document of its own. Its `# ` title line is left out and every heading moves down one level (`##` to `###`, outside code blocks), so it reads as part of the section and still reads well on its own.

`activities.md` in a unit folder is read the same way as a file name entry, one activity per `##`.

## Extra facts

`level.json` and `unit.json` may have an `extra` object for facts a level keeps for its own writers and tools, written however the level likes: K1 keeps each unit's `movementGame` and `feelingFocus` there (its record sheets print them) and the year's timings in `level.json`. The build doesn't check `extra` and leaves it out of the course, so nothing the app or the printables show may depend on it. When the app needs one of these facts, give it a real field instead.

## What the build fills in

From the folders: each lesson's `level`, `unitId`, `teacherEdition` (from its Markdown) and `source` (the Markdown file's path). Lists left out become empty lists. In `buildCourse` (`packages/content/src/index.ts`): `offscreenMin` when it is left out, and the New York pre-K codes for K1 and K2 lessons only, from their Kindergarten codes. The `lessons` of a check, a lesson's `items`, `extra` and heading anchors stay in source.

## Adding a lesson by hand

1. Pick the unit folder and the next id (`k2-u03-l10`), and a short slug for the file names.
2. Copy a lesson of the same kind in that unit: both `lessons/<id>-<slug>.json` and `.md`. Change `id`, `order`, `title`, `standards`, `objective`, `durationMin` and the rest in the JSON, and give every check a new `id`.
3. Write the screens. Start from a lesson that uses the same screen types, and check each type's fields in [screen-types.md](screen-types.md).
4. Rewrite the Markdown: a `# ` heading with the same title, then the `##` sections, including `## Questions to ask`.
5. Add the id to unit.json's `lessons` list where it should run. If the unit check covers it, add the id to that check's `lessons`.
6. If it has a student page, add the PDF under `printables/` and its path to `printablePdfs` (K2 draws pages from `printableSpec` with `python3 -I content/k2/tools/render_printables.py`, K3 with `python3 -I content/k3/tools/render.py <id>`).
7. Build and read the warnings: `bun run --cwd packages/content build`. Any warning means something was skipped or dropped; `tests/generated.test.ts` fails until there are none.
8. Refresh the generated maps with `bun run --cwd packages/content standards-map`, then run `bun run verify`.

To add a unit, make its folder under `units/` with a `unit.json` (a new `number`), its guide files and a `lessons/` folder, then add lessons as above.

## Reading the warnings

Each warning starts with the level and names the file:

```
k2: content/k2/units/u01-all-about-me/lessons/k2-u01-l02-letters-m-s.json does not match the format:
  Expected no excess property at ["titel"]
  write "RF.K.1d" as "RF.K.1.d" at ["standards"][0]
k2: k2-u01-l02 screen 4 (choose) dropped: choose answer out of range
k2: content/k2/units/u01-all-about-me/lessons/k2-u01-l10-x.md is not in k2-u01's lessons list in unit.json; it runs last
```

A file that doesn't match is skipped whole; a screen that doesn't match is dropped from its lesson.

## Moving a level to this format

`packages/content/src/convert.ts` is the tool: `convert check <level>` carries a level as its old importer reads it through this format in memory and lists what doesn't come back the same, and `convert <level>` writes the files. The steps are in [maintenance-plan.md](maintenance-plan.md).

The app shows a screen's choices in the order they are written. Put the right one in different places: a test fails when one place holds more than 6 in 10 of a unit's answers.
