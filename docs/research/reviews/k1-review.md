# K1 review against the research notes

_Reviewed 2026-11-30. Files reviewed: k1/scope-and-sequence.md, k1/curriculum.json, k1/FORMAT.md, k1/manipulatives/CATALOG.md, k1/printables/src/k1print.py, k1/printables/src/pictures-k1.json. The units/, activities/, checks/, teacher-edition/ and printables/pdf/ folders were empty at review time, so lesson bodies, unit checks and teacher-edition pages could not be checked. Every fix below is written so it can be applied to the lesson files as they are drafted._

## Verdict

The K1 content map is well chosen: the strands, the letter and pre-writing order, the counting and subitizing ranges, the linear number road and the strict no-buzzer, no-streak screen rules all track the research closely. The biggest problems are structural rather than topical: K1 is built as two 20-minute lessons a week with a Friday spot-check, when the reconciled defaults call for two 10 to 15 minute sessions a day with about 75 to 80% spaced review and a four-part mastery rule, and there are no skill ids to drive that review. Whole evidence-backed strands are also missing (social-emotional learning, executive-function games, spatial play, early adding and taking away), the number board game appears only once, and a handful of lessons push K2 skills or early letter writing onto a child who has just turned 3.

## Fixes, highest impact first

### 1. Rebuild the K1 week and session length to the program defaults

- **Where:** k1/scope-and-sequence.md, opening paragraph ("about 20 minutes each"), "A K1 week" table, "Every lesson has the same shape"; k1/curriculum.json `session` block; k1/FORMAT.md front matter example (`duration_min: 20`, `screen_min: 5`) and the K1 interactive rules ("3 to 6 screens, total 5 to 7 minutes").
- **What's wrong:** Each lesson is about 20 minutes (2 to 3 + 5 to 7 + 8 to 12 + 2 = 17 to 24 min) with 5 to 7 screen minutes, and there are only 2 new lessons plus 3 shorter revisits a week, one session a day. The reconciled default for K1 is 2 short lessons a day (one literacy, one math), 4 to 5 days a week, 10 to 15 minutes each, with 3 to 5 screen minutes per lesson (hard cap 7).
- **Evidence:** README.md "Program defaults" table; executive-function-and-play.md session table (K1 screen 3 to 5, whole session 10 to 15, short daily sessions) built on the twice-weekly Red Light, Purple Light dose [19] and rising-difficulty practice [1]; early-reading.md K1 skill session 5 to 8 min, 4 to 5 days a week, from the 15-minute alphabet lessons [7]; early-math.md K1 5 to 10 min, 4 to 5 days a week, and daily dedicated math time [3]; spacing-retrieval-mastery.md "short daily sessions beat a long weekly one", where separate days mattered more than repetitions [5] and one lesson a day beat massing [2].
- **Change:** Replace the week table with: Monday to Friday (4 to 5 days), one literacy session and one math session each day, 10 to 15 minutes each. Day 1 of each week introduces the week's new literacy target and new math target; days 2 to 5 run the same target's hands-on play plus review items due from the schedule in fix 2. Set curriculum.json `session` to `{"warm_up_min": "1-2", "intro_min": "2", "screen_min": "3-5", "screen_cap_min": 7, "hands_on_min": "5-8", "wrap_min": "1-2", "total_min": "10-15", "sessions_per_day": 2, "days_per_week": "4-5"}`. In FORMAT.md change the example to `duration_min: 12` and `screen_min: 4`, and the K1 rule to "3 to 5 screens, total 3 to 5 minutes, never over 7". Change the four section timings in FORMAT.md `## Teach it` to match (see fix 11). Keep the scope's existing caps of 7 minutes per lesson and 15 minutes a day, which already match.

### 2. Replace the Friday spot-check and "two different days" rule with the program's spaced schedule and mastery rule

- **Where:** k1/scope-and-sequence.md "A K1 week" Friday row ("one skill from 1 week ago and one from about a month ago") and "Rules of thumb" ("check a skill on two different days before calling it learned"); k1/FORMAT.md section 9 `## Check for understanding` ("count it only when she succeeds on two different days"); scope weeks 34 to 35 end-of-level checks.
- **What's wrong:** Review is one item a week from 1 week ago and one from a month ago, so most sessions are close to 100% new material. The program default is about 75 to 80% review at K1, using expanding boxes with a 14-day cap until secure. "Two different days" is far looser than the program's secure rule, so K1 will hand K2 skills marked learned that are not.
- **Evidence:** README.md rule 9 and defaults table (review 75 to 80%, 2 to 3 new items a week); spacing-retrieval-mastery.md box schedule (0, same day, 1, 3, 7, 14 days) with the K1 cap at 14 days because young children forget fast [3][6]; expanding schedules beat equal ones in 3-year-olds [3][8]; day-to-day variability is large [17]; mastery rule section (secure = at least 4 of last 5 scored attempts independent, across 3 or more days spanning 7 or more days, in 2 or more formats, with one success at least 7 days after the previous attempt); K1 note that two recognition formats can satisfy the format condition.
- **Change:** Delete the Friday row and add under "A K1 week": "Every session is about three-quarters review. The app (or the parent's review list) pulls the items due today from the box schedule in research/spacing-retrieval-mastery.md, most overdue first, and adds at most 1 new item. K1 caps any interval at 14 days until the item is secure." Replace the rule of thumb with: "Call a skill secure only when 4 of her last 5 tries were on her own, across at least 3 days that span a week or more, in at least 2 formats (for example the app and pointing in a book), including one success a week or more after the try before. A secure skill that she misses on 2 separate days goes back to developing." Put the same wording in FORMAT.md section 9 in place of the two-days sentence, and require each check to say which format it counts as (app, hands-on/printable, everyday) and to record the hint level (0 to 3). Turn weeks 34 to 35 from a test into a review of the logged status of each K1 skill, with only the "not secure" ones re-checked as games.

