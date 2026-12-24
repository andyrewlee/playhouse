# K1 content format

K1 is written in the program's shared content format, described in [docs/content-format.md](../../docs/content-format.md): one folder per unit, and two files per lesson, a JSON file (standards, checks, screens, the student page) and a Markdown file (the teacher's edition). This file adds K1's own rules on top of it: the lesson plan, the headings, the student page spec and how K1 writes its screens.

The build checks every JSON file and reports a mistake with its file and field (`bun run --cwd packages/content build`); `packages/content/tests/k1.test.ts` checks K1's own rules below.

The child is referred to as `{{child_name}}` wherever her name would appear, and her name letters as `{{name_letters}}`, so the builder's personalization skills can fill them in. Elsewhere use "your child" and the pronoun "she" (the program is for the user's daughter).

## Folder layout

```
k1/
  level.json                level name, ages, summary, guide files, end-of-K1 readiness checks;
                            "extra" keeps the year's timings (36 weeks, review weeks, session minutes)
  README.md                 index of everything
  FORMAT.md                 this file
  scope-and-sequence.md     the year at a glance (in the level guide)
  standards-map.md          every Common Core K code K1 builds toward (in the level guide)
  teacher-edition/parent-guide.md   start here, for the parent (the level guide begins with it)
  units/uNN/
    unit.json               unit number, title, weeks, lesson order, unit check items;
                            "extra" keeps the unit's movementGame and feelingFocus
    README.md               the unit overview (the unit guide)
    activities.md           hands-on activities, one ## section each, its id as an anchor
    lessons/k1-uNN-xN-<slug>.json   one lesson: standards, checks, screens, student page
    lessons/k1-uNN-xN-<slug>.md     its teacher's edition
  activities/               daily routines and the review-game pool (not read by the build)
  checks/                   the full unit checks and end-of-level review for the parent, and the
                            record sheets; their items are in unit.json and level.json for the app
  manipulatives/            printable manipulatives
  printables/pdf/           rendered student pages, printables/src/ the Python that draws them
```

## Lessons

Ids are `k1-uNN-lN` (literacy), `k1-uNN-mN` (math) and `k1-uNN-cN` (computing). File names add a short slug of the title: `k1-u03-m2-big-and-little.json` and `.md`. Each lesson id is listed, in teaching order, in its unit's `unit.json`.

### The lesson's JSON: `<id>-<slug>.json`

