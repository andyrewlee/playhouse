# A whole education at home: the plan and the evidence

What Playhouse is for: a parent who is ambitious for their child, has time and has no background in teaching, taking that child from their third birthday to the end of Grade 8. This page says what the program gives them, why it is built this way, and what the evidence does and doesn't support. [research.md](research.md) has the studies behind single teaching choices.

## What we promise, and what we don't

We don't promise that a child will do better than children in public school. No homeschool program can show that honestly, and nobody has tested this one with children. What we can say:

- A committed adult teaching one child, in order, with good material, has large advantages that a class of twenty-five doesn't.
- Each choice below follows evidence that is as strong as we could find.
- A family doesn't have to take our word for it. **Compare with public school** gives a child real questions from the national test, beside how public school students did on the same ones.

## What public school does, as a yardstick

- Grade 3 classes spend roughly 540 minutes a week on English, 370 on math, 170 on science and 160 on social studies (National Center for Education Statistics, teacher survey).
- On the [2024 national test](https://www.nationsreportcard.gov/), about 3 in 10 students in Grades 4 and 8 were Proficient in reading. In math it was about 4 in 10 in Grade 4 and a little over a quarter in Grade 8. Proficient on this test is a high bar, above grade level.

Those minutes are shared by a whole class. At home every minute is for one child, so a shorter day can hold as much learning. How much shorter hasn't been measured, so the plan doesn't claim a number.

## Seven choices, and why

| Choice | Evidence | How strong |
| --- | --- | --- |
| **One to one, most days** | Tutoring raises results by about 0.29 to 0.37 of a standard deviation across reviews of dozens of trials ([2020](https://www.nber.org/papers/w27476), [2024](https://journals.sagepub.com/doi/10.3102/00028312231208687)). Three or more days a week works best. | Strong for tutoring. Trained tutors do better than untrained parents on average, so the program trains the parent. |
| **Teach the parent first** | Parents taught how to teach reading helped their children more than parents who only listened to them read ([Sénéchal](https://carleton.ca/cllr/)). | Mixed. That finding is for early reading, and a [2023 review](https://pure.ulster.ac.uk/ws/files/129138714/cahoon-et-al-2023-meta-analyses-and-narrative-review-of-home-based-interventions-to-improve-literacy-and-mathematics.pdf) found home programs did very little for preschoolers. We use the idea in other subjects by judgment. |
| **Systematic phonics** | [What Works Clearinghouse guide 21](https://ies.ed.gov/ncee/wwc/PracticeGuide/21) | Strong |
| **A lot of knowledge, in order** | Children who won a lottery to enter Core Knowledge schools read better by 0.47 of a standard deviation and did better in Grade 5 science ([study](https://edworkingpapers.com/ai23-755), [summary](https://www.educationnext.org/how-building-knowledge-boosts-literacy-and-learning/)). Math didn't change reliably, and 36% of the children left the study. | Promising. One set of schools, with whole-school changes. |
| **Clear steps, pictures and fluency in math** | [Guide 26](https://ies.ed.gov/ncee/wwc/PracticeGuide/26), [guide 15 on fractions](https://ies.ed.gov/ncee/wwc/PracticeGuide/15), [guide 20 on algebra](https://ies.ed.gov/ncee/wwc/PracticeGuide/20) | Strong for children who find math hard; reasonable for the rest |
| **Bring it back from memory, spaced out and mixed** | [Guide 1](https://ies.ed.gov/ncee/wwc/PracticeGuide/1): quizzing is Strong; spacing and worked examples are Moderate | Strong to moderate |
| **Write often, and teach how** | [Guide 17](https://ies.ed.gov/ncee/wwc/PracticeGuide/17) for Grades 6 to 12, [guide 29](https://ies.ed.gov/ncee/wwc/PracticeGuide/29) for reading in Grades 4 to 9 | Strong |

And one warning we take seriously. A [2017 review of the research on homeschooling](https://www.scielo.br/j/pp/a/bQgWrWW6q3FGDGBJ96ZJp8G/) found serious design flaws in most of it, little effect on achievement once family background is counted, and a pattern of stronger reading and weaker math. So math has the most support here: a guide for the parent in every unit, a check at the end of each, facts to fluency, and real test questions from Grade 3 up.

## What a year holds

36 weeks of 5 days. `packages/curriculum/src/year.ts` works the plan out from what a family has marked done, so nothing is ever late.

| | Pre-K 3 and 4 | Kindergarten | Grades 1 and 2 | Grades 3 to 5 | Grades 6 to 8 |
| --- | --- | --- | --- | --- | --- |
| Lessons | A short one most days | Phonics, books, math | Math and English daily | Math and English daily | Math and English daily |
| Science and history | Through play and books | 6 units | 8 units a year | 8 units a year | 9 units a year |
| Every day | Read aloud, sing, make, run | Read aloud, sing, make, run | Practice, read, read aloud, move or make | The same | The same |
| Every day, in short | Letters and sounds | Phonics | Word work, a little writing | Word work, a little writing | Roots and strong words, a little writing |
| Every week | Art, music, moving | Art, music, moving | A whole book to talk about and a long piece of writing; from Grade 2, the math mix | The same | The same |
| Looking back | Weekly and unit checks | A check for each unit | A check for each unit | And the national questions | And the national questions |
| At the end | Ready for the next year? | Ready for Grade 1? | Ready for the next grade? | Ready for the next grade? | Ready for the next grade? |

## What the parent gets

- **How to teach**: seventeen short chapters that start from nothing, including what Common Core is.
- **Learn it yourself first**: before each unit, the ideas in plain words, worked examples, what children get wrong and why, and three questions to try.
- **Today**: the day's list, what to have ready, and what to read tonight.
- **Every lesson**: what to do, what to say, what the child might answer, and what to do when it goes wrong.
- **School records**: days, hours and what was taught, by school year, to print. State rules differ and change, so we show how to find the official page and don't repeat the rules.
- **Their own agent**, if they have one, can change any of it for their child. Playhouse pays for no AI and needs none.

## What is outside the program

A parent has to bring some things that no website can: other children to play and argue with, a sport or an instrument with someone who knows it, a second language if they want one, and a doctor or specialist when something seems wrong. The guide has a chapter on friends and one on when to ask for help. Families should also plan ahead for high school credits if a child finishes early.

## What hasn't been tested

- No child has gone through the program. It has been read, built, checked by machine and walked through as a story ([the whole journey](journey.md), and [year by year](journey) in more detail). The story taught a sample of each year's lessons. After it, AI readers read all 1,542 lessons whole, worked their questions and fixed what they found: a few wrong answers, questions with two right answers, games that couldn't be won, missing materials. Some of them could see the answers while they worked. That finds gaps and proves nothing about learning.
- The lessons were written by an AI and checked against rules and sources, and no classroom teacher or subject specialist has reviewed them. That review would be the most valuable next step.
- The weekly math mix was solved a second time from the questions alone, and the answers compared. So were the science and history questions in the year-end checks. The books a family has to borrow were checked against guides and summaries, not the books themselves. Some word origins and real-world facts in problems were not looked up.
- The health and safety ideas were checked against official pages, a few of them not at all. No doctor or safety expert has reviewed them.
- How long lessons take is an estimate. So is whether the experiments work with what is in a family's kitchen: they were worked out on paper.
- The camera games have not been tried by a child, and nothing has been deployed. A real Claude Code has personalized a lesson on a local copy: the pictures, numbers, guide, screens and worksheets changed together. Signing it in through its own browser window has not been tried.
- The national questions show how a child compares on twenty questions. They are not a full test, and a state that asks for one wants its own.
