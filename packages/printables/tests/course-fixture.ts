import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import PDFDocument from "pdfkit"
import type {
	CheckItem,
	Course,
	CourseLesson,
	CourseLevel,
	CourseUnit,
} from "@playhouse/curriculum"

/** A tiny PDF with `pages` pages, each saying its name, so merge order can be checked. */
export async function tinyPdf(name: string, pages: number): Promise<Buffer> {
	const doc = new PDFDocument({ size: "LETTER", autoFirstPage: false })
	const chunks: Buffer[] = []
	doc.on("data", (c: Buffer) => chunks.push(c))
	const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))))
	for (let i = 1; i <= pages; i++) {
		doc.addPage()
		doc.fontSize(24).text(`${name} page ${i}`, 72, 72)
	}
	doc.end()
	return done
}

const check = (id: string, standards: string[]): CheckItem => ({
	id,
	prompt: "Show the card b. Ask: what letter is this?",
	lookFor: "Says b within 3 seconds.",
	ifNotYet: "Play Memory with 3 letters for a week, then check again.",
	standards,
})

const TE = `## Purpose
This lesson reviews letter names for {{child_name}}. It is **short** and *friendly*.

## Teaching script
### Step 1. Warm up (2 min)
**Do:** Sing the ABCs while you point.

> **Say:** "Let's sing the ABCs. Sing with me."
> - Point to each letter.
> - Slow down on L-M-N-O-P.

**Say: "Find the letter b."**

1. Show the card.
2. Wait 3 seconds.
   - If {{child_name}} names it, nod.
3. Move on.

- [ ] Cards cut
- [x] Chart up

| Step | Minutes | What |
|---|---|---|
| Warm up | 2 | ABC song |
| Check | 3 | Letter cards |

\`\`\`json
{"ignored": true}
\`\`\`
`

/** A lesson's "Questions to ask", the five parts as the level teams write them. */
export const questions = (n: number) =>
	[
		`- **Warm-up:** Hold up card ${n} and ask {{child_name}} to name it.`,
		`- **Ask, don't tell:** "What letter do you think comes after ${n}?" Then Teddy: "Teddy says it is d. Is Teddy right?"`,
		'- **If your child is stuck:** Offer two cards: "Is it this one or this one?"',
		'- **When they get it right:** Ask "How do you know?" Then find it on a cereal box.',
		"- **Come back to it:** Two days later, at lunch, ask again.",
	].join("\n")

function lesson(
	unitId: string,
	order: number,
	pdf: string | null,
	extra: Partial<CourseLesson> = {},
): CourseLesson {
	return {
		id: `${unitId}-l0${order}`,
		level: "k3",
		unitId,
		week: 1,
		order,
		title: `Lesson ${order} title`,
		strand: "literacy",
		standards: order === 1 ? ["RF.K.1.d"] : ["K.CC.A.1", "MP.1"],
		foundations: ["ELOF P-LIT 6"],
		objective: "She names uppercase and lowercase letters.",
		objectiveChild: "I can name letters.",
		durationMin: 15,
		sessions: 2,
		materials: ["Letter cards", "Alphabet chart"],
		manipulatives: ["k3-letter-cards"],
		vocabulary: ["letter", "uppercase"],
		review: [],
		prerequisites: [],
		teacherEdition: [
			{ heading: "Teacher's notes", markdown: TE },
			{ heading: "Questions to ask", markdown: questions(order) },
			{ heading: "Check for understanding", markdown: "Show **b**. Look for: *b*." },
		],
		printablePdfs: pdf ? [pdf] : [],
		checks: [check(`${unitId}-l0${order}-c1`, ["RF.K.1.d"])],
		source: `content/k3/${unitId}.md`,
		...extra,
	}
}

/**
 * A small course: K1 with no units, K3 with one unit of two lessons whose student pages are real
 * PDFs in a temp "repo" (plus one missing file), so the TE, guide and bundle can all be exercised.
 */
export async function fixtureCourse(): Promise<{
	course: Course
	repoRoot: string
	coursePath: string
}> {
	const repoRoot = mkdtempSync(join(tmpdir(), "playhouse-course-"))
	writeFileSync(join(repoRoot, "a.pdf"), await tinyPdf("lesson-1", 2))
	writeFileSync(join(repoRoot, "b.pdf"), await tinyPdf("lesson-2", 1))
	writeFileSync(join(repoRoot, "m.pdf"), await tinyPdf("manipulative", 3))
	writeFileSync(join(repoRoot, "bad.pdf"), "not a pdf")
	const unitId = "k3-f01"
	// Lessons listed out of order on purpose: the bundle and TE go by `order`.
	const unit: CourseUnit = {
		id: unitId,
		level: "k3",
		number: 1,
		title: "Letters Warm-Up",
		theme: "Phonics",
		weeks: [1, 2],
		guide: [{ heading: "Overview", markdown: "Review letters and sounds with {{child_name}}." }],
		activities: [
			{ heading: "Letter hunt", markdown: "**Materials:** a cereal box.\n\nCircle every b." },
		],
		checks: [check("k3-f01-check-1", ["RF.K.1.d"]), check("k3-f01-check-2", ["K.CC.A.1"])],
		manipulativePdfs: ["m.pdf", "missing.pdf"],
		lessons: [lesson(unitId, 2, "b.pdf", { strand: "math" }), lesson(unitId, 1, "a.pdf")],
	}
	unit.lessons[1]!.printablePdfs.push("bad.pdf")
	const k1: CourseLevel = {
		id: "k1",
		name: "Playhouse",
		ages: "3 to 4",
		summary: "",
		guide: [],
		units: [],
		readiness: [],
	}
	const k3: CourseLevel = {
		id: "k3",
		name: "Ready for K",
		ages: "5 to 6",
		summary: "Every standard for {{child_name}}.",
		guide: [
			{ heading: "A typical day", markdown: "- **Read-aloud** every day\n- Math 4 days a week" },
		],
		units: [unit],
		readiness: [check("k3-ready-1", ["K.CC.A.1"])],
	}
	const course: Course = { generatedAt: "2026-11-30T00:00:00Z", levels: [k1, k3] }
	const coursePath = join(repoRoot, "course.json")
	writeFileSync(coursePath, JSON.stringify(course))
	return { course, repoRoot, coursePath }
}
