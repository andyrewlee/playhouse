# Architecture

How the repo fits together, where each kind of change goes, and the rules every change keeps.

## The pieces

```
content/k1  content/k2  content/k3          source: every level in the shared format (docs/content-format.md);
                                           content/g1 to content/g8 (Grades 1 to 8) the same way
      └───────────┼───────────┘
          import/canonical.ts              importers (packages/content/src): source -> the course model,
      │   canonical/  the shared format's schemas (schema.ts), writer and round trip for converting a level
      │   lib/  shared readers (read.ts), Markdown (markdown.ts), files (files.ts), screen checks and
      │         computing screens (screens.ts), spelling heuristics (spelling.ts), course compare (compare.ts)
      ▼
packages/content/src/pipeline.ts           Effect program: snapshot content/, run importers, decode with CourseSchema
      │
      ▼
packages/content/generated/course.json     the one built artifact everything else reads (gitignored)
      │
      ├──► generated/app/        the app's split: outline.json and level-<id>.json per level
      ├──► apps/app          the parent's planner and the child's player (bundles the outline,
      │                          loads each level's part when a page needs that level)
      ├──► packages/printables   print.ts: teacher's editions, guides, flashcards, checklists, practice pages,
      │                          merged with the level teams' student-page PDFs from content/<level>/
      ├──► packages/content/src/standards-map.ts  docs/standards-map.md, docs/prek-standards-map.md,
      │                          docs/elementary-standards-map.md, docs/coverage-matrix.md and
      │                          generated/coverage.json
      └──► packages/content/src/audit.ts  answer audit, run by tests/answer-audit.test.ts
```

| Package | Owns | Depends on |
| --- | --- | --- |
| `packages/curriculum` (`@playhouse/curriculum`) | The course model (`course.ts`: `Course > CourseLevel > CourseUnit > CourseLesson`, the `Screen` union), its Effect Schema (`schema.ts`, checked against the types at compile time in `schema.types.ts`), Common Core K and program codes (`standards.ts`) and the grade 1 to 5 standards beside them, New York pre-K standards (`prek.ts`), the level ids and their helpers (`levels.ts`: `LEVEL_IDS`, `isElementary`, `isPrekLevel`, `gradeOfLevel`), equation arithmetic (`equation.ts`), the computing grid logic (`computing.ts`). | effect |
| `packages/art` (`@playhouse/art`) | Every picture (100 x 100 primitives), scenes, words and sounds for pictures, SVG helpers. | |
| `packages/content` (`@playhouse/content`) | The shared content format's schemas (`canonical/schema.ts`) and importer (`import/canonical.ts`), the build pipeline, coverage and standards maps, the answer audit, `generated/course.json`. `convert` and `compare` scripts for moving a level to the shared format. | curriculum, art |
| `packages/printables` | PDF generation with pdfkit. `print.ts` is the course-based run (`bun run printables:pdf`). | curriculum, art, content |
| `packages/ui` (`@playhouse/ui`) | Tokens for the child's screens in StyleX (`tokens.stylex.ts`, uicontext's colours as `light-dark()` pairs), the child-size rules (`sizes.ts`), fonts, the theme script and the StyleX build options. | |
| `apps/app` | Vite + Effect UI app, no React. `main.ts` mounts the shell (`shell/`: `App.ts` with its hash router over `routes.ts`, the grown-up nav, the level and parent gates, the break reminder, page titles and focus) with Effect UI's `BrowserHost`. `course/data.ts` indexes the course outline, `course/parts.ts` loads each level's part (prose, screens, checks) on demand, and `course/practice.ts` derives the practice games from it; `islands/` are the pages (Effect UI, opened for each route by `shell/RoutePage.ts`), `islands/player/` plays a lesson's screens (one Effect UI component per screen family, over a Session that logs and saves the rows), `engine/` is pure logic (mastery, review boxes, speech, rounds), `parent/` is pure planner logic, `state/` holds Effect atoms over localStorage. | curriculum, content, art, ui, uicontext, infra |
| `packages/family` (`@playhouse/family`) | What a family can do. `api.ts` declares the HTTP API and the identity headers, `tools.ts` the 36 tools an agent gets, `school.ts` the day, the log and the school record, `session.ts` checks a change with the course's own checks before it is kept, `store.ts` keeps each kid's version with its history, `waiting.ts` holds an agent's sign-in until the parent answers. | curriculum, content, printables |
| `apps/server` (`@playhouse/server`) | One Durable Object with SQLite per family (`FamilyRoom.ts`): kids, progress, versions, pictures, agents. No address of its own. | family |
| `apps/door` (`@playhouse/door`) | MCP over HTTP and its OAuth, handed `/mcp`, `/authorize`, `/oauth/*` and `/.well-known/oauth-*` by the app. | family |
| `packages/uicontext` | Components copied unchanged from checkfu/uicontext at the commit in `uicontext.lock.json`. | effect |
| `infra`, `alchemy.run.ts` | The three Workers, their stores, limits and headers, through Alchemy. | |
| `content/k3/tools`, `content/k2/tools`, `content/k1/printables/src` | Python that renders each level's own student pages, manipulatives and (K3) decodable books into `content/`. Run by hand; `bun test` in `packages/printables` runs K3's `tools/test_render.py` when Python and reportlab are present. | Python 3, reportlab |