### 3. Add standards-map skill ids to every lesson, screen and printable

- **Where:** k1/curriculum.json (no `skills` field on any lesson); k1/FORMAT.md front matter (has `ccss` and `elof` but no skill ids); FORMAT.md printable and interactive blocks.
- **What's wrong:** The spaced schedule and mastery rule work per skill, and standards-map.md says lessons, worksheets and progress records should use its skill ids. K1 tags only CCSS codes, several of which cover many skills (for example RF.K.1.d, K.CC.B.5), so attempts cannot be logged or scheduled per skill. Printables carry no skill code or tally.
- **Evidence:** standards-map.md "How to use this map" (skill ids); spacing-retrieval-mastery.md progress record (`skill_id`, `source`, `prompt_type`, `hint_level` per attempt) and "Printables carry a small skill code and a 3-box tally".
- **Change:** Add `"skills": [...]` to each lesson in curriculum.json and `skills:` to the FORMAT.md front matter, using the table at the end of this review. In the interactive block, add `"skill_id"` and `"prompt_type"` (`recognize_choice`, `recall_say`, and so on) to every screen. In the printable block, add `"skill_ids"` per page and have k1print.py `footer()` print the skill id plus three small boxes labelled "on her own / a little help / not yet". Note that step 1 of the phonological ladder (listening for same or different sounds, k1-u01-l2) has no skill id in standards-map.md; tag it `sl-listen-comprehend` for now and ask the standards-map owner to add a listening row.

### 4. Add a social-emotional strand: four feeling words, one calm-down routine, praise and reward rules

- **Where:** k1/scope-and-sequence.md "Strands" (no SEL strand), every unit table, and "Where K1 ends"; k1/FORMAT.md (no SEL slot).
- **What's wrong:** There is no feelings vocabulary, no calm-down routine, no problem-solving steps and no written praise or reward policy anywhere in K1. The scope names no SEL exit benchmark.
- **Evidence:** social-emotional.md: preschool SEL programs give their largest gain in emotional competence, d = 0.54 [3][4]; emotion knowledge at 3 to 4 predicts later social competence [6]; K1 targets are happy, sad, mad, scared, plus get-a-grown-up and belly breathing, then the Turtle Technique (K1 to K2) [9][10]; emotion coaching by the parent [7][8]; expected rewards reduce free-choice interest, d = -0.40 [16][17][18]; process praise, never "smart" [13]. README.md rule 8.
- **Change:** Add a strand line: "Feelings and calm: happy, sad, mad, scared; get a grown-up; flower-and-candle breathing; Tucker Turtle." Assign one feeling word per unit for units 1 to 4 (u01 happy, u02 sad, u03 mad, u04 scared) and recycle all four in units 5 to 8; teach breathing in u01 to u02 and the Turtle steps from u03, practiced once a day while calm (under a minute). Put a 10-second feelings check-in with 4 faces into the warm-up of every lesson (every answer accepted; sad or mad offers a breath or "tell your grown-up"). Give one lesson per unit a "How does she feel?" pause in the read-aloud. Add SEL exit benchmarks: points to and names the 4 feelings in faces and books; does a breath or turtle with a reminder; takes turns in a 2-person game; goes to a grown-up for help. Add to "Rules of thumb": "No stickers, prizes, points or streaks for learning. Praise names what she did ('You touched each one'), never 'smart'." Add "Feelings and calm" printables to manipulatives/CATALOG.md: `feeling-faces` (4 cards), `turtle-cue-card`.

### 5. Add one executive-function game per unit that gets harder only after steady success

