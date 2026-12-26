/**
 * "How to teach": the short course for the grown-up, in the app's Help page and for a family's agent. It is
 * for a parent who is ambitious for their child and has never taught, and may never have heard of Common
 * Core. Plain words, no promises the evidence doesn't make (docs/homeschool-plan.md has the sources).
 */
export interface TeachingChapter {
	/** For addresses: "#/help?at=help-stuck". */
	readonly id: string
	readonly title: string
	readonly markdown: string
}

export const TEACHING: readonly TeachingChapter[] = [
	{
		id: "start",
		title: "You can do this",
		markdown: `You don't need to be a teacher. You need time, patience and a plan. You bring the first two, and this is the third.

**The first evening, about 40 minutes, this once:**

1. Open [Today](#/today). The first lessons are at the top. Open each one, and read what comes first and Day 1.
2. Put its things on the table.
3. Check with your local education authority before starting. Ask whether you can teach at home, what to teach and what records to keep. [The law, and keeping records](#/help?at=help-law) gives US examples.

**In the morning,** open the first thing on the list and follow the steps. Every lesson tells you what to do and what to say. Tick each thing when it's done. Tomorrow's list takes care of itself.

**In the first week of Pre-K,** try one short game and a story. If your child turns a book around for you without saying a word, you have already seen something they can do. Stop when they lose interest and pick up there next time.

**From Kindergarten on,** start with math, English and a story. Add the rest one at a time.

**Every evening after that,** look at **Tonight, for you** on Today. It says what to read and what to have ready.

What you have is something schools can rarely afford: one child, one grown-up, every day. Nobody can promise how any child will do. What you can do is check, with real questions, and change course early. That is what the checks are for.

**Not sure where to start?** Take the [Where should we start?](#/setup) check together.`,
	},
	{
		id: "day",
		title: "What a school day looks like",
		markdown: `A home school day is shorter than a school's, because nobody waits for 25 other children. Expect about 1 to 2 hours of sitting-down work in Kindergarten and Grade 1, 2 to 3 hours in Grades 2 to 5, and 3 to 4 hours in Grades 6 to 8. Reading, making things and moving come on top.

- **Math and English** every day. **Science and history** a few days a week: knowing about the world is a large part of understanding what you read.
- **Reading aloud** every day, at every age.
- **Art, music and moving,** for their own sake.

A lesson takes one to three days. On day 1 you teach it together. On the later days your child does more and you do less.

**Keep it regular, not perfect.** Same time, same place, phones away. If a day goes wrong, stop and try tomorrow. Nothing is ever late here: the list just waits.

**More than one child?** Read **Teaching two or three at once**.`,
	},
	{
		id: "stuck",
		title: "When your child is stuck, or upset",
		markdown: `Being a bit stuck is good. Being lost isn't. Go up this ladder one step at a time, and stop as soon as they're moving again:

1. **Wait.** Longer than feels comfortable.
2. **"What do you know so far?"**
3. **Make it smaller.** Easier numbers, fewer steps, or real things to move around.
4. **Do one just like it** out loud, then hand the first one back.
5. **Show them,** then let them do the next one.
6. **Leave it.** Come back tomorrow. Sleep helps more than you'd think.

**When they get it wrong,** say "Tell me how you got that." The thinking tells you what to fix. Each lesson lists the usual mistakes.

**When there are tears,** yours or theirs, the lesson is over. Go outside, read a story. If it happens most days in one subject, the work is probably too hard: go back a unit, or to an earlier grade.

**When they say "I'm not doing it",** offer two choices you can live with: which lesson comes first, or half now and half after lunch. If it goes on for more than two or three days, look at what they refuse. It is often one skill that has quietly become too hard. That unit's guide says what to go back to, under **Where this fits**.

**When someone is sick, or it's a bad week,** stop. Read aloud if they want it. A short week can be one math lesson a day, or only reading. On the first day back, even after weeks away, nothing is late: the list goes on from where you stopped. Ask the quick check from the last lesson they finished, and if it's shaky, press **Do this again** on that lesson. After a long break, keep the first few days short: reading, the Review game and one lesson.

**When the writing is the trouble and not the thinking,** let them say the answer while you write it down. Keep the pencil for the writing lessons.

**When you don't know the answer,** say so. "I'm not sure. How could we find out?" is one of the best things a child can hear.`,
	},
	{
		id: "home-language",
		title: "Using Playhouse in your language and community",
		markdown: `Playhouse teaches reading and writing in English and uses US grade names and standards. Use the starting check to find a comfortable lesson. Compare the subjects with your local curriculum, especially history, geography and civics.

- **Two languages.** Ask a science question in the language your child knows best. Let them show or explain their answer in that language. Then say the English words together. For an English sound or spelling lesson, keep the English example. You can explain the directions in either language.
- **Books.** For story time, tell a family story or use a book you have. Ask who wanted something, what got in the way and how it ended. If a question asks for evidence from a particular book, find a passage in yours and write a new question about it. Keep the original words for practice sounding out English.
- **Money and measures.** For a US coin problem, draw circles and write 1, 5, 10 and 25 cents inside. Then make a shop with local prices and play again. For measuring, use a ruler marked in the units the problem asks for. Try measuring the same object in centimetres and inches and ask why the numbers differ.
- **Place and season.** If a lesson asks about a state, locate your own region on a map. Who makes decisions there? Compare that with the US example. For a weather journal, record what you actually see. If you need falling leaves or a rainy day, save that observation for the right time where you live.`,
	},
	{
		id: "more",
		title: "Teaching two or three at once",
		markdown: `You can teach only one child at a time. Add each child under **Kids**, and **Today** shows a card for everyone: who to teach first, what each child can do alone, and what you do together.

**The order that works**

1. **Start with the child who can do least alone**, usually the youngest. The older one does practice, reading and writing.
2. **Swap.** The older one has a new lesson with you while the younger one plays nearby. With a child under 7, change over after every lesson.
3. **Come together** for reading aloud, art and moving. One tick on the card goes in every child's record.

**What they can do alone.** From Grade 3: the last day of a lesson, quick practice, their own reading and most of their writing. Start them off, and look at the page the same day. In Grades 1 and 2: the practice games and some writing, in the same room as you. A younger child's lessons all need you.

**What they can share.** Reading aloud, art, music and moving, at any ages. Math and English stay their own.

**Science and history together.** This works for children one or two grades apart. At the start of a school year, switch to each child in turn, and in **Settings**, under "Each subject's grade", choose the same grade of science and history for both. The same lesson then comes up for both on the same day. Ask the older one to write more, and let the younger one say or draw the answer. Further apart, each keeps their own lessons, and the younger one can join in for the experiments and stories.

**A baby or a toddler too?** Save the lessons that need you for the nap, and read aloud with the little one on your lap. Keep beads, coins and other small things out of reach.

**Working in the morning?** From about Grade 4, children can do the lists on their own first, with a grown-up within reach. Teach the new lessons when you're free, even after lunch.

**Too much for one day?** Keep each child's math and reading, and one read-aloud for everyone. The rest can wait: each list goes on from the last thing you ticked. If it's too much every week, let the year run longer.`,
	},
	{
		id: "phone",
		title: "When you teach by phone",
		markdown: `Away some days? Choose the parts the evening before, and leave the page and the things on the table. A grown-up at home stays with your child and holds the phone. If you drive, call only when you're parked.

- **By voice:** a lesson's practice day, with the same page open for both of you; facts, counting and story problems; a reading passage, taking turns; **Come back to it**; and the questions on the last day of science or history. You can't see the work, so ask, "Tell me what you did."
- **By video:** coins, clocks, graphs and drawings. Prop the phone so that you see your child's hands.
- **Keep for home:** the first day of a lesson, with things to build, pour or measure; new letter sounds; handwriting; and unit checks.`,
	},
	{
		id: "homes",
		title: "When your child has two homes",
		markdown: `**Keep a lesson inside one stay.** Begin one only if its last day comes before your child goes. Use the days left over for practice and reading.

**In the bag:** the notebooks, the folder of writing and projects, the book they're reading, and any page half done.

**The same Today in both homes.** An account has one email. To open it in the other home, sign in there with that email. The code comes to your inbox and works for ten minutes, so pass it on right away. Both homes then see the same list, and a tick in one shows in the other. But whoever signs in can see and change all that you can, even delete the account. If you don't want that, send printed pages and a note.

**A project that crosses homes** goes in one folder. On the front, write what's done, what's next and who has what. Big or messy things stay in one home.`,
	},
	{
		id: "ask",
		title: "Ask, don't tell",
		markdown: `The biggest habit to learn is to wait. Ask a question, then count to five in your head. That silence is your child thinking.

- "What do you notice?"
- "What do you think will happen? Why?"
- "How do you know?" Ask it when they're **right**, too, or it starts to mean "you're wrong".
- "Can you show me another way?"

Every lesson has its own **Questions to ask**.

A brand-new skill, like how to divide, needs to be shown first: show one, do one together, then watch them do one. Ask about meaning, and show how-to.`,
	},
	{
		id: "ahead",
		title: "Is my child behind, or ahead?",
		markdown: `Don't guess. Use the checks: the quick check after a lesson, the unit check after a unit, and the year-end check.

**Behind?** Spend one more week on the parts they missed. If it's still shaky, go back to the last thing that feels easy, even in an earlier grade, and go every day. Your child doesn't need to be told a number. Going on without the missing piece makes every later unit harder.

**Ahead?** Go deeper before you go faster. Each lesson has **If your child is ready for more**. In math from Grade 2 on, each unit's guide ends with **Harder problems, if your child wants them**, with hints and full answers. To skip a unit, give its check first. If they pass, tick it off and go on.

**Ahead in reading only?** If they write like other children their age, keep the grade's English and put the extra time into longer books. If the starting check moved English up and the writing is too much, let them say it while you write it down. Read the note beside a book first: it can be easy to read and still too old for them.

**Two grades behind, or more?** In math, don't redo every page of the years between. Under Settings, "Catching up" can take only the units your child's own grade is built on, then that grade, or every unit if you'd rather leave nothing out. If reading words is what's slow, it gives a word lesson each day from a lower grade, and you read their own grade's texts aloud. Give a unit's check first: if they know it, go past it.

How fast can it go? In [a large review of studies](https://doi.org/10.3102/00028312231208687), tutoring one to one or in small groups helped most when it came three or more days a week, and helped more from trained tutors than from parents. In math the average extra was about half of what children usually learn in a year of [Grades 4 to 6](https://mdrc.org/sites/default/files/full_473.pdf). Nobody can promise more than that. Two grades can take more than a year, and that's no shame.

They can be in Grade 4 math and Grade 2 writing at the same time. Under Settings, "Each subject's grade" moves one subject. To move everything, change the level at the top of the menu.`,
	},
	{
		id: "reading",
		title: "Teaching reading",
		markdown: `Two things have to come together, and you teach them in different ways.

**Turning letters into words** has to be taught, in order, a few minutes every day. Each letter, or pair like **sh**, stands for a sound. Say the sounds, slide them together, and you've read the word. At a hard word, don't tell them to guess from the picture. Say "Sound it out", help with the tricky part, then have them read the sentence again.

**Knowing what words mean** comes from talk and from being read to. Children understand books well above what they can read alone, so keep reading aloud long after they can read by themselves.

**Books for reading alone** should be mostly easy: about one hard word in twenty is right.

If reading is still a fight after months of steady practice, see **When something seems wrong**. Early help is much better than late.`,
	},
	{
		id: "math",
		title: "Teaching math (even if you hated it)",
		markdown: `Don't say "I was never good at math" in front of your child. Say "Let's figure it out."

Math grows in three steps: **things** to move, then **pictures,** then **numbers and signs.** When your child is stuck on one, go back to the one before.

**Facts from memory matter too.** A child who has to work out 7 × 8 every time has no attention left for the real problem. Understanding first, then a few minutes a day of **Math facts** in the app. Never race a brother or sister.

**Don't skip math.** The research on homeschooling isn't strong, but where there is a gap, it's usually in math. Do the practice days, and don't move on from a shaky unit.`,
	},
	{
		id: "review",
		title: "Why we keep going back",
		markdown: `Your child will know something perfectly on Tuesday and forget it by the next week. Everyone's memory works that way. It isn't a sign that you taught it badly.

What fixes it is bringing it back **from memory**, a few times, further and further apart. So lessons come back in the **Review game**, practice mixes old and new problems, and each lesson's last page is done with the book closed.

If your child says "We did this already!", say "Great, then it'll be quick."`,
	},
	{
		id: "praise",
		title: "Praise that helps",
		markdown: `Say what they **did**, not what they **are**. Instead of "You're so smart", say "You tried a second way when the first didn't work." It tells them what to do again. A child who is praised for being smart can become afraid of hard things.

You don't need prizes for learning. A high five and "Show Grandma how you did that" are plenty.`,
	},
	{
		id: "friends",
		title: "Friends, and you",
		markdown: `**Friends** don't happen by themselves at home, so put them in the week like a subject: a team, a club, a homeschool group, the library's programs, cousins, the park at half past three when school lets out. Aim for other children most weekdays.

**You** matter too. Share the teaching if you can. Another grown-up can take reading aloud, or all of science. Take a week off every six or so. The year is 36 weeks, so there are 16 to spare.

If you're running on empty, do the short day: math, reading, a walk. A short day done kindly beats a full day done angrily.`,
	},
	{
		id: "wrong",
		title: "When something seems wrong",
		markdown: `Every child has hard weeks. These are worth more than waiting:

- By the end of Kindergarten, can't hear rhymes or the first sound in a word.
- By the end of Grade 1, still can't sound out short words like *map* after steady daily practice.
- Loses skills they used to have, at any age.
- Avoids close work, holds books very near, or often asks "What?". Have their eyes and ears checked first. It's the easiest thing to fix.

You don't need to know what it is. Talk to your child's doctor. You can also write to your local public school district and ask for an evaluation. Districts must look for children who may have a disability, and it costs you nothing. How this works for children taught at home differs by state, so ask.

It isn't your fault, and it isn't theirs.`,
	},
	{
		id: "compare",
		title: "How we compare with public school",
		markdown: `[Compare with public school](#/compare) uses released questions from the U.S. National Assessment of Educational Progress (NAEP). Choose Grade 4 or Grade 8 and a subject. If a topic is new, leave it for later.

Suppose your child gets 14 of 20 right and the public school average on those questions is 12.5. Your child answered more of this set correctly than the average. That difference cannot establish a national ranking, a grade level or how well a school program works. A familiar question can be easier the second time. Check the score on new questions separately.

Pick one missed question and ask what your child tried. Teach the step they missed. Tomorrow, change the numbers or give a new example. A few days later, ask them to explain it again without help. For reading and writing, keep a dated sample and use the unit checks.`,
	},
	{
		id: "agent",
		title: "Making it fit your child",
		markdown: `The course is the same for everyone. Your version doesn't have to be.

If you use an AI assistant such as Claude, you can [connect it](#/connect) to Playhouse and ask in plain words: "Make this week's math about horses", "This is too easy, make it harder", "Give me another way to explain fractions", "What should we go back to?" It can change lessons, worksheets, games and pictures for your child only. Every change is listed on [Changes](#/changes), and you can undo any of them.

You don't need one. Everything here works without it.`,
	},
	{
		id: "law",
		title: "The law, and keeping records",
		markdown: `Teaching your child at home is legal in every US state, but the rules are very different from one to the next. Some want nothing from you. **Find your state's rules before you start:**

1. Search for your state's name with "department of education home school". Use the state's own site, which usually ends in **.gov**.
2. If your child is in school now, ask how to withdraw them, in writing. Don't just stop going. The order can matter: North Carolina says to wait until the state has your notice.
3. If you move to another state, start again.

**What a state may ask for:**

- **Notice.** North Carolina wants it at least five business days before you begin. Pennsylvania wants signed papers before you begin, and then by August 1 every year.
- **Subjects,** or a plan you write.
- **Days or hours.** North Carolina asks for a regular schedule over at least nine months of the year.
- **Records:** attendance, vaccination papers, or a folder of work.
- **A test or a review.** In Pennsylvania a qualified evaluator looks at your child's work every year. For tests, see the next part.
- **The grown-up's schooling.** Pennsylvania and North Carolina ask for a high school diploma or its equal.

**We keep the records as you go.** Each tick on Today adds to your [School records](#/records), ready to print. Also keep a folder with a few pages of real work from each month, dated.

This is a starting point and not legal advice. The examples are from the states' own pages, opened in December 2026: [North Carolina](https://www.doa.nc.gov/divisions/non-public-education/home-schools/requirements-recommendations) and [Pennsylvania](https://www.pa.gov/agencies/education/resources/policies-acts-and-laws/basic-education-circulars-becs/purdons-statutes/home-education-program). Rules change, so go by your own state's page.`,
	},
	{
		id: "state-tests",
		title: "If your state asks for a test",
		markdown: `Some states never ask. [Idaho](https://www.sde.idaho.gov/about-us/departments/school-choice/home-school/) doesn't. [North Carolina](https://www.doa.nc.gov/divisions/non-public-education/home-schools/requirements-recommendations) asks for a national test every year. [Pennsylvania](https://www.pa.gov/agencies/education/resources/policies-acts-and-laws/basic-education-circulars-becs/purdons-statutes/home-education-program) asks in Grades 3, 5 and 8. [New York](https://www.nysed.gov/nonpublic-schools/home-instruction-questions-and-answers) asks every year for a test or a written report, and in Grades 4 to 8 the report may take the test's place only every other year.

**On your state's page, find six things:** which grades, which tests count, who may give the test, the date, who sees the score, and what happens if it is low. If the page isn't clear, email the office named on it, and keep the answer.

**Before the day,** ask how long it takes, whether it's on a computer, and whether paper and a calculator are allowed. Visit the room if you can. A week or two ahead, do one free practice test, so the buttons aren't new:

- [Smarter Balanced](https://smarterbalanced.org/our-system/students-and-families/samples/), shared by several states
- [New York](https://www.nysedregents.org/ei/ei-math.html), [Texas](https://tea.texas.gov/data-reports/staar/staar-released-test-questions) and [Massachusetts](https://www.doe.mass.edu/mcas/release.html)

From Grade 2, the weekly math mix is timed in weeks 9, 18, 27 and 36, which is practice too. If a clock upsets your child, turn timers off in Settings.

**On the day,** eat breakfast and say one thing: "This shows us what to work on next."

**If the score is low,** see which parts were low, and go back to those units. If your state acts on low scores, find out what comes next and do it early.

State pages opened in December 2026.`,
	},
	{
		id: "school",
		title: "Going back to school",
		markdown: `Call the school as soon as you think it may happen, and say your child has been learning at home. **Ask four things:**

1. What papers do you need from us?
2. Who decides the grade and the classes, and how?
3. Will there be a test? In what, and when?
4. What is the class working on now in math and in reading?

**The school or the district usually decides the grade.** Texas says districts may look at transcripts, what was taught, the child's work, or a test. North Carolina and New York say the principal decides. Maine says the grade should fit what the child has achieved, and that staff talk with the parent. For a child of 5 or 6, age may settle it.

## What to bring

- **The school's own list.** Often this is proof of your address, proof of who your child is, and vaccination records or an exemption.
- **Your [records from Playhouse](#/records),** one for each school year, with your child's full name written on. Leave out the day-by-day list at the end unless they ask.
- **Five or six pieces of real work, with dates,** that your child did alone: two math pages that show the steps, writing from early in the year and from now, and something from science or history.
- **A list of books** your child has read this year.
- **Your notice to the state, any test scores,** and any reports about extra help.

What you print is your own record, not an official report card. That is why the real work matters.

## What to say

"We've taught at home since last September, with a full Grade 4 course that follows the Common Core standards. They finished 9 of the math units and are secure with fractions. They're still working on long division. Here is the record, and here is some of their work. What else would help you place them?"

Say what is still hard. It helps the teacher, and it makes the rest easier to believe.

**If the grade seems wrong,** ask what they based it on, and show work that says something different. Ask if one subject can change and not the whole grade. If they say no, ask when they will look again, and who you can go to next.

**Before the first day,** practice what the class is doing, visit, and try working alone for 20 minutes and waiting for a turn. If you gave a state or district notice, ask if they need to know you've stopped.

**High school is different,** because classes there count for credit. Read [After Grade 8](#/level/g8?at=after-grade-8) by the winter of Grade 8. If your child has begun high school work at home, ask which credits the school will take. It may not take any.

From the states' own pages, opened in December 2026: [Texas](https://tea2.tea.texas.gov/about-tea/contact-us/general-inquiry/enrollment-public-school), [North Carolina](https://www.doa.nc.gov/divisions/non-public-education/home-schools/faqs/home-public-transition), [New York](https://www.nysed.gov/nonpublic-schools/home-instruction-questions-and-answers) and [Maine](https://legislature.maine.gov/legis/statutes/20-a/title20-Asec5022.html). Your state may do it another way.`,
	},
	{
		id: "common-core",
		title: "What is Common Core?",
		markdown: `It's a list. Common Core says what a child should be able to do in math and English by the end of each grade. Most US states use it or their own version. It says where to get to. The lessons here are how.

Each line has a code, such as **3.NF.A.1**: Grade 3, fractions, group A, line 1. You never need to remember one. They're on each lesson so you can show what you covered.

Science follows the Next Generation Science Standards, with codes like **3-PS2-1**. History follows the C3 Framework, with codes like **D2.His.4.3-5**. Pre-K follows New York State's prekindergarten standards.

**"Why does the math look different from how I learned it?"** Because it asks children to understand why a method works before they use the fast version. The fast version is still taught. The odd-looking drawing is the "why".

See every line, and how far your child has got, on the [Standards page](#/standards).`,
	},
	{
		id: "words",
		title: "School words, in plain words",
		markdown: `- **Standard**: one line on the list of what a child should be able to do in a grade.
- **ELA**: English language arts: reading, writing, speaking, listening, grammar and vocabulary.
- **Phonics**: the link between letters and the sounds they stand for.
- **Decodable**: a word or book a child can read with the letter sounds they've been taught.
- **Fluency**: doing it smoothly and without much effort.
- **Secure**, or mastery: your child can do it alone, on different days, in more than one way.
- **Manipulatives**: things to move around while you think, such as counters and blocks.
- **Assessment**: any way of finding out what a child knows. Watching counts.`,
	},
]