## Who may do what

```
browser ──► App ──► Server ──► one Durable Object per family
agent ────► App ──► Door ───────┘
```

Only the App has an address. It drops every `x-playhouse-*` header a caller sends, checks the session cookie, and sets who is asking and when they signed in. The family's own Durable Object says whether that sign-in still counts: signing out ends it, "Sign out everywhere" and deleting the account end every one made before. The Door does the same for an agent from its token. The Server trusts only those headers and is reachable only from the other two. An agent acts for one family, may be allowed to look only, and its access is checked in the family's own Durable Object on every call.

The app's address for agents is `<app>/mcp`. `tools/check-agent.ts` walks the whole path against a running stack.

## Moving games

A moving game is data, never code: a `PlaySpec` (`packages/curriculum/src/play.ts`) made of a few blocks that go together freely.

| Block | Choices |
| --- | --- |
| `you`: how the child plays | `hands`, `slide`, `steer`, `hop`, `body` |
| `do`: what counts as getting a thing | `touch`, `slice`, `hold` |
| `things.path`: what the things do | `still`, `wander`, `fall`, `rise`, `cross`, `arc`, `come`, `orbit` |
| a round's `aim`: what is right | `pick`, `every`, `order`, `sort`, `make`, `do`, `race`, `place` (go to a point on a number line, a clock, an angle, a grid or an area), `weigh` (build a number on a scale), `solve` (do the same to both sides), `pattern` (go on with it) |
| `ask`: where questions come from | the lesson, a practice kind, number facts, a number rule (get or sort), totals (`fewest`: with as few as can be; `parts`: in fractions), races to a number, counting on, numbers in order, the unit's words by their meanings, points, turns, areas, equations, body patterns, counted moves, or written out; a lesson's own can be asked `as` a line, a scale, a line-up or a sort |
| `look` | hero, what things ride in, place, decor, burst: any picture, the family's own too |

