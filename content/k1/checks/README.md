# Pre-K 3 checks for understanding: how they work

This folder holds the Pre-K 3 checks: one log per unit, the end-of-level review and a printable record sheet (`k1-record-sheets.pdf`, made by `../printables/src/checks_sheets.py`).

The app shows a short version of each numbered check item, kept in the unit's `units/uNN/unit.json` (`checks`) and, for the end-of-level review, in `level.json` (`readiness`). When you change a check item here, change it there too; `packages/content/tests/k1.test.ts` checks that the two list the same items.

A check answers one question for you: **is this skill your child's yet, or do they need more play with it?** It is never a test, never a grade and never a reason to worry about a 3-year-old.

## What a Pre-K 3 check is (and is not)

- **It is watching your child during normal play.** There is no separate check session. Every lesson, review session and everyday moment is a chance to notice what they do. When a skill comes up, you note one quick result. Experts advise watching everyday play, keeping work samples and asking the family, rather than testing preschoolers formally.
- **It is one try, then on with the game.** A try is one short round of a game your child knows (about a minute). You note the result and keep playing. Never run a skill twice in a row just to score it.
- **It is not a reward system.** No stickers, prizes, points, streaks or charts for your child. Promised rewards make young children less interested in the activity later. Your warm attention and praise that names what they did is the whole payoff: "You clapped both parts of monkey!" Never "smart".

## Unit 1 is a settling-in month

Your child has just turned 3. In weeks 1 to 4 nothing is scored. You play the lessons, and the unit check is an **exposure log**: you tick that they met each game and jot down what they did. If a game is too hard, step back to free play with the same things. From week 5, the unit 1 skills join the review list and their tries go in the second table of the unit check, the same way as every other unit.

## One try, three results

Each time a skill comes up, tap (in the app) or write (on paper) one of three results. Each unit check says what each result looks like for each skill.

| Result | Mark | What it means | Hint level |
|---|---|---|---|
| **On their own** | ✓ | Your child met the line with no help, or after you only said the question again. | 0 |
| **A little help** | ~ | Your child got there after one light hint: pointing to where to look, starting the word, or "try touching each one". | 1 |
| **Not yet** | ○ | Your child needed you to narrow the choices or show them, or it didn't happen today. | 2 or 3 |

A child who knows it but doesn't say it yet (finds the M when you say M, but won't name it) gets "a little help". Write "finds it" in the notes and carry on.

The hint levels match the app's 3-step hint ladder (replay, narrow, model) and the progress record in research/spacing-retrieval-mastery.md ("Progress record design").

## The format of each try

Write down how the try happened. A skill is only secure when your child shows it in at least two formats.

| Format | Mark | Examples |
|---|---|---|
| **App** | A | A screen in the lesson's interactive part (the app logs these for you). |
| **Hands-on** | H | A printable, cards, counters, a game at the table or on the floor. |
| **Everyday** | E | Something your child did in daily life without a game: spotting a circle on a road sign, counting stairs, a thumbs-up to a rhyme in the car, or something a grandparent saw. |

At Pre-K 3, two recognition formats are enough (for example the app and pointing in a book). Children understand before they can say.

## When skills come back: the review schedule

About three-quarters of every session is review. Each skill comes back on an expanding schedule:

**same day, then 1 day later, then 3 days, then 7 days, then 14 days.** At Pre-K 3 the gap never grows past 14 days until the skill is secure, because young children forget fast.

- **On their own:** the next try moves one step further out (for example from 3 days to 7 days).
- **A little help:** stay on the same step and try again after the same gap.
- **Not yet:** go back two steps (never further back than "same day"), and replay the lesson's Scaffold in the next session.
- **Not yet on two separate days in a row:** go back to "same day" and replay the lesson for a few days.
- **One miss in a session:** that skill is done for today. Switch to something your child can do so the session ends on a win.
- **Too many skills due today?** Take the most overdue first and move the rest to tomorrow. Never pad a session with extra checking.
- New skills met before a nap or bedtime stick better. Sleep helps young children keep what they learned.

The app keeps this list for you. On paper, the try boxes in each unit's record table are your list: look at the date of the last try and the gap it earned.

## Status words

| Status | What it means |
|---|---|
| **Not started** | Your child hasn't met it yet. |
| **Emerging** | At least one success, with help or with choices. |
| **Developing** | On their own on 2 or more separate days, or with a little help 3 or more times across 2 days. |
| **Secure** | All four parts of the secure rule below. |
| **Slipping** | A secure skill your child missed on 2 separate days. It goes back to developing and comes back on the 3-day step. |

