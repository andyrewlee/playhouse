# Grades 1 to 5: the plan

How the program continues after K3: one level per grade, `g1` (Grade 1) to `g5` (Grade 5), each covering every Common Core math and English language arts standard for its grade. The codes are in `packages/curriculum/src/standards-g1.ts` to `standards-g5.ts`, checked against the official standards at thecorestandards.org. How a lesson is written is in [elementary-format.md](elementary-format.md); which codes each lesson already teaches is in the generated [elementary-standards-map.md](elementary-standards-map.md).

## How a grade works

- **Units by strand.** Math units (M) and four reading and writing strands: foundational skills (F), reading literature and information (R), writing, research, speaking and listening (W) and grammar and word meanings (L). Each grade's units below cover every one of its codes exactly once, as the unit's main job; later units review earlier codes freely.
- **Lessons.** 4 to 7 lessons a unit, each two sessions (day 1 teaches, day 2 practices): about 20 minutes a session in grades 1 and 2 and about 30 in grades 3 to 5. A typical day is one math lesson session and one reading or writing lesson session, plus reading for fun.
- **Same shape as K3.** A script for the parent, five-part questioning, a practice set with an answer key, an easier and a harder version, a hands-on activity, a quick check with a mastery rule, and a short game in the lessons app.
- **A computer science twist in every lesson.** An optional, no-screen stretch on the lesson's own skill, naming a CSTA computer science standard (Level 1A in grades 1 and 2, Level 1B in grades 3 to 5) or an AI4K12 big idea, with online safety ideas spread through every grade.
- **Checks.** A check in every lesson, a unit check with mixed items at the end of every unit, and a grade-level readiness check once the grade is finished.

## Grade 1 (ages 6 to 7)