`PLAY_STYLES` are ten ready mixes, and each plays any lesson that has questions: its screens' own, about two in five of them new (problems of its skill from `fresh.ts`, or its unit's words), and, when it is short, those of the lessons of its subject before it. What the lesson teaches is asked first and its words last, so a game stays with one skill. `SKILL_GAMES` are ready games offered by Common Core code, and `WORD_GAMES` on any lesson from Grade 2 whose unit has taught five words that can be asked; both are only data, so a new game is a new line. A unit's lessons offer them in turn (`movingGames`): games made for what the lesson teaches lead most often, none leads two lessons in a row while there is another, a word game never leads in math, and one math lesson in five from Grade 1 starts with a race. A lesson is offered no game with fewer than five questions; the first lessons, which have few screens, get more of what they teach from `course/small.ts`. From Grade 4 the styles have looks for older children. A question with a picture above it (`look`) brings it when it has one answer to choose, and is left out otherwise; one that only its lesson's story, chart or earlier screen can answer is left out of every game (`course/alone.ts`), and groups of more than six are counted only where things hold still. `problemsWith` says in words what doesn't go together. In `apps/app/src/play`, `questions.ts` turns `ask` into rounds, `engine.ts` is the whole game as a pure simulation (`step(dt, input)`), `stage.ts` draws it, and touch, mouse, keys and the camera all become the same `Input`. In math the thinking is meant to be in the movement: `MATH_GAMES` ask a lesson's own number questions as places on a line, numbers to weigh, answers to put in order or answers to sort (`play/forms.ts`), and any other math style asks at most two to choose from while something else can be made of the rest. In every other subject the same is done with what a lesson has to sort or put in order: `PUT_GAMES` ask its own `sort` and `order` screens and the words it spells first (`play/puts.ts`), then those of the lessons before it, and never a question to choose from. A "place" is pure geometry (`play/board.ts`) that both the engine and the drawing (`islands/play/BoardView.ts`) use; a body says "here" by staying, and a finger, a key or a screen reader with a button. A question whose choices are needed to answer it ("which is about") stays one to choose from. **To add a block's choice**, add it to `play.ts` (its list, what it goes with, and its line in `PLAY_BLOCKS`, which is what agents read) and to `engine.ts`; `engine.test.ts` then plays it with every other block to the end.

The camera (`camera.ts`, `bodies.ts`) runs a pose model kept in `apps/app/public/pose` on the device. No frame is recorded or sent. It loads only when someone turns the camera on, goes off the moment they leave, and every game also plays without it. `bodies.ts` measures everybody by their own size and counts only what is meant: a resting, folded or scratching arm answers nothing, and neither does standing still. Freezing is an answer only right after marching. `motion.test.ts` plays drawn-up bodies through it, so add a case there with every change to it. Before a camera game the player is helped to a good spot, out loud; a raised hand or the button starts it. The stage's `data-paused` stops everything, and a camera that stops in the middle leaves the game going by touch. Played sitting down (`Settings.seated`), leaning, raised hands and ducking stand in for stepping, jumping and squatting.

A question missed in a game is asked again later in it, once. By touch or keys the miss is then kept as a practice row for the lesson (`KeepMiss` in `PlayPage.ts`); with the camera, only if it went wrong both times. Nothing from a game is ever scored: a kept miss moves no box, and only brings the lesson's next review forward to the day after, starting with that question (`gameMisses` in `engine/mastery.ts`).

Three things give a child something to go for, with no clock and nobody to be behind. In a **race** two take turns to add to one number, and whoever lands on the target gets there first: a grown-up, or the game itself, which plans ahead only now and then. Every race starts where the first to go can win, nothing in it is a miss, and two kids of the family always play it together against the game (`play/adding.ts` has the maths). **`fewest`** says how few would have done, and more is no miss either. And from Grade 2 a child who plays alone has a **run** of right answers of their own to beat (`engine/run.ts`), which is never shown beside another child's; it is kept with `done`, as numbers that only grow, so two devices agree on it.

Two can play by taking turns: the child with a grown-up, or with another kid of the family (`islands/play/partner.ts`). Each has their own queue of questions in `engine.ts`, a missed one comes back to whoever missed it, and both fill one row of stars, so nobody loses. The other kid's work and edits are asked of the server for that one game and never stored on the device; their questions come from their own next lesson, or, if that can't be reached, the two share the first player's. By touch, a kid's miss on a question from their own lesson is kept for that kid. Nothing is kept for a grown-up, for shared questions in the other kid's turns, or for anybody when two play with the camera, which can't say for certain who answered. In front of the camera the two stand side by side, and `bodies.ts` listens only to the side whose turn it is.