- **Where:** k1/scope-and-sequence.md (no EF game in any unit); k1/FORMAT.md lesson shape.
- **What's wrong:** No freeze dance, Red Light Green Light, motion songs or picture schedule appears anywhere. README rule 6 calls for one repeated EF game per unit.
- **Evidence:** executive-function-and-play.md: EF changes fastest at 3 to 5 [5][6]; what works is repeated practice that keeps getting a bit harder, inside games and movement [1][2]; Red Light, Purple Light twice a week for 8 weeks improved self-regulation [19]; K1 games are freeze dance, Red Light Green Light with big signals, songs with motions and counting-down verses, sort by one rule, 2-step directions, a picture schedule [4][25]; raise difficulty only after about 4 of 5 successes [1][2]; not yet at K1: opposite games without heavy support, switching sort rules alone.
- **Change:** Add an "EF game" column to each unit table, used as the warm-up or movement break of every lesson in that unit: u01 freeze dance (stop when the music stops); u02 freeze dance, freeze in a named pose; u03 Red Light, Green Light with big red and green cards; u04 the same, plus a slow/fast walk cue; u05 "Five Green and Speckled Frogs" with motions (also counts down from 5); u06 2-step direction games ("touch your nose, then jump"); u07 freeze dance with a picture pose card; u08 Red Light, Green Light where she holds the cards for you. Step up within a unit only after she succeeds about 4 times in 5. Add a daily picture-schedule printable (`picture-schedule`) and freeze-pose and stop/go cue cards to CATALOG.md. Add an EF observation line to "Where K1 ends": follows a 2-step direction; stops when the music stops; waits a few seconds for a turn with a reminder.

### 6. Make the linear number board game a weekly flagship from unit 2, not a single week-22 lesson

- **Where:** k1/scope-and-sequence.md, `k1-u06-m2` Number Road Game (week 22, its only appearance); "A K1 week".
- **What's wrong:** The game is played in one lesson in week 22 and its revisit. The gains in the research came from repeated play, and README rule 3 makes it a flagship activity.
- **Evidence:** early-math.md finding 5 and bottom line: about four 15-minute sessions of a linear 1 to 10 game improved counting, numeral identification, comparison and number line estimation, and gains held 9 weeks later [6]; circular boards did not work [7]; worked as small-group play [17]; say the number landed on ("5, 6"). README.md rule 3.
- **Change:** Move the first Number Road lesson to unit 2 (swap it with `k1-u02-m4` How Many? Up to 3, or add it as a second math lesson in week 6), keeping the 1-to-10 left-to-right road and the 1-2 spinner. Then schedule the game once or twice a week in every later unit as a 5 to 10 minute review session, with a unit-themed board (animals on u03, food on u04, and so on) printed from the same `number-road` template. Keep `k1-u06-m2` as the "harder road" week where she starts to name the number she will land on before moving.

### 7. Cover all of math each week, and add spatial play and early adding and taking away

- **Where:** k1/scope-and-sequence.md math lessons (one math lesson a week, so one strand a week); "Strands" (no puzzles, blocks or "one more" work); "Where K1 ends".
- **What's wrong:** With one new math lesson a week, most weeks touch only one strand. There is no block-building or puzzle lesson at all, and no nonverbal adding or taking away of one, no "one more", no fair sharing and no "none / all gone".
- **Evidence:** README.md rule 4 (shapes, spatial, patterns and measurement alongside number every week); early-math.md: WWC recommends daily math and all strands along trajectories [2][3]; spatial training effect g = 0.47 and transfers [9], spatial training improves math [13], block-building at age 3 predicts math [10]; K1 targets include simple 4 to 8 piece puzzles and block play; composing step 1 is "nonverbal adding/taking 1 with tiny sets (K1)" [15]; patterning predicts later math [5]. standards-map.md K1 rows `geo-spatial-puzzles`, `oa-add-subtract-meaning`, `cc-one-more`, `oa-fair-share`, `cc-zero`, `md-order-objects`.
- **Change:** Under "A K1 week" add a fixed weekly math mix for the review sessions: number most days, plus one shape or spatial, one pattern and one measurement activity each week, drawn from earlier lessons. Add three lessons by converting lower-value weeks or using review weeks 33 to 36 for new content instead: (a) "Block Towers and Puzzles" (unit 2 or 3): builds a tower and copies a 3-block model, does a 4 to 6 piece puzzle, with spatial words (on top, next to, under), skill `geo-spatial-puzzles`, codes K.G.B.6 (supports), K.G.A.1; (b) "One More, One Less" (unit 5 or 6): adds or takes one toy from a set of 1 to 3 and says "more" or "fewer", hides one and asks what changed, skills `oa-add-subtract-meaning`, `cc-one-more`, code K.OA.A.1 (precursor); (c) "Fair Share Snack" (unit 7): shares 4 or 6 crackers between two plates one at a time, skill `oa-fair-share`, CCSS none. Fold "none" and "all gone" into `k1-u02-m4` (skill `cc-zero`) and ordering 3 objects by size into `k1-u03-m2` (skill `md-order-objects`). Add `block-puzzle-cards` (3-block models and simple shape puzzles) to CATALOG.md. Add exit benchmarks: completes a simple 4 to 6 piece puzzle; shows "one more" and "one less" with tiny sets.

### 8. Stop pushing letter writing and the cross; add daily mark-making instead