15 units covering all 95 grade 1 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g1-m01` | 1 | Adding and subtracting within 20 | Math | 1.OA.A.1, 1.OA.B.3, 1.OA.B.4, 1.OA.C.5, 1.OA.C.6 |
| `g1-m02` | 2 | Word problems and the equal sign | Math | 1.OA.A.2, 1.OA.D.7, 1.OA.D.8 |
| `g1-m03` | 3 | Tens and ones to 120 | Math | 1.NBT.A.1, 1.NBT.B.2.a, 1.NBT.B.2.b, 1.NBT.B.2.c, 1.NBT.B.3 |
| `g1-m04` | 4 | Adding and subtracting with tens | Math | 1.NBT.C.4, 1.NBT.C.5, 1.NBT.C.6 |
| `g1-m05` | 5 | Length, time and data | Math | 1.MD.A.1, 1.MD.A.2, 1.MD.B.3, 1.MD.C.4 |
| `g1-m06` | 6 | Shapes and equal shares | Math | 1.G.A.1, 1.G.A.2, 1.G.A.3 |
| `g1-f01` | 20 | Sounds and spelling patterns | Foundations | RF.1.1.a, RF.1.2.a, RF.1.2.b, RF.1.2.c, RF.1.2.d, RF.1.3.a, RF.1.3.b |
| `g1-f02` | 21 | Long vowels and longer words | Foundations | RF.1.3.c, RF.1.3.d, RF.1.3.e, RF.1.3.f, RF.1.3.g |
| `g1-f03` | 22 | Reading smoothly | Foundations | RF.1.4.a, RF.1.4.b, RF.1.4.c |
| `g1-r01` | 30 | Reading stories | Reading | RL.1.1, RL.1.2, RL.1.3, RL.1.4, RL.1.5, RL.1.6, RL.1.7, RL.1.9, RL.1.10 |
| `g1-r02` | 31 | Reading to learn | Reading | RI.1.1, RI.1.2, RI.1.3, RI.1.4, RI.1.5, RI.1.6, RI.1.7, RI.1.8, RI.1.9, RI.1.10 |
| `g1-w01` | 40 | Writing opinions, facts and stories | Writing | W.1.1, W.1.2, W.1.3, W.1.5, W.1.6 |
| `g1-w02` | 41 | Research, talking and listening | Writing | W.1.7, W.1.8, SL.1.1.a, SL.1.1.b, SL.1.1.c, SL.1.2, SL.1.3, SL.1.4, SL.1.5, SL.1.6 |
| `g1-l01` | 50 | Grammar and punctuation | Language | L.1.1.a, L.1.1.b, L.1.1.c, L.1.1.d, L.1.1.e, L.1.1.f, L.1.1.g, L.1.1.h, L.1.1.i, L.1.1.j, L.1.2.a, L.1.2.b, L.1.2.c, L.1.2.d, L.1.2.e |
| `g1-l02` | 51 | Word meanings | Language | L.1.4.a, L.1.4.b, L.1.4.c, L.1.5.a, L.1.5.b, L.1.5.c, L.1.5.d, L.1.6 |

## Grade 2 (ages 7 to 8)

17 units covering all 90 grade 2 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g2-m01` | 1 | Fact fluency and word problems | Math | 2.OA.A.1, 2.OA.B.2 |
| `g2-m02` | 2 | Odd, even and arrays | Math | 2.OA.C.3, 2.OA.C.4 |
| `g2-m03` | 3 | Place value to 1,000 | Math | 2.NBT.A.1.a, 2.NBT.A.1.b, 2.NBT.A.2, 2.NBT.A.3, 2.NBT.A.4 |
| `g2-m04` | 4 | Adding and subtracting within 100 | Math | 2.NBT.B.5, 2.NBT.B.6 |
| `g2-m05` | 5 | Adding and subtracting within 1,000 | Math | 2.NBT.B.7, 2.NBT.B.8, 2.NBT.B.9 |
| `g2-m06` | 6 | Measuring length | Math | 2.MD.A.1, 2.MD.A.2, 2.MD.A.3, 2.MD.A.4, 2.MD.B.5, 2.MD.B.6 |
| `g2-m07` | 7 | Time, money and data | Math | 2.MD.C.7, 2.MD.C.8, 2.MD.D.9, 2.MD.D.10 |
| `g2-m08` | 8 | Shapes and fractions of shapes | Math | 2.G.A.1, 2.G.A.2, 2.G.A.3 |
| `g2-f01` | 20 | Vowel teams and two-syllable words | Foundations | RF.2.3.a, RF.2.3.b, RF.2.3.c |
| `g2-f02` | 21 | Prefixes, suffixes and tricky words | Foundations | RF.2.3.d, RF.2.3.e, RF.2.3.f |
| `g2-f03` | 22 | Reading smoothly | Foundations | RF.2.4.a, RF.2.4.b, RF.2.4.c |
| `g2-r01` | 30 | Reading stories | Reading | RL.2.1, RL.2.2, RL.2.3, RL.2.4, RL.2.5, RL.2.6, RL.2.7, RL.2.9, RL.2.10 |
| `g2-r02` | 31 | Reading to learn | Reading | RI.2.1, RI.2.2, RI.2.3, RI.2.4, RI.2.5, RI.2.6, RI.2.7, RI.2.8, RI.2.9, RI.2.10 |
| `g2-w01` | 40 | Writing opinions, facts and stories | Writing | W.2.1, W.2.2, W.2.3, W.2.5, W.2.6 |
| `g2-w02` | 41 | Research, talking and listening | Writing | W.2.7, W.2.8, SL.2.1.a, SL.2.1.b, SL.2.1.c, SL.2.2, SL.2.3, SL.2.4, SL.2.5, SL.2.6 |
| `g2-l01` | 50 | Grammar and punctuation | Language | L.2.1.a, L.2.1.b, L.2.1.c, L.2.1.d, L.2.1.e, L.2.1.f, L.2.2.a, L.2.2.b, L.2.2.c, L.2.2.d, L.2.2.e, L.2.3.a |
| `g2-l02` | 51 | Word meanings | Language | L.2.4.a, L.2.4.b, L.2.4.c, L.2.4.d, L.2.4.e, L.2.5.a, L.2.5.b, L.2.6 |

