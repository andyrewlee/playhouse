import { describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFDocument } from "pdf-lib"
import {
	GRADE_STANDARDS,
	LEVEL_IDS,
	type CourseLevel,
	type LevelId,
	type PrintableSpec,
} from "@playhouse/curriculum"
import { bundleSources, bundleUnit, studentPagesName } from "../src/bundle"
import {
	coverageIndex,
	levelStandards,
	lessonsInOrder,
	loadCourse,
	renderCourseLevelGuide,
	renderCourseTeachersEdition,
	standardText,
} from "../src/course"
import { fillPlaceholders, parseBlocks, parseInline, plain } from "../src/markdown"
import { finish } from "../src/pack"
import { CHILD_MIN_PT, PARENT_MIN_PT, createDoc } from "../src/page"
import { parsePrintArgs, printCourse } from "../src/print"
import { renderSpec } from "../src/renderers"
import { COUNTABLE, RECOLORABLE } from "../src/util"
import { fixtureCourse } from "./course-fixture"
import { ALL_MANIPULATIVES, ALL_SPECS, CUSTOM_MANIPULATIVES } from "./fixture"

const isPdf = (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-"
const pages = async (b: Buffer | Uint8Array) => (await PDFDocument.load(b)).getPageCount()

describe("markdown", () => {
	test("blocks: headings, say, quote, lists, table, data fences skipped", () => {
		const blocks = parseBlocks(
			[
				"## Purpose",
				"Some **bold** text",
				"continues here.",
				"",
				'**Say: "Find b."**',
				"",
				'> **Say:** "Sing with me."',
				"> - point",
				"",
				"> A plain quote.",
				"",
				"1. one",
				"2. two",
				"   - nested",
				"",
				"- [ ] todo",
				"",
				"| A | B |",
				"|---|---|",
				"| 1 | 2 |",
				"",
				"```json",
				'{"x":1}',
				"```",
				"```",
				"keep me",
				"```",
				"---",
			].join("\n"),
		)
		const kinds = blocks.map((b) => b.t)
		expect(kinds).toEqual([
			"heading",
			"para",
			"say",
			"say",
			"quote",
			"list",
			"table",
			"code",
			"rule",
		])
		const para = blocks[1] as { text: string }
		expect(para.text).toContain("continues here.")
		const list = blocks[5] as { items: { depth: number; mark: string }[] }
		expect(list.items.map((i) => i.depth)).toEqual([0, 0, 1, 0])
		const table = blocks[6] as { header: string[]; rows: string[][] }
		expect(table.header).toEqual(["A", "B"])
		expect(table.rows).toEqual([["1", "2"]])
		expect((blocks[7] as { text: string }).text).toBe("keep me")
	})

	test("keeps every blank to write on", () => {
		for (const line of [
			"3 × 1 = ___, 3 × 2 = ___, 3 × 3 = __.",
			"__at and c__",
			"c _ t, _ + _ = 5",
		])
			expect(parseInline(line)).toEqual([{ text: line }])
		expect(parseInline("_By Five Years._")).toEqual([{ text: "By Five Years.", italic: true }])
	})

	test("inline: bold, italic, code, links", () => {
		const spans = parseInline("a **b** *c* `d` [e](http://x)")
		expect(spans.find((s) => s.text === "b")?.bold).toBe(true)
		expect(spans.find((s) => s.text === "c")?.italic).toBe(true)
		expect(plain("a **b** *c* `d` [e](http://x)")).toBe("a b c d e")
	})

	test("child name placeholders", () => {
		expect(fillPlaceholders("Hi {{child_name}}!", "Mia")).toBe("Hi Mia!")
		expect(fillPlaceholders("Hi {{ child_name }}!")).toBe("Hi your child!")
	})
})

describe("course teacher's editions", () => {
	test("coverage index: covered, uncovered and other codes", async () => {
		const { course } = await fixtureCourse()
		const k3 = course.levels.find((l) => l.id === "k3")!
		const { index, uncovered, other } = coverageIndex(k3)
		expect(index.get("RF.K.1.d")).toEqual(["k3-f01-l01"])
		expect(index.get("K.CC.A.1")).toEqual(["k3-f01-l02"])
		expect(uncovered).toContain("RF.K.1.a")
		expect(uncovered).not.toContain("RF.K.1.d")
		expect([...other.keys()]).toContain("MP1")
		expect(standardText("RF.K.1.d")).toMatch(/upper- and lowercase/i)
	})

	test("a grade level's coverage index and guide use the grade's own standards", async () => {
		expect(levelStandards("k1")).toBe(levelStandards("k3"))
		expect(levelStandards("g2")).toBe(GRADE_STANDARDS[2])
		const { course, repoRoot } = await fixtureCourse()
		const k3 = course.levels.find((l) => l.id === "k3")!
		const relabel = (l: { id: string; level: string; unitId: string }) => ({
			id: l.id.replace("k3", "g1"),
			level: "g1" as const,
			unitId: l.unitId.replace("k3", "g1"),
		})
		const g1: CourseLevel = {
			...k3,
			id: "g1",
			name: "Grade 1",
			ages: "6 to 7",
			readiness: [],
			units: k3.units.map((u) => ({
				...u,
				id: "g1-m01",
				level: "g1",
				lessons: u.lessons.map((l) => ({
					...l,
					...relabel(l),
					standards: l.order === 1 ? ["1.OA.A.1", "MP1"] : ["RF.1.2.a"],
				})),
			})),
		}
		const { index, uncovered, other } = coverageIndex(g1)
		expect([...index.keys()]).toEqual(GRADE_STANDARDS[1].map((s) => s.code))
		expect(index.get("1.OA.A.1")).toEqual(["g1-f01-l01"])
		expect(index.get("RF.1.2.a")).toEqual(["g1-f01-l02"])
		expect(uncovered.length).toBe(GRADE_STANDARDS[1].length - 2)
		expect([...other.keys()]).toEqual(["MP1"])
		expect(standardText("1.OA.A.1")).toMatch(/within 20/)
		expect(isPdf(await renderCourseLevelGuide(g1, { repoRoot }))).toBe(true)
	})

	test("lessons in order", async () => {
		const { course } = await fixtureCourse()
		const unit = course.levels[1]!.units[0]!
		expect(lessonsInOrder(unit).map((l) => l.order)).toEqual([1, 2])
	})

	test("unit TE and level guide render, with a child's name", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const k3 = course.levels[1]!
		const te = await renderCourseTeachersEdition(k3, k3.units[0]!, {
			repoRoot,
			profile: { name: "Mia" } as never,
		})
		expect(isPdf(te)).toBe(true)
		expect(await pages(te)).toBeGreaterThan(3)
		const guide = await renderCourseLevelGuide(k3, { repoRoot })
		expect(isPdf(guide)).toBe(true)
		expect(await pages(guide)).toBeGreaterThan(2)
	})

	test("empty level still gets a guide", async () => {
		const { course } = await fixtureCourse()
		const guide = await renderCourseLevelGuide(course.levels[0]!)
		expect(isPdf(guide)).toBe(true)
	})
})

