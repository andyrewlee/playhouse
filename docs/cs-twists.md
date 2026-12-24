# Computer science twists

Every lesson outside the computing units ends its "if it's easy" section with a **computer science twist**: an optional, harder version of the same skill that brings in one computer science or AI idea. It takes about 5 minutes, needs no screen, and uses things already on the table. A parent who wants more challenge, or a child who loves robots and codes, always finds it in the same place.

The twist stretches the lesson's own skill. It is not a separate computing lesson: the math or reading stays the point, and the computer science idea is the new way of looking at it. The computing units (K1 `c` lessons, K2 unit 9, K3 C01) teach those ideas directly and have no twist.

## Where it goes

A `## Computer science twist` section right after the level's extend section:

| Level | After |
| --- | --- |
| K1 | `## Extend` |
| K2 | `## If it's easy (extend)` |
| K3 | `## If she is ready for more` |

It changes only the teacher's edition. It adds no `PK.CS` tag, screen or check to the lesson's JSON: the K2 and K3 tests tie `PK.CS` to computing screens and check items, and the twist is optional.

## Shape

```markdown
## Computer science twist

*An optional harder version for a day she finds <the skill> easy. No screen needed. <One or two plain sentences: the computer science idea, and what she does with it here.> It builds toward CSTA K-2 standard 1A-AP-14: find and fix mistakes in a set of steps.*

### <Activity name> (5 min)

**You need:** <things from this lesson or the house>

<One paragraph: how to run it, with real numbers, letters or words from the lesson. Include one way she gets to be the one in charge, or a deliberate mistake for her to catch.>

> **Say:** “<what the grown-up says, one to three short sentences, ending in a question>”

**Look for:** <what success looks like, concretely>
```

`packages/content/tests/cs-twist.test.ts` checks the shape: the italic first line names a real CSTA Level 1A code or an AI4K12 big idea by its phrase below, there is exactly one `### ... (N min)` activity of 2 to 8 minutes, and `**You need:**`, `**Say:**` and `**Look for:**` are there. No em dashes.

At K1 and K2 write "It is an early step toward CSTA K-2 standard ..." (CSTA Level 1A is written for ages 5 to 7). Two ideas may be named when the activity really does both.

## The ideas to draw on

Use the idea that fits the lesson's skill, and spread them out: a unit should not be all robots.

| Code | Idea in plain words | Fits lessons about |
| --- | --- | --- |
| 1A-AP-08 | follow and write step-by-step instructions (algorithms) | routines, sequencing, story order, letter formation, directions |
| 1A-AP-09 | use symbols or numbers to stand for information (codes) | numerals, letters and sounds, tally marks, picture codes |
| 1A-AP-10 | sequences and simple loops (repeat until) | patterns, counting on, rhythm and syllables, repeated text |
| 1A-AP-11 | break a problem into small exact steps (decompose) | building words, multi-step stories, drawing shapes, retelling |
| 1A-AP-12 | plan what happens first, next, last and what should come out | writing, story planning, making things |
| 1A-AP-13 | say whose idea it was (give credit) | authors and illustrators, sharing ideas, research |
| 1A-AP-14 | find and fix a mistake in steps (debug) | any skill with a common mistake, checking work |
| 1A-AP-15 | tell the steps you took and the choices you made | explaining how you know, revising writing |
| 1A-DA-05 | store, find, change and delete information (data) | sorting, labels, word walls, lists |
| 1A-DA-06 | show the same data in different ways | counting and sorting, tally charts, comparing groups |
| 1A-DA-07 | find a pattern in a chart and predict | graphs, comparing, number patterns |
| 1A-CS-02 | name computer parts and what they do (input, output) | body and senses, tools, community helpers |
| 1A-CS-03 | describe what went wrong in clear words | troubleshooting, feelings words, asking for help |
| 1A-NI-04 | passwords: secret words that protect things | secret words, rhymes, letter names, safety |
| 1A-IC-16 | how life changed before and after a new technology | community helpers, history, nonfiction |
| 1A-IC-17 | be kind and careful with others online | friendship, manners, taking turns |
| 1A-IC-18 | keep login secrets private and log off | privacy, safety, people who help |
| AI4K12 | "computers perceive the world using sensors" | senses, observing, describing |
| AI4K12 | "computers keep a picture of the world and use it to reason" | maps, sorting rules, if-then reasoning |
| AI4K12 | "computers can learn from data" | sorting by features, examples, categories |
| AI4K12 | "computers need many kinds of knowledge to talk with people" | conversation, guessing the next word, rhymes |
| AI4K12 | "AI can help or harm people" | checking answers, fairness, asking a grown-up |

## Rules

- Same skill, harder: use the lesson's own numbers, letters, words and materials, one step past the main lesson.
- Hands-on and no screen. A "robot" or "computer" is played by the grown-up, a toy or the child.
- A robot or computer is a machine that follows steps and makes guesses. Never say or suggest it is alive, has feelings or is always right. A grown-up or the child checks its work.
- In K3 foundations lessons, anything she reads herself uses only the decodable words for that unit (content/k3/FORMAT.md).
- Write to the parent warmly and plainly, in the lesson's own voice ("she" in K3; follow the lesson in K1 and K2).
- No em dashes, no new standards codes, no links.
