# Playhouse: the app

`@playhouse/app` is the one public Worker and the pages it serves: the library and lessons from Pre-K 3 through Grade 8, the child's screens, and the pages where a parent looks after their kids, their agent's changes and the agents themselves. How it fits with the other packages is in [docs/architecture.md](../../docs/architecture.md).

- **Vite 8 + Effect UI** (`effect/ui`, no React): every page is an Effect UI component (`src/islands/`), built from the **uicontext** components (`packages/uicontext`) and styled with StyleX and the tokens of `@playhouse/ui`.
- **Hash routes** (`src/shell/routes.ts`), so every `#/` link and the single-file build keep working.
- **The account comes first** (`src/main.ts`): the kid in use and their version of the course are fetched before the app loads, then kept up to date while a page is open (`src/account/`).
- **Effect atoms** (`src/state/atoms.ts`) hold settings, progress and the attempt log. They are written to this browser's localStorage and, when signed in, sent to the family's account.

## Run it

From the repo root, `bun run dev`. Inside `apps/app`:

```sh
bun run build                                # the normal build
bun run build:single                         # one self-contained file, without an account
bun ../../tools/test-files.ts navigation     # some test files; no words runs them all
bun run typecheck
```

## Modes

The app uses hash routes, so it also works over `file://`.

| Route | What it is |
| --- | --- |
| `#/` | **Today** once a kid is set up, otherwise the **Library** |
| `#/library` | Every lesson, game, activity and check, by level, subject and standard |
| `#/today` | The suggested next lesson and what is due for review |
| `#/kids`, `#/changes`, `#/connect` | The family's kids, what was changed for a kid (with a way back), and connecting an agent |
| `#/setup` | Pick a level by age, or play the short "Where should we start?" placement check |
| `#/standards` | Every Common Core K standard (and in K1 and K2 every New York pre-K standard): status and the lessons that teach it |
| `#/help` | "How to use this program" for parents, and each unit's printables |
| `#/review` | The **Review game**: one screen from each lesson due today (by review box, with letter seeds from earlier levels) plus one or two new ones; each answer is logged on its own lesson |
| `#/child` | **Hand to child**: big tiles for today's lesson, the review game (`#/child-review`) and lessons to play again. Press and hold the grown-up button to leave |
| `#/level/k1` | A course level: its guide, units and readiness check |
| `#/unit/<unit-id>` | A unit: lessons with mastery state, unit guide, activities, unit check, manipulative PDFs |
| `#/lesson/<lesson-id>` | A lesson's **teacher's edition**: objective, standards with their text, materials, vocabulary, review links, the teacher's edition sections, printables, the check, the 3-tap off-screen log and **Start the screen part** (`#/lessons/<id>` works too) |
| `#/lesson/<lesson-id>/play` | The lesson's screens for the child, ending on a calm "All done" screen |
| `#/practice` | **Practice games**: short games drawn from the course's own lessons, week by week at your child's level |
| `#/practice/level/k1/unit/1/week/2` | A unit and one week of practice games, each naming the lessons it practices, with quick checks |
| `#/games`, `#/games/<lesson-id>` | **Moving games**: this lesson's questions as nine games, played by touch, keys or camera, with the family's own first (`#/child-games` in Hand to child) |
| `#/game/<style>/<lesson-id>` | Play one, such as `#/game/slice/g3-m01-l01`; the family's own are `own-0`, `own-1`... |
| `#/play/k1/1/2/0` | Play one practice game |
| `#/check-play/k1/1/2/0` | A game's **quick check**: 3 rounds, one try each, no hints |
| `#/check/k1/1/2` | The week's check for understanding |
| `#/check/k1/1` | The end-of-unit check |
| `#/check/k1` | The level's readiness check |
| `#/progress/k1` | Progress for a level, and the JSON export (now with the attempt log) |
| `#/child/k1/1/2` | **Child mode** for practice games: big tiles. To leave, press and hold the grown-up button |
| `#/free` | **Free play**: build a lesson of any kind from your own words, letters, numbers or pictures |
| `#/settings` | Behind a grown-up question: child's name, pace, voice speed, sounds, reduce motion, break reminder and resets |