describe("student page bundles", () => {
	test("merges lessons in order, then manipulatives; reports missing and unreadable files", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const k3 = course.levels[1]!
		const unit = k3.units[0]!
		expect(bundleSources(unit).map((s) => s.source)).toEqual([
			"a.pdf",
			"bad.pdf",
			"b.pdf",
			"m.pdf",
			"missing.pdf",
		])
		const out = join(mkdtempSync(join(tmpdir(), "playhouse-bundle-")), studentPagesName(unit))
		const r = await bundleUnit(k3, unit, out, repoRoot)
		expect(r.path).toBe(out)
		expect(r.pages).toBe(6)
		expect(r.parts.map((p) => [p.source, p.start, p.end])).toEqual([
			["a.pdf", 1, 2],
			["b.pdf", 3, 3],
			["m.pdf", 4, 6],
		])
		expect(r.missing).toEqual(["missing.pdf"])
		expect(r.unreadable).toEqual(["bad.pdf"])
		expect(await pages(readFileSync(out))).toBe(6)
	})

	test("a unit with no student pages writes no file", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const k3 = course.levels[1]!
		const unit = {
			...k3.units[0]!,
			manipulativePdfs: [],
			lessons: k3.units[0]!.lessons.map((l) => ({ ...l, printablePdfs: [] })),
		}
		const out = join(mkdtempSync(join(tmpdir(), "playhouse-bundle-")), "x.pdf")
		const r = await bundleUnit(k3, unit, out, repoRoot)
		expect(r.path).toBeNull()
		expect(existsSync(out)).toBe(false)
	})
})

