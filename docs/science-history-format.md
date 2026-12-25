# Science and history lessons: format and writer guide

How to write a science (S) or history (H) lesson, Kindergarten to Grade 8. Read [content-format.md](content-format.md) (the files), [lesson-quality.md](lesson-quality.md) (what good looks like) and [screen-types.md](screen-types.md) (the screens) first. What each lesson teaches is in [science-history-plan.md](science-history-plan.md).

## Who teaches it

A parent who wants a lot for their child and has no teaching background. They may not remember, or never have learned, why the moon changes shape or what the Magna Carta was. So every lesson teaches the parent first, in plain words, and then tells them exactly what to do and say. Explain a term the first time it appears. Never write "as you know".

Call the learner "your child" and "they". Short sentences. No em dashes.

## The shape of a lesson

Three days in Grades 1 to 8, two in Kindergarten. The order is on purpose: children guess and look before anyone explains, read to find out more, then bring it back from memory.

1. **Day 1: Explore.** Start with a puzzle they can see or hold. They say what they think will happen, try it, and write or draw what did. Don't explain yet.
2. **Day 2: Read and explain** (Grades 1 to 8). Read the passage together, link it to Day 1, and name the ideas.
3. **Day 3: Show what you know** (Day 2 in Kindergarten). Close the book and bring it back from memory, then use it on something new. This is the printed page.

`sessions` is 3 (2 in Kindergarten). `durationMin` is one day: 15 to 20 in Kindergarten, 20 to 25 in Grades 1 and 2, 30 to 40 in Grades 3 to 5, 40 to 50 in Grades 6 to 8.

## The teacher's edition

`# Title`, then these `##` sections in this order:

