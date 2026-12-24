# Where the standards come from

Every lesson, check, activity and printable names the standards it teaches. This page says where the
wording of those standards comes from, how it is kept exact, and how to refresh it.

## Common Core, Kindergarten to Grade 8

**Source:** Common Core State Standards for English Language Arts & Literacy in History/Social Studies,
Science, and Technical Subjects, and for Mathematics. National Governors Association Center for Best
Practices and Council of Chief State School Officers, 2010. Copied from each grade and domain page of
https://www.thecorestandards.org/ on 2026-12-21 (97 pages: Math K to 8 by domain, ELA K to 8 by strand,
and the Grades 6 to 8 pages for literacy in history/social studies, science and technical subjects).

**File:** `packages/curriculum/src/ccss-official.json`, read through `packages/curriculum/src/official.ts`
(`import { officialText } from "@playhouse/curriculum/official"`). 1,076 entries: 954 codes a lesson can name
(items with no lettered items under them) and 122 stems (a stem such as `RF.1.2` is taught through its
lettered items `RF.1.2.a` to `RF.1.2.d`, so lessons name the items). Also the pages' footnotes, which hold
domain-wide limits such as "Grade 3 expectations in this domain are limited to fractions with denominators
2, 3, 4, 6, and 8."

**What was changed from the pages, and nothing else:**
- Footnote numbers after a word ("problems1") are removed; the footnotes themselves are kept.
- The asterisk on some Language standards (skills that need attention in later grades) is kept as
  `progressive: true` instead of in the text.
- Exponents are written as superscripts (10², x³).
- A missing space after a slash or comma is restored.

**Codes** are written in the program's long form: ELA `RF.1.2.c`, Math with its cluster letter
`K.CC.B.4.a`, literacy band codes `RH.6-8.7`, `RST.6-8.3`, `WHST.6-8.2.a`.

## Two wordings for each standard

- **The official wording** (`officialText(code)`): exactly as above. For a lettered item it is the stem
  and the item together, so it reads as a whole sentence.
- **The parent wording** (`text` in `standards.ts` and `standards-g1.ts` to `standards-g8.ts`): shorter
  and plainer, for a parent at the kitchen table. It must keep every requirement of the official text
  (record it with a drawing or equation, explain the reasoning, justify the conclusion). It may keep a
  grade limit that the official footnotes set (whole numbers up to 1,000,000 in Grade 4; Grade 3 fractions
  with denominators 2, 3, 4, 6 and 8).

Where parents see a lesson, they see both: the lessons app shows the parent wording with the official
wording folded under it, the teacher's edition PDF prints the official wording after the parent wording,
and the parent-agent server (`get_lesson`) returns both as `standardsWording`.

The app does not bundle the official text. The content build puts the wording of each level's codes into
that level's part (`level-<id>.json`, field `official`), which the app loads with the level.

## Pre-K

Common Core has no pre-K standards. K1 and K2 follow the **New York State Prekindergarten Early Learning
Standards** (2019), from NYSED's resource guide
https://www.nysed.gov/sites/default/files/programs/early-learning/pk-standards-resource-web-revised-2021.pdf,
in `packages/curriculum/src/prek.ts`. New York wrote them to lead into its Kindergarten standards, so each
pre-K goal names the Common Core Kindergarten standard it grows into.

The document's title is *Resource Guides for School Success: The Prekindergarten Early Learning Standards*
(NYSED, 2019; revised web edition 2021). The descriptions in `prek.ts` are short plain wordings checked
against that document on 2026-12-21; ten were corrected where they had copied a Common Core Kindergarten
standard instead (for example PK.ELAL.21, "Identifies the speaker", and PK.ELAL.16, "Creates a response to a
text, author, or personal experience"). The document's lettered indicators are folded into their standard,
so PK.MATH.3 covers 3a and 3b.

## Science and social studies

Science follows the performance expectations of the Next Generation Science Standards (`standards-science.ts`), and history, geography, civics and economics follow the C3 Framework's indicators (`standards-social.ts`). Both are stored by code, with Playhouse's own plain wording and not the official text, so a parent can look the code up at the source. Neither set's publishers took part in Playhouse or endorse it. The C3 Framework says how to think and not which events to teach, so the topics in [science-history-plan.md](science-history-plan.md) are Playhouse's choice.

## Checks

- `packages/curriculum/tests/official.test.ts`: the data is clean and complete; every code in the
  program's lists is an official code a lesson can name; every official code is in the lists.
- `packages/content/tests/official-coverage.test.ts`: every code a lesson or check names is official (or
  a program code: `MP1` to `MP8`, `PK.*`); lessons name codes of their own grade; every official code is
  taught by at least one lesson of its grade.

Both run in `bun run verify`. The Grades 6 to 8 literacy codes (RH, RST, WHST) cover a band of grades, so a
lesson in Grade 6, 7 or 8 can name them and any one of those grades counts as teaching them. Grade 6 teaches
RH in `g6-r03`, Grade 7 teaches RST in `g7-r03`, and Grade 8 teaches WHST in `g8-w04`.

## Refreshing the text

The official standards have not changed since 2010, so this should rarely be needed. To check, fetch the
pages again, compare each entry's text with `ccss-official.json`, and fix only real differences, keeping
the changes listed above. Then run `bun run verify`.