## The course screens

`src/islands/player/ScreenPlayerPage.ts` plays every screen type in `@playhouse/curriculum`'s `Screen` union, following `docs/research/screen-and-lesson-design.md`:

- Audio first, with a "Say it again" button on every screen. Tap targets and child text by level: K1 96 px and 24 px, K2 80 px and 22 px, K3 64 px and 20 px, with 24 px gaps. At most 2, 4 or 5 choices. Tap and single drag only.
- A 3-step hint ladder, from a wrong tap or the Help button: the screen's own hint, then fewer choices or a model, then the answer shown for them to tap. They always finish correctly. Wrong taps fade; there are no buzzers or red marks.
- Praise names what they did. No stars, coins, streaks or reward animations; the progress bar only grows.
- Per-lesson screen time K1 7, K2 10, K3 12 minutes, and per day 15, 20, 25, with a gentle stop that hands over to the off-screen activity. The lesson ends on "All done" and never moves on to the next lesson by itself.
- Picture keys that `@playhouse/art` doesn't draw become a big emoji (`src/course/emoji.ts`), with counts for keys like `plate-3-apples`; unknown keys show the word. `{{child_name}}` fills from Settings.
- Grown-up-only parts (the parent card strip, the back button) carry `data-adult`.

Levels that have no lessons in `course.json` yet show a small sample level (`src/course/fixture.ts`), marked as a sample. The tests play the sample (every screen type) and every lesson in the built course.

## Progress and spaced review

