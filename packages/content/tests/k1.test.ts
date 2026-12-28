import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { normalizeStandard, type CourseLevel, type Screen } from "@playhouse/curriculum"
import { roundTrip } from "../src/canonical/roundtrip"
import { importCanonical } from "../src/import/canonical"
import { screenProblems } from "../src/lib/screens"
import { ImportReport } from "../src/lib/util"
import { REPO_ROOT } from "../src/index"

const REPO = REPO_ROOT
const DIR = join(REPO, "content", "k1")

/** content/k1, read by the canonical importer (docs/content-format.md, content/k1/FORMAT.md). */
function importK1(report = new ImportReport()): CourseLevel {
	const level = importCanonical(DIR, REPO, report)
	if (!level) throw new Error(`content/k1 did not import: ${report.warnings.join("; ")}`)
	return level
}

const report = new ImportReport()
const k1 = importK1(report)
const lessons = k1.units.flatMap((u) => u.lessons)
const screens = lessons.flatMap((l) => l.interactive?.screens ?? [])
const readJson = (rel: string) =>
	JSON.parse(readFileSync(join(DIR, rel), "utf8")) as Record<string, unknown>

describe("content/k1 in the canonical format", () => {
	test("imports without warnings", () => {
		expect(report.warnings).toEqual([])
	})

	test("has 8 units of 8 or more lessons", () => {
		expect(k1.id).toBe("k1")
		expect(k1.units.map((u) => u.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
		for (const u of k1.units) {
			expect(u.lessons.length).toBeGreaterThanOrEqual(8)
			expect(u.guide.length).toBeGreaterThan(0)
			expect(u.activities.length).toBeGreaterThan(0)
			expect(u.checks.length).toBeGreaterThan(0)
		}
		expect(lessons.length).toBe(71)
	})

	test("level has a guide, a summary and readiness checks", () => {
		expect(k1.summary.length).toBeGreaterThan(20)
		expect(k1.guide.map((s) => s.heading)).toContain("About Pre-K 3")
		expect(k1.guide.slice(-2).map((s) => s.heading)).toEqual([
			"Scope and sequence",
			"Standards map",
		])
		expect(k1.readiness.length).toBeGreaterThan(0)
	})

	test("scripts work when a parent has not entered a name", () => {
		// In parent prose the placeholder becomes "your child". In direct speech the
		// listener is the child, so ask for "your name" or cue the adult to say it.
		const checks = [
			...k1.readiness,
			...k1.units.flatMap((u) => u.checks),
			...lessons.flatMap((l) => l.checks),
		]
		for (const check of checks) {
			for (const [line] of check.prompt.matchAll(/"[^"\n]*"/g))
				expect(line, check.id).not.toContain("{{child_name}}")
			expect(check.prompt, check.id).not.toContain("tiles for {{name_letters}}")
		}
		for (const lesson of lessons) {
			for (const section of lesson.teacherEdition)
				expect(section.markdown, lesson.id).not.toMatch(/\*\*Say:[^*]*\{\{child_name\}\}/)
		}
	})

	test("every lesson has a title, objective, canonical standards, a teacher's edition and one check", () => {
		for (const l of lessons) {
			expect(l.id, l.id).toMatch(/^k1-u\d\d-[lmc]\d+$/)
			expect(l.objective.length, l.id).toBeGreaterThan(0)
			expect(l.standards.length, l.id).toBeGreaterThan(0)
			for (const c of l.standards) expect(normalizeStandard(c), `${l.id} ${c}`).toBe(c)
			expect(
				l.teacherEdition.some((s) => /teach it/i.test(s.heading)),
				l.id,
			).toBe(true)
			for (const s of l.teacherEdition)
				expect(s.markdown, l.id).not.toMatch(/```(interactive|printable)/)
			expect(["literacy", "math", "world"]).toContain(l.strand)
			expect(l.checks.length, l.id).toBe(1)
			expect(existsSync(join(REPO, l.source)), l.source).toBe(true)
		}
	})

	test("every lesson's screens play, end with done, and every answer points at a real option", () => {
		for (const l of lessons) {
			const ss = l.interactive?.screens ?? []
			expect(ss.length, l.id).toBeGreaterThan(2)
			expect(ss.at(-1)?.type, l.id).toBe("done")
			for (const s of ss) expect(screenProblems(s), l.id).toEqual([])
		}
		for (const s of screens as Screen[]) {
			if (s.type === "choose")
				for (const a of Array.isArray(s.answer) ? s.answer : [s.answer])
					expect(a >= 0 && a < s.options.length).toBe(true)
			if (s.type === "place") expect(s.answer.length).toBe(s.items.length)
		}
		// The drag-to-a-spot screens play as place screens.
		expect(screens.filter((s) => s.type === "place").length).toBeGreaterThanOrEqual(23)
	})

	test("plate instructions match the tap controls for adding and removing items", () => {
		for (const lesson of lessons) {
			for (const screen of lesson.interactive?.screens ?? []) {
				if (screen.type !== "build" || screen.container !== "plate") continue
				const directions = [screen.say, screen.parentCard, ...(screen.hints ?? [])].join(" ")
				expect(directions, lesson.id).not.toMatch(/\bdrag(?:s|ging|ged)?\b/i)
			}
		}
	})

	test("printable and manipulative PDFs exist, and each lesson keeps its printable spec", () => {
		for (const l of lessons) {
			for (const p of l.printablePdfs) expect(existsSync(join(REPO, p)), p).toBe(true)
			expect(l.printablePdfs, l.id).toEqual([`content/k1/printables/pdf/${l.id}.pdf`])
			expect(
				(l.printableSpec as { pages?: unknown[] } | undefined)?.pages?.length,
				l.id,
			).toBeGreaterThan(0)
		}
		for (const u of k1.units)
			for (const p of u.manipulativePdfs) expect(existsSync(join(REPO, p)), p).toBe(true)
	})

	test("the computing lessons are world lessons with a unit check each", () => {
		const ext = lessons.filter((l) => /-c\d+$/.test(l.id))
		expect(ext.map((l) => l.id)).toEqual(["k1-u04-c1", "k1-u05-c1", "k1-u07-c1", "k1-u08-c1"])
		const unitChecks = k1.units.flatMap((u) => u.checks)
		for (const l of ext) {
			expect(l.strand, l.id).toBe("world")
			expect(l.standards, l.id).toContain("PK.CS")
			expect(
				unitChecks.some((c) => c.id.endsWith(`-${l.id}`)),
				l.id,
			).toBe(true)
		}
	})

	test("the canonical writer carries K1 through and back unchanged", () => {
		const { warnings, comparison } = roundTrip(k1)
		expect(warnings).toEqual([])
		expect(comparison.differences).toEqual([])
	})
})

describe("K1's own files", () => {
	const units = readdirSync(join(DIR, "units")).sort()

	test("each unit keeps its movement game and feeling focus for the record sheets", () => {
		expect(units.length).toBe(8)
		for (const u of units) {
			const extra = readJson(`units/${u}/unit.json`).extra as Record<string, unknown>
			expect(typeof extra.movementGame, u).toBe("string")
			expect(typeof extra.feelingFocus, u).toBe("string")
		}
	})

	test("every activity heading keeps its id as an anchor, unique across the level", () => {
		const ids: string[] = []
		for (const u of units) {
			const text = readFileSync(join(DIR, "units", u, "activities.md"), "utf8")
			const headings = text
				.split("\n")
				.filter((l) => l.startsWith("## ") && l !== "## About these activities")
			for (const h of headings) {
				const id = /\{#(k1-act-u\d\d-\d\d)\}$/.exec(h)?.[1]
				expect(id, h).toBeDefined()
				expect(id!.startsWith(`k1-act-${u}-`), h).toBe(true)
				ids.push(id!)
			}
		}
		expect(new Set(ids).size).toBe(ids.length)
	})

	test("unit.json check items match the numbered items in checks/uNN-check.md", () => {
		for (const u of k1.units) {
			const short = u.id.replace(/^k1-/, "")
			const md = readFileSync(join(DIR, "checks", `${short}-check.md`), "utf8")
			const fromMd = [...md.matchAll(/^## ([LMX]?\d+)\.\s+(.*)$/gm)].map(([, key, rest]) => {
				const lesson = /`(k1-u\d+-[lmc]\d+)`/.exec(rest!)?.[1]
				return lesson ? `${u.id}-check-${lesson}` : `${u.id}-check-${key!.toLowerCase()}`
			})
			expect(
				u.checks.map((c) => c.id),
				short,
			).toEqual(fromMd)
		}
	})

	test("every lesson is checked by exactly one unit check item", () => {
		const unitJson = units.map((u) => readJson(`units/${u}/unit.json`))
		for (const l of lessons) {
			const covering = unitJson.flatMap((u) =>
				((u.checks as { lessons?: string[] }[] | undefined) ?? []).filter((c) =>
					c.lessons?.includes(l.id),
				),
			)
			expect(covering.length, l.id).toBe(1)
		}
	})
})