## The secure rule

**A skill is secure only when all four are true:**

1. **4 of their last 5 tries were on their own.**
2. Those tries fall on **at least 3 different days that span a week or more**, first to last.
3. They come from **at least 2 formats** (app, hands-on, everyday).
4. **At least one success came a week or more after the try before it.**

**A secure skill that your child misses on 2 separate days goes back to developing.** That is normal: it rejoins review at the 3-day step.

Why so careful? Young children's behaviour swings a lot from one day to the next, and one good afternoon or one format can make a skill look learned when it isn't. Calling a skill secure too early means Pre-K 4 builds on sand.

**An example.** Counting Songs is taught in week 4 (not scored in unit 1). It comes back in review:

| Try | Day | Format | Result |
|---|---|---|---|
| 1 | Mon week 5 | Hands-on (bears on the mat) | ~ a little help |
| 2 | Tue week 5 | App | ✓ on their own |
| 3 | Fri week 5 | Everyday (counted the stairs) | ✓ on their own |
| 4 | Fri week 6 | Hands-on | ✓ on their own |
| 5 | Fri week 8 | App | ✓ on their own |

After try 5 your child has 4 of 5 on their own, on 5 days spanning more than a week, in 3 formats, and tries 4 and 5 each came 7 or more days after the try before. **Secure.** Most skills take three to five weeks after the lesson to get there. Some take longer, and that is fine.

## Make it a game your child mostly wins

At 3 and 4, children learn from remembering only when they mostly get it right. Preschoolers did not benefit from failing first and then being corrected. Aim for your child to succeed about 85 to 90% of the time in review.

- **Cues and choices are part of the game.** Your child points to one of 2 cards, gives a thumbs up or down, or finishes a line you start. Recognition with choices is the right kind of question for this age.
- **Warm up first.** Do one easy round together before the round you note, so your child remembers how the game goes.
- **Mix the order.** Shuffle cards so your child can't win by remembering a position.
- **Never ask your child to guess when they clearly do not know.** Show them instead, then give them an easier item so they end on a win.
- **Stop at the first sign of frustration**, hunger or tiredness. A try on a bad day tells you very little. Write "tired" in the notes.
- **Shapes:** show turned shapes and non-examples in play, but note the try on shapes in their usual position (Scope and sequence in the level guide, "Shape and space").
- **Letter sounds are never scored.** Say every letter as name, sound and keyword ("M, /mmm/, moon"). Only the letter name is noted.

## On-their-own lines

Each skill in each unit check gives its **on-their-own line** for one try. Where the research notes give a pass mark, the line uses it. Everything else is a program choice set so that a skill they have truly learned passes easily.

| Skill | On their own (one try) | Where it comes from |
|---|---|---|
| Rhyme or not | 4 of 5 word pairs in a unit try; 8 of 10 in the end-of-level game (about 7 of 10 is close) | research/early-reading.md, mastery checks |
| Clap it (syllables) | 4 of 5 words: your child's name and 1- and 2-syllable words | research/early-reading.md, mastery checks; Pre-K 3 benchmark in Scope and sequence in the level guide |
| Rote counting | Reaches 10 with at most one slip your child fixes themselves | research/early-math.md, mastery checks |
| Cardinality | Counts 5 toys, then answers "How many?" with the last number, without recounting | research/early-math.md, mastery checks |
| Give-N | Gives exactly 3 and stops. 4 is noted as emerging | research/early-math.md, mastery checks; the Pre-K 3 scope sets 3 with 4 emerging |
| Subitizing (quick look) | Names 1 to 3 dots flashed for 1 to 2 seconds, without counting aloud | research/early-math.md, mastery checks |
| Other math skills | Right on 2 of 2 items in the try | research/early-math.md, mastery checks (default) |
| Everything else | Stated in each check, usually 3 of 4 | Program choice, aiming at "mostly succeeds" |

## Exposure items are logged, never scored

Some Pre-K 3 games are exposure on purpose: every unit 1 game, clapping along to words in a chant (`k1-u02-l3`), 3-syllable words (`k1-u06-l1`), the cross (`k1-u04-l4`), counting 7 to 10 objects with you (`k1-u07-m4`) and all letter sounds. For these, just tick that your child joined in. They never count toward secure, and a "no thanks" from them is fine.

## Feelings and the movement game: observed, not scored