## Grade 3 (ages 8 to 9)

18 units covering all 112 grade 3 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g3-m01` | 1 | What multiplication means | Math | 3.OA.A.1, 3.OA.B.5 |
| `g3-m02` | 2 | What division means | Math | 3.OA.A.2, 3.OA.B.6 |
| `g3-m03` | 3 | Multiplying and dividing within 100 | Math | 3.OA.A.3, 3.OA.A.4, 3.OA.C.7, 3.NBT.A.3 |
| `g3-m04` | 4 | Two-step problems and patterns | Math | 3.OA.D.8, 3.OA.D.9 |
| `g3-m05` | 5 | Rounding, adding and subtracting to 1,000 | Math | 3.NBT.A.1, 3.NBT.A.2 |
| `g3-m06` | 6 | Fractions | Math | 3.NF.A.1, 3.NF.A.2.a, 3.NF.A.2.b, 3.NF.A.3.a, 3.NF.A.3.b, 3.NF.A.3.c, 3.NF.A.3.d |
| `g3-m07` | 7 | Time, liquid volume and mass | Math | 3.MD.A.1, 3.MD.A.2 |
| `g3-m08` | 8 | Picture graphs, bar graphs and line plots | Math | 3.MD.B.3, 3.MD.B.4 |
| `g3-m09` | 9 | Area | Math | 3.MD.C.5.a, 3.MD.C.5.b, 3.MD.C.6, 3.MD.C.7.a, 3.MD.C.7.b, 3.MD.C.7.c, 3.MD.C.7.d |
| `g3-m10` | 10 | Perimeter and shapes | Math | 3.MD.D.8, 3.G.A.1, 3.G.A.2 |
| `g3-f01` | 20 | Word study and reading smoothly | Foundations | RF.3.3.a, RF.3.3.b, RF.3.3.c, RF.3.3.d, RF.3.4.a, RF.3.4.b, RF.3.4.c |
| `g3-r01` | 30 | Reading stories, plays and poems | Reading | RL.3.1, RL.3.2, RL.3.3, RL.3.4, RL.3.5, RL.3.6, RL.3.7, RL.3.9, RL.3.10 |
| `g3-r02` | 31 | Reading to learn | Reading | RI.3.1, RI.3.2, RI.3.3, RI.3.4, RI.3.5, RI.3.6, RI.3.7, RI.3.8, RI.3.9, RI.3.10 |
| `g3-w01` | 40 | Opinion and informative writing | Writing | W.3.1.a, W.3.1.b, W.3.1.c, W.3.1.d, W.3.2.a, W.3.2.b, W.3.2.c, W.3.2.d |
| `g3-w02` | 41 | Story writing and the writing process | Writing | W.3.3.a, W.3.3.b, W.3.3.c, W.3.3.d, W.3.4, W.3.5, W.3.6, W.3.10 |
| `g3-w03` | 42 | Research, talking and listening | Writing | W.3.7, W.3.8, SL.3.1.a, SL.3.1.b, SL.3.1.c, SL.3.1.d, SL.3.2, SL.3.3, SL.3.4, SL.3.5, SL.3.6 |
| `g3-l01` | 50 | Grammar and punctuation | Language | L.3.1.a, L.3.1.b, L.3.1.c, L.3.1.d, L.3.1.e, L.3.1.f, L.3.1.g, L.3.1.h, L.3.1.i, L.3.2.a, L.3.2.b, L.3.2.c, L.3.2.d, L.3.2.e, L.3.2.f, L.3.2.g, L.3.3.a, L.3.3.b |
| `g3-l02` | 51 | Word meanings | Language | L.3.4.a, L.3.4.b, L.3.4.c, L.3.4.d, L.3.5.a, L.3.5.b, L.3.5.c, L.3.6 |

## Grade 4 (ages 9 to 10)

21 units covering all 109 grade 4 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g4-m01` | 1 | Comparing with multiplication and multi-step problems | Math | 4.OA.A.1, 4.OA.A.2, 4.OA.A.3 |
| `g4-m02` | 2 | Factors, multiples and patterns | Math | 4.OA.B.4, 4.OA.C.5 |
| `g4-m03` | 3 | Place value to a million | Math | 4.NBT.A.1, 4.NBT.A.2, 4.NBT.A.3 |
| `g4-m04` | 4 | Adding and subtracting big numbers | Math | 4.NBT.B.4 |
| `g4-m05` | 5 | Multiplying bigger numbers | Math | 4.NBT.B.5 |
| `g4-m06` | 6 | Dividing bigger numbers | Math | 4.NBT.B.6 |
| `g4-m07` | 7 | Equal fractions and comparing fractions | Math | 4.NF.A.1, 4.NF.A.2 |
| `g4-m08` | 8 | Adding and subtracting fractions | Math | 4.NF.B.3.a, 4.NF.B.3.b, 4.NF.B.3.c, 4.NF.B.3.d |
| `g4-m09` | 9 | Multiplying a fraction by a whole number | Math | 4.NF.B.4.a, 4.NF.B.4.b, 4.NF.B.4.c |
| `g4-m10` | 10 | Decimals | Math | 4.NF.C.5, 4.NF.C.6, 4.NF.C.7 |
| `g4-m11` | 11 | Measurement and line plots | Math | 4.MD.A.1, 4.MD.A.2, 4.MD.A.3, 4.MD.B.4 |
| `g4-m12` | 12 | Angles | Math | 4.MD.C.5.a, 4.MD.C.5.b, 4.MD.C.6, 4.MD.C.7 |
| `g4-m13` | 13 | Lines, shapes and symmetry | Math | 4.G.A.1, 4.G.A.2, 4.G.A.3 |
| `g4-f01` | 20 | Word study and reading smoothly | Foundations | RF.4.3.a, RF.4.4.a, RF.4.4.b, RF.4.4.c |
| `g4-r01` | 30 | Reading stories, plays and poems | Reading | RL.4.1, RL.4.2, RL.4.3, RL.4.4, RL.4.5, RL.4.6, RL.4.7, RL.4.9, RL.4.10 |
| `g4-r02` | 31 | Reading to learn | Reading | RI.4.1, RI.4.2, RI.4.3, RI.4.4, RI.4.5, RI.4.6, RI.4.7, RI.4.8, RI.4.9, RI.4.10 |
| `g4-w01` | 40 | Opinion and informative writing | Writing | W.4.1.a, W.4.1.b, W.4.1.c, W.4.1.d, W.4.2.a, W.4.2.b, W.4.2.c, W.4.2.d, W.4.2.e |
| `g4-w02` | 41 | Story writing and the writing process | Writing | W.4.3.a, W.4.3.b, W.4.3.c, W.4.3.d, W.4.3.e, W.4.4, W.4.5, W.4.6, W.4.10 |
| `g4-w03` | 42 | Research, talking and listening | Writing | W.4.7, W.4.8, W.4.9.a, W.4.9.b, SL.4.1.a, SL.4.1.b, SL.4.1.c, SL.4.1.d, SL.4.2, SL.4.3, SL.4.4, SL.4.5, SL.4.6 |
| `g4-l01` | 50 | Grammar and punctuation | Language | L.4.1.a, L.4.1.b, L.4.1.c, L.4.1.d, L.4.1.e, L.4.1.f, L.4.1.g, L.4.2.a, L.4.2.b, L.4.2.c, L.4.2.d, L.4.3.a, L.4.3.b, L.4.3.c |
| `g4-l02` | 51 | Word meanings | Language | L.4.4.a, L.4.4.b, L.4.4.c, L.4.5.a, L.4.5.b, L.4.5.c, L.4.6 |