1. **Purpose**: what your child will understand and be able to do. Two or three sentences.
2. **Understand it first**: for the parent alone. 150 to 300 words that teach the idea itself, as you would to a smart friend, with one everyday comparison or worked example, then a paragraph starting `**What many adults get wrong:**`. It goes further than the child's lesson, so the parent can handle a "why?".
3. **Prep**: a short list, with the time it takes. Household things only.
4. **Questions to ask**: a list with the five parts, each starting with its label in bold: `**Warm-up:**`, `**Ask, don't tell:**`, `**If your child is stuck:**`, `**When they get it right:**`, `**Come back to it:**`. Real questions: "How do you know?", "What do you think will happen?", "Why ...?", "What if ...?", "Show me".
5. **Day 1: Explore**: 4 to 6 steps, each `### Step N. Part: what (M min)` with **Do:**, **Say:** and **Your child:** (what they really tend to say, wrong answers too, and what to say back). Step 1 is a hook, never a review. One step has them predict before they see. The last step has them record it: a drawing with labels, a table, a sentence.
6. **Reading passage**: an original text, true in every detail, that teaches something new and is worth reading for itself. Kindergarten 80 to 150 words (read aloud), Grade 1 120 to 220, Grade 2 180 to 300, Grades 3 to 5 300 to 500, Grades 6 to 8 450 to 750.
7. **Day 2: Read and explain** (Grades 1 to 8): 3 to 5 steps in the same form. Include one short piece of writing: a sentence in Grade 1, a paragraph with evidence by Grade 4, a claim with evidence and reasoning in Grades 6 to 8.
8. **Day 3: Show what you know** (`Day 2: Show what you know` in Kindergarten): one sentence on how to run it, then 6 to 8 numbered problems (4 to 6 in Kindergarten) that start with remembering and end with a new situation, then `**Answer key:** 1. ... 2. ...`. At least one asks for a drawing or a written reason. Never answerable only by looking at the passage wording.
9. **If your child needs more support**: 2 or 3 concrete changes.
10. **If your child is ready for more**: 2 or 3 real stretches, one of them open-ended.
11. **Common mistakes and fixes**: 2 to 4. The wrong idea in bold, why children believe it, and something to see or do that changes their mind.
12. **Quick check**: 3 to 5 numbered items with `**Answer:**`, then `**Mastery:** N of M correct ...` where M is the number of items (a bonus starts `N. Bonus:` and isn't counted), and what to do if not yet.
13. **Hands-on activities**: 1 or 2 `###` activities with the minutes in the heading, **You need:** and how to play. One is a real game: turns, a choice that matters, a way to win.
14. **Connect to life**: a short paragraph.
15. **Sources**: 2 to 4 lines, `- Name of the page or book, publisher, URL`: where the facts can be checked. Use museums, national archives, universities, science agencies and encyclopedias. Only list a page you have opened or found in a search in this session, and that supports the lesson.

Budget, not counting the passage: about 1,600 words in Kindergarten to Grade 2, 2,000 in Grades 3 to 5, 2,400 in Grades 6 to 8.

There is no computer science twist in S and H lessons.

## The lesson's JSON

As in [elementary-format.md](elementary-format.md), with these differences:

- `strand`: `"science"` or `"history"`. `domain`: `"Science"` for S, and `"History"`, `"Geography"`, `"Civics"` or `"Economics"` for H, whichever the lesson is most about.
- `standards`: the lesson's codes from the plan, all of them. You may add one Common Core reading, writing or speaking code of the grade that the lesson truly teaches, never more than one, and math practice codes are not used.
- `checks`: 2 or 3, ids `<lesson id>-c1` and on. Together they check every science or history code the lesson has.
- `prerequisites`: 1 or 2 earlier lesson ids: the lesson before it in the unit, or for lesson 1 an earlier science or history lesson, or a math or reading lesson it uses.
- `printablePdfs`: `["printables/lessons/<id>.pdf"]`, and `printableSpec.worksheets` with one numbered item for each Day 3 problem, in order. A lesson about naming parts or places can also have a picture or map to label ([architecture.md](architecture.md) says how).
- `interactive`: `screenMin` 5 to 8, starts with `show`, at least 5 scored screens, ends with `done`. This is recall practice that comes back in the spaced review, so ask about ideas ("Which one would fall first?"), not about wording. Wrong choices are the mistakes children really make. Two hints each, the narrower question first. Every screen makes sense alone, weeks later.

## The unit's files

Same files and rules as Grades 1 to 5 (`unit.json`, `unit-overview.md`, `check.md`, `activities.md`), plus `parent-guide.md` (below). `number` is 60 for s01, 61 for s02, 70 for h01 and so on. `theme` starts with the unit's big question. `activities.md` has 2 or 3 activities, and the last is the **unit project**: something your child makes over 2 or 3 days and shows to someone, with a simple 3-row table of what good work looks like.

## The parent guide

Every unit, in every subject, has `parent-guide.md`, listed first in `unit.json`'s `guide` as `{ "heading": "Learn it yourself first", "file": "parent-guide.md", "nest": true }`. It takes about 5 minutes to read the night before the unit starts:

```markdown
# Learn it yourself first

<2 or 3 sentences: what this unit is really about and why it is worth your evening.>

## The big idea in plain words
## See it worked
## Words you'll hear
## What children get wrong, and why
## Try it yourself
## Where this fits
```

- **The big idea in plain words**: 200 to 350 words, from the ground up, for someone who last saw this at school or never did.
- **See it worked**: one or two examples from start to finish, with the thinking said out loud.
- **Words you'll hear**: 5 to 9 bullets, `- **word**: meaning`, for the parent. Include any teaching term the lessons use.
- **What children get wrong, and why**: 3 bullets. The wrong idea makes sense to a child; say why.
- **When your child does it another way** (math guides only, where it helps; the guide may then run to 1,200 words): other right methods, ones that only look right, and a quick way to tell them apart.
- **What a good answer sounds like** (English guides only; the guide may then run to 1,200 words): a child's real answer or sentence shown as good, nearly and not yet, with what to say next, and in writing units how to mark a piece.
- **Try it yourself**: 3 numbered questions, then `**Answers:**`.
- **Where this fits**: 2 or 3 sentences. What came before, what it leads to, and what to do if the earlier part is shaky.

550 to 900 words. Warm, plain and never talking down.

## Getting the facts right

- Check every date, number, name and claim against a source you opened. If you can't confirm it, leave it out.
- **Never invent a quotation.** Quote only words you found in a source, and name it. When an old text is hard, write it "in today's words" and say so.
- Use invented children in stories freely, but never invent facts about a real person or put words in their mouth.
- Say what isn't known. "Historians aren't sure" is a good sentence.

### Science

- Every investigation really works with household things and is safe. If an adult must do a step (heat, sharp tools, chemicals), say so in the step, in bold: `**Adult only:**`. Never look at the sun. Never mix cleaning products, taste unknown things or use mains electricity.
- Say what usually happens and what to do when it doesn't. A surprising result is a result: "What could have made that happen?"
- Change one thing at a time, and let the child decide what to measure.
- Teach evolution, the age of the Earth and climate change as scientists understand them, plainly and without arguing.

### History and civics

- Tell the truth at the child's age. Slavery, conquest, removal and genocide are named as what they were, without graphic detail. Never make them a game, a simulation or a role play. No child acts as an enslaved person, a slaveholder or a victim.
- People did things; things didn't just happen. Say "enslaved people", not "slaves". Name Native nations, and speak of them in the present too.
- More than one point of view, with the evidence for each. Religions are described as "Muslims believe", "Christians believe".
- Nothing partisan. Present today's arguments the way the people who hold them would, and let the child reason.
