# K1 review, round 2

Reviewed against the research notes in `research/` (README program defaults first) and the first review, `research/reviews/k1-review.md`. Snapshot: the K1 files as they stood at 04:39 UTC on 2026-11-30, after the author's round-2 edits had settled. `printables/README.md` was still being touched at 04:36, so check `k1/README.md` again if it changes after that time.

## Verdict

Round 2 fixed nearly everything the first review asked for: the week is now two short sessions a day with a real secure rule, every lesson, screen and page carries valid skill ids, and the social-emotional, executive-function, Number Road and spatial strands are in place. What is left is small and mostly clerical: the front-door `k1/README.md` still describes the old 64-lesson, 20-minute design, a few CCSS codes point at letter printing or writing where no writing happens, and session A of each lesson has too little off-screen time right after the screen. Both threshold questions should stay as built (8 of 10 for rhyme, 3 for give-N with 4 emerging), and the research notes, not K1, should be edited so the two files agree.

## Status of the 15 fixes from round 1

| # | Fix | Status | Evidence |
|---|---|---|---|
| 1 | Week and session length to the program defaults | Partly | Done in `scope-and-sequence.md` line 3 (two sessions a day, 10 to 15 min, 4 to 5 days), `curriculum.json` `session` block (`sessions_per_day: 2`, `screen_cap_min: 7`), `FORMAT.md` lines 23 to 24, and every lesson (`duration_min: 12`, `screen_min: 4`). Not done in `k1/README.md` line 3 ("one literacy and one math lesson a week, each about 20 minutes") and lines 22 to 23 ("The 64 lessons"). |
| 2 | Spaced schedule and the secure rule | Done | `scope-and-sequence.md` line 18; `checks/README.md` line 90 worked example; lesson checks, e.g. `k1-u04-l1` line 129, `k1-u07-l1` line 150; `curriculum.json` `mastery_rule`. |
| 3 | Standards-map skill ids on every lesson, screen and page | Done | Script check of all 67 lessons: every `skills` id is in `research/standards-map.md` (160 ids known), every screen has `skill_id` and `prompt_type`, every printable page has `skill_ids`. |
| 4 | Social-emotional strand | Done | `feelings-faces` and `calm-cards` in `manipulatives/CATALOG.md` lines 35 to 36; a feeling focus per unit in `curriculum.json`; feelings check-in in every warm-up (`k1-u01-l1` line 55); Turtle in `activities/daily-routines.md`; praise rules in `teacher-edition/parent-guide.md` line 300. |
| 5 | One EF game per unit that gets harder after steady success | Done | `curriculum.json` `ef_game` for u01 to u08 (freeze dance, Red Light Green Light, counting-down song, 2-step directions); step ladders in unit READMEs, e.g. `units/u07/README.md` lines 35 to 38. |
| 6 | Number Road as a weekly flagship | Done | `scope-and-sequence.md` line 13 (once or twice a week from week 6); `activities/friday-review-games.md`; `k1-u06-m2`; `research-notes.md` lines 105 to 107. |
| 7 | All math strands weekly, plus spatial play and adding and taking away | Done | New `k1-u03-m5` Block Towers and Puzzles, `k1-u06-m5` One More, One Less, `k1-u07-m5` Fair Share Snack; weekly shape, pattern and measuring activity in `scope-and-sequence.md` line 13. |
| 8 | No letter writing or scored cross; daily mark-making | Done | `k1-u04-l4` "Plays with crosses (exposure)"; `k1-u06-l4` "No crayons today"; `k1-u08-l4` "Makes her own marks to stand for her name"; daily 2 to 5 minutes of drawing in unit READMEs (e.g. `units/u07/README.md` line 14). One small slip, see New issue 4. |
| 9 | Letter name with sound as exposure; program letter order | Done | Name, sound and keyword in text and audio: `k1-u04-l2` "M, mmm, moon. S, sss, sun."; `k1-u05-l2` "A, /a/, apple. T, /t/, tiger."; `k1-u06-l2` "P. /p/. Pig!"; pure-sound tips in `k1-u05-l2` line 49 and `k1-u06-l2` line 46; order own-name letters, then M S, A T, P I. Sound never scored. How the app voices sounds is a new issue (New issue 2). |
| 10 | Book of the week, prompt cards, target words | Done | All 8 unit READMEs name a book of the week with target words; `dialogic-prompt-card` in `CATALOG.md` line 37. |
| 11 | Lesson shape with warm-up, guided play and movement break | Done | `FORMAT.md` line 41 and `scope-and-sequence.md` line 24 (five parts); `k1-u01-l1` sections 1 to 5, a movement break, and a `## Guided play` section with goal, open questions and follow her lead. See New issue 1 for the session A split. |
| 12 | Pull back K2 goals | Done | `k1-u02-l3` "(exposure)"; `k1-u06-l1` "tries 3-syllable words with you"; `k1-u07-l1` 2 choices, odd one out only as stretch; `k1-u07-l3` "Tells 1 or 2 things"; `k1-u06-m3` and `k1-u04-m2` matching with your help; `k1-u07-m4` "Count to 10, Touch to 5"; `checks/k1-end-of-level.md` line 62 drops odd one out. |
| 13 | Shapes in many sizes and turns, with non-examples | Done | `k1-u03-m1` objective "pointing up or tipped over, and says why a not-triangle is not one"; `shape-cards` in `CATALOG.md` line 23 now has turned shapes, odd examples and NOT cards. |
| 14 | CCSS and ELOF codes | Partly | Fixed: `k1-u01-m1` K.MD.B.3 with `md-sort-classify`; `k1-u02-l3` RF.K.2; `k1-u01-l1` adds RI.K.5; MP7 format (no `MP.7` left); `k1-u06-m2` drops K.CC.A.2; `k1-u08-m1` adds K.CC.A.3; `FORMAT.md` line 22 `P-MATH 8`; stroke lessons carry `pmp-fine-motor`. Still wrong: `k1-u05-l4` and `k1-u08-l4` (Remaining fix 2), `k1-u04-l2` (Remaining fix 5), and the old codes in `k1/README.md` (Remaining fix 1). |
| 15 | Picture names that don't match the picture | Done | `mat`, `rug`, `mop`, `bun`, `wagon`, `watering-can`, `whistle`, `man`, `seed`, `socks` are gone from `pictures-k1.json`; `lesson_pages.py` line 46 `REMOVED_PICS` blocks them even from the shared K2 library; `k1print.py` `_load_library()` warns on shared glyphs; no duplicate glyphs left in the K1 file. Every rhyme and syllable word used in `manipulatives.py` and the end-of-level game now has a picture (the shared library covers rabbit, dinosaur, kangaroo, octopus, zebra). |

