# Grades 6 to 8: the plan

How the program continues after Grade 5: one level per grade, `g6` (Grade 6) to `g8` (Grade 8), each covering every Common Core math and English language arts standard for its grade. The codes are in `packages/curriculum/src/standards-g6.ts` to `standards-g8.ts`, checked against the official standards at thecorestandards.org. Lessons are written in the same format as Grades 1 to 5 ([elementary-format.md](elementary-format.md)), with the middle school changes below.

## What changes in middle school

- **No foundations strand.** The Common Core foundational reading skills (RF) end at Grade 5, so Grades 6 to 8 have math (M), reading (R), writing, research, speaking and listening (W) and language (L) units only.
- **Ratios, negative numbers, equations, functions and statistics.** Math moves from whole numbers, fractions and decimals to ratios and rates (Grade 6), rational numbers and proportional relationships (Grade 7), and linear equations, functions and the Pythagorean theorem (Grade 8). Every grade ends with a statistics or probability unit.
- **Argument writing.** "Opinion" writing becomes argument writing with claims, reasons and evidence, and informative writing adds formatting, precise vocabulary and a formal style.
- **Longer sessions.** About 40 minutes a session, still two sessions a lesson (day 1 teaches, day 2 practices). Reading passages are 450 to 800 words, original to each lesson.
- **The child does more of the talking.** The parent script still gives every step, but more of the work is the child explaining, arguing a point and checking their own work. The five-part questioning stays the same.
- **Computer science twists at CSTA Level 2.** Each lesson's optional, no-screen twist names a CSTA grades 6 to 8 standard ("CSTA grades 6 to 8 standard 2-AP-13: ...", listed in `packages/curriculum/src/cs-ideas.ts`) or an AI4K12 big idea: flowcharts and pseudocode, variables and types, nested loops and compound conditions, procedures with parameters, test cases, encoding data, encryption and privacy, bias in technology, and how computers learn from data and can be wrong.
- **Literacy in history, science and technical subjects.** The Common Core literacy standards for these subjects (RH, RST and WHST) are written for the grades 6 to 8 band as a whole. Each grade teaches one strand in a unit of its own: reading history in Grade 6 (`g6-r03`), reading science and technical texts in Grade 7 (`g7-r03`) and writing in history and science in Grade 8 (`g8-w04`). The other reading and writing units keep using history, science and technology topics. The codes are in `packages/curriculum/src/standards-literacy.ts`.

## Grade 6 (ages 11 to 12)

