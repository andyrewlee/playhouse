# Pre-K 3: ages 3 to 4

Pre-K 3 is the first level of the home learning program: 36 weeks, 8 four-week units and 71 lessons (67 literacy and math lessons plus 4 short computing lessons), built on play. Each day has one short sitting of 10 to 15 minutes. A lesson takes two days, session A and then session B, from Monday to Thursday; Friday and any second sitting are for review games. Weeks 33 to 36 are review and a gentle end-of-level look. Pre-K 3 ends at the exit benchmarks in `scope-and-sequence.md`, where Pre-K 4 picks up, and every lesson builds toward a Common Core Kindergarten standard.

## Start here

1. `teacher-edition/parent-guide.md`: how Pre-K 3 works, how a week runs, review, reading together, letters, math, mark-making, feelings, praise and screens.
2. `scope-and-sequence.md`: the year at a glance, a sample week, the secure rule and where Pre-K 3 ends.
3. `units/u01/README.md`: the first unit, with its book of the week and review list.

## What's in this folder

| Path | What it is |
|---|---|
| `teacher-edition/parent-guide.md` | Teacher's edition introduction for the parent |
| `scope-and-sequence.md` | Year plan, weekly rhythm, review schedule, secure rule, exit benchmarks, hand-off to Pre-K 4 |
| `level.json` | The level: name, ages, summary, which files make up the level guide, the end-of-level check items, and the year's timings (`extra`) |
| `standards-map.md` | Every Common Core K code Pre-K 3 builds toward, with skill ids, ELOF goals and what Pre-K 4 and Kindergarten add |
| `research-notes.md` | Pre-K 3 developmental expectations and the research behind each design choice |
| `FORMAT.md` | How Pre-K 3 lessons are written, on top of the shared format in `docs/content-format.md` |
| `units/uNN/unit.json` | The unit: title, weeks, lesson order, check items, movement game and feeling focus (`extra`) |
| `units/uNN/README.md` | Unit overview: lessons, the week, movement game, feelings focus, book of the week, review list |
| `units/uNN/activities.md` | The unit's hands-on activities, one `##` section each |
| `units/uNN/lessons/` | The 71 lessons: for each, a JSON file (standards, checks, app screens, printable spec) and a Markdown teacher's edition |
| `printables/pdf/` | Student page PDF for every lesson (71) |
| `manipulatives/` | 31 printable manipulatives (cards, mats, game boards, feelings and calm cards, prompt card) and how to prep them |
| `activities/` | Daily routines and 16 review games for Fridays and second sittings (each unit's own activities are in its folder) |
| `checks/` | Checks for understanding for every unit and the end of level, plus printable record sheets |
| `printables/src/` | Python generators: `lesson_pages.py`, `manipulatives.py`, `checks_sheets.py`, shared `k1print.py` |

## Lessons


### Unit 1: All About Me (weeks 1 to 4), [overview](units/u01/README.md), [check](checks/u01-check.md)

Movement game: freeze dance: stop when the music stops. Feeling focus: happy.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 1 | [Book Buddies](units/u01/lessons/k1-u01-l1-book-buddies.md) | literacy | RF.K.1.a, RI.K.5, RL.K.10 | [pdf](printables/pdf/k1-u01-l1.pdf) |
| 1 | [Same or Different](units/u01/lessons/k1-u01-m1-same-or-different.md) | math | K.MD.B.3 | [pdf](printables/pdf/k1-u01-m1.pdf) |
| 2 | [Listening Ears](units/u01/lessons/k1-u01-l2-listening-ears.md) | literacy | RF.K.2.d | [pdf](printables/pdf/k1-u01-l2.pdf) |
| 2 | [Color Sort](units/u01/lessons/k1-u01-m2-color-sort.md) | math | K.MD.B.3 | [pdf](printables/pdf/k1-u01-m2.pdf) |
| 3 | [My Name Is Special](units/u01/lessons/k1-u01-l3-my-name-is-special.md) | literacy | RF.K.1.b, RF.K.1.d | [pdf](printables/pdf/k1-u01-l3.pdf) |
| 3 | [One and Two](units/u01/lessons/k1-u01-m3-one-and-two.md) | math | K.CC.B.4.b, K.CC.B.5 | [pdf](printables/pdf/k1-u01-m3.pdf) |
| 4 | [Rain Lines](units/u01/lessons/k1-u01-l4-rain-lines.md) | literacy | L.K.1.a | [pdf](printables/pdf/k1-u01-l4.pdf) |
| 4 | [Counting Songs](units/u01/lessons/k1-u01-m4-counting-songs.md) | math | K.CC.A.1, K.CC.B.4.a | [pdf](printables/pdf/k1-u01-m4.pdf) |

### Unit 2: Home and Family (weeks 5 to 8), [overview](units/u02/README.md), [check](checks/u02-check.md)

Movement game: freeze dance in a named pose. Feeling focus: sad.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 5 | [Nursery Rhyme Time](units/u02/lessons/k1-u02-l1-nursery-rhyme-time.md) | literacy | RF.K.2.a, RL.K.10 | [pdf](printables/pdf/k1-u02-l1.pdf) |
| 5 | [Circles All Around](units/u02/lessons/k1-u02-m1-circles-all-around.md) | math | K.G.A.2 | [pdf](printables/pdf/k1-u02-m1.pdf) |
| 6 | [Print Says Something](units/u02/lessons/k1-u02-l2-print-says-something.md) | literacy | RF.K.1.a, RF.K.1.b | [pdf](printables/pdf/k1-u02-l2.pdf) |
| 6 | [Square Hunt](units/u02/lessons/k1-u02-m2-square-hunt.md) | math | K.G.A.2, K.G.B.4 | [pdf](printables/pdf/k1-u02-m2.pdf) |
| 7 | [Clap the Words](units/u02/lessons/k1-u02-l3-clap-the-words.md) | literacy | RF.K.2.b | [pdf](printables/pdf/k1-u02-l3.pdf) |
| 7 | [In, On, Under](units/u02/lessons/k1-u02-m3-in-on-under.md) | math | K.G.A.1, L.K.1.e | [pdf](printables/pdf/k1-u02-m3.pdf) |
| 8 | [Road Lines](units/u02/lessons/k1-u02-l4-road-lines.md) | literacy | L.K.1.a | [pdf](printables/pdf/k1-u02-l4.pdf) |
| 8 | [How Many? Up to 3](units/u02/lessons/k1-u02-m4-how-many-up-to-3.md) | math | K.CC.B.4.b, K.CC.B.5 | [pdf](printables/pdf/k1-u02-m4.pdf) |

### Unit 3: Animal Friends (weeks 9 to 12), [overview](units/u03/README.md), [check](checks/u03-check.md)

Movement game: Red Light, Green Light with big red and green cards. Feeling focus: mad.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 9 | [Clap the Animal Names](units/u03/lessons/k1-u03-l1-clap-the-animal-names.md) | literacy | RF.K.2.b | [pdf](printables/pdf/k1-u03-l1.pdf) |
| 9 | [Triangle Time](units/u03/lessons/k1-u03-m1-triangle-time.md) | math | K.G.A.2 | [pdf](printables/pdf/k1-u03-m1.pdf) |
| 10 | [My Name Letters](units/u03/lessons/k1-u03-l2-my-name-letters.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u03-l2.pdf) |
| 10 | [Big and Little](units/u03/lessons/k1-u03-m2-big-and-little.md) | math | K.MD.A.1, K.MD.A.2 | [pdf](printables/pdf/k1-u03-m2.pdf) |
| 11 | [Who and Where?](units/u03/lessons/k1-u03-l3-who-and-where.md) | literacy | RL.K.1, RL.K.3, SL.K.2 | [pdf](printables/pdf/k1-u03-l3.pdf) |
| 11 | [Quick Look 1 to 3](units/u03/lessons/k1-u03-m3-quick-look-1-to-3.md) | math | K.CC.B.4.b, K.CC.B.5 | [pdf](printables/pdf/k1-u03-m3.pdf) |
| 11 | [Block Towers and Puzzles](units/u03/lessons/k1-u03-m5-block-towers-and-puzzles.md) | math | K.G.A.1, K.G.B.6 | [pdf](printables/pdf/k1-u03-m5.pdf) |
| 12 | [Round and Round](units/u03/lessons/k1-u03-l4-round-and-round.md) | literacy | L.K.1.a | [pdf](printables/pdf/k1-u03-l4.pdf) |
| 12 | [Count the Animals](units/u03/lessons/k1-u03-m4-count-the-animals.md) | math | K.CC.B.4.a, K.CC.B.4.b | [pdf](printables/pdf/k1-u03-m4.pdf) |

### Unit 4: Yummy Food (weeks 13 to 16), [overview](units/u04/README.md), [check](checks/u04-check.md)

Movement game: Red Light, Green Light plus slow and fast walking. Feeling focus: scared.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 13 | [Rhyme or Not?](units/u04/lessons/k1-u04-l1-rhyme-or-not.md) | literacy | RF.K.2.a | [pdf](printables/pdf/k1-u04-l1.pdf) |
| 13 | [Shape Sort](units/u04/lessons/k1-u04-m1-shape-sort.md) | math | K.G.A.2, K.MD.B.3 | [pdf](printables/pdf/k1-u04-m1.pdf) |
| 14 | [Meet M and S](units/u04/lessons/k1-u04-l2-meet-m-and-s.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u04-l2.pdf) |
| 14 | [More or Fewer?](units/u04/lessons/k1-u04-m2-more-or-fewer.md) | math | K.CC.C.6 | [pdf](printables/pdf/k1-u04-m2.pdf) |
| 15 | [First, Next, Last](units/u04/lessons/k1-u04-l3-first-next-last.md) | literacy | RL.K.2 | [pdf](printables/pdf/k1-u04-l3.pdf) |
| 15 | [Snack Patterns](units/u04/lessons/k1-u04-m3-snack-patterns.md) | math | MP7 | [pdf](printables/pdf/k1-u04-m3.pdf) |
| 16 | [Plus Signs](units/u04/lessons/k1-u04-l4-plus-signs.md) | literacy | L.K.1.a | [pdf](printables/pdf/k1-u04-l4.pdf) |
| 16 | [Give Me 3](units/u04/lessons/k1-u04-m4-give-me-3.md) | math | K.CC.B.5 | [pdf](printables/pdf/k1-u04-m4.pdf) |
| 16 | [Picture Recipe](units/u04/lessons/k1-u04-c1-picture-recipe.md) | computing | PK.CS | [pdf](printables/pdf/k1-u04-c1.pdf) |

### Unit 5: Weather and Seasons (weeks 17 to 20), [overview](units/u05/README.md), [check](checks/u05-check.md)

Movement game: counting-down song with motions (five little ducks or frogs). Feeling focus: all four feelings.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 17 | [Rhyme Finish](units/u05/lessons/k1-u05-l1-rhyme-finish.md) | literacy | RF.K.2.a | [pdf](printables/pdf/k1-u05-l1.pdf) |
| 17 | [Quick Look 4](units/u05/lessons/k1-u05-m1-quick-look-4.md) | math | K.CC.B.4.b, K.CC.B.5 | [pdf](printables/pdf/k1-u05-m1.pdf) |
| 18 | [Meet A and T](units/u05/lessons/k1-u05-l2-meet-a-and-t.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u05-l2.pdf) |
| 18 | [Numerals 1, 2, 3](units/u05/lessons/k1-u05-m2-numerals-1-2-3.md) | math | K.CC.A.3, K.CC.B.4.a | [pdf](printables/pdf/k1-u05-m2.pdf) |
| 19 | [Wonderful Words](units/u05/lessons/k1-u05-l3-wonderful-words.md) | literacy | L.K.5.c, L.K.6, RL.K.4 | [pdf](printables/pdf/k1-u05-l3.pdf) |
| 19 | [What Comes Next?](units/u05/lessons/k1-u05-m3-what-comes-next.md) | math | MP7 | [pdf](printables/pdf/k1-u05-m3.pdf) |
| 20 | [Build a Snowman](units/u05/lessons/k1-u05-l4-build-a-snowman.md) | literacy | W.K.2, SL.K.5 | [pdf](printables/pdf/k1-u05-l4.pdf) |
| 20 | [Long and Short](units/u05/lessons/k1-u05-m4-long-and-short.md) | math | K.MD.A.1, K.MD.A.2 | [pdf](printables/pdf/k1-u05-m4.pdf) |
| 20 | [Guess the Next Word](units/u05/lessons/k1-u05-c1-guess-the-next-word.md) | computing | PK.CS, RF.K.2.a | [pdf](printables/pdf/k1-u05-c1.pdf) |

### Unit 6: Things That Go (weeks 21 to 24), [overview](units/u06/README.md), [check](checks/u06-check.md)

Movement game: 2-step directions (touch your nose, then jump). Feeling focus: all four feelings.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 21 | [Clap 3 Syllables](units/u06/lessons/k1-u06-l1-clap-3-syllables.md) | literacy | RF.K.2.b | [pdf](printables/pdf/k1-u06-l1.pdf) |
| 21 | [Numerals 4 and 5](units/u06/lessons/k1-u06-m1-numerals-4-and-5.md) | math | K.CC.A.3, K.CC.B.4.a | [pdf](printables/pdf/k1-u06-m1.pdf) |
| 22 | [Meet P and I](units/u06/lessons/k1-u06-l2-meet-p-and-i.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u06-l2.pdf) |
| 22 | [Number Road Game](units/u06/lessons/k1-u06-m2-number-road-game.md) | math | K.CC.A.1, K.CC.A.3, K.CC.B.4.c | [pdf](printables/pdf/k1-u06-m2.pdf) |
| 23 | [Tell It With Toys](units/u06/lessons/k1-u06-l3-tell-it-with-toys.md) | literacy | RL.K.2, SL.K.4 | [pdf](printables/pdf/k1-u06-l3.pdf) |
| 23 | [Same Number?](units/u06/lessons/k1-u06-m3-same-number.md) | math | K.CC.C.6 | [pdf](printables/pdf/k1-u06-m3.pdf) |
| 23 | [One More, One Less](units/u06/lessons/k1-u06-m5-one-more-one-less.md) | math | K.OA.A.1, K.CC.B.4.c | [pdf](printables/pdf/k1-u06-m5.pdf) |
| 24 | [My First Letter](units/u06/lessons/k1-u06-l4-my-first-letter.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u06-l4.pdf) |
| 24 | [Heavy and Light](units/u06/lessons/k1-u06-m4-heavy-and-light.md) | math | K.MD.A.1, K.MD.A.2 | [pdf](printables/pdf/k1-u06-m4.pdf) |

### Unit 7: Garden and Growing (weeks 25 to 28), [overview](units/u07/README.md), [check](checks/u07-check.md)

Movement game: freeze dance with a picture pose card. Feeling focus: all four feelings.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 25 | [Which One Rhymes?](units/u07/lessons/k1-u07-l1-which-one-rhymes.md) | literacy | RF.K.2.a | [pdf](printables/pdf/k1-u07-l1.pdf) |
| 25 | [Shape Hunt](units/u07/lessons/k1-u07-m1-shape-hunt.md) | math | K.G.A.1, K.G.A.2 | [pdf](printables/pdf/k1-u07-m1.pdf) |
| 26 | [Letter Hunt](units/u07/lessons/k1-u07-l2-letter-hunt.md) | literacy | RF.K.1.b, RF.K.1.d | [pdf](printables/pdf/k1-u07-l2.pdf) |
| 26 | [Next To, Behind, In Front](units/u07/lessons/k1-u07-m2-next-to-behind-in-front.md) | math | K.G.A.1 | [pdf](printables/pdf/k1-u07-m2.pdf) |
| 27 | [Beginning, Middle, End](units/u07/lessons/k1-u07-l3-beginning-middle-end.md) | literacy | RL.K.2, RL.K.3, SL.K.2 | [pdf](printables/pdf/k1-u07-l3.pdf) |
| 27 | [Sort and Count](units/u07/lessons/k1-u07-m3-sort-and-count.md) | math | K.MD.B.3 | [pdf](printables/pdf/k1-u07-m3.pdf) |
| 27 | [Fair Share Snack](units/u07/lessons/k1-u07-m5-fair-share-snack.md) | math | K.CC.C.6 | [pdf](printables/pdf/k1-u07-m5.pdf) |
| 28 | [Draw and Tell](units/u07/lessons/k1-u07-l4-draw-and-tell.md) | literacy | W.K.2, SL.K.5 | [pdf](printables/pdf/k1-u07-l4.pdf) |
| 28 | [Count to 10, Touch to 5](units/u07/lessons/k1-u07-m4-count-to-10-touch-to-5.md) | math | K.CC.A.1, K.CC.B.5 | [pdf](printables/pdf/k1-u07-m4.pdf) |
| 28 | [Teach the Robot to Sort](units/u07/lessons/k1-u07-c1-teach-the-robot-to-sort.md) | computing | PK.CS, K.MD.B.3 | [pdf](printables/pdf/k1-u07-c1.pdf) |

### Unit 8: I Am Growing! (weeks 29 to 32), [overview](units/u08/README.md), [check](checks/u08-check.md)

Movement game: Red Light, Green Light where your child holds the cards. Feeling focus: all four feelings.

| Week | Lesson | Strand | Builds toward | Printable |
|---|---|---|---|---|
| 29 | [Letter Parade](units/u08/lessons/k1-u08-l1-letter-parade.md) | literacy | RF.K.1.d | [pdf](printables/pdf/k1-u08-l1.pdf) |
| 29 | [Count and Show](units/u08/lessons/k1-u08-m1-count-and-show.md) | math | K.CC.A.3, K.CC.B.4.b, K.CC.B.5 | [pdf](printables/pdf/k1-u08-m1.pdf) |
| 30 | [Rhyme and Clap Party](units/u08/lessons/k1-u08-l2-rhyme-and-clap-party.md) | literacy | RF.K.2.a, RF.K.2.b | [pdf](printables/pdf/k1-u08-l2.pdf) |
| 30 | [Shape Pictures](units/u08/lessons/k1-u08-m2-shape-pictures.md) | math | K.G.B.6 | [pdf](printables/pdf/k1-u08-m2.pdf) |
| 31 | [My Book About Me](units/u08/lessons/k1-u08-l3-my-book-about-me.md) | literacy | W.K.2, RF.K.1.a | [pdf](printables/pdf/k1-u08-l3.pdf) |
| 31 | [Pattern Maker](units/u08/lessons/k1-u08-m3-pattern-maker.md) | math | MP7 | [pdf](printables/pdf/k1-u08-m3.pdf) |
| 32 | [My Name Marks](units/u08/lessons/k1-u08-l4-my-name-marks.md) | literacy | RF.K.1.d, L.K.1.a | [pdf](printables/pdf/k1-u08-l4.pdf) |
| 32 | [Compare It!](units/u08/lessons/k1-u08-m4-compare-it.md) | math | K.CC.C.6, K.MD.A.2 | [pdf](printables/pdf/k1-u08-m4.pdf) |
| 32 | [Find the Silly Step](units/u08/lessons/k1-u08-c1-find-the-silly-step.md) | computing | PK.CS | [pdf](printables/pdf/k1-u08-c1.pdf) |

### Weeks 33 to 36: review and end of level

Review sessions only, using the unit logs; see `checks/k1-end-of-level.md`.

## Manipulatives

[big-little-cards](manipulatives/big-little-cards.pdf), [calm-cards](manipulatives/calm-cards.pdf), [color-sort-mats](manipulatives/color-sort-mats.pdf), [counters](manipulatives/counters.pdf), [counting-mats](manipulatives/counting-mats.pdf), [dialogic-prompt-card](manipulatives/dialogic-prompt-card.pdf), [dot-cards](manipulatives/dot-cards.pdf), [feelings-faces](manipulatives/feelings-faces.pdf), [heavy-light-cards](manipulatives/heavy-light-cards.pdf), [letter-cards](manipulatives/letter-cards.pdf), [letter-tiles](manipulatives/letter-tiles.pdf), [long-short-strips](manipulatives/long-short-strips.pdf), [more-fewer-cards](manipulatives/more-fewer-cards.pdf), [name-cards](manipulatives/name-cards.pdf), [number-road](manipulatives/number-road.pdf), [numeral-cards](manipulatives/numeral-cards.pdf), [pattern-strips](manipulatives/pattern-strips.pdf), [picture-schedule](manipulatives/picture-schedule.pdf), [playdough-mats](manipulatives/playdough-mats.pdf), [pose-cards](manipulatives/pose-cards.pdf), [position-cards](manipulatives/position-cards.pdf), [rhyme-cards](manipulatives/rhyme-cards.pdf), [same-different-cards](manipulatives/same-different-cards.pdf), [sequence-cards](manipulatives/sequence-cards.pdf), [shape-cards](manipulatives/shape-cards.pdf), [shape-pieces](manipulatives/shape-pieces.pdf), [sound-cards](manipulatives/sound-cards.pdf), [stop-go-cards](manipulatives/stop-go-cards.pdf), [story-props](manipulatives/story-props.pdf), [stroke-cards](manipulatives/stroke-cards.pdf), [syllable-cards](manipulatives/syllable-cards.pdf)

See `manipulatives/README.md` for what each is for and how to prep it.

## Regenerating the PDFs

```
cd printables/src
python3 lesson_pages.py           # all lesson pages
python3 manipulatives.py          # all manipulatives
python3 checks_sheets.py          # record sheets
python3 manipulatives.py --name AVA --personal-dir /some/folder   # personalized name cards
```

Needs Python 3 with reportlab and Pillow, the Noto Color Emoji font for pictures and the Andika font (in `k2/tools/fonts`) for child-facing letters. Personalize text with `{{child_name}}` and `{{name_letters}}`.