## Ruling (a): rhyme check at 8 of 10 when the benchmark says about 7 of 10

**Keep 8 of 10 as the on-her-own pass and 7 of 10 as "close" (developing), as `checks/k1-end-of-level.md` lines 54 and 58 already do. Change the research line, not K1.**

- The two numbers in `research/early-reading.md` do different jobs. Line 49 ("Says whether two words rhyme ... about 7 of 10 times") describes what is typical by the end of K1. Line 153 (mastery checks, "Rhyme or not (K1), 10 word pairs, 8 of 10") is the pass mark. K1 uses the mastery mark for the check and the typical line for "close", which is the right reading.
- The task is yes or no, so guessing matters. A child who is only guessing gets 7 or more of 10 about 17% of the time, and 8 or more about 5.5% of the time. A 7 of 10 pass would mark a guessing child secure on a single game far too often.
- The standards-map K1 goal (`pa-rhyme-recognize`, "with support, tells when two words rhyme", line 26) is an "with support" goal, so a firm on-her-own bar of 8 of 10 is a stretch, not a floor. That is why 7 of 10 should be recorded as close and kept on the review list, not as "not yet". The secure rule (several tries over a week or more) protects her from one bad day.
- Change for the research owner: in `research/early-reading.md` line 49, write "Says whether two words rhyme (cat/hat vs cat/dog): about 7 of 10 is typical; the check passes at 8 of 10."