- **Where:** k1/scope-and-sequence.md `k1-u06-l4` My First Letter ("playdough, sticks and then a crayon"), `k1-u08-l4` Name Try ("Tries to write own name"), `k1-u04-l4` Plus Signs, the "Pre-writing and drawing" strand ("first letter of her name; a try at her name"), and the exit benchmark "Draws vertical and horizontal lines, a closed circle and a cross ... attempts her name".
- **What's wrong:** A crayon letter at 3 and a half and an exit benchmark for the cross both sit ahead of the motor evidence. K1 shape targets are vertical line, horizontal line and circle; the cross is a K2 target. Writing letters, even the name, starts playfully in K2. The scope also has no daily mark-making: drawing appears only in the four pre-writing lessons.
- **Evidence:** motor-and-prewriting.md: the nine pre-writing shapes in order, with the cross around age 4 [19]; letter readiness follows copying the first nine forms [16]; K1 targets are vertical, horizontal and circle copied from a model by end of K1, and "don't push yet: letters on lines"; end-K1 mastery check is vertical, horizontal and closed circle only; K1 writing dose is 2 to 5 minutes of mark-making in play most days. README.md rule 7 ("the only letters to write are playful ones, starting with the child's name in K2"). standards-map.md `wr-own-name` K1 goal: "Makes marks to stand for own name".
- **Change:** In `k1-u06-l4`, change the objective to "Builds the first letter of her name with playdough, sticks and her body, and finds it in print" and drop the crayon step (keep code RF.K.1.d; remove L.K.1.a). In `k1-u08-l4`, rename to "My Name Marks" with the objective "Makes her own marks to stand for her name, then names the letters in her name card" (skill `wr-own-name`, `abc-letter-names-upper`), with no copying or correction. Keep `k1-u04-l4` but mark the cross as exposure and remove "and a cross" from the exit benchmark. Each pre-writing lesson should run big body movement, then finger in sand or on screen, then crayon on big paper (shapes at least 5 to 8 cm, no lines), then copying from a model. Add to the "Every day" row: "2 to 5 minutes of drawing, scribbling or painting in play, on big or upright paper with short crayons".

### 9. Pair every letter name with its sound as exposure, and fix the K1 letter set to follow the program order

- **Where:** k1/scope-and-sequence.md "Strands: Letters" ("names only ... then M, S, A, T, P, O. Sounds are playful exposure, not taught yet"); `k1-u05-l2` Meet A and T and `k1-u06-l2` Meet P and O (names only); `k1-u04-l2` Meet M and S (does play with sounds); CATALOG.md `letter-cards`.
- **What's wrong:** Only the M and S lesson mentions sounds, so A, T, P and O are taught as names alone. README rule 1 says letter names are taught with their sounds ("B, /b/, ball"). The K1 set also takes O from set 3 and skips I, N and F from set 2.
- **Evidence:** README.md rule 1 (order: own-name letters, then m s a t, p i n f, o d c g ...); early-reading.md: combined name and sound instruction beat sound-only [7]; letters with the sound in the name are learned more readily [8]; own-name letters first [9]; brief lessons with distributed review of letters [10]; K1 target is names, mostly uppercase, with sounds as exposure; standards-map.md `ph-letter-sound-concept` K1 ("knows letters stand for sounds; may know the sound of the first letter of own name").
- **Change:** Keep names as the tested K1 skill and uppercase as the emphasis, but give every letter lesson the same three-part routine, spoken by parent and app: name, pure sound, keyword ("M, /mmm/, moon"), with the sound never scored. Change `k1-u06-l2` to "Meet P and I" (both are set 2 letters and K2 also teaches them together as "Meet P and I"; play the short sound, /i/ as in "itch", as exposure), and adjust the strand line and exit benchmark to "M, S, A, T, P, I". If O is kept for her name, treat it as a name letter, not a set letter. Add `ph-letter-sound-concept` to the skills of every letter lesson. Mark the taught letters on `letter-cards` with their keyword picture on the back side only, as early-reading.md specifies for K2 cards.

### 10. Make daily dialogic reading and vocabulary concrete: a book of the week, K1 prompt cards and target words

- **Where:** k1/scope-and-sequence.md "Every day" row (reading is listed but has no books, prompts or words); "Stories and words" strand; `k1-u05-l3` Wonderful Words (the only explicit vocabulary lesson).
- **What's wrong:** Daily shared reading is named but not planned. There is no book list, no prompt card set, and target vocabulary is taught in one lesson in week 19. K1 also schedules recall-heavy retelling (see fix 12), which the dialogic evidence says to save for age 4 and up.
- **Evidence:** early-reading.md: dialogic reading's expressive vocabulary effect d = 0.59, largest at 2 to 4 [11]; more frequent and more interactive shared reading helps most [1][12]; PEER and CROWD, with K1 using completion, open-ended and wh- prompts only and recall and distancing from K2 [14]; explicit plus implicit vocabulary teaching, effect 0.88 [15]; conversational turns matter more than words heard [16][17]. spacing-retrieval-mastery.md: 3-year-olds kept new words a week later only when the same story was repeated [7].
- **Change:** Add a "Book of the week" column to each unit table (one public-domain or common picture book per week that fits the unit theme), read at least 3 times that week, dialogic at least 3 times. For each, list 2 to 3 target words (say it, kid-friendly meaning, picture, use it today) and a K1 prompt card with one completion prompt, two open-ended prompts and two wh- prompts (who, what, where) plus the PEER loop (prompt, evaluate, expand, repeat). Add target words to the spaced schedule as `lv-vocabulary-growth` items. Add `dialogic-prompt-cards` (one per book) to CATALOG.md, and a teacher-edition one-pager on PEER and the K1 CROWD subset.

