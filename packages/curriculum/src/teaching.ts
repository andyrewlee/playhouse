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

What you have is something schools can rarely afford: one child, one grown-up, every day. When researchers put 89 careful trials of tutoring together, tutored children pulled clearly ahead, most of all when it happened three or more days a week. Trained tutors did better than untrained parents, though. So every lesson here trains you first, then tells you what to do and what to say.

**Your job each day:**

1. The evening before, open **Tonight, for you** on [Today](#/today), below the day's list. It names the next day's lessons, what each one needs on the table, and what to look for in time for the days after. When a new unit starts, read its page called **Learn it yourself first**. It takes five minutes and teaches you the subject.
2. In the morning, open the first thing on the list and follow the steps.
3. Tick each thing when it's done. That's all. Tomorrow's list takes care of itself.

Nobody can promise how any child will do. What you can do is check, with real questions, and change course early. That is what the checks are for.

**Not sure where to start?** Take the [Where should we start?](#/setup) check together. Children grow unevenly, so it's fine to be ahead in one thing and behind in another.`,
	},
	{
		id: "common-core",
		title: "What is Common Core?",
		markdown: `It's a list. Common Core says what a child should be able to do in math and English by the end of each grade, from Kindergarten up. A Grade 3 line, for example, is that a child understands a fraction as a number. Most US states use it or their own version of it.

It is **not** a set of lessons, a textbook, a test or a way of teaching. It says where to get to. How to get there is up to the teacher, and that's you. Here, the lessons are the "how".

Each line has a code. **3.NF.A.1** reads like an address: Grade **3**, **N**umber and operations with **F**ractions, group **A**, line **1**. You never need to remember one. They're on each lesson so you can prove what you covered.

Common Core has only math and English, so the rest comes from other lists:

- **Science** follows the national science standards that many states use, with codes like **3-PS2-1** (Grade 3, physical science).
- **History and social studies** follows a national framework called C3, with codes like **D2.His.4.3-5**.
- **Pre-K** follows New York State's prekindergarten standards, which lead into Kindergarten.

**"Why does the math look different from how I learned it?"** Because it asks children to understand why a method works before they use the fast version. The fast version you know is still taught. When a lesson shows an odd-looking drawing or a number line, that is the "why". Learn it with your child; many parents find it finally makes sense to them too.

See every line, and how far your child has got, on the [Standards page](#/standards).`,
	},
	{
		id: "day",
		title: "What a school day looks like",
		markdown: `A home school day is shorter than a school's, because nobody waits for 25 other children. Expect about 1 to 2 hours of sitting-down work in Kindergarten and Grade 1, 2 to 3 hours in Grades 2 to 5, and 3 to 4 hours in Grades 6 to 8. Reading, making things and moving come on top.

- **Quick practice** first: a few questions from weeks ago, while everyone is fresh.
- **Math** and **English** every day. Four or five days a week there is a lesson, and the rest are for practice.
- **Science and history** a few days a week. These aren't extras. Knowing about the world is a large part of understanding what you read.
- **Reading aloud**, every day, at every age.
- **Art, music and moving**, for their own sake.

**Teaching one lesson.** A lesson takes one to three days. On day 1 you teach it together with things you can touch. On the later days your child does more and you do less. The steps say what to **do**, what to **say** and what your child might answer.

**Keep it regular, not perfect.** Same time, same place, phones away. If a day goes wrong, stop and try tomorrow. Nothing is ever late here: the list just waits.

**More than one child?** Read **Teaching two or three at once**, the next part.`,
	},
	{
		id: "more",
		title: "Teaching two or three at once",
		markdown: `You can teach only one child at a time, so the day is built around that. Add each child under **Kids**, and **Today** shows every list on one card: what needs you, what each child can do alone, and what you do together.

**The order that works**

1. **Start with the child who can do least alone**, usually the youngest. The older one does practice, reading and writing.
2. **Swap.** The older one has a new lesson with you. The younger one plays, draws or builds nearby. With a child under 7, change over after every lesson, not after all of them.
3. **Come together** for reading aloud, art and moving. One tick on the card puts it in every child's record.

**What they can do alone.** From Grade 3: the last day of a lesson, quick practice, their own reading and most of their writing. Read the instructions together, see the first two answers, and look at the page the same day. In Grades 1 and 2: the practice games and some writing, in the same room as you. A child in Kindergarten or younger can play while you teach, but their lessons all need you.

**What they can share.** Reading aloud, art, music and moving, at any ages. Read a book the older one likes and let the younger one draw while they listen. Math and English stay their own.

**Science and history together.** With children one or two grades apart, teach one lesson to both. At the start of a school year, switch to each child in turn, and in **Settings**, under "Each subject's grade", choose the same grade of science and history for both. The same lesson then comes up for both on the same day, on the Together list. Ask more writing of the older one, and let the younger one say or draw the answer. With children further apart, keep their own lessons, and let the younger one join in for the experiments and the stories.

**A baby or a toddler too?** Save the lessons that need you for the nap. Read aloud with the little one on your lap. Keep a box of toys that comes out only for school, and keep beads, coins and other small things out of reach.

**Working in the morning?** From about Grade 4, children can do the lists on their own first, with a grown-up within reach. Teach the new lessons when you're free. It doesn't matter if school starts after lunch.

**Too much for one day?** Keep each child's math and reading, and one read-aloud for everyone. Science and history can wait a day, and so can writing. Nothing is late: each list goes on from the last thing you ticked. If it's too much every week, do science and history on fewer days and let the year run longer.`,
	},
	{
		id: "ask",
		title: "Ask, don't tell",
		markdown: `The biggest habit to learn is to wait. Ask a question, then count to five in your head. It feels like forever. That silence is your child thinking.

When you explain, *you* do the thinking. When you ask, they do. Good questions work for any subject:

- "What do you notice?"
- "What do you think will happen? Why?"
- "How do you know?" Ask it when they're **right**, too, or it starts to mean "you're wrong".
- "Can you show me another way?"
- "Is that always true?"

Every lesson has a part called **Questions to ask**, written for that lesson.

This doesn't mean making them guess everything. A brand-new skill, like how to write a letter or how to divide, needs to be shown clearly first: show one, do one together, then watch them do one. Ask about meaning, and show how-to.`,
	},
	{
		id: "stuck",
		title: "When your child is stuck, or upset",
		markdown: `Being a bit stuck is good. It's where learning happens. Being lost isn't. Go up this ladder one step at a time, and stop as soon as they're moving again:

1. **Wait.** Longer than feels comfortable.
2. **"What do you know so far?"** or "Read me the question again."
3. **Make it smaller.** Easier numbers, fewer steps, or real objects to move around.
4. **Do one just like it** out loud, then hand the first one back.
5. **Show them**, then let them do the next one. No shame in it.
6. **Leave it.** Write it down and come back tomorrow. Sleep helps more than you'd think.

**When they get it wrong**, get curious: "Tell me how you got that." Wrong answers usually make sense from the inside, and hearing the thinking tells you what to fix. Each lesson lists the usual mistakes and what to do about them.

**When there are tears**, the lesson is over. Yours or theirs. Get a drink of water, go outside, read a story. You are their parent first and their teacher second. If it happens most days in one subject, the work is probably too hard: go back a unit, or to an earlier grade. Nobody else will know or mind.

**When they say "I'm not doing it"**, don't argue at the table. Offer two choices you can live with: which lesson comes first, or half now and half after lunch. If it goes on for more than two or three days, look at what they refuse. It is often one skill that has quietly become too hard.

**When someone is sick, or it's a bad week**, stop. Read aloud if they want it. Nothing here is ever late: the plan goes on from the last thing you ticked. On the first day back, ask the quick check from the last lesson they finished, and do that lesson's last day again if it's shaky.

**When the writing is the trouble and not the thinking**, let them say the answer while you write it down. Keep the pencil for the writing lessons.

**When you don't know the answer**, say so. "I'm not sure. How could we find out?" is one of the best things a child can hear.`,
	},
	{
		id: "praise",
		title: "Praise that helps",
		markdown: `Say what they **did**, not what they **are**.

- Instead of "You're so smart": "You tried a second way when the first didn't work."
- Instead of "Good job": "You used a word from the story to prove it."

It tells them what to do again next time, and a child who is praised for being smart can become afraid of hard things, because failing would mean they aren't.

You don't need prizes for learning. A high five, a real laugh and "Show Grandma how you did that" are plenty.`,
	},
	{
		id: "reading",
		title: "Teaching reading",
		markdown: `Two things have to come together: turning letters into words, and knowing what the words mean. You teach them in different ways.

**Turning letters into words** has to be taught, in order, a little every day. English is a code. Each letter, or pair like **sh**, stands for a sound. Say the sounds, slide them together, and you've read the word. When your child meets a hard word, don't tell them to guess from the picture. Say "Sound it out", help with the one tricky part, then have them read the sentence again. A few minutes daily beats an hour on Saturday.

**Knowing what words mean** comes from talk and from being read to. Children can understand books well above what they can read alone, so reading aloud keeps their mind growing while the code catches up. Keep going long after they can read by themselves. Stop to wonder. Say what a new word means in a few words and read on.

**Books for reading alone** should be mostly easy: about one hard word in twenty is right. A library card is the best tool in this program, and it's free.

If reading is still a fight after months of steady daily practice, see **When something seems wrong** below. Some children need a different kind of help, and early is much better than late.`,
	},
	{
		id: "math",
		title: "Teaching math (even if you hated it)",
		markdown: `First: don't say "I was never good at math" in front of your child. Say "Let's figure it out."

Math grows in three steps, and skipping one is why it stops making sense:

1. **Things:** move beans, fold paper, measure the table.
2. **Pictures:** draw what you did.
3. **Numbers and signs:** write it the short way.

When your child is stuck on the numbers, go back to a picture. When the picture doesn't help, go back to the things.

**Facts from memory matter too.** A child who has to work out 7 × 8 every time has no attention left for the real problem. Understanding first, then a few minutes a day until it's quick. **Math facts** in the app does this from Kindergarten on: it teaches a trick for each set, and brings a fact back just before it fades. Keep it light, and never race a brother or sister.

**Home schooling is weakest at math.** The research on homeschoolers isn't strong, but where there is a gap, it's usually there. So don't skip math days, don't move on from a shaky unit, and do the practice days.`,
	},
	{
		id: "review",
		title: "Why we keep going back",
		markdown: `Your child will know something perfectly on Tuesday and forget it by the next week. That's how everyone's memory works, and it isn't a sign that you taught it badly.

What fixes it is bringing it back **from memory**, a few times, further and further apart. Trying to remember, even when it's hard, does more than reading it again. So:

- Lessons come back in the **Review game** a day later, then a few days, then a week, then longer.
- Practice **mixes** old and new kinds of problems. It feels harder than doing twenty of the same, and it works better, because your child has to decide *which* method fits.
- In each lesson's last part, the page is done with the book closed.

If your child says "We did this already!", say "Great, then it'll be quick."`,
	},
	{
		id: "ahead",
		title: "Is my child behind, or ahead?",
		markdown: `Don't guess. Use the checks.

- **After a lesson:** the quick check says how many right means "got it".
- **After a unit:** the unit check says when to move on. If your child isn't there, spend one more week on the parts they missed. The year has room for it.
- **At the end of a level:** the readiness check says whether the next one makes sense.

**Behind?** Go back to the first unit that's shaky, even in an earlier grade, and move at the speed they can really do it. Children catch up faster than you'd think when the missing piece is found. Going on without it makes every later unit harder.

**Ahead?** Go deeper before you go faster. Each lesson has **If your child is ready for more**. In math from Grade 2 on, each unit's guide ends with **Harder problems, if your child wants them**, with hints and full answers. They're optional: offer one when a quick check was easy. If they pass a unit's check before you teach it, tick it off and go on. They can be in Grade 4 math and Grade 2 writing at the same time: under Settings, "Each subject's grade" takes math, English, or science and history from its own grade. Change the level at the top of the menu only to move everything.`,
	},
	{
		id: "compare",
		title: "How we compare with public school",
		markdown: `Every couple of years a sample of fourth and eighth graders across the country takes the same national test, called NAEP, or "the Nation's Report Card". Some of its questions are made public, with the share of public school students who got each one right.

The [Compare with public school](#/compare) page uses those real questions. Your child answers, and you see how many they got right beside how public school students did on the very same ones.

Read it fairly. The students took it in a classroom with a time limit, and your child is at the kitchen table with someone who loves them. Twenty questions is a small number, so one good or bad day moves it. What it does tell you is whether you're in the right place, and which topics to go back to.

A bar to aim for: only about 3 in 10 fourth graders, and about 3 in 10 eighth graders, reached the level called Proficient in reading in 2024. It's a high bar, and a child who gets there is doing very well.

Some states ask homeschoolers to take a test each year. That's a useful second opinion even where nobody requires it.`,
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
		id: "law",
		title: "The law, and keeping records",
		markdown: `Teaching your child at home is legal in every US state, but the rules are very different from one to the next. Some want nothing from you. Others want a letter, a list of subjects, a number of days, a portfolio or a yearly test.

**Find your state's rules before you start:**

1. Search for your state's name with "department of education home school". Use the state's own site, which usually ends in **.gov**. Lists on other websites are often out of date.
2. Look for the answers to these: Do I have to tell anyone, and by when? How many days or hours? Which subjects? Is there a test or a review? What must I keep? Does the grown-up need any qualification?
3. If your child is in school now, ask how to withdraw them properly, in writing. Don't just stop going. The order can matter: North Carolina says to wait until the state has your notice before you withdraw.
4. If you move to another state, start again. The old rules don't come with you.

**What states ask for.** Yours may want none of these, some or all:

- **Notice.** A form or letter that says you teach at home. North Carolina wants it at least five business days before you begin. Pennsylvania wants signed papers before you begin, and then by August 1 every year.
- **Subjects.** A list you must teach, or a plan you write. Texas asks for a course of study that includes good citizenship. Pennsylvania asks for your goals in each subject.
- **Days or hours.** North Carolina asks for a regular schedule over at least nine months of the year.
- **Records.** Attendance, vaccination papers, or a folder of work. In Pennsylvania a qualified evaluator looks at the child's work each year.
- **Testing.** See **If your state asks for a test**, below.
- **The grown-up's schooling.** Pennsylvania and North Carolina ask for a high school diploma or its equal.

These are examples from the states' own pages, opened in December 2026: [North Carolina](https://www.doa.nc.gov/divisions/non-public-education/home-schools/requirements-recommendations), [Pennsylvania](https://www.pa.gov/agencies/education/resources/policies-acts-and-laws/basic-education-circulars-becs/purdons-statutes/home-education-program) and [Texas](https://tea.texas.gov/texas-schools/general-information/finding-a-school-for-your-child/home-schooling). Rules change, so go by your own state's page.

**We keep the records as you go.** Each tick on Today adds to your [School records](#/records): days, hours by subject and what was taught. Print it whenever you're asked. Also keep a folder with a few pages of real work from each month, dated. It's proof, and one day it will be a treasure.

This is a starting point and not legal advice.`,
	},
	{
		id: "state-tests",
		title: "If your state asks for a test",
		markdown: `Every state makes its own rules for learning at home. Check yours now, before you need it.

## The kinds of rules

- **No check.** Idaho says it does not regulate or monitor homeschooling.
- **A test every year.** North Carolina asks for a national test each year in grammar, reading, spelling and math. The family keeps the results.
- **A test in some grades.** Pennsylvania asks for reading and math results in Grades 3, 5 and 8, from the state test or an approved national one.
- **A test or something else.** New York asks for a check each year: a test or a written report on your child's progress. Ask the district when each is allowed.

These are examples, and rules change. Go by your own state's page.

## Find your own rule

1. Search for your state's name, "department of education" and "homeschool". Open the state's own site, not a company's.
2. Write down six things: which grades, which tests count, who may give the test, the date, who sees the score, and what happens if it is low.
3. If the page isn't clear, email the office named on it. Keep the answer.

## What test day is like

Many state tests are taken on a computer. An older South Dakota guide to Smarter Balanced, a test several states share, estimates 6 hours for Grades 3 to 5 and 6 and a half for Grades 6 to 8, math and English together. It has no time limit. Ask whether yours does, and how many days it takes.

The room and the adult may be new to your child, so visit first if you can. Ask what to bring, and whether paper and a calculator are allowed. On the day, eat breakfast and say one thing: "This shows us what to work on next."

## Practice, a little

From Grade 2, the weekly math mix is timed in weeks 9, 18, 27 and 36. Use a quiet table, a clock and no help. (If a clock upsets your child, turn timers off in Settings and those weeks are like the others.) Afterward, go over the misses together.

A week or two before a real test, do one free practice test, so the buttons and questions aren't new.

- [Smarter Balanced](https://smarterbalanced.org/our-system/students-and-families/samples/): practice tests for Grades 3 to 8 and high school, no login.
- [New York](https://www.nysedregents.org/ei/ei-math.html): past math questions, Grades 3 to 8, with scoring guides.
- [Texas](https://tea.texas.gov/data-reports/staar/staar-released-test-questions): past tests, online.
- [Massachusetts](https://www.doe.mass.edu/mcas/release.html): past questions by year.

If your state has its own practice test, use that one first.

## If the score is low

One test is a small part of a year. See which parts were low, and go back to those units. If your state acts on low scores, find out what comes next and do it early.

## Where this comes from

- [Idaho Department of Education, Homeschool](https://www.sde.idaho.gov/about-us/departments/school-choice/home-school/)
- [North Carolina, home school requirements](https://www.doa.nc.gov/divisions/non-public-education/home-schools/requirements-recommendations)
- [Pennsylvania, Home Education Program](https://www.pa.gov/agencies/education/resources/policies-acts-and-laws/basic-education-circulars-becs/purdons-statutes/home-education-program)
- [New York, Home Instruction questions and answers](https://www.nysed.gov/nonpublic-schools/home-instruction-questions-and-answers)
- [South Dakota, estimated testing times](https://doe.sd.gov/assessment/documents/16-ETimes.pdf)

All opened in December 2026.`,
	},
	{
		id: "school",
		title: "Going back to school",
		markdown: `Plans change, and a child can go back to school. Call the school as soon as you think it may happen. Ask for the office that enrolls new students, and say your child has been learning at home.

**Ask four things:**

1. What papers do you need from us?
2. Who decides the grade and the classes, and how?
3. Will there be a test? In what, and when?
4. What is the class working on now in math and in reading?

## How schools choose a grade

The school or the district usually decides, not you and not Playhouse. How they do it differs:

- **Texas** says districts may look at transcripts, what was taught, the child's work, or a test.
- **North Carolina** says the principal has the final word, and most often uses last year's test scores.
- **Indiana** leaves it to the school, which may go by age, by what the child can do, or by a test.
- **Maine** says the grade should fit what the child has achieved. Staff look at what was finished, talk with the parent, and test if they need to.

For a child of 5 or 6, age may settle it, so ask for the cut-off date.

## What to bring

- **The school's own list.** Often this is proof of your address, proof of who your child is, and vaccination records or an exemption.
- **Your [records from Playhouse](#/records).** They show days, hours, what was taught and how the checks went. Print one for each school year and write your child's full name on it. The long day-by-day list starts on its own page at the end. Leave it out unless they ask.
- **Five or six pieces of real work, with dates.** Two math pages that show the steps, one piece of writing from early in the year and one from now, and something from science or history. Choose work your child did alone.
- **A list of books** your child has read this year.
- **What your state gave you or asked for:** your notice, and any test scores.
- **Reports about extra help,** if your child has had an evaluation or a plan at school.

Playhouse isn't a school. What you print is your own record, not an official report card, and you marked the checks yourself. That is why the real work matters.

## What to say

Keep it to two minutes. Something like this, with your own facts:

"We've taught at home since last September, with a full Grade 4 course. The math and English follow the Common Core standards. They finished 9 of the math units and are secure with fractions. They're still working on long division. They read about 40 minutes a day. Here is the record, and here is some of their work. What else would help you place them?"

Say what is still hard. It helps the teacher, and it makes the rest easier to believe.

## If the grade seems wrong

Ask what they based it on, and show work that says something different. Ask if one subject can be changed and not the whole grade. If they say no, ask when they will look again, and who you can go to next.

## Before the first day

- Practice what the class is doing now, 20 minutes a day.
- Visit, meet the teacher, and find the bathroom and the lunch room.
- Try a few things that are new after home: working alone for 20 minutes, waiting for a turn, asking a teacher for help.
- If you gave a state or district notice that you teach at home, ask if they need to know you've stopped.

A child may be ahead in one thing and behind in another. That is true of children in every class.

**High school is different,** because there the classes count for credit. In Grade 8, read [After Grade 8](#/level/g8?at=after-grade-8) by the winter. If your child has already begun high school work at home, ask the school which credits it will take before you count on any.

## Where this comes from

- [Texas, enrollment in public school](https://tea2.tea.texas.gov/about-tea/contact-us/general-inquiry/enrollment-public-school)
- [North Carolina, home school to public school](https://www.doa.nc.gov/divisions/non-public-education/home-schools/faqs/home-public-transition)
- [Indiana, when the homeschooled child returns](https://www.in.gov/doe/students/homeschool-information/when-the-homeschooled-child-returns-to-public-school)
- [Maine, Title 20-A, section 5022](https://legislature.maine.gov/legis/statutes/20-a/title20-Asec5022.html)

All opened in December 2026. Your state may do it another way.`,
	},
	{
		id: "friends",
		title: "Friends, and you",
		markdown: `**Friends** don't happen by themselves at home, so put them in the week like a subject: a team, a club, a homeschool group, the library's programs, cousins, the park at half past three when school lets out. Aim for other children most weekdays.

**You** matter too. Share the teaching if you can. Another grown-up can take reading aloud, or all of science. Take a week off every six or so. The year is 36 weeks, so there are 16 to spare.

If you're running on empty, do the short day: math, reading, a walk. A short day done kindly beats a full day done angrily.`,
	},
	{
		id: "agent",
		title: "Making it fit your child",
		markdown: `The course is the same for everyone. Your version doesn't have to be.

If you use an AI assistant such as Claude, you can [connect it](#/connect) to Playhouse and ask in plain words: "Make this week's math about horses", "This is too easy, make it harder", "Give me another way to explain fractions", "What should we go back to?" It can change lessons, worksheets, games and pictures for your child only. Every change is listed on [Changes](#/changes), and you can undo any of them.

You don't need one. Everything here works without it.`,
	},
	{
		id: "words",
		title: "School words, in plain words",
		markdown: `- **Standard**: one line on the list of what a child should be able to do in a grade.
- **ELA**: English language arts: reading, writing, speaking, listening, grammar and vocabulary.
- **Phonics**: the link between letters and the sounds they stand for.
- **Decodable**: a word or book a child can read with the letter sounds they've been taught.
- **Fluency**: doing it smoothly and without much effort, in reading or in math facts.
- **Comprehension**: understanding what you read.
- **Mastery, or "secure"**: your child can do it alone, on different days, in more than one way.
- **Manipulatives**: things to move around while you think, such as counters, blocks and paper strips.
- **Assessment**: any way of finding out what a child knows. Watching counts.
- **Claim, evidence, reasoning**: say what you think, show what makes you think so, explain how one proves the other.
- **Teacher's edition**: the part of a lesson that's written for you.
- **Scope and sequence**: what gets taught, and in what order.`,
	},
]