## Ruling (b): give-N with 3 as the K1 bar and 4 emerging

**Keep 3 as the secure bar and 4 as emerging, as built (`checks/README.md` line 114, `checks/k1-end-of-level.md` lines 136 to 140 and 328). Align the research mastery line.**

- ELOF 36 to 48 months, the K1 column of `research/standards-map.md` (`cc-count-out`, line 151), sets the K1 goal at "Gives 'one' or 'two' when asked". K2 is "Counts out up to 5 ('Give me 4 blocks')". So 3 is already above the ELOF K1 floor.
- Clements and Sarama, as summarized in `research/early-math.md` line 22, put "produces a set of up to 4 on request at 4", and line 94 places "produces sets to 4" at "K1 to K2". She turned 3 at the start, so she finishes K1 at about 3 years 8 or 9 months, a few months before the trajectory age for 4.
- `research/early-math.md` line 47 ("Gives '3' or '4'") is the top of the K1 range, and line 140 ("Put 4 (K1)") is the one line that disagrees with everything else. Making 4 the secure bar would mark a typical child behind on a skill the trajectory doesn't expect until after K1 ends.
- Keep writing down what she does with 4. K2 starts give-N at 4 and 5.
- Change for the research owner: in `research/early-math.md` line 140, write "Put 3 (K1, 4 emerging) / 7 (K2) / 15 (K3)", and in line 47 "Gives '3' when asked; '4' is emerging".

## Remaining fixes, highest impact first

1. **Rewrite the K1 front-door README.**
   - File: `k1/README.md`.
   - What's wrong: It still describes the round-1 design. A parent who starts here gets the wrong week.
   - Evidence: line 3 "one literacy and one math lesson a week, each about 20 minutes"; line 22 "The 64 lessons"; line 23 "(64)"; the lesson table has no `k1-u03-m5`, `k1-u06-m5` or `k1-u07-m5`; old codes in the table, e.g. line 35 `k1-u01-l1` "RF.K.1, RL.K.10" (now RF.K.1.a, RI.K.5, RL.K.10) and line 36 `k1-u01-m1` "K.MD.B.3, K.G.B.4" (now K.MD.B.3). `printables/README.md` line 3 already says 67.
   - Change: Replace line 3 with the week from `scope-and-sequence.md` line 3 (two sessions a day, one literacy and one math, 10 to 15 minutes, 4 to 5 days a week, screen 3 to 5 minutes, never over 7). Change 64 to 67 in lines 22 and 23. Regenerate the lesson table from `curriculum.json`, so titles, weeks and codes match and the three m5 lessons appear.

2. **Fix two writing codes that point the wrong way.**
   - Files: `units/u05/k1-u05-l4.md` (Build a Snowman) and `units/u08/k1-u08-l4.md` (My Name Marks), plus their rows in `scope-and-sequence.md` and `curriculum.json`.
   - What's wrong: `k1-u05-l4` lists `L.K.1.a` (print upper and lowercase letters) for a drawing lesson with no letters. `k1-u08-l4` lists `W.K.2` (informative writing) for name marks. The two look swapped.
   - Evidence: `research/standards-map.md` maps `wr-own-name` to "L.K.1.a (supports)" and `wr-informative` and `wr-marks-with-meaning` to W.K.2 and W.K.1 to 3 (supports). `k1-u05-l4` skills are `wr-informative, wr-marks-with-meaning, sl-add-visuals`; `k1-u08-l4` skills are `wr-own-name, abc-letter-names-upper`.
   - Change: `k1-u05-l4` `ccss: [W.K.2, SL.K.5]`. `k1-u08-l4` `ccss: [RF.K.1.d, L.K.1.a]`.