Each unit check has a short **observed** table for the feelings strand and the unit's movement game (each `units/uNN/unit.json` keeps them under `extra`: `feelingFocus` and `movementGame`). Once a week, tick **often**, **sometimes** or **not yet** for each line. These never get a secure status and are never practiced as a test.

- **Feelings:** does your child point to and name the unit's feeling word in the warm-up faces, in the book's "How does she feel?" pause, or about themselves? Every check-in answer is accepted. Knowing feelings at 3 and 4 is a base for getting along with others later.
- **Calm-down practice:** does your child do the flower-and-candle breath (units 1 and 2) or the turtle (from unit 3) with you, while calm? Practice it once a day, under a minute, when they are calm, not in the middle of a meltdown. Calming down alone in a big upset is not a Pre-K 3 skill.
- **Movement game:** does your child stop, start or follow the cue? When they succeed about 4 times in 5, make the game a little harder, as the unit check describes. Self-control grows from practice that keeps getting a bit harder inside games children enjoy.

## "Not yet" is normal

Expect "not yet" often. These skills have typical ages, not deadlines, and children vary a lot. A "not yet" at 3 says: give your child more play with this. It never says anything about them as a learner. Don't use any one result to label them or hold them back.

"Not yet" leads to **more play, not drills**:

1. **Two "not yet" results on separate days:** open the lesson file and replay its `## Scaffold` ideas, smallest step first, for a few short review sessions. This is the "teach, check, correct, recheck" cycle of mastery learning, done as play.
2. **Still not yet after that:** note it and keep going. Move on to the next unit anyway. Many Pre-K 3 skills come back later in the year. If a sound skill is still not yet, step back one rung on the sound ladder for a week (rhyme back to clapping syllables), then try again.
3. **At the end of Pre-K 3,** anything not yet secure goes on the Pre-K 4 carry list in the end-of-level check. Pre-K 4's first unit opens with review anyway (see Scope and sequence in the Pre-K 4 level guide).

## Ask the family

Others see your child in the bath, the car and the playground. Ask anyone who spends time with them (a partner, grandparent, sitter or preschool teacher) what they have noticed. Family input is part of good early assessment. Each unit check has two or three questions. Ask them casually. An everyday sighting from someone else counts as one try in the everyday format: write who saw it in the notes.

## How to record

- **When:** during normal sessions. Friday's games carry most of the tries. There is no check window: a unit's log stays open until each skill is secure or Pre-K 3 ends.
- **Where:** the record table at the end of each unit check, or `k1-record-sheets.pdf` (one page per unit, two for unit 1, three for the end-of-level review). The sheets have no rows for the mixed games (X1, X2 and so on): note those in the tables here, or on the back of the sheet. The app logs its own tries.
- **In each try box** write the date, the format (A, H or E) and the result (✓, ~ or ○). For example "3/12 H ✓".
- **More than 5 tries?** Keep going on the back of the sheet. Secure always looks at the last 5.
- **Status:** write emerging, developing or secure, with the date it became secure.
- **Notes** are for anything useful: "Said 'two' before I finished flashing", "Grandma saw them count the stairs to 10", "Tired today".
- **Work samples:** keep a folder with a page of rain lines, a circle, your child's name marks, a photo of a pattern or a block tower. By the end of Pre-K 3 they show their growth better than any mark.

## Files

| File | What it covers | Weeks |
|---|---|---|
| [Unit 1 check](u01-check.md) | All About Me: exposure log, then tries from week 5 | 1 to 4 |
| [Unit 2 check](u02-check.md) | Home and Family | 5 to 8 |
| [Unit 3 check](u03-check.md) | Animal Friends | 9 to 12 |
| [Unit 4 check](u04-check.md) | Yummy Food | 13 to 16 |
| [Unit 5 check](u05-check.md) | Weather and Seasons | 17 to 20 |
| [Unit 6 check](u06-check.md) | Things That Go | 21 to 24 |
| [Unit 7 check](u07-check.md) | Garden and Growing | 25 to 28 |
| [Unit 8 check](u08-check.md) | I Am Growing! | 29 to 32 |
| [End-of-level check](k1-end-of-level.md) | Every Pre-K 3 exit benchmark: read the logs, replay only what isn't secure, the ready-for-Pre-K 4 guide | 33 to 35 |
| `k1-record-sheets.pdf` | Printable record pages for all of the above | any |

Manipulatives named in the checks use the fixed ids in the cards to print on the unit page. Each one is the file `manipulatives/<id>.pdf`.
