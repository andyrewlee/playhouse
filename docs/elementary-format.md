# Grades 1 to 5: format and lesson writer guide

Grades 1 to 5 (levels `g1` to `g5`) are written in the shared format in [content-format.md](content-format.md): read that first. This page adds what is particular to the grade levels. The plan for every grade, with its units and the Common Core codes each unit teaches, is in [elementary-plan.md](elementary-plan.md).

## Who the lessons are for

A parent teaching their own child at home, one child at a time. The parent is not a trained teacher, so the teacher's edition tells them exactly what to do and say, why, and what to do when it goes wrong. Write warmly, plainly and concretely, in short sentences.

Call the learner "your child" and "they" (never "she" or "he"), so the lessons fit any child. Characters in a reading passage or a word problem can have any name and pronoun; use everyday first names only, never a real public person.

## Layout

```
content/g1/
  level.json                    id "g1", name "Grade 1", ages "6 to 7", the guide files
  FORMAT.md                     points here
  README.md                     the grade at a glance (guide)
  scope-and-sequence.md         units in order with their codes (guide)
  units/<code>-<slug>/          for example m01-adding-and-subtracting-within-20
    unit.json                   title, theme, lessons in order, unit check items
    unit-overview.md            what the unit is about, the lessons at a glance (guide)
    check.md                    the printable unit check: how to run it, the items, a record sheet (guide)
    activities.md               2 to 4 hands-on activities and games, one ## section each
    lessons/<id>-<slug>.json    the lesson
    lessons/<id>-<slug>.md      the lesson's teacher's edition
```

Unit codes give the strand and the unit's `number` sorts them: M (math) 1 to 19, F (foundational reading skills) 20 to 29, R (reading literature and information) 30 to 39, W (writing, research, speaking and listening) 40 to 49, L (grammar, conventions and word meanings) 50 to 59. So `g3-m06` is number 6 and `g3-w02` is number 42. Ids: unit `g1-m01`, lesson `g1-m01-l01`, lesson check items `g1-m01-l01-c1`, unit check items `g1-m01-check-01` and mixed items `g1-m01-check-m1`.

## Grades 6 to 8

Grades 6 to 8 (levels `g6` to `g8`, middle school) use this same format, with these changes. Their unit plan is [middle-school-plan.md](middle-school-plan.md).

- **No F units.** Units are M (math), R, W and L only, numbered as above.
- **Sessions** are about 40 minutes (`durationMin` 30 to 50), still two sessions a lesson. Interactive games stay 5 to 10 minutes.
- **Reading passages** are 450 to 800 words, original to the lesson; lessons that compare texts have two shorter ones under `###` headings.
- **Codes** are the grade's own, as `standards-g6.ts` to `standards-g8.ts` write them (`6.RP.A.3.c`, `7.SP.C.8.b`, `8.F.B.4`, `W.7.2.f`).
- **Screens.** `equation` screens take whole numbers only, so put negative numbers, fractions, decimals, ratios, expressions and equations with a variable on `choose` screens with `text` visuals, or on `order`, `sort` and `number-line` screens.
- **Computer science twist** names a CSTA Level 2 code ("It builds toward CSTA grades 6 to 8 standard 2-AP-13: break problems into parts to make programs easier to design, build and review."), listed in `packages/curriculum/src/cs-ideas.ts`, or an AI4K12 big idea. Never a Level 1A or 1B code. Ideas to spread across a unit: flowcharts and pseudocode, variables and data types, nested loops and compound conditions, procedures with parameters, test cases, encoding data (binary, color codes), encryption and passwords, privacy tradeoffs, bias and accessibility in technology, and how computers learn from data and can be wrong.
- **The child talks more.** Keep every step scripted for the parent, but give the child more of the explaining: "Convince me", "What would you say to someone who thinks...?", "How could you check that?"

## The lesson's JSON

- `strand`: `math` for M units, `literacy` for F, R, W and L units. `domain`: `Math`, `Foundations`, `Reading`, `Writing` or `Language`.
- `standards`: the grade's own Common Core codes in canonical long form (`1.OA.C.6`, `RF.2.3.b`, `W.4.1.a`), as `packages/curriculum/src/standards-g*.ts` writes them. Math lessons may add one or two Mathematical Practice codes (`MP3`). Never a code from another grade, never `PK.CS`.
- `objective` for the parent (two or three sentences), `objectiveChild` starting with "I can ".
- `durationMin` is one session's minutes: about 20 in grades 1 and 2, about 30 in grades 3 to 5. `sessions` is 2: day 1 teaches, day 2 practices.
- `materials`: household things and paper tools the parent makes (paper fraction strips, a hundred chart drawn on paper, coins, a ruler). One thing per entry, never split inside parentheses.
- `vocabulary`: `{"word", "meaning"}`, the meaning in words a child that age understands.
- `prerequisites`: 1 to 3 earlier lesson ids this lesson builds on. Usually the lesson before it in the unit; the first lesson of a unit names a lesson from an earlier unit or grade (a K3 lesson for grade 1).
- `checks`: 2 or 3 check items (`prompt`, `lookFor`, `ifNotYet`, `standards`, `milestone`).
- `interactive`: `screenMin` 5 to 10 and `screens` in the shapes in [screen-types.md](screen-types.md): a `show` to start, at least 4 scored screens and a `done` to finish. Use what fits the grade: `choose` with `text` visuals for words, sentences and fractions, `equation` with `+`, `-`, `×` or `÷` (whole numbers, exact division), `number-line`, `order`, `sort`, `read-word` and `build-word`. Give each scored screen two hints, narrower questions first.
- Each lesson has one printable worksheet for Day 2: Practice. Its `printableSpec.worksheets` lists one numbered item for each practice problem, in the same order, so the teacher's edition answer key fits the page. `tools/worksheets/render.py` draws it to `printables/lessons/<id>.pdf`, which `printablePdfs` lists and the repo commits. `tools/worksheets/README.md` gives the item types, visuals and print rules. No `manipulatives` yet.