describe("print", () => {
	test("args", () => {
		const a = parsePrintArgs(["--level", "k3", "--out=/tmp/x", "--course", "/tmp/c.json"])
		expect(a.level).toBe("k3")
		expect(a.out).toBe("/tmp/x")
		expect(() => parsePrintArgs(["--level", "k9"])).toThrow()
		expect(parsePrintArgs(["--level", "G3"]).level).toBe("g3")
	})

	test("a grade level not in the course: left out of a full run, and --level says why", async () => {
		const { repoRoot, coursePath } = await fixtureCourse()
		const out = mkdtempSync(join(tmpdir(), "playhouse-print-"))
		const r = await printCourse(
			{ out, course: coursePath, help: false, level: "g1" },
			undefined,
			repoRoot,
		)
		expect(r.files).toEqual([])
		expect(r.warnings).toEqual([
			"G1 has no content in the course yet (no content/g1/level.json), so nothing was printed for it.",
		])
		expect(existsSync(join(out, "g1"))).toBe(false)
	}, 60_000)

	test("missing course file loads as empty", () => {
		expect(loadCourse("/nonexistent/course.json").levels).toEqual([])
	})

	test("prints the fixture course, tolerating an empty level", async () => {
		const { repoRoot, coursePath } = await fixtureCourse()
		const out = mkdtempSync(join(tmpdir(), "playhouse-print-"))
		const r = await printCourse({ out, course: coursePath, help: false }, undefined, repoRoot)
		expect(readdirSync(join(out, "k3")).sort()).toEqual(
			expect.arrayContaining([
				"k3-f01-student-pages.pdf",
				"k3-f01-teachers-edition.pdf",
				"k3-teachers-guide.pdf",
			]),
		)
		expect(readdirSync(join(out, "k1"))).toContain("k1-teachers-guide.pdf")
		expect(r.warnings.some((w) => w.includes("missing.pdf"))).toBe(true)
		// No grade level in the course, so no grade folders.
		expect(readdirSync(out).sort()).toEqual(["k1", "k2", "k3"])
	}, 60_000)

	test("missing course still runs", async () => {
		const out = mkdtempSync(join(tmpdir(), "playhouse-print-"))
		const r = await printCourse({
			out,
			course: "/nonexistent/course.json",
			help: false,
			level: "k2",
		})
		expect(r.warnings[0]).toMatch(/No course found/)
	}, 60_000)
})

/** Spy on every text draw: its font, size and baseline, and the page height. */
function spyText(doc: ReturnType<typeof createDoc>) {
	const seen: { font: string; size: number; baseline: number; pageH: number; text: string }[] = []
	const raw = doc as unknown as {
		_font?: { name?: string }
		_fontSize: number
		y: number
		page: { height: number }
		text: (...a: unknown[]) => unknown
	}
	const orig = raw.text.bind(doc)
	raw.text = (t: unknown, x?: unknown, y?: unknown, o?: unknown) => {
		const top = typeof y === "number" ? y : raw.y
		if (String(t).trim()) {
			seen.push({
				font: raw._font?.name ?? "",
				size: raw._fontSize,
				baseline: top + 0.928 * raw._fontSize,
				pageH: raw.page.height,
				text: String(t),
			})
		}
		return orig(t, x, y, o)
	}
	return seen
}

describe("QA print rules on the worksheet generator", () => {
	const specs: PrintableSpec[] = [
		...Object.values(ALL_SPECS),
		...ALL_MANIPULATIVES,
		...CUSTOM_MANIPULATIVES,
		{ kind: "manipulative", item: "number-line", numbers: [0, 30] },
	]

	test.each([...LEVEL_IDS] as LevelId[])(
		"%s: body text at the child minimum, notes at 10pt or more",
		async (level) => {
			const doc = createDoc("qa")
			const seen = spyText(doc)
			specs.forEach((s, i) => renderSpec({ doc, level, seed: `qa-${i}`, label: "QA" }, s))
			await finish(doc)
			const min = CHILD_MIN_PT[level]
			const small = seen.filter((t) => t.size < PARENT_MIN_PT - 0.01)
			expect(small).toEqual([])
			// Body zone: below the top 1.75in and above the bottom 0.9in (QA's pdf_checks.py).
			const inBody = seen.filter((t) => t.baseline > 126 + 1 && t.baseline < t.pageH - 64.8 - 1)
			expect(
				inBody.filter((t) => t.size < min - 0.01).map((t) => `${t.size}pt "${t.text}"`),
			).toEqual([])
			// Child-facing text is Andika.
			expect(inBody.filter((t) => !/Andika/i.test(t.font)).map((t) => t.text)).toEqual([])
		},
	)

	test("number line: one landscape line per page, continued across pages", async () => {
		const doc = createDoc("nl")
		renderSpec(
			{ doc, level: "k1", seed: "nl", label: "QA" },
			{ kind: "manipulative", item: "number-line", numbers: [0, 30] },
		)
		const b = await finish(doc)
		const pdf = await PDFDocument.load(b)
		expect(pdf.getPageCount()).toBeGreaterThan(1)
		for (const p of pdf.getPages()) expect(p.getWidth()).toBeGreaterThan(p.getHeight())
	})

	test("no stars or stickers in the default pictures", () => {
		expect(COUNTABLE as string[]).not.toContain("star")
		expect(RECOLORABLE as string[]).not.toContain("star")
	})
})