21 units covering all Grade 6 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g6-m01` | 1 | Ratios and rates | Math | 6.RP.A.1, 6.RP.A.2, 6.RP.A.3.a, 6.RP.A.3.b |
| `g6-m02` | 2 | Percents and converting units | Math | 6.RP.A.3.c, 6.RP.A.3.d |
| `g6-m03` | 3 | Dividing fractions by fractions | Math | 6.NS.A.1 |
| `g6-m04` | 4 | Fluent division and decimal operations | Math | 6.NS.B.2, 6.NS.B.3 |
| `g6-m05` | 5 | Factors, multiples and the distributive property | Math | 6.NS.B.4 |
| `g6-m06` | 6 | Negative numbers and absolute value | Math | 6.NS.C.5, 6.NS.C.6.a, 6.NS.C.6.c, 6.NS.C.7.a, 6.NS.C.7.b, 6.NS.C.7.c, 6.NS.C.7.d |
| `g6-m07` | 7 | The coordinate plane in four quadrants | Math | 6.NS.C.6.b, 6.NS.C.8 |
| `g6-m08` | 8 | Expressions and exponents | Math | 6.EE.A.1, 6.EE.A.2.a, 6.EE.A.2.b, 6.EE.A.2.c, 6.EE.A.3, 6.EE.A.4 |
| `g6-m09` | 9 | Equations and inequalities | Math | 6.EE.B.5, 6.EE.B.6, 6.EE.B.7, 6.EE.B.8 |
| `g6-m10` | 10 | Variables that change together | Math | 6.EE.C.9 |
| `g6-m11` | 11 | Area, surface area and volume | Math | 6.G.A.1, 6.G.A.2, 6.G.A.3, 6.G.A.4 |
| `g6-m12` | 12 | Statistical questions and distributions | Math | 6.SP.A.1, 6.SP.A.2, 6.SP.A.3 |
| `g6-m13` | 13 | Summarizing and displaying data | Math | 6.SP.B.4, 6.SP.B.5.a, 6.SP.B.5.b, 6.SP.B.5.c, 6.SP.B.5.d |
| `g6-r01` | 30 | Reading stories, plays and poems | Reading | RL.6.1, RL.6.2, RL.6.3, RL.6.4, RL.6.5, RL.6.6, RL.6.7, RL.6.9, RL.6.10 |
| `g6-r02` | 31 | Reading to learn | Reading | RI.6.1, RI.6.2, RI.6.3, RI.6.4, RI.6.5, RI.6.6, RI.6.7, RI.6.8, RI.6.9, RI.6.10 |
| `g6-r03` | 32 | Reading history | Reading | RH.6-8.1, RH.6-8.2, RH.6-8.3, RH.6-8.4, RH.6-8.5, RH.6-8.6, RH.6-8.7, RH.6-8.8, RH.6-8.9, RH.6-8.10 |
| `g6-w01` | 40 | Argument and informative writing | Writing | W.6.1.a, W.6.1.b, W.6.1.c, W.6.1.d, W.6.1.e, W.6.2.a, W.6.2.b, W.6.2.c, W.6.2.d, W.6.2.e, W.6.2.f |
| `g6-w02` | 41 | Narrative writing and the writing process | Writing | W.6.3.a, W.6.3.b, W.6.3.c, W.6.3.d, W.6.3.e, W.6.4, W.6.5, W.6.6, W.6.10 |
| `g6-w03` | 42 | Research, discussion and presentation | Writing | W.6.7, W.6.8, W.6.9.a, W.6.9.b, SL.6.1.a, SL.6.1.b, SL.6.1.c, SL.6.1.d, SL.6.2, SL.6.3, SL.6.4, SL.6.5, SL.6.6 |
| `g6-l01` | 50 | Grammar and punctuation | Language | L.6.1.a, L.6.1.b, L.6.1.c, L.6.1.d, L.6.1.e, L.6.2.a, L.6.2.b, L.6.3.a, L.6.3.b |
| `g6-l02` | 51 | Word meanings | Language | L.6.4.a, L.6.4.b, L.6.4.c, L.6.4.d, L.6.5.a, L.6.5.b, L.6.5.c, L.6.6 |

## Grade 7 (ages 12 to 13)

18 units covering all Grade 7 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g7-m01` | 1 | Proportional relationships | Math | 7.RP.A.1, 7.RP.A.2.a, 7.RP.A.2.b, 7.RP.A.2.c, 7.RP.A.2.d |
| `g7-m02` | 2 | Percent problems | Math | 7.RP.A.3 |
| `g7-m03` | 3 | Adding and subtracting rational numbers | Math | 7.NS.A.1.a, 7.NS.A.1.b, 7.NS.A.1.c, 7.NS.A.1.d |
| `g7-m04` | 4 | Multiplying and dividing rational numbers | Math | 7.NS.A.2.a, 7.NS.A.2.b, 7.NS.A.2.c, 7.NS.A.2.d, 7.NS.A.3 |
| `g7-m05` | 5 | Equivalent expressions | Math | 7.EE.A.1, 7.EE.A.2 |
| `g7-m06` | 6 | Equations and inequalities | Math | 7.EE.B.3, 7.EE.B.4.a, 7.EE.B.4.b |
| `g7-m07` | 7 | Scale drawings and constructing shapes | Math | 7.G.A.1, 7.G.A.2, 7.G.A.3 |
| `g7-m08` | 8 | Circles, angles, area and volume | Math | 7.G.B.4, 7.G.B.5, 7.G.B.6 |
| `g7-m09` | 9 | Samples and comparing groups | Math | 7.SP.A.1, 7.SP.A.2, 7.SP.B.3, 7.SP.B.4 |
| `g7-m10` | 10 | Probability | Math | 7.SP.C.5, 7.SP.C.6, 7.SP.C.7.a, 7.SP.C.7.b, 7.SP.C.8.a, 7.SP.C.8.b, 7.SP.C.8.c |
| `g7-r01` | 30 | Reading stories, plays and poems | Reading | RL.7.1, RL.7.2, RL.7.3, RL.7.4, RL.7.5, RL.7.6, RL.7.7, RL.7.9, RL.7.10 |
| `g7-r02` | 31 | Reading to learn | Reading | RI.7.1, RI.7.2, RI.7.3, RI.7.4, RI.7.5, RI.7.6, RI.7.7, RI.7.8, RI.7.9, RI.7.10 |
| `g7-r03` | 32 | Reading science and technical texts | Reading | RST.6-8.1, RST.6-8.2, RST.6-8.3, RST.6-8.4, RST.6-8.5, RST.6-8.6, RST.6-8.7, RST.6-8.8, RST.6-8.9, RST.6-8.10 |
| `g7-w01` | 40 | Argument and informative writing | Writing | W.7.1.a, W.7.1.b, W.7.1.c, W.7.1.d, W.7.1.e, W.7.2.a, W.7.2.b, W.7.2.c, W.7.2.d, W.7.2.e, W.7.2.f |
| `g7-w02` | 41 | Narrative writing and the writing process | Writing | W.7.3.a, W.7.3.b, W.7.3.c, W.7.3.d, W.7.3.e, W.7.4, W.7.5, W.7.6, W.7.10 |
| `g7-w03` | 42 | Research, discussion and presentation | Writing | W.7.7, W.7.8, W.7.9.a, W.7.9.b, SL.7.1.a, SL.7.1.b, SL.7.1.c, SL.7.1.d, SL.7.2, SL.7.3, SL.7.4, SL.7.5, SL.7.6 |
| `g7-l01` | 50 | Grammar and punctuation | Language | L.7.1.a, L.7.1.b, L.7.1.c, L.7.2.a, L.7.2.b, L.7.3.a |
| `g7-l02` | 51 | Word meanings | Language | L.7.4.a, L.7.4.b, L.7.4.c, L.7.4.d, L.7.5.a, L.7.5.b, L.7.5.c, L.7.6 |