## Data flow in detail

1. **Source.** Every level is in the shared content format. The levels are K1, K2 and K3, then G1 to G5 (Grade 1 to Grade 5), all written; `LEVEL_IDS` in `packages/curriculum/src/levels.ts` lists them in order, and everything that means "every level" loops over it:
   - `level.json`, and per unit a folder with `unit.json` and `lessons/`, where each lesson is a JSON file (standards, checks, screens exactly as the app plays them, the student page spec) and a Markdown teacher's edition beside it. Every file is decoded with the Effect Schemas in `packages/content/src/canonical/schema.ts`, built from the course model's own schemas ([content-format.md](content-format.md); each level's own rules in `content/k1/FORMAT.md`, `content/k2/FORMAT.md` and `content/k3/FORMAT.md`).
2. **Import.** `buildCourse` (`packages/content/src/index.ts`) runs the importers over an in-memory snapshot of `content/` (the canonical importer for every level in `LEVEL_IDS` whose `content/<id>/level.json` exists; a level with no folder is skipped without a warning), fills off-screen minutes, and tags K1 and K2 lessons with pre-K codes (`prekFor`). Importers never throw on bad source: they warn on the `ImportReport` and skip what they can't read. The canonical importer skips a file that doesn't match its schema, naming the file and field, and has no code for any one level. Every screen goes through `screenProblems` (`lib/screens.ts`); a screen with problems is dropped with a warning.
3. **Check.** `pipeline.ts` decodes the course through JSON with `CourseSchema`, so a course that doesn't match the model fails the build instead of reaching the app.
4. **Write.** `generated/course.json` (indent 1). Turbo hashes `content/**` into this build (`packages/content/turbo.json`), so editing content invalidates the cache.
5. **Use.** The build also writes the app's split of the course into `generated/app/` (`splitCourse` in `@playhouse/curriculum` `split.ts`): `outline.json`, every level, unit and lesson with what only that level's pages read left out, and one `level-<id>.json` per level with the teacher's editions, unit guides, activities, level guide, the lessons' screens and every check, and the fields only a lesson's or unit's own page shows: each lesson's "I can" line (`objectiveChild`), printable PDFs, `source` path and what its words to use mean where that differs from its unit's (`words`), and each unit's manipulative PDFs and what its words mean (`words`) (the print-only `printableSpec` is left out of both). The outline keeps what pages read across levels (Today and the planner, search, standards, the skill map, progress, placement): titles, objectives, materials, vocabulary, unit themes, standards, skills and prerequisites; it is about 1.3 MB, 0.29 MB gzipped. The app bundles the outline and loads a level's part the first time a page needs that level (`course/parts.ts`; `shell/LevelGate.ts` holds the page until it has arrived). A new level, or any change that reaches course.json, is split the same way with no app change. Printables read it through `loadCourseEffect`. The standards-map script reads it and writes the generated docs.

Tests in `packages/content/tests` import the real `content/` directly (not course.json), so content changes are tested even before a build.

## Where each kind of change goes

**To add or change a lesson.** Edit the level's source in `content/<level>/` in the shared format ([content-format.md](content-format.md) has the steps for adding a lesson by hand, and the level's `FORMAT.md` its own rules). Tag it with canonical standard codes. Give it a "Questions to ask" section with all five parts and at least 3 scored screens. Then `bun run --cwd packages/content build` (read the warnings: a warning means something was dropped), `bun run --cwd packages/content standards-map` to refresh the generated maps (`tests/generated.test.ts` fails until you do), and `bun run check`. For K3, run `python3 -I tools/render.py <id>` from `content/k3` when the lesson's worksheet spec changes.