3. **Give session A a hands-on part right after the screen.**
   - Files: `FORMAT.md` line 41, `scope-and-sequence.md` line 24, and the `## Teach it` line in every lesson (e.g. `k1-u01-l1` line 49).
   - What's wrong: Session A is warm-up, hook, screen, talk. Off-screen time is about 4 to 6 minutes against 3 to 5 on screen, roughly 1:1. The hands-on part that uses the same skill waits until the next day, while the app's done screen already points to "Time to play".
   - Evidence: `research/screen-and-lesson-design.md` lines 49 and 59 (K1 at least 3 minutes off screen for each minute on; a hands-on extension follows the screen part) and the note under the table ("All done! Time to play" with a picture of the off-screen activity); `research/README.md` line 37 (at least 2 to 1). Over the two sessions the lesson passes (about 4:1), but session A alone does not.
   - Change: In FORMAT.md and the scope, make session A "parts 1, 2, 3, a 3-minute first round of part 4, and 5", and session B "parts 1, 4 and 5". In each lesson, mark the first activity under `### 4. Play it` as "Session A (3 min) and session B". Add to the FORMAT.md K1 rules: "Each session keeps off-screen time at least 2 times the screen time."

4. **Remove on-screen finger tracing of her letter.**
   - File: `units/u06/k1-u06-l4.md`, interactive screen 1 (the `watch` screen, line 169).
   - What's wrong: Hint 3 is "Drive your finger with the car!", which asks her to trace her letter on the screen. One-finger tracing is a K2 gesture, and letter tracing is not a K1 activity.
   - Evidence: `research/screen-and-lesson-design.md` line 85 ("K1: tap and single-object drag only. K2: add one-finger tracing"); `research/early-reading.md` line 57 (no letter tracing worksheets beyond her own name); the lesson's own line 108 (no tracing).
   - Change: hints become `["Let's watch again.", "The car starts at the green dot.", "Now drive the car in the air with your finger, big!"]`.

5. **Mark the letter-sound code on `k1-u04-l2` as a precursor, or drop it.**
   - File: `units/u04/k1-u04-l2.md` (Meet M and S) and its scope row.
   - What's wrong: It lists `RF.K.3.a` (letter-sound correspondence) although the sound is exposure and never scored. The matching lessons `k1-u05-l2` and `k1-u06-l2` list only `RF.K.1.d`.
   - Evidence: `research/standards-map.md` `ph-letter-sound-concept` K1 ("knows that letters stand for sounds", code RF.K.3 parent); `research-notes.md` line 51 ("the sound is exposure, never scored").
   - Change: `ccss: [RF.K.1.d]`, to match the other letter lessons.

6. **Tidy two citation overstatements.**
   - Files: `teacher-edition/parent-guide.md` line 95; `activities/friday-review-games.md` line 13.
   - What's wrong: Both say young children's "performance" or skills swing from day to day, citing spacing-retrieval-mastery.md [17]. That study measured self-regulation only, and the note says no strong study of day-to-day change in academic skills was found.
   - Evidence: `research/spacing-retrieval-mastery.md` line 34. `checks/README.md` line 78 and `research-notes.md` line 274 already word it correctly ("behaviour", "self-regulation").
   - Change: "Young children's behaviour and self-control swing a lot from day to day (research/spacing-retrieval-mastery.md [17]), and the same is likely true of new skills, so one good day, or one bad day, tells you little."

7. **Fix one pass-rate attribution in the unit 8 check.**
   - File: `checks/u08-check.md` line 65.
   - What's wrong: It calls "4 of 5 rhyme pairs" a research pass rate. The research pass mark for rhyme is 8 of 10; 4 of 5 is the program's unit-try mark (only clapping has a research 4 of 5).
   - Evidence: `research/early-reading.md` line 153; `checks/README.md` line 110.
   - Change: "On her own: 4 of 5 rhyme pairs (the program's unit-try mark; the research mark is 8 of 10, used in the end-of-level game) and 4 of 5 clapped words (research/early-reading.md, mastery checks)."

8. **Correct the source for stroke ages in the research notes.**
   - File: `k1/research-notes.md` line 123.
   - What's wrong: It cites [19][16] for "vertical lines around 2 to 3; horizontal lines and circles around 3". [19] (NHS) gives the order, not the ages, and [16] (Beery VMI, kindergartners) gives neither. The research note gives the ages as a summary across sources.
   - Evidence: `research/motor-and-prewriting.md` line 25 ("Exact ages vary by source. The usual pattern is ...").
   - Change: "The order comes from NHS guidance (research/motor-and-prewriting.md [19]). Vertical lines usually come around 2 to 3, and horizontal lines and circles around 3; exact ages vary by source (research/motor-and-prewriting.md, finding 2)."