`src/engine/mastery.ts` follows `docs/research/spacing-retrieval-mastery.md`: one attempt row per scored screen or parent tap (the note's field names), review boxes 0 to 7 with the note's intervals and moves, the K1 14-day cap, the daily review budget, and the mastery states not started, emerging, developing, secure and slipping. A lesson's screens count as one sitting for the boxes. On each lesson page the grown-up logs the off-screen part with "Got it on own", "With a little help" or "Not yet".

"Make this our week" on a unit screen sets the week that the Today card and child mode use.

## Teacher's edition

- **Level page:** the level's introduction (approach, a typical day, how to use the checks), the units, and the milestones grouped by area. Each milestone shows how to check it in play, its codes and its current status.
- **Unit page:** "About this unit" (overview and why it matters), what the unit builds in each area, and **Things to make**: each manipulative's purpose, how to make it from household things or a printable, and ways to use it.
- **Week guide:** goals, background for the grown-up, how to teach it, common mix-ups to watch for, everyday practice and read-aloud questions.
- **This week's plan:** Monday to Friday, one expandable card per activity with its purpose, materials, steps, a "What to say" script, a check for understanding, easier and harder versions, and its codes.
- **Printables:** each printable for the week with what it is for. Print them from the printables package.
- **Screen lessons:** each with its Common Core codes, a tip, **Play** and **Quick check**.
- **Questions to ask:** each lesson page shows its five-part questioning routine (Warm-up, Ask, don't tell, If your child is stuck, When they get it right, Come back to it) near the top. During a lesson, **Questions for you** in the top bar opens it without leaving the screen (press and hold in Hand to child; it can be turned off in Settings). Today lists one or two **Ask again today** questions from lessons finished one to three days ago on this device.
- **Thinking like a computer:** the computing lessons (K1's c lessons, K2 unit 9, K3 unit C01) are marked **Extra: any time**. Today offers them on their own card and never schedules them, so skipping them never puts you behind. Search "thinking like a computer" or see the standards page to find them.

Hover or long-press a code chip to see the standard's wording.

## Checks for understanding

Each week has `checks`, each unit has an `assessment` and each level has a `readiness` check. On a check screen the grown-up does each item in play, reads what to look for, and taps **Not yet**, **Getting there** or **Got it**. Not yet shows the next small step; Got it shows a stretch when there is one. Tap again any time to change it.

- **Milestones:** an item tied to a milestone updates it. Got it is never downgraded by a later tap.
- **Quick check:** a lesson's quick check runs 3 rounds on the steady pace with one try each, no hints and the same calm "Thank you!" whether right or wrong, so it never feels like a test. The score (for example "2 of 3 right on the first try") goes into the progress notes with the lesson's standards; it does not change milestones. Every kind except letter-intro has one.
- **Progress view:** `#/progress/<level>` lists which milestones and standards are Got it, the last notes, a **Clear** button with a confirm step, and **Export progress (JSON)**.
- **Export:** the button downloads `progress.local.json` from the browser itself. It is the same shape the `log-progress` skill uses (`level`, `currentUnit`, `currentWeek`, `entries`, `milestones`), so you can drop it into the repo root, where `*.local.json` is gitignored. Statuses are `not-yet`, `emerging` and `got-it`.

## How a lesson plays

- **Rounds:** every lesson has 5 rounds on the gentle pace, 6 on steady and 8 on stretch. Stretch also adds a fourth choice.
- **Prompts:** each prompt is spoken with `speechSynthesis` and also shown as text. 🔊 replays it.
- **Right answer:** a soft chime, spoken praise and a star.
- **Wrong answer:** the app says what was tapped ("That's B. Let's try again!") and fades that choice. There is no buzzer and no red X. After two misses the right answer glows.
- **Letters:** they are always taught with a keyword ("B. B says buh, as in ball.").
- **Taps and motion:** tap targets are at least 120px, and the layout works on touch screens in portrait and landscape. `prefers-reduced-motion` turns animations off.
- **Rounds are generated:** pure, seeded generators in `src/engine/rounds.ts` make them. A lesson is the same all day and changes the next day.

## Lesson kinds and Common Core

Each `LessonSpec` from `@playhouse/curriculum` has a `kind`, and each kind has one generator. Its standards are in `src/engine/meta.ts` and shown on the unit screen.

| Kind | Codes |
| --- | --- |
| letter-intro | RF.K.1d, RF.K.3a |
| find-letter | RF.K.1d |
| letter-sound, beginning-sound | RF.K.3a, RF.K.2d |
| rhyme | RF.K.2a |
| syllables | RF.K.2b |
| cvc-blend | RF.K.2d, RF.K.3a, RF.K.3b |
| sight-word | RF.K.3c |
| count | K.CC.4a, K.CC.4b, K.CC.5 |
| subitize | K.CC.4b, K.CC.5 |
| number-order | K.CC.2, K.CC.4c |
| teen-numbers | K.NBT.1, K.CC.3 |
| count-by-tens | K.CC.1 |
| compare | K.CC.6, K.CC.7 |
| add, subtract | K.OA.1, K.OA.2, K.OA.5 |
| find-shape | K.G.1, K.G.2 |
| big-small | K.MD.1, K.MD.2 |
| find-color | L.K.5a, L.K.6 |
| pattern | PK.EF, K.MD.3 |
| feelings | PK.SEL, SL.K.6 |

Codes starting with `PK.` are this program's own pre-K strands, because Common Core starts at kindergarten.

## Personalizing lessons

- **Settings:** the name is used in greetings. The pace and voice speed apply to every lesson.
- **Free play:** pick a kind and type your own content, for example letters `m s a t`, words `cat, sun, mom`, or a number range. The screen shows the resulting spec as JSON. That JSON is a valid `LessonSpec`, so you can paste it into a week in `packages/curriculum` to keep it.
- **New kinds:** add the kind to `@playhouse/curriculum`'s `LessonSpec`. Then add a case in `generateRounds`, an entry in `KIND_META` and fields in `freeplay.ts`. The tests check every kind they know about.

## Curriculum data

Everything reads the built course through `src/course/data.ts`, which bundles its outline, `packages/content/generated/app/outline.json` (every level, unit and lesson, with each level's own part left out). Each level's part (teacher's editions, unit guides and activities, level guide, the lessons' screens, and the lesson, unit and readiness checks) is its own chunk, `level-<id>.json`, loaded by `src/course/parts.ts` the first time a page needs that level; `src/shell/LevelGate.ts` holds the page until it arrives, so pages and pure code can read `lesson.interactive`, `lesson.checks` and `lesson.teacherEdition` as before. The levels a page needs (`levelsForPage`) are the child's current level, any level, unit or lesson in its address, the levels of the lessons the child has tried (the review game and the letter seeds look back at them) and, for the one-minute read, the grade the child does English in (Kindergarten's books before Grade 1). Code that reads screens or checks of another level must add it there. The service worker keeps each part the app loads, so the levels a family uses work offline. The tests add every part from disk first (`test/level-preload.ts`). The practice games are derived from it in `src/course/practice.ts`: each unit's lessons are grouped into weeks (by the lesson's `week`, or evenly over the unit's weeks), and each lesson's screens and standards become `LessonSpec` games (letters, words, numbers, shapes and pictures taken from the lesson itself), with the unit's checks as the week and unit checks. `src/data.ts` makes a level's games when first asked for (again once its part has arrived) and looks levels, units, weeks and games up in them. A week whose lessons are all hands-on has no games. `src/course/practice.test.ts` checks that every game comes from real lessons at its own level and week.

## Privacy

Parents read the short version in the app, under "Your family's data" on the How to teach page (`src/islands/help/HelpPage.ts`). Change both together.

- **Signed in:** each kid's name or nickname, level, interests, notes, settings, progress and personalized lessons are kept in the family's own database on the server, so they follow the family between devices. The agents a parent connects can read them, and can change lessons only if the parent allowed it. What a change replaced is kept so it can be undone: the last 500 changes, and for a child's name, level, interests, notes, subjects and timers, and for pictures, 30 days (the family's database wakes itself then and deletes them, whether or not anyone opens Playhouse; Cloudflare's point-in-time recovery can hold them for about 30 days more). The family's time zone is kept too, so an agent knows what day it is for them. Signing out ends that sign-in on the server, so a copy of its cookie is worth nothing; "Sign out everywhere" in Settings ends all of them, and each device clears the family's work the next time it is open and online. Agents stay connected until the parent disconnects them. For signing in, the browser keeps a random name in a cookie, so a code works only where it was asked for, and the family's database counts who asked for codes in the last hour by a scrambled form of their address, and deletes that after the hour. "Delete my account" on the Kids page deletes all of it, once the parent has typed their email: the family's database, their sign-ins on every device, a code or an agent's sign-in still waiting, and their agents' grants and tokens. A device that still has a copy clears it the next time it is open and online, and sends nothing. Two things stay: the time it was deleted, in the family's empty database (named by the email), so that a sign-in from before can't bring anything back; and Cloudflare's own point-in-time recovery of that database and log of the emails sent, for about 30 days. An app that registered itself to connect stays registered for up to 90 days, with nothing in it about the parent.
- **On the device:** the same settings and progress are kept in this browser's `localStorage`, so lessons work offline. Letter sounds a grown-up records are kept in its IndexedDB and never uploaded. They stay after signing out, and go when the account is deleted.
- **Not collected:** birthdates, last names and photos aren't asked for. There are no analytics or ads.
- **Camera:** off until someone turns it on in a moving game. The pose model runs in the browser, and no picture is kept or sent anywhere.
- **Missed questions:** the attempt log keeps what a question asked and what the child chose first, so a parent's agent can help with it.
- **Speech:** the browser's own speech engine does the talking, and the app prefers a local voice.

## Screen time

The World Health Organization advises about an hour or less of sedentary screen time a day for ages 3 to 4, and less is better. It also advises that a grown-up joins in.

Course lessons stop gently at the per-lesson and daily limits above. Practice games keep the break reminder: after 10 minutes (you can change this in Settings) it offers "All done for now". Getting an extra 5 minutes takes the grown-up button. The printables and hands-on activities in this repo are meant to do most of the teaching. The app is a supplement.

## Known limits

- **Camera games:** they need a fairly recent device, good light and room to move. On a slow one the app says so and the game goes on by touch.
- **Letter sounds:** these are spelled for text-to-speech ("buh", "mmm"). Some voices still add a vowel to stop sounds. Model the pure sound yourself when you can.
- **Voices:** they vary by device. If a device has none, the text prompts still work.