Every field is described in [docs/content-format.md](../../docs/content-format.md#the-lessons-json-file). K1 lessons use them like this:

```json
{
  "id": "k1-u03-m2",
  "order": 2,
  "title": "Big and Little",
  "strand": "math",
  "domain": "measurement",
  "week": 10,
  "standards": ["K.MD.A.1", "K.MD.A.2"],
  "skills": ["md-attributes-describe", "md-compare-direct"],
  "foundations": ["P-MATH 8"],
  "objective": "Compares two objects and says which is bigger and which is littler.",
  "durationMin": 12,
  "materials": ["2 stuffed animals of very different sizes", "Big-and-Little picture cards (manipulatives/big-little-cards.pdf)", "crayons"],
  "manipulatives": ["big-little-cards"],
  "vocabulary": ["big", "little", "bigger", "smaller"],
  "review": ["k1-u01-m2"],
  "checks": [{"id": "k1-u03-m2-check", "prompt": "...", "lookFor": "...", "ifNotYet": "...", "standards": ["K.MD.A.1", "K.MD.A.2"]}],
  "printablePdfs": ["printables/pdf/k1-u03-m2.pdf"],
  "printableSpec": {"pages": []},
  "interactive": {"screenMin": 4, "parentIntro": "Sit beside her. Today: big and little.", "screens": []}
}
```

- `strand`: `literacy`, `math`, or `world` for the computing lessons.
- `domain`: `print`, `phonological`, `letters`, `comprehension`, `vocabulary`, `prewriting`, `writing`, `counting`, `subitizing`, `numerals`, `comparing`, `shapes`, `position`, `sorting`, `measurement`, `patterns`, `spatial`, `operations` or `computing`.
- `standards`: the Common Core Kindergarten standards this builds toward (a precursor at K1), in long form; math practices as `MP7`; computing as `PK.CS`.
- `skills`: skill ids from `docs/research/standards-map.md`. `foundations`: Head Start ELOF goals, 36 to 60 months (`P-MATH 8`).
- `durationMin`: minutes **per session**, 10 to 15. Every K1 lesson runs over two sessions, session A on day 1 and session B on day 2 (`sessions` is left out, as before the move, so the app shows the minutes of one session). `interactive.screenMin`: the on-screen part, 3 to 5, never over 7.
- `review`: earlier lesson ids this lesson spirals back to.
- `checks`: one item, `<id>-check`, the short form of the `## Check for understanding` section.
- `printablePdfs`: `printables/pdf/<id>.pdf`, drawn from `printableSpec` (see below).

### The teacher's edition: `<id>-<slug>.md`

A `# <title>` line, then these `##` sections in this order:

1. `## At a glance` : 3 to 5 bullets: the goal in kid words (`- Kid words: "Today we find out which one is BIG"`; when the lesson has one, the JSON's `objectiveChild` is the same line), time, what to gather.
2. `## Why this matters` : 2 short paragraphs for the parent: what skill this is, what it grows into in K2/K3 and the Common Core K standard (name it in plain words), and the evidence, citing the research notes by file and number, like `(research/early-math.md [15])`. No invented statistics.
3. `## Materials` : bullet list, with printables and manipulatives by file name, and household substitutes.
4. `## Before you start` : setup in 1 to 3 bullets.
5. `## Teach it` : the step-by-step script, split over two short sessions (session A on day 1: parts 1, 2, 3, a 3-minute first round of part 4 right after the screen, and 5; session B on day 2: parts 1, 4 and 5). Off-screen time is always at least twice screen time (research/screen-and-lesson-design.md). Add a 1-minute movement break if a session runs over 10 minutes.
   - `### 1. Warm-up (1-2 min)` the unit's movement game or a song (`extra.movementGame` in the unit's `unit.json`) and a 10-second feelings check-in with 4 faces (every answer is accepted; sad or mad gets a breath or "tell your grown-up").
   - `### 2. Hook (2 min, off screen)` real object or picture, one question.
   - `### 3. Screen time (3-5 min, never over 7)` you beside her, or the same steps at the table with cards if you skip the screen. Lines the parent says are in **bold** and start with `Say:`. Expected child responses in *italics*. Keep modelling light: show once, then let her try.
   - `### 4. Play it (5-8 min, off screen)` hands-on practice with the printable or manipulatives, ending with counting or naming real things. It opens with a "**Session A, first round (3 min).**" paragraph: one short round right after the screen.
   - `### 5. Talk about it (1-2 min)` 1 or 2 dialogic questions, end on something she got right, and a clear goodbye.
6. `## Guided play` : three bold-led lines. **Goal for you:** the one thing to steer toward. **Ask:** 2 or 3 open questions ("What do you notice?", "How do you know?", "What else could we try?"). **Then:** follow her lead, then fade your help.
7. `## Questions to ask` : the teacher's-edition questions, about 120 to 200 words, as five bold-led bullets in this order. **Warm-up:** one quick question or move that shows where your child is today. **Ask, don't tell:** 2 to 4 questions to ask instead of telling, including one "What do you think will happen?", "Why?" or "How do you know?" and one spot-the-mistake with Teddy ("Is Teddy right?"). **If your child is stuck:** two narrower prompts, then "Show them, then let them do the next one themselves." **When they get it right:** a "How do you know?" and one question that moves the idea somewhere new. **Come back to it:** when and how to ask again a few days later.
8. `## Scaffold` : what to do if it's too hard (at least 3 concrete moves, smallest first).
9. `## Extend` : what to do if it's easy (2 to 3 moves that stay inside K1, never pushing into "do not push yet" skills).
   Then `## Computer science twist`, in every lesson except the `c` computing lessons: a harder, no-screen version of the same skill with one computer science or AI idea ([docs/cs-twists.md](../../docs/cs-twists.md)).
10. `## Common mistakes` : 3 to 5 bullets: what the child might do, why, and what to say. Include parent mistakes too (for example correcting grip hard, quizzing, rewards).
11. `## Check for understanding` : one quick play-based check, run as observation during normal play: what to do, what "got it" looks like, what "not yet" looks like, which format it counts as (app, hands-on, everyday) and what to do next. The JSON's `checks` holds the same check in short (`prompt`, `lookFor`, `ifNotYet`) for the app: change both together. Record each try as on her own / a little help / not yet. A skill is **secure** only when 4 of her last 5 tries were on her own, across at least 3 days spanning a week or more, in at least 2 formats, including one success a week or more after the try before. Unit 1 is exposure only.
12. `## Everyday moments` : 3 ideas to keep practicing in daily life (car, bath, meals).

### Computing lessons

Lessons with a `c` id (`k1-u04-c1`) are short computing lessons at the end of a unit, strand `world`, domain `computing`, tagged `PK.CS`. They have the same sections and the same 2-session plan as every other lesson. At K1 computing stays concrete: picture steps in first, next, last order, one silly step to find, finishing a rhyme the way a talking computer guesses the next word, and teaching Robot to sort into 2 groups. The robot is a toy that follows steps and makes guesses; never say or suggest it is alive or always right. Other lessons can carry a light computing screen too; add `PK.CS` and the `cs-` skill id to that lesson's `standards` and `skills`.

## Student page: `printableSpec`

`printables/src/lesson_pages.py` draws each lesson's student page(s) from `printableSpec` into `printables/pdf/<id>.pdf` (see `printables/README.md`). Keep pages playful: no writing beyond strokes or her name, big pictures, at most 4 items per page.

```json
"printableSpec": {
  "pages": [
    {
      "title": "Big and Little",
      "skill_ids": ["md-compare-direct"],
      "instruction_for_parent": "Point to each pair. Ask: Which one is big? Your child circles or colors the big one.",
      "layout": "pairs",
      "items": [
        {"pictures": ["elephant", "mouse"], "sizes": ["large", "small"], "task": "color the big one"}
      ]
    }
  ]
}
```

`layout` is one of `pairs`, `grid`, `trace`, `cut-out`, `mat`, `sequence`, `board`, `free-draw`. Picture names are plain lowercase nouns (`cat`, `hat`, `sun`, `ball`), from the shared picture set where possible.

## Screens

`interactive.screens` are written exactly as the app plays them, with the types and fields in [docs/screen-types.md](../../docs/screen-types.md). K1 uses `show`, `listen`, `say-aloud`, `choose`, `flash`, `count`, `build`, `place`, `sort`, `order`, `pattern`, `trace`, and for computing `debug`, `next-word` and `teach-robot`; the last screen is always `done`. Start from a lesson that uses the same screen type. The old K1 names map like this: `tap` is `choose` (or `flash` for a quick look), `drag` is `place`, `build`, `sort`, `order` or `pattern`, `say` is `say-aloud`, `watch` is `show`, `prompt_audio` is `say`, `parent_card` is `parentCard`, and `done_screen` is the final `done` screen. Per-screen `skill_id` and `prompt_type` were never read by the app and are not written any more.

Rules for interactive screens at K1 (from research/screen-and-lesson-design.md): 3 to 5 screens, total 3 to 5 minutes, never over 7; child targets at least 96 x 96 CSS px with 24 px between them; a big "say it again" button on every screen, and the instruction replays once after about 10 seconds idle; the hint ladder ends with her doing it right, so every item ends correct; tap one big object or drag one object to one big target only; at most 2 choices; audio for every instruction; no timers, streaks, buzzers or reward animations; errors get a hint ladder, never a "wrong" sound; ends on the calm done screen and never chains to the next lesson. `say-aloud` screens ask the child to say something out loud to the parent (the parent taps a thumbs-up). `listen` screens play a sound or a word with a single big replay button. A screen never offers `{{child_name}}` more than once in its options.

Letter sounds in audio: text-to-speech misreads sounds written as "mmm", "/a/" or "/p/" (it says "ay" for /a/). Write a pure letter sound in any audio field as `{sound:x}`, where x is the letter, for example `"say": "M says {sound:m}. Moon!"`. The app plays a recorded clip of that pure sound: a held /mmm/ or /sss/, a short clipped /p/ or /t/ with no "uh" after it (never "puh" or "tuh"), and short-vowel /a/ as in apple and /i/ as in itch. `{sound:first}` plays the sound of the first letter of her name, filled in like `{{child_name}}`. The teacher's-edition text for the parent keeps the "/mmm/" spelling.

## Voice and style

Warm, plain, short sentences a tired parent can read off a phone. Talk to the parent as "you". Every script line is something a real parent would say to a 3-year-old. Keep the whole teacher's edition around 1,000 to 1,600 words. No stickers, points or streaks; praise names what she did, never "smart". Letter lessons say every letter as name, sound and keyword ("M, /mmm/, moon"); the sound is never scored.