## New issues

1. **Session A off-screen ratio.** See Remaining fix 3. This is the only structural issue left, and it affects all 67 lessons through one line in FORMAT.md.

2. **App audio has no rule for voicing letter sounds.** Screens write sounds three ways: "mmm" and "sss" (`k1-u04-l2`), "/a/" and "/t/" (`k1-u05-l2`), "/p/" and "/i/" (`k1-u06-l2`). A text-to-speech voice will read "/a/" as the letter name "ay" or as "slash a slash", which teaches the wrong sound. FORMAT.md line 99 says "audio for every instruction" but doesn't say how sounds are recorded. Add to FORMAT.md K1 rules: "Write a letter sound as `{sound:m}` in `prompt_audio` and `praise`. The app plays a recorded pure sound for it (continuous sounds held about 1 second, stop sounds clipped with no 'uh'), never text-to-speech." Then replace the slash and "mmm" forms in the letter lessons (`k1-u03-l2`, `k1-u04-l2`, `k1-u05-l2`, `k1-u06-l2`, `k1-u08-l1`).

3. **Research-file disagreements the research owner should settle** (outside K1, so not fixed here):
   - Rhyme: `research/early-reading.md` line 49 (about 7 of 10) against line 153 (8 of 10). See Ruling (a).
   - Give-N: `research/early-math.md` line 140 ("Put 4 (K1)") against `research/standards-map.md` line 151 and early-math line 22. See Ruling (b).
   - Screen ratio: `research/README.md` line 37 says off-screen at least 2 to 1 for K1, while `research/screen-and-lesson-design.md` lines 49 and 153 say at least 3 to 1. Pick one; K1 should then state it in FORMAT.md.

4. **Small items (low impact).**
   - `units/u07/README.md` lines 35 to 38: step 2 of the unit 7 game ("Freeze in the pose on the card") is listed as a K2 game in `research/executive-function-and-play.md` line 48. Because it only starts after 4 good freezes in 5, in week 25 or later, it is a fair on-ramp. Add "(a K2 step; stay on step 1 if she needs it)".
   - `k1-u08-m3` Pattern Maker objective "Makes up her own AB pattern" should add "with your help", matching `pat-create` K1 in `research/standards-map.md` line 214 ("Creates an ABAB pattern with support").
   - Picture `king` uses the prince emoji (🤴). Most children will say "king" or "prince"; "king/ring" still works if the parent card says "king". Consider a crown (👑) labelled "crown" only if a rhyme for crown is needed later.

## Spot-check results (no change needed)

- Name, sound and keyword in every letter lesson, in text and in screen audio. No letter tracing beyond playful name marks; `k1-u06-l4` builds the letter with playdough, sticks and her body.
- Hint ladders: all 250 hinted screens have 3 hints, and the last hint has her do it.
- Praise: no "smart", stickers, stars or streaks offered as rewards. The words appear only in "parent mistake" and "never" lines.
- Guided play: every lesson has a goal, open questions and a follow-her-lead line.
- One EF game per unit, used as the warm-up and movement break.
- Feeling words (happy, sad, mad, scared), the 10-second check-in, and the Turtle in every unit.
- Spaced review and the secure rule in the scope, checks and lessons.
- Screen minutes: every lesson `screen_min` 4 or less; at most 2 choices and 4 items a page; daily total at most about 10 minutes even on a day with two session As.
- Rhyme and sound pictures: every word used in `RHYME_PAIRS`, `RHYME_ODD`, `SYLLABLES` and the end-of-level rhyme game has a clear picture.
- Citations: every `research/<file>.md [n]` in the K1 files points to a reference that exists in that file. The EF quotes in `research-notes.md` lines 166 to 169 match `research/executive-function-and-play.md` line 17.