## Grade 8 (ages 13 to 14)

20 units covering all Grade 8 codes.

| Unit | Number | Title | Strand | Codes |
| --- | --- | --- | --- | --- |
| `g8-m01` | 1 | Rational and irrational numbers | Math | 8.NS.A.1, 8.NS.A.2 |
| `g8-m02` | 2 | Exponents, roots and scientific notation | Math | 8.EE.A.1, 8.EE.A.2, 8.EE.A.3, 8.EE.A.4 |
| `g8-m03` | 3 | Proportional relationships, lines and slope | Math | 8.EE.B.5, 8.EE.B.6 |
| `g8-m04` | 4 | Solving linear equations | Math | 8.EE.C.7.a, 8.EE.C.7.b |
| `g8-m05` | 5 | Systems of linear equations | Math | 8.EE.C.8.a, 8.EE.C.8.b, 8.EE.C.8.c |
| `g8-m06` | 6 | What a function is | Math | 8.F.A.1, 8.F.A.2, 8.F.A.3 |
| `g8-m07` | 7 | Modeling with functions | Math | 8.F.B.4, 8.F.B.5 |
| `g8-m08` | 8 | Transformations and congruence | Math | 8.G.A.1.a, 8.G.A.1.b, 8.G.A.1.c, 8.G.A.2, 8.G.A.3 |
| `g8-m09` | 9 | Similarity and angles | Math | 8.G.A.4, 8.G.A.5 |
| `g8-m10` | 10 | The Pythagorean theorem | Math | 8.G.B.6, 8.G.B.7, 8.G.B.8 |
| `g8-m11` | 11 | Volume of cylinders, cones and spheres | Math | 8.G.C.9 |
| `g8-m12` | 12 | Patterns in two-variable data | Math | 8.SP.A.1, 8.SP.A.2, 8.SP.A.3, 8.SP.A.4 |
| `g8-r01` | 30 | Reading stories, plays and poems | Reading | RL.8.1, RL.8.2, RL.8.3, RL.8.4, RL.8.5, RL.8.6, RL.8.7, RL.8.9, RL.8.10 |
| `g8-r02` | 31 | Reading to learn | Reading | RI.8.1, RI.8.2, RI.8.3, RI.8.4, RI.8.5, RI.8.6, RI.8.7, RI.8.8, RI.8.9, RI.8.10 |
| `g8-w01` | 40 | Argument and informative writing | Writing | W.8.1.a, W.8.1.b, W.8.1.c, W.8.1.d, W.8.1.e, W.8.2.a, W.8.2.b, W.8.2.c, W.8.2.d, W.8.2.e, W.8.2.f |
| `g8-w02` | 41 | Narrative writing and the writing process | Writing | W.8.3.a, W.8.3.b, W.8.3.c, W.8.3.d, W.8.3.e, W.8.4, W.8.5, W.8.6, W.8.10 |
| `g8-w03` | 42 | Research, discussion and presentation | Writing | W.8.7, W.8.8, W.8.9.a, W.8.9.b, SL.8.1.a, SL.8.1.b, SL.8.1.c, SL.8.1.d, SL.8.2, SL.8.3, SL.8.4, SL.8.5, SL.8.6 |
| `g8-w04` | 43 | Writing in history and science | Writing | WHST.6-8.1.a, WHST.6-8.1.b, WHST.6-8.1.c, WHST.6-8.1.d, WHST.6-8.1.e, WHST.6-8.2.a, WHST.6-8.2.b, WHST.6-8.2.c, WHST.6-8.2.d, WHST.6-8.2.e, WHST.6-8.2.f, WHST.6-8.4, WHST.6-8.5, WHST.6-8.6, WHST.6-8.7, WHST.6-8.8, WHST.6-8.9, WHST.6-8.10 |
| `g8-l01` | 50 | Grammar and punctuation | Language | L.8.1.a, L.8.1.b, L.8.1.c, L.8.1.d, L.8.2.a, L.8.2.b, L.8.2.c, L.8.3.a |
| `g8-l02` | 51 | Word meanings | Language | L.8.4.a, L.8.4.b, L.8.4.c, L.8.4.d, L.8.5.a, L.8.5.b, L.8.5.c, L.8.6 |

## Order of work

The plumbing first (the standards files, the three levels and the CSTA Level 2 list), then all three grades at once, one writer per unit. A grade goes into `COMPLETE_GRADES` in `packages/content/src/coverage.ts` once every unit is in and its readiness check is written.
