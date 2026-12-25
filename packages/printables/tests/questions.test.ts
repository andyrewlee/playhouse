import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import PDFDocument from "pdfkit"
import type { CheckItem, CourseLevel } from "@playhouse/curriculum"
import {
	REPO_ROOT,
	courseComputingWords,
	courseMilestones,
	isMasteryRule,
	lessonsInOrder,
	loadCourse,
	renderCourseLevelGuide,
	renderCourseTeachersEdition,
} from "../src/course"
import { computingWordCards, finish, renderChecklist, renderLevelFlashcards } from "../src/pack"
import { createDoc } from "../src/page"
import {
	QUESTION_LABELS,
	askedQuestions,
	cardRows,
	drawQuestions,
	isQuestionsHeading,
	lessonQuestions,
	questionCard,
	questionParts,
} from "../src/questions"
import { Flow } from "../src/teacher"
import { fixtureCourse } from "./course-fixture"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

/** Every string drawn while `run` runs, from any pdfkit document but the measuring ones. */
async function drawnText<T>(run: () => Promise<T>): Promise<{ result: T; text: string[] }> {
	const proto = PDFDocument.prototype as unknown as { text: (...a: unknown[]) => unknown }
	const orig = proto.text
	const text: string[] = []
	proto.text = function (this: { info?: { Title?: string } }, t: unknown, ...rest: unknown[]) {
		// Flow.heightOf measures on scratch documents titled "measure"; those pages are never printed.
		if (typeof t === "string" && t.trim() && this.info?.Title !== "measure") text.push(t)
		return orig.call(this, t, ...rest)
	}
	try {
		return { result: await run(), text }
	} finally {
		proto.text = orig
	}
}

const QA = [
	"- **Warm-up:** Ask {{child_name}} to count.",
	'- **Ask, don\'t tell:** "What comes after 12? How do you know?" Then "How do you know?" again.',
	"  More on the same line.",
	"- **If your child is stuck:** Count up together.",
	'- **When they get it right:** Ask "How do you know?"',
	"- **Come back to it:** Next week.",
].join("\n")

describe("questions to ask: parsing", () => {
	test("the five labelled parts, continuation lines joined", () => {
		const parts = questionParts(QA)
		expect(parts.map((p) => p.label)).toEqual([...QUESTION_LABELS])
		expect(parts[1]!.text).toContain("More on the same line.")
	})

	test("unlabelled lines and paragraphs are kept", () => {
		expect(questionParts("Just ask why.\n- one\n- **Extra idea:** two")).toEqual([
			{ label: "", text: "Just ask why." },
			{ label: "", text: "one" },
			{ label: "Extra idea", text: "two" },
		])
	})

	test("the heading test and the quoted questions", () => {
		expect(isQuestionsHeading("Questions to ask")).toBe(true)
		expect(isQuestionsHeading("Check for understanding")).toBe(false)
		// Lesson-specific questions come before the short all-purpose ones.
		expect(
			askedQuestions('"How do you know?" and "What comes after twelve, do you think?"'),
		).toEqual(["What comes after twelve, do you think?", "How do you know?"])
		expect(askedQuestions("Say “Look here.”")).toEqual(["Look here."])
		expect(askedQuestions("No quotes at all.")).toEqual(["No quotes at all."])
	})

	test("a lesson's questions fill in the child's name", async () => {
		const { course } = await fixtureCourse()
		const lesson = course.levels[1]!.units[0]!.lessons[0]!
		expect(lessonQuestions(lesson, "Mia")[0]!.text).toContain("Mia")
		expect(lessonQuestions(lesson)[0]!.text).toContain("your child")
		expect(lessonQuestions({ ...lesson, teacherEdition: [] })).toEqual([])
	})
})