**To change what a lesson builds on.** Edit `content/skill-map.json`: lesson id to { prerequisite id: one-line reason }. The build adds these to each lesson's `prerequisites`, after any its own source lists, so the three level formats don't change. `packages/content/tests/skill-map.test.ts` checks that every lesson but the first few builds on something, every id exists, there are no cycles and nothing builds on a later lesson (unless its reason starts "Out of order:"). The app's Skill map page (`islands/skill-map/SkillMapPage.ts`, logic in `parent/skillmap.ts`) and each lesson's "Builds on" and "Leads to" read the result.

**To add a unit.** Add the unit to the level's index (a folder under `content/<level>/units/` with its `unit.json`), with its end-of-unit check. The level tests in `packages/content/tests/k*.test.ts` check ids, standards and files.

**To add a screen type.** It touches every layer, in this order:
1. `packages/curriculum/src/course.ts` (the `Screen` union) and `schema.ts` (the schema must match; `schema.types.ts` fails to compile otherwise).
2. `packages/content/src/lib/screens.ts`: a `screenProblems` case. The shared format reads it straight from the schema.
3. `apps/app/src/islands/player/` to play it (`ScreenPlayerPage.ts` picks the screen's body; a screen with state of its own gets a task component beside the others, which tells the player what happened through `Task.ts`'s events), and `engine/` if it is scored (mastery, review, warm-up, ask-why).
4. `packages/printables` if it has a paper version (`practice.ts`, `computing.ts`).
5. `packages/content/src/audit.ts` if its answer can be checked by rule, and the scored/unscored lists (see the plan: these are in three places today).
6. `docs/screen-types.md` (agents read this file through `get_screen_types`).

**To add a standard or program code.** Common Core and program codes go in `packages/curriculum/src/standards.ts`, New York pre-K in `prek.ts`. Codes are stored in canonical long form (`RF.K.2.a`, `K.CC.B.4.a`); `normalizeStandard` accepts other spellings in source. Then regenerate the maps (`standards-map`); coverage tests will show where the new code has no lesson, game, hands-on activity or check yet.

**To add a picture.** `packages/art` only, in the 100 x 100 primitive style; letter pictures must start with the letter's sound. Source may name any picture key; the app falls back to an emoji and the spoken word.

**To add a science or history lesson.** [science-history-format.md](science-history-format.md) has its shape and [science-history-plan.md](science-history-plan.md) says what each one teaches. `bun packages/content/src/knowledge.ts <unit ids>` checks a unit, and `packages/content/tests/knowledge.test.ts` checks them all against the plan. The standards are in `standards-science.ts` and `standards-social.ts`.

**To change books, art, music or moving ideas.** They aren't lessons. `content/weekly/<band>.json` has three ideas a week and `content/books/<level>.json` the books; `content/words`, `content/mix` and `content/reading` have the weeks of Word work, mixed math and whole books that `islands/weekly/WeeklyPage.ts` shows; all in the shapes in `packages/curriculum/src/together.ts`. The build writes them to `generated/app/together-<level>.json`, which the Books, art and music page and `get_plan` read.

**To change math facts practice.** `apps/app/src/engine/facts.ts` has the sets, the tip for each, the lesson each one waits for (`TAUGHT_IN`) and when a fact counts as known; `islands/facts/FactsPage.ts` is the page.

**To change the school year or day.** `packages/curriculum/src/year.ts` lays the lessons, checks and daily habits over the weeks. Today, The year and `get_plan` all read it. A family with more than one kid also gets a card for all of them (`islands/today/EveryoneToday.ts`, logic in `parent/everyone.ts`): what needs the grown-up, what each kid can do alone, and what is done together and ticked once for all. The kid in use has only their minutes there, because their list is right under it. The other kids' days are asked of the server for that page and never stored on the device.

**To add a printable.** A course-wide printable goes in `packages/printables/src` and is wired into `print.ts`. A level's own student pages are drawn by that level's Python tools into `content/<level>/printables/` and merged in lesson order.