## The teacher's edition

`# Title` (the same as the JSON title), then these `##` sections in this order:

1. **Purpose**: what your child will be able to do, in two or three sentences.
2. **Why it matters**: where this skill leads, in a short paragraph.
3. **Prep**: what to gather and set up, as a short list, with the time it takes.
4. **Questions to ask**: the five parts, each starting with its label: `Warm-up:`, `Ask, don't tell:`, `If your child is stuck:`, `When they get it right:`, `Come back to it:` ([socratic-teaching.md](socratic-teaching.md)). Use real questions such as "How do you know?", "What do you think will happen?" and "Show me".
5. **Reading passage** (every R lesson, and any lesson that reads a text together): an original text written for the lesson, so no library trip is needed. About 120 to 250 words in grade 1, 200 to 350 in grade 2, 300 to 500 in grades 3 to 5. Lessons that compare two texts have two, under `###` headings. Foundations lessons in grades 1 and 2 keep the words your child reads themselves to the patterns taught so far.
6. **Day 1: Teach**: 4 to 6 steps, each `### Step N. Part: what (M min)` with **Do:**, **Say:**, **Your child:** (what they say or do) and, where it helps, **Tip:**. The minutes add up to about the session length.
7. **Day 2: Practice**: a practice set the parent can copy onto paper or read aloud: 6 to 10 numbered problems or tasks that start easy and get harder, then **Answer key:**. Then how to use the app's game for this lesson.
8. **If your child needs more support**: 2 or more concrete changes.
9. **If your child is ready for more**: 2 or more concrete stretches.
10. **Computer science twist**: the shape below.
11. **Common mistakes and fixes**: 2 or more, each mistake in bold with its fix.
12. **Quick check**: 3 to 5 numbered items with answers, then one line `**Mastery:** N of M correct ...` where M is the number of items (a bonus item starts `N. Bonus` and is not counted).
13. **Hands-on activities**: 1 to 3 `###` activities with what you need and how to play.
14. **Connect to life**: one short paragraph of everyday ways to use the skill.

No em dashes (U+2014) anywhere. Write numbers as numerals in math, and use the true signs × and ÷ in prose where they help.

## The computer science twist

The same shape as ages 3 to 6 ([cs-twists.md](cs-twists.md)), stepped up for older children:

```markdown
## Computer science twist

*An optional harder version for a day your child finds <the skill> easy. No screen needed. <One or two plain sentences: the idea and what your child does with it.> It builds toward CSTA K-2 standard 1A-AP-14: find and fix mistakes in a set of steps.*

### <Activity name> (6 min)

**You need:** <things from this lesson or the house>

<One paragraph: how to run it, with real numbers or words from the lesson.>

> **Say:** "<one to three short sentences, ending in a question>"

**Look for:** <what success looks like>
```

- Grades 1 and 2 name a CSTA Level 1A code ("CSTA K-2 standard 1A-..."). Grades 3 to 5 name a Level 1B code ("CSTA grades 3 to 5 standard 1B-AP-10: ..."), listed in `packages/curriculum/src/cs-ideas.ts`. Any grade may name an AI4K12 big idea by its phrase instead ("computers can learn from data").
- One `### ... (N min)` activity of 2 to 8 minutes, with **You need:**, **Say:** and **Look for:**. No screen.
- Spread the ideas across a unit: algorithms, loops and conditionals, variables, debugging, decomposition, data and charts, how computers learn from examples and can be wrong, and staying safe online (passwords, private information, being kind online, checking whether something online is true). A pretend robot or computer is never alive and never always right.

## Unit files

- `unit.json`: `checks` has at least 2 items for each standard the unit teaches, each with `lessons`, plus at least 2 mixed items (`-check-m1`, `-check-m2`) that put standards from two different lessons together. Order the items so the first four are not all one standard.
- `check.md`: `## How to run the check`, `## The check` (the same items, numbered, with answers) and `## Record sheet` (a Markdown table with a row per item and a column for the result).
- `unit-overview.md`: `## What this unit is about`, `## Lessons at a glance` (a table of lesson, what your child learns, codes), `## Materials for the unit` and `## How you'll know it's working`.
- `harder-problems.md` (math units, Grades 2 to 8): three or four optional problems that need thinking, not bigger numbers: find every way, work backward, find what's wrong with an argument, show that it always works. The problems come first, each with the lesson it comes after; then each one's hints, full answer and a line on what good thinking sounds like. Solve every one a second time, by program where you can. `packages/content/tests/harder-problems.test.ts` checks the shape.
- `activities.md`: 2 to 4 activities, each a `##` section starting with `**Goes with:**` (lesson ids) and `**Standards:**` (codes), then what you need and how to play.

## Checking your work

`bun run --cwd packages/content build` must print no warning for your files. Then `bun test` in `packages/content` and, for the whole repo, `bun run verify`. `packages/content/tests/elementary.test.ts` checks the rules on this page.