### 11. Fix the lesson shape: add a warm-up, a guided-play prompt and a movement break; put the off-screen part first

- **Where:** k1/scope-and-sequence.md "Every lesson has the same shape"; k1/FORMAT.md section 5 `## Teach it` and the section list.
- **What's wrong:** The shape is Hook, Show and do, Play it, Talk about it. It has no warm-up song or EF game, no movement break, and no guided-play prompt for the parent, and "Show and do" is scripted as "I do, we do, you do" direct instruction. The program needs 180 minutes of activity a day and limits sitting.
- **Evidence:** README.md "Every lesson follows one shape" (warm-up, parent-led intro off screen, short interactive part, hands-on extension, movement break if long, talk-about-it wrap ending on success) and rule 5 (every lesson gets a guided-play prompt: a goal, 2 or 3 open questions, follow the child's lead then fade help); executive-function-and-play.md: guided play beat direct instruction on early math (g = 0.24), shapes (g = 0.63) and task switching [17]; guided play defined and the adult's role [18][20][24]; session structure with warm-up and movement break; motor-and-prewriting.md: WHO 180 minutes a day, 60 energetic, no more than an hour seated [2][3]; screen-and-lesson-design.md: put the off-screen part first in the parent guide so it does not read as optional.
- **Change:** In FORMAT.md, make `## Teach it` five parts: `### 1. Warm-up (1-2 min)` the unit's EF game or song plus the feelings check-in; `### 2. Hook (2 min, off screen)`; `### 3. Screen time (3-5 min, never over 7)`; `### 4. Play it (5-8 min, off screen)` that ends with counting or naming real things; `### 5. Talk about it (1-2 min)` ending on a success. Add a required `## Guided play` section after `## Teach it` with three lines: "Goal for you", "Ask" (2 or 3 open questions such as "What do you notice?", "How do you know?", "What else could we try?") and "Follow her lead, then fade your help". Add: "If the lesson runs over 10 minutes, insert a 1-minute movement break using the EF game." Rename "Show and do" so the screen part no longer carries the whole teaching. Mirror the shape in scope-and-sequence.md and add to the "Every day" row: "about 3 hours of active play, 1 hour of it energetic".

### 12. Pull back lesson objectives and exit benchmarks that are K2 goals

- **Where:** k1/scope-and-sequence.md lessons and "Where K1 ends":
  - `k1-u02-l3` Clap the Words ("claps once for each word in a 2 to 3 word sentence")
  - `k1-u06-l1` Clap 3 Syllables and the exit benchmark "1- to 3-syllable words (4 of 5)"
  - `k1-u07-l1` Which One Doesn't Rhyme? and the exit benchmark "picks the odd one out of 3"
  - `k1-u07-l3` Beginning, Middle, End ("retells 3 events in order") and the exit benchmark "Retells 3 events"
  - `k1-u06-m3` Same Number? and the exit benchmark "matches one to one to compare groups to 5"
  - `k1-u07-m4` Count to 10 ("counts a line of up to 10 objects")
  - `k1-u08-m3` Pattern Maker ("tells what repeats")
- **What's wrong:** Each is the K2 (or later) goal in standards-map.md or the trajectory, presented as a K1 target or benchmark.
- **Evidence:** standards-map.md K1 goals: `pa-word-awareness` "Exposure: claps along to words in a chant" (K2 counts words); `pa-syllable-count` "Claps the beats in own name with an adult" (K2 is 1 to 3 syllables), and early-reading.md K1 benchmark "own name and 2-syllable words"; `pa-rhyme-recognize` K2 "picks the word that rhymes from a group of three"; `rc-retell` K1 "recalls one or two key events or acts out a story with props" (K2 is 2 or 3 in order), and early-reading.md says to save most recall prompts for age 4 and up [14]; early-math.md comparing trajectory puts matching one to one at K2 [15]; `cc-one-to-one` K1 "about 5" (K2 at least 10) [15][16]; `pat-identify-unit` K1 n/a, and early-math.md says naming the unit comes after copying and extending (K3) [15].
- **Change:** Keep the lessons as play but relabel the stretch parts as exposure and fix the benchmarks: `k1-u02-l3` objective "Claps along to each word in a short chant with you" (exposure, not checked); `k1-u06-l1` "Claps 2-syllable words and tries 3-syllable ones with you", exit benchmark "own name and 2-syllable words (4 of 5)"; `k1-u07-l1` "Hears which of 2 pictures rhymes with a third" (2 choices, K1 limit) with odd-one-out of 3 as Extend only, and delete it from the exit list; `k1-u07-l3` "Tells 1 or 2 things that happened, or acts the story out with props", exit benchmark the same; `k1-u06-m3` and `k1-u04-m2` keep matching as an adult-led check ("with help"), exit benchmark "picks 'more' when groups clearly differ (2 vs 6)"; `k1-u07-m4` rename "Count to 10, Touch to 5", objective "Says 1 to 10 in order and counts up to 5 or 6 objects touching each once; 7 to 10 objects with you as exposure"; `k1-u08-m3` "Makes an AB pattern with counters or claps and keeps it going", with "what repeats?" as a parent question, not a goal.

### 13. Show shapes in many sizes and turns, with non-examples, from the first shape lesson

- **Where:** k1/scope-and-sequence.md `k1-u03-m1` Triangle Time ("in their usual position"), `k1-u02-m1`, `k1-u02-m2`; CATALOG.md `shape-cards`; k1print.py `shape()`.
- **What's wrong:** The first triangle lesson teaches only upright triangles, and varied turns do not appear until `k1-u07-m1` in week 25. The shape cards include no non-examples. This builds the "only flat-bottom triangles are triangles" error the research warns about.
- **Evidence:** standards-map.md geometry intro ("show many examples in different sizes and turns, plus non-examples, so children do not learn that only upright triangles are triangles"), based on the Geometry progression [16]; early-math.md don'ts ("Show only prototype shapes ... include odd orientations and non-examples") and shape trajectory [15]; guided play beat free play and direct instruction for shape learning [20] (executive-function-and-play.md).
- **Change:** Change the `k1-u03-m1` objective to "Finds and names triangles, big and small, pointing up or tipped over, and says why a 'not-triangle' isn't one". Assess prototypes only at K1 (the exit benchmark can stay "in usual orientation"), but show at least one turned example and one non-example in every shape lesson from `k1-u02-m1` on. Add to `shape-cards`: an oval, a rounded-corner "triangle", an open triangle and a long thin triangle as non-examples and odd examples. Use the existing `rotate` argument of `shape()` so every shape printable draws at least one turned shape.

### 14. Correct CCSS and ELOF codes that don't fit, and the code format

- **Where:** k1/curriculum.json and the scope tables; k1/FORMAT.md front matter example.
- **What's wrong and change:**
  - `k1-u01-m1` Same or Different: K.G.B.4 is analyzing 2D and 3D shapes by sides and corners, which matching identical pictures does not touch. Use `K.MD.B.3` only (supports), skill `md-sort-classify`; or, if the lesson matches shapes, keep K.G.B.4 with skill `geo-shape-attributes` (K1: "matches shapes of different sizes and orientations").
  - `k1-u02-l3` Clap the Words: RF.K.1.c is about spaces between printed words; a spoken clapping task has no print. Use `RF.K.2` only, skill `pa-word-awareness`.
  - `k1-u01-l1` Book Buddies: standards-map.md maps book handling and the front cover to `RI.K.5`. Add RI.K.5; keep RL.K.10.
  - `k1-u04-m3`, `k1-u05-m3`, `k1-u08-m3`: written `MP.7`; standards-map.md format is `MP7`.
  - FORMAT.md example `elof: [P-MATH 7]` on a size-comparison lesson: P-MATH 7 is patterning; measurement is `P-MATH 8`. Fix the example, since lesson writers will copy it.
  - `k1-u06-m2` Number Road: K.CC.A.2 (count on from a given number) has no K1 goal (`cc-count-on` is n/a at K1). Keep it only if marked "exposure"; otherwise drop it.
  - `k1-u08-m1` Count and Show: the objective includes matching numerals 1 to 5 but the codes omit `K.CC.A.3`. Add it.
  - Pre-writing stroke lessons (`k1-u01-l4`, `k1-u02-l4`, `k1-u03-l4`, `k1-u04-l4`): L.K.1.a is "print many letters". Keep it, but write it as "L.K.1.a (supports)" as standards-map.md does for `wr-grip-posture`, and add skill `pmp-fine-motor`.
- **Evidence:** standards-map.md CCSS code tables and skill rows cited above; standards-map.md code format note (`MP1` to `MP8`); standards-map.md ELOF refs (`md-*` rows are P-MATH 8, `pat-*` rows are P-MATH 7).

### 15. Fix picture names that don't match the picture before rhyme and sound printables are built

- **Where:** k1/printables/src/pictures-k1.json.
- **What's wrong:** Several pictures will be named as something else by a 3-year-old, which breaks rhyme, syllable and sound tasks (she will say the name of what she sees): `mat` is a person in a yoga pose (🧘), `rug` is a ball of yarn (🧶), `mop` is a broom (🧹), `bun` is a bagel (🥯), `wagon` is a shopping cart (🛒), `watering-can` is a bucket (🪣), `whistle` is a post horn (📯). `man` and `dad` are the same picture, as are `seed` and `sprout`, and `sock` and `socks`.
- **Evidence:** screen-and-lesson-design.md "Use real-world pictures for meaning" and "if a picture is tappable, the tap must teach (it says the word)"; early-reading.md app rule 3 (no picture crutches) assumes the picture names the word unambiguously; rhyme pairs in CATALOG.md `rhyme-cards` (cat/hat, frog/log, cake/snake) depend on exact names.
- **Change:** Remove or remap these entries: drop `mat`, `rug`, `mop`, `bun`, `wagon`, `watering-can`, `whistle` from any rhyme, syllable or first-sound use until a true picture exists (draw simple vector pictures for them, or pick other words: `broom`, `bagel`, `cart`, `bucket`, `horn`). Keep one of each duplicate pair (`dad` or `man`, `seed` or `sprout`, `sock` or `socks`). Add a check in k1print.py `_load_library()` that warns when two names share a glyph.

## Skill ids for each K1 lesson (for fix 3)

All ids below exist in standards-map.md.

| Lesson | Skill ids |
|---|---|
| k1-u01-l1 | print-book-handling, rc-engage-read-aloud |
| k1-u01-l2 | sl-listen-comprehend (until a listening id is added) |
| k1-u01-l3 | print-own-name |
| k1-u01-l4 | pmp-fine-motor, wr-grip-posture, wr-marks-with-meaning |
| k1-u01-m1 | md-sort-classify (or geo-shape-attributes, see fix 14) |
| k1-u01-m2 | md-sort-classify, lv-categories |
| k1-u01-m3 | cc-subitize, cc-count-out |
| k1-u01-m4 | cc-rote-count, cc-one-to-one |
| k1-u02-l1 | pa-rhyme-produce, rc-engage-read-aloud |
| k1-u02-l2 | print-meaning, print-directionality |
| k1-u02-l3 | pa-word-awareness |
| k1-u02-l4 | pmp-fine-motor, wr-grip-posture |
| k1-u02-m1 | geo-shapes-2d-name, geo-shapes-in-world |
| k1-u02-m2 | geo-shapes-2d-name, geo-shapes-in-world |
| k1-u02-m3 | geo-position-words, lv-prepositions |
| k1-u02-m4 | cc-cardinality, cc-how-many, cc-zero |
| k1-u03-l1 | pa-syllable-count |
| k1-u03-l2 | abc-letter-names-upper, print-own-name, ph-letter-sound-concept |
| k1-u03-l3 | rc-ask-answer-details, rc-story-elements, lv-question-words |
| k1-u03-l4 | pmp-fine-motor, wr-grip-posture |
| k1-u03-m1 | geo-shapes-2d-name |
| k1-u03-m2 | md-attributes-describe, md-compare-direct, md-order-objects, lv-opposites |
| k1-u03-m3 | cc-subitize |
| k1-u03-m4 | cc-one-to-one, cc-cardinality |
| k1-u04-l1 | pa-rhyme-recognize |
| k1-u04-l2 | abc-letter-names-upper, ph-letter-sound-concept |
| k1-u04-l3 | rc-retell |
| k1-u04-l4 | pmp-fine-motor |
| k1-u04-m1 | geo-shapes-2d-name, md-sort-classify |
| k1-u04-m2 | cc-compare-groups |
| k1-u04-m3 | pat-recognize-copy |
| k1-u04-m4 | cc-count-out |
| k1-u05-l1 | pa-rhyme-produce |
| k1-u05-l2 | abc-letter-names-upper, ph-letter-sound-concept |
| k1-u05-l3 | lv-vocabulary-growth, rc-unknown-words, lv-real-life-words |
| k1-u05-l4 | wr-informative, wr-marks-with-meaning, sl-add-visuals |
| k1-u05-m1 | cc-subitize |
| k1-u05-m2 | cc-numeral-recognize |
| k1-u05-m3 | pat-extend, pat-recognize-copy |
| k1-u05-m4 | md-compare-direct |
| k1-u06-l1 | pa-syllable-count |
| k1-u06-l2 | abc-letter-names-upper, ph-letter-sound-concept |
| k1-u06-l3 | rc-retell, sl-storytelling, atl-imaginative-play |
| k1-u06-l4 | abc-letter-names-upper, print-own-name |
| k1-u06-m1 | cc-numeral-recognize |
| k1-u06-m2 | cc-rote-count, cc-numeral-recognize, cc-one-more |
| k1-u06-m3 | cc-compare-groups |
| k1-u06-m4 | md-attributes-describe, md-compare-direct |
| k1-u07-l1 | pa-rhyme-recognize |
| k1-u07-l2 | abc-letter-names-upper, print-meaning |
| k1-u07-l3 | rc-retell, rc-story-elements |
| k1-u07-l4 | wr-dictate, wr-narrative, sl-add-visuals |
| k1-u07-m1 | geo-shapes-in-world, geo-shape-attributes |
| k1-u07-m2 | geo-position-words |
| k1-u07-m3 | md-sort-classify, md-data-represent |
| k1-u07-m4 | cc-rote-count, cc-one-to-one |
| k1-u08-l1 | abc-letter-names-upper |
| k1-u08-l2 | pa-rhyme-recognize, pa-syllable-count |
| k1-u08-l3 | wr-dictate, wr-informative, ph-emergent-reading, print-directionality |
| k1-u08-l4 | wr-own-name, abc-letter-names-upper |
| k1-u08-m1 | cc-how-many, cc-count-out, cc-numeral-recognize |
| k1-u08-m2 | geo-compose-shapes |
| k1-u08-m3 | pat-create |
| k1-u08-m4 | cc-compare-groups, md-compare-direct |

## Already aligned

- Strand coverage is broad and K1-sized: print concepts, phonological awareness steps 1 to 4, letters, stories and words, pre-writing and drawing, number, shape and space, sort, measure and pattern.
- Phonological ladder order is right: listening (week 2), words, syllables (week 9), rhyme recognition (week 13), with rhyme fill-in as early play. No phoneme-level work, matching early-reading.md "K1 covers steps 1 to 4".
- Letters are names first, uppercase emphasis, own-name letters first (weeks 3 and 10), and lowercase mastery, letter sounds as a skill and decoding are listed under "Not in K1" (early-reading.md [9][21]).
- Pre-writing order is vertical, horizontal, circle, cross, matching motor-and-prewriting.md [19]; `stroke-cards` use green start dots and finger tracing only as an introduction.
- Counting ranges match the trajectory: rote 1 to 10, one-to-one and "how many" to 5, give-N 3 then 4, subitizing 1 to 3 with 4 emerging, numerals 1 to 5 by sight with no numeral writing (early-math.md [15][16]).
- The number road is linear, 1 to 10 left to right, with a 1-2 spinner and the child saying each number landed on (early-math.md [6][7]).
- Measurement uses direct comparison only (big/little, long/short, heavy/light); patterns go copy, then extend and fix; position words go in/on/under, then next to/behind/in front of (standards-map.md K1 rows).
- Screen rules in FORMAT.md already match screen-and-lesson-design.md: parent beside her for all screen time, audio for every instruction, at most 2 choices, tap or single drag only, no timers, streaks, buzzers or reward animations, a calm "All done" screen that never chains, `parent_intro` and `parent_card` co-use prompts, and a done screen that names the off-screen activity. The 7-minute and 15-minute-a-day caps are stated.
- The "Every day" row already includes 10 to 15 minutes of read-aloud with dialogic reading at least 3 times a week, and counting and shape talk in routines (README.md defaults; early-math.md [11][12]).
- Writing is draw and dictate (`k1-u07-l4`, `k1-u08-l3`), which fits `wr-dictate` and `wr-informative` at K1.
- FORMAT.md requires evidence citations by research file and source number, bans invented statistics, keeps Extend inside K1, limits printables to 4 items with no writing beyond strokes, and lists parent mistakes such as correcting grip and quizzing.
- The `{{child_name}}` and `{{name_letters}}` placeholders support name-first letter work and personalization.

## Minor or optional

- **K2 handoff mismatch.** k2/scope-and-sequence.md expects K1 to end with "~10-15 uppercase letters", "rote counts to about 20" and "counts 5-10 objects". K1's exit list says 6 to 10 letters, 1 to 10 (toward 20) and 5 objects. Agree one set of numbers; the K1 numbers are the ones the research supports (early-reading.md and early-math.md K1 benchmarks).
- **Counting mat as a five-frame.** Make the 5-circle `counting-mats` a true five-frame (one row of 5 boxes) so K1 uses the same model as K2 and K3 (README.md rule 3; standards-map.md `nbt-ten-frame` K1 exposure).
- **Dot card order.** Use dice and line arrangements before scattered ones for subitizing, and flash for 1 to 2 seconds in the app (early-math.md app rules [4][15]). Note this in CATALOG.md `dot-cards`.
- **Big and small letter forms.** `name-cards` show her name in uppercase only. Also show it as normally written on one card so she "notices that letters come in big and small forms" (standards-map.md `abc-letter-names-lower` K1), without teaching lowercase.
- **Touch target size and replay button.** Add to FORMAT.md interactive rules: child targets at least 96 x 96 CSS px with 24 px spacing, a big "say it again" button on every screen, and replay the instruction once after about 10 seconds idle (screen-and-lesson-design.md UI rules [19][21]).
- **Hint ladder.** The FORMAT.md example has 2 hints ("question, then model"). Use the 3-step ladder: neutral replay ("Hmm, let's look again"), then narrow (highlight the right area), then model and have her do it, so every item ends correct (screen-and-lesson-design.md feedback section [23]; README.md rule 8). Record hint level 0 to 3 per spacing-retrieval-mastery.md.
- **Bedtime and naps.** Add to "Rules of thumb": no screen part within an hour of bed (screen-and-lesson-design.md [1][4]); off-screen review before a nap is fine and helps memory (spacing-retrieval-mastery.md [15]).
- **Unit checks.** When `checks/u0X-check.md` files are written, make them observation logs during normal play with the 3-result parent tap, not a separate test session (spacing-retrieval-mastery.md [18][19][20]).
- **Settling-in period.** She has just turned 3, so treat unit 1 as exposure with no checks scored, stepping back to play if a goal is too hard (standards-map.md "Entry point").
- **curriculum.json housekeeping.** `review_weeks: [33, 36]` reads as two weeks; write `[33, 34, 35, 36]` or `{"from": 33, "to": 36}`. Add `checks/k1-end-of-level.md`, which the scope names but the index does not. Add `elof` per lesson so the index matches FORMAT.md.
- **Font and model variety.** k1print.py's comment calls DejaVu Sans "single-storey-friendly", but its lowercase a and g are double-storey. Not an issue while K1 is uppercase only; for letter cards, show a second handwritten-style model as motor-and-prewriting.md recommends [7].