**To change how a child catches up.** `packages/curriculum/src/catchup.ts` holds the family's choice (`setup.catchUp` in the settings), which lower-grade math units count as major work, with its source, and what lets a known unit be passed over. `childTracks` in `school.ts` lays those units, or every unit, before the child's own grade, and puts the lower grades' word lessons beside its English. Such a track has `catchUp`, the grade it goes up to, and is taken strictly in order. The starting check, Settings, The year and `update_kid` all read and write that one choice.

**To add a skill to "More like this".** `packages/curriculum/src/fresh.ts` makes new problems for a math lesson from a skill, a step (easier, like the lesson, harder) and a seed; the skills are in `src/fresh/grade1.ts` to `grade8.ts`, each naming the lessons it belongs to. Give a lesson one only when it is that lesson's own skill. Every kind of problem also needs a second way to work it out in `tests/fresh-solver.ts`. `islands/fresh/FreshPage.ts` is the page (`#/lesson/<id>/more`), and the `fresh` worksheet kind prints the same problems for agents.

**To add a worksheet kind for agents.** `PrintableSpec` in `packages/curriculum/src/types.ts`, its schema and example in `specs.ts`, and a renderer in `packages/printables/src/renderers`. The `questions` kind already takes a family's own questions, pictures and math tools, and prints an answer page. Draw a kind's answers inside `answerPages` (`page.ts`): they print after every child's page, on a sheet of their own, and a unit's bundle keeps them last too (`answers-last.ts`).

**To add a diagram or map to label.** Draw it in `packages/art/src/diagrams.ts` with its parts, what each one does and the pages you checked it against; maps come from the outlines in `maps.ts`, which a test checks with real cities. Agents can use it at once (kind `label`). For a lesson of the course, put `{ "kind": "label", "diagram": ... }` in its `printableSpec.pages`, list `printables/lessons/<id>-picture-to-label.pdf` (or `-map-to-label.pdf`) after the practice page in `printablePdfs`, and run `bun run --cwd packages/printables labels`. Run it again after any change to a diagram: a test compares the files.

**To change lessons for one kid.** Their parent's agent does it through the tools in `packages/family`. The change is a `FamilyEdits` for that kid, kept in the family's Durable Object. The app fetches it (`account/Sync.ts`), keeps it on the device and lays it over the outline and level parts as they load; the server draws that kid's own worksheets when they are opened. Agents read the course's own worksheet pages as written, from a file for each unit that `tools/server-files.ts` puts beside the server.