describe("questions to ask: in the books", () => {
	test("a box with every part, kept on one page", async () => {
		const { text } = await drawnText(async () => {
			const f = new Flow("t", "t")
			f.newPage()
			f.y = 600 // not enough room left: the box moves to a new page whole
			drawQuestions(f, questionParts(QA))
			expect(f.pageCount).toBe(2)
			return f.finish()
		})
		for (const label of QUESTION_LABELS) expect(text).toContain(label)
		expect(text).toContain("Questions to ask")
	})

	test("the unit card fits one page and lists each lesson's ask questions", async () => {
		const { course } = await fixtureCourse()
		const unit = course.levels[1]!.units[0]!
		const lessons = lessonsInOrder(unit)
		const rows = cardRows(lessons, 3)
		expect(rows.map((r) => r.lesson)).toEqual(["1. Lesson 1 title", "2. Lesson 2 title"])
		expect(rows[0]!.ask[0]).toBe("What letter do you think comes after 1?")
		const f = new Flow("t", "t")
		expect(questionCard(f, unit, lessons)).toBe(true)
		expect(f.pageCount).toBe(1)
		expect(
			questionCard(
				new Flow("t", "t"),
				unit,
				lessons.map((l) => ({ ...l, teacherEdition: [] })),
			),
		).toBe(false)
	})

	test("a long unit still gets a one-page card", () => {
		const base = loadCourse()
			.levels.flatMap((l) => l.units)
			.sort((a, b) => b.lessons.length - a.lessons.length)[0]
		if (!base) return // no course built
		const f = new Flow("t", "t")
		questionCard(f, base, lessonsInOrder(base))
		expect(f.pageCount).toBe(1)
	})

	test("the unit teacher's edition has the card and each lesson's questions, once", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const k3 = course.levels[1]!
		const { text } = await drawnText(() =>
			renderCourseTeachersEdition(k3, k3.units[0]!, { repoRoot }),
		)
		expect(text).toContain("Questions to ask: Unit 1")
		// One box per lesson, drawn from the section (not repeated as a plain section heading).
		expect(text.filter((t) => t === "Questions to ask")).toHaveLength(2)
		expect(text.filter((t) => t === "Come back to it")).toHaveLength(2 + 1) // two lessons + the card's routine
	})

	test("the level guide has every lesson's questions, unit by unit", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const { text } = await drawnText(() => renderCourseLevelGuide(course.levels[1]!, { repoRoot }))
		expect(text).toContain("Questions to ask, lesson by lesson")
		expect(text).toContain("Unit 1: Letters Warm-Up")
		expect(text.some((t) => t.startsWith("Lesson 1: Lesson 1 title"))).toBe(true)
		expect(text.some((t) => t.startsWith("Lesson 2: Lesson 2 title"))).toBe(true)
	})

	test("the real course: every lesson has all five parts", () => {
		const lessons = loadCourse().levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
		const short = lessons.filter((l) => {
			const labels = lessonQuestions(l).map((p) => p.label)
			return QUESTION_LABELS.some((q) => !labels.includes(q))
		})
		expect(short.map((l) => l.id)).toEqual([])
	})
})

describe("checklist and flashcards for the new units", () => {
	const check = (id: string, milestone: string, standards: string[]): CheckItem => ({
		id,
		prompt: "p",
		lookFor: "l",
		ifNotYet: "n",
		standards,
		milestone,
	})

	test("a shared scoring rule is not a skill: the lessons' goals are used", async () => {
		const { course } = await fixtureCourse()
		const k3 = course.levels[1]!
		const rule = "Secure (mastered): 3 or more of 4 points, with no item at 0."
		expect(isMasteryRule(rule)).toBe(true)
		expect(isMasteryRule("Counts to 20 by ones")).toBe(false)
		const unit = {
			...k3.units[0]!,
			checks: [check("a", rule, ["RF.K.1.d"]), check("b", rule, ["K.CC.A.1"])],
		}
		const ms = courseMilestones({ ...k3, units: [unit] })
		expect(ms[0]!.id).toBe("k3-f01-l01")
		expect(ms.some((m) => /secure/i.test(m.skill))).toBe(false)
	})

	test("computing milestones sit under one heading", async () => {
		const { course } = await fixtureCourse()
		const k3 = course.levels[1]!
		const unit = {
			...k3.units[0]!,
			checks: [
				check("a", "Gives steps in order", ["PK.CS", "K.G.A.1"]),
				check("b", "Names letters", ["RF.K.1.d"]),
			],
		}
		const ms = courseMilestones({ ...k3, units: [unit] })
		expect(ms.map((m) => [m.skill, m.area])).toEqual([
			["Gives steps in order", "world"],
			["Names letters", "literacy"],
		])
	})

	test("the real course: every unit, the new ones too, has checklist entries", async () => {
		const course = loadCourse()
		for (const level of course.levels) {
			const ms = courseMilestones(level)
			for (const u of level.units)
				expect(ms.some((m) => m.check.startsWith(`Unit ${u.number}:`))).toBe(true)
			// Grades 1 to 5 carry computer science in lesson twists, not PK.CS checks.
			if (!level.id.startsWith("g"))
				expect(ms.some((m) => m.standards.includes("PK.CS") && m.area === "world")).toBe(true)
			const pdf = await renderChecklist({
				id: level.id,
				name: level.name,
				ages: level.ages,
				summary: "",
				units: [],
				milestones: ms,
			} as never)
			expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
		}
	}, 60_000)

	test("computer words come from the computing lessons' vocabulary", async () => {
		const { course } = await fixtureCourse()
		const k3: CourseLevel = course.levels[1]!
		const unit = k3.units[0]!
		const cs = {
			...unit.lessons[0]!,
			standards: ["PK.CS"],
			vocabulary: ["bug, debug", "repeat (loop)", "robot / computer", "teddy"],
		}
		const other = { ...unit.lessons[1]!, vocabulary: ["test"] }
		expect(courseComputingWords({ ...k3, units: [{ ...unit, lessons: [cs, other] }] })).toEqual([
			"bug",
			"debug",
			"repeat",
			"robot",
			"computer",
		])
		const real = loadCourse().levels
		for (const level of real.filter((l) => !l.id.startsWith("g")))
			expect(courseComputingWords(level).length).toBeGreaterThan(0)
	})

	test("flashcards add a page of computer words", async () => {
		const doc = createDoc("cards")
		const pages: number[] = []
		doc.on("pageAdded", () => pages.push(1))
		expect(
			computingWordCards({ doc, level: "k2", seed: "s", label: "K2" }, [
				"step",
				"bug",
				"robot",
				"loop",
				"repeat",
				"if",
				"then",
			]),
		).toBe(2)
		await finish(doc)
		expect(pages.length).toBe(2)
		const { text } = await drawnText(() =>
			renderLevelFlashcards(
				{ id: "k2", name: "K2", ages: "", summary: "", units: [], milestones: [] } as never,
				undefined,
				[],
				["robot"],
			),
		)
		expect(text).toContain("Computer words")
	})
})