## Grade 5 (ages 10 to 11)

18 units covering all 107 grade 5 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g5-m01` | 1 | Expressions and patterns | Math | 5.OA.A.1, 5.OA.A.2, 5.OA.B.3 |
| `g5-m02` | 2 | Place value and powers of ten | Math | 5.NBT.A.1, 5.NBT.A.2, 5.NBT.A.3.a, 5.NBT.A.3.b, 5.NBT.A.4 |
| `g5-m03` | 3 | Multiplying and dividing whole numbers | Math | 5.NBT.B.5, 5.NBT.B.6 |
| `g5-m04` | 4 | Adding, subtracting, multiplying and dividing decimals | Math | 5.NBT.B.7 |
| `g5-m05` | 5 | Adding and subtracting fractions | Math | 5.NF.A.1, 5.NF.A.2 |
| `g5-m06` | 6 | Multiplying fractions | Math | 5.NF.B.3, 5.NF.B.4.a, 5.NF.B.4.b, 5.NF.B.5.a, 5.NF.B.5.b, 5.NF.B.6 |
| `g5-m07` | 7 | Dividing with unit fractions | Math | 5.NF.B.7.a, 5.NF.B.7.b, 5.NF.B.7.c |
| `g5-m08` | 8 | Converting measurements and line plots | Math | 5.MD.A.1, 5.MD.B.2 |
| `g5-m09` | 9 | Volume | Math | 5.MD.C.3.a, 5.MD.C.3.b, 5.MD.C.4, 5.MD.C.5.a, 5.MD.C.5.b, 5.MD.C.5.c |
| `g5-m10` | 10 | The coordinate plane and sorting shapes | Math | 5.G.A.1, 5.G.A.2, 5.G.B.3, 5.G.B.4 |
| `g5-f01` | 20 | Word study and reading smoothly | Foundations | RF.5.3.a, RF.5.4.a, RF.5.4.b, RF.5.4.c |
| `g5-r01` | 30 | Reading stories, plays and poems | Reading | RL.5.1, RL.5.2, RL.5.3, RL.5.4, RL.5.5, RL.5.6, RL.5.7, RL.5.9, RL.5.10 |
| `g5-r02` | 31 | Reading to learn | Reading | RI.5.1, RI.5.2, RI.5.3, RI.5.4, RI.5.5, RI.5.6, RI.5.7, RI.5.8, RI.5.9, RI.5.10 |
| `g5-w01` | 40 | Opinion and informative writing | Writing | W.5.1.a, W.5.1.b, W.5.1.c, W.5.1.d, W.5.2.a, W.5.2.b, W.5.2.c, W.5.2.d, W.5.2.e |
| `g5-w02` | 41 | Story writing and the writing process | Writing | W.5.3.a, W.5.3.b, W.5.3.c, W.5.3.d, W.5.3.e, W.5.4, W.5.5, W.5.6, W.5.10 |
| `g5-w03` | 42 | Research, talking and listening | Writing | W.5.7, W.5.8, W.5.9.a, W.5.9.b, SL.5.1.a, SL.5.1.b, SL.5.1.c, SL.5.1.d, SL.5.2, SL.5.3, SL.5.4, SL.5.5, SL.5.6 |
| `g5-l01` | 50 | Grammar and punctuation | Language | L.5.1.a, L.5.1.b, L.5.1.c, L.5.1.d, L.5.1.e, L.5.2.a, L.5.2.b, L.5.2.c, L.5.2.d, L.5.2.e, L.5.3.a, L.5.3.b |
| `g5-l02` | 51 | Word meanings | Language | L.5.4.a, L.5.4.b, L.5.4.c, L.5.5.a, L.5.5.b, L.5.5.c, L.5.6 |

## Order of work

Grade 1 first, then grades 2 to 5, one unit at a time. A grade's level folder appears in `content/` with its first unit, so the app and the printables offer it from then on. When every unit of a grade is in and its readiness check is written, the grade goes into `COMPLETE_GRADES` in `packages/content/src/coverage.ts`, and the tests hold it to full coverage from then on. All five grades are now finished: every unit is in, each grade has its readiness check, and `COMPLETE_GRADES` is `[1, 2, 3, 4, 5]`.