**To change the app.** The whole app is Effect UI built from uicontext parts (`@playhouse/uicontext`); React, TanStack Router and Radix are gone. The pages are in `islands/` (`islands/progress/`, `islands/help/`, `islands/standards/`, `islands/skill-map/`, `islands/course/`, `islands/check/`, `islands/child/` and the rest, over the shared views in `islands/shared/`), and the lesson player in `islands/player/`. The shell in `shell/` holds them: `routes.ts` lists every address (hash routes, so `#/` links and the single-file build work), `RoutePage.ts` opens the page for a route (`pages.ts` works out each page's props), and `App.ts` puts the grown-up nav, the level gate, the parent gate and the break reminder around it; `host.ts` sets the page title and moves focus to the heading on each navigation. A new page is an Effect UI component in `islands/`, a route in `routes.ts` and a case in `RoutePage.ts`. Pure logic goes in `engine/` and `parent/` with unit tests beside it, state in `state/atoms.ts` (shared with every page through one AtomRegistry, `islands/atoms.ts`). Tests mount the app or a page with `shell/testing.ts` in happy-dom, or render a page with `islands/testing.ts` and Effect UI's test renderers. Signed out, nothing leaves the device.

## Rules every change keeps

- **The gate is `bun run check`**: format check, lint, typecheck, every test, and the app build. `bun run check` and `bun run test` must pass on every commit; there is no cloud CI, so run it yourself.
- **course.json stays a pure function of `content/`.** Importer refactors must leave it byte-identical apart from `generatedAt`.
- **Standards on everything**, in canonical codes that exist in `standards.ts` or `prek.ts`; tests check this.
- **The Socratic bar** (`docs/socratic-teaching.md`, tested in `packages/content/tests/lesson-bar.test.ts`): every lesson has the five-part Questions to ask and at least 3 scored screens; every standard is taught as a lesson, an interactive game, a hands-on activity and a check, with questioning. For grades 1 to 5 the coverage tests hold a grade to this only once it is listed in `COMPLETE_GRADES` (`packages/content/src/coverage.ts`); until then `docs/coverage-matrix.md` and `docs/elementary-standards-map.md` show what is still to come.
- **Answers are right**: the answer audit (`tests/answer-audit.test.ts`) has no errors; review findings are listed with a reason.
- **No data collection**: no analytics, ads or external links in the app. Signed out, progress stays in localStorage; signed in, it goes only to the family's own account. Camera pictures never leave the device.
- **Speech never voices an isolated consonant.** Parent text says "your child"; child text uses `{{child_name}}` only where the code already does. No em dashes in user-facing text.
- **Generated files are not edited by hand**: `docs/standards-map.md`, `docs/prek-standards-map.md`, `docs/elementary-standards-map.md`, `docs/coverage-matrix.md`, `generated/*`, and the Python-drawn PDFs (K3's worksheets come from each lesson's `printableSpec`).
- **The repo is the source of truth for content.** Edit here.

## Decisions

| Decision | Why | Status |
| --- | --- | --- |
| One course model (`@playhouse/curriculum` `Course`) that every consumer reads, built from per-level formats by importers. | Three teams wrote in parallel in the format they knew; the importers let them keep going while the app and printables saw one shape. | In place. The per-level formats became the main cost, so they are being replaced, see below. |
| One shared, schema-validated source format for every level: per lesson a JSON file and a Markdown teacher's edition ([content-format.md](content-format.md)). Its schemas are built from the course model's, and its importer has no level-specific code. | A change to a screen, a check or a rule is made once, a typo is an error naming its file and field, and authors of one level can help another. JSON keeps structured data exact; Markdown keeps the parent's prose readable and its diffs small. | K2 moved on 7 December 2026, with course.json byte-identical; K1 and K3 the same day: K1 byte-identical apart from each lesson's source path, K3 the same content apart from 18 trace screens split one character each (the plan says what differs). |
| Importers warn, never throw. | A half-written unit should not stop the whole course from building. | In place. The cost was that a dropped screen was easy to miss, so `tests/generated.test.ts` now fails the gate on any warning from the real content. |
| The build is an Effect program and the course is decoded with Effect Schema. | A course that doesn't match the model fails the build, not the child's screen. | In place. |
| course.json is generated and gitignored. | One artifact, never edited by hand. | In place; turbo hashes `content/**` so the cache follows content edits. |
| The app works from the device, and downloads only what it uses: the outline of every level up front, each level's part (prose, screens, checks) when a page needs it. | Fast first load on a tablet, offline use for the levels a family uses (the service worker precaches the app and keeps each level part it serves, and a new version fetches the parts the old one kept), single-file build (which inlines them all). | In place since 14 December 2026: the app's own download went from 5.8 MB gzipped (every level, all precached) to about 0.70 MB, then to about 0.64 MB once the fields only a lesson's or unit's page shows (the "I can" line, printable and manipulative PDFs, source path) moved into the level parts, plus 0.35 to 1 MB for each level a family opens. |
| Level teams' student pages are made by their own Python tools and committed as PDFs. | Each team owned its look; the TypeScript printables merge them. | In place, but it means three Python PDF pipelines (about 14,800 lines) mostly outside the gate. See the plan. |
| No cloud CI yet. | `bun run check` is the gate. | In place. |
| A parent's agent changes lessons through a hosted MCP server with OAuth, into a version per kid laid over the course. | Any agent can connect with one address, the parent says yes once and may allow looking only, and a disconnect ends it at once. A course update still reaches every kid, and every change can be undone. | In place. |