/** A Python that has reportlab: this computer's, or one uv puts together. Without either, the two tests below are skipped. */
const PYTHON = QUICK
	? undefined
	: [["python3"], ["uv", "run", "-q", "--no-project", "--with", "reportlab==5.0.0", "python"]].find(
			([cmd, ...args]) =>
				spawnSync(cmd!, [...args, "-I", "-c", "import reportlab"], { encoding: "utf8" }).status ===
				0,
		)

describe("K3 render.py draws every worksheet as committed", () => {
	const script = join(REPO_ROOT, "content", "k3", "tools", "test_render.py")
	test.skipIf(QUICK || !PYTHON)(
		"tools/test_render.py passes",
		() => {
			const r = spawnSync(PYTHON![0]!, [...PYTHON!.slice(1), "-I", script], {
				encoding: "utf8",
				cwd: join(REPO_ROOT, "content", "k3"),
			})
			expect(`${r.stdout}${r.stderr}`).toContain("OK")
			expect(r.status).toBe(0)
		},
		120_000,
	)
})

describe("Grade 1 to 8 render.py draws every worksheet as committed", () => {
	const script = join(REPO_ROOT, "tools", "worksheets", "test_render.py")
	test.skipIf(QUICK || !PYTHON)(
		"tools/worksheets/test_render.py passes",
		() => {
			const r = spawnSync(PYTHON![0]!, [...PYTHON!.slice(1), "-I", script], {
				encoding: "utf8",
				cwd: REPO_ROOT,
			})
			expect(`${r.stdout}${r.stderr}`).toContain("OK")
			expect(r.status).toBe(0)
		},
		600_000,
	)
})

describe("checks.py draws every page a child works on alone in a check as committed", () => {
	const script = join(REPO_ROOT, "tools", "worksheets", "test_checks.py")
	test.skipIf(QUICK || !PYTHON)(
		"tools/worksheets/test_checks.py passes",
		() => {
			const r = spawnSync(PYTHON![0]!, [...PYTHON!.slice(1), "-I", script], {
				encoding: "utf8",
				cwd: REPO_ROOT,
			})
			expect(`${r.stdout}${r.stderr}`).toContain("OK")
			expect(r.status).toBe(0)
		},
		120_000,
	)
})

describe("cards.py draws every lesson's cards to cut as committed, with the lesson's own words", () => {
	const script = join(REPO_ROOT, "tools", "worksheets", "test_cards.py")
	test.skipIf(QUICK || !PYTHON)(
		"tools/worksheets/test_cards.py passes",
		() => {
			const r = spawnSync(PYTHON![0]!, [...PYTHON!.slice(1), "-I", script], {
				encoding: "utf8",
				cwd: REPO_ROOT,
			})
			expect(`${r.stdout}${r.stderr}`).toContain("OK")
			expect(r.status).toBe(0)
		},
		600_000,
	)
})
