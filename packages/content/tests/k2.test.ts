import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { PICTURES, sceneLabel } from "@playhouse/art"
import {
	normalizeStandard,
	pictureExists,
	prekFor,
	type CourseLevel,
	type Screen,
} from "@playhouse/curriculum"
import { roundTrip } from "../src/canonical/roundtrip"
import { importCanonical } from "../src/import/canonical"
import { screenProblems } from "../src/lib/screens"
import { ImportReport } from "../src/lib/util"
import { REPO_ROOT } from "../src/index"

/** content/k2, read by the canonical importer (docs/content-format.md). */
function importK2(report = new ImportReport()): CourseLevel {
	const level = importCanonical(join(REPO_ROOT, "content", "k2"), REPO_ROOT, report)
	if (!level) throw new Error(`content/k2 did not import: ${report.warnings.join("; ")}`)
	return level
}

/** Invariants every imported K2 level must meet, fixture or real. */
function expectValidLevel(level: CourseLevel, repoRoot: string) {
	const ids = new Set<string>()
	const addId = (id: string) => {
		expect(ids.has(id)).toBe(false)
		ids.add(id)
	}
	for (const unit of level.units) {
		addId(unit.id)
		for (const c of unit.checks) addId(c.id)
		for (const pdf of unit.manipulativePdfs) expect(existsSync(join(repoRoot, pdf))).toBe(true)
		for (const lesson of unit.lessons) {
			addId(lesson.id)
			expect(lesson.id).toMatch(/^k2-u\d{2}-l\d{2}$/)
			expect(lesson.title.trim().length).toBeGreaterThan(0)
			expect(lesson.objective.trim().length).toBeGreaterThan(0)
			expect(lesson.standards.length).toBeGreaterThanOrEqual(1)
			for (const code of lesson.standards) expect(normalizeStandard(code)).toBe(code)
			expect(lesson.teacherEdition.length).toBeGreaterThan(0)
			for (const s of lesson.teacherEdition) expect(s.markdown).not.toContain('"screens"')
			for (const pdf of lesson.printablePdfs) expect(existsSync(join(repoRoot, pdf))).toBe(true)
			for (const screen of lesson.interactive?.screens ?? [])
				expect(screenProblems(screen)).toEqual([])
			for (const c of lesson.checks) addId(c.id)
		}
	}
}

describe("content/k2 in the canonical format", () => {
	test("imports without warnings and meets the invariants", () => {
		const r = new ImportReport()
		const real = importK2(r)
		expect(r.warnings).toEqual([])
		expect(real.id).toBe("k2")
		expect(real.guide.length).toBeGreaterThan(0)
		expectValidLevel(real, REPO_ROOT)
	})

	test("K2's own rules: 6 to 12 screens ending with done, a student page, prose-only Markdown", () => {
		for (const lesson of importK2().units.flatMap((u) => u.lessons)) {
			const screens = lesson.interactive?.screens ?? []
			expect(screens.length, lesson.id).toBeGreaterThanOrEqual(6)
			expect(screens.length, lesson.id).toBeLessThanOrEqual(12)
			expect(screens.at(-1)?.type, lesson.id).toBe("done")
			expect(
				(lesson.printableSpec as { sections?: unknown[] } | undefined)?.sections?.length,
				lesson.id,
			).toBeGreaterThan(0)
			expect(lesson.source, lesson.id).toMatch(
				new RegExp(`^content/k2/units/u\\d{2}-[a-z0-9-]+/lessons/${lesson.id}-[a-z0-9-]+\\.md$`),
			)
			expect(readFileSync(join(REPO_ROOT, lesson.source), "utf8"), lesson.id).not.toContain(
				"```json",
			)
		}
	})

	test("the canonical writer carries K2 through and back unchanged", () => {
		const { warnings, comparison } = roundTrip(importK2())
		expect(warnings).toEqual([])
		expect(comparison.differences).toEqual([])
	})

	// Six NY pre-K standards had no K1 or K2 lesson; each added l09 lesson covers one of them.
	const added: [lesson: string, check: string, prek: string][] = [
		["k2-u03-l09", "k2-u03-c11", "PK.MATH.7"],
		["k2-u04-l09", "k2-u04-c13", "PK.ELAL.13"],
		["k2-u05-l09", "k2-u05-c14", "PK.ELAL.18"],
		["k2-u06-l09", "k2-u06-c13", "PK.ELAL.21"],
		["k2-u07-l09", "k2-u07-c11", "PK.ELAL.17"],
		["k2-u08-l09", "k2-u08-c10", "PK.ELAL.16"],
	]

	test("the added l09 lessons import with screens, a check item and their pre-K codes", () => {
		const real = importK2()
		const tagged = new Set<string>()
		for (const [id, checkId, prek] of added) {
			const unit = real.units.find((u) => u.lessons.some((l) => l.id === id))
			const lesson = unit?.lessons.find((l) => l.id === id)
			expect(lesson, id).toBeDefined()
			if (!unit || !lesson) continue
			// l09 comes after the core l01 to l08 lessons (unit 6 adds l10 after it).
			expect(lesson.order).toBe(9)
			const screens = lesson.interactive?.screens ?? []
			expect(screens.length).toBeGreaterThanOrEqual(6)
			for (const screen of screens) expect(screenProblems(screen)).toEqual([])
			expect(lesson.standards.length).toBeGreaterThan(0)
			const codes = prekFor(lesson.standards, lesson.skills ?? [])
			expect(codes).toContain(prek)
			for (const c of codes) tagged.add(c)
			const check = unit.checks.find((c) => c.id === checkId)
			expect(check, checkId).toBeDefined()
			expect(check?.skills?.some((s) => lesson.skills?.includes(s))).toBe(true)
		}
		for (const code of [
			"PK.ELAL.13",
			"PK.ELAL.16",
			"PK.ELAL.17",
			"PK.ELAL.18",
			"PK.ELAL.21",
			"PK.MATH.7",
		])
			expect(tagged.has(code)).toBe(true)
	})

	// PK.ELAL.11 and PK.ELAL.12 were only practised in the daily read-aloud; each now has an l09 lesson with screens.
	const bookLessons: [lesson: string, check: string, prek: string][] = [
		["k2-u01-l09", "k2-u01-c11", "PK.ELAL.12"],
		["k2-u02-l09", "k2-u02-c13", "PK.ELAL.11"],
	]

	/** Every picture key a screen uses, from options, shows, story pages and order items. */
	const picturesOf = (screen: Screen): string[] => {
		const out: string[] = []
		const visit = (v: unknown): void => {
			if (Array.isArray(v)) v.forEach(visit)
			else if (v && typeof v === "object")
				for (const [k, x] of Object.entries(v)) {
					if (k === "picture" && typeof x === "string") out.push(x)
					else visit(x)
				}
		}
		visit(screen)
		return out
	}
	const SCENE = /^([a-z]+(?:-[a-z]+)*?)-(?:on|under|in|next-to|and)-([a-z]+(?:-[a-z]+)*)$/
	/** Drawn by @playhouse/art: a picture, or a scene made of two pictures (no placeholder circles). */
	const drawn = (key: string): boolean => {
		if (key in PICTURES) return true
		const m = SCENE.exec(key)
		return !!m && !!sceneLabel(key) && m[1]! in PICTURES && m[2]! in PICTURES
	}

	test("every picture on every screen is drawn", () => {
		const missing = importK2().units.flatMap((u) =>
			u.lessons.flatMap((l) =>
				(l.interactive?.screens ?? [])
					.flatMap(picturesOf)
					.filter((key) => !pictureExists(key))
					.map((key) => `${l.id}: ${key}`),
			),
		)
		expect(missing).toEqual([])
	})

	test("the picture-and-word and me-too lessons have interactive screens and cover PK.ELAL.11 and PK.ELAL.12", () => {
		const real = importK2()
		for (const [id, checkId, prek] of bookLessons) {
			const unit = real.units.find((u) => u.lessons.some((l) => l.id === id))
			const lesson = unit?.lessons.find((l) => l.id === id)
			expect(lesson, id).toBeDefined()
			if (!unit || !lesson) continue
			expect(lesson.order).toBe(9)
			const screens = lesson.interactive?.screens ?? []
			expect(lesson.interactive?.unsupported ?? []).toEqual([])
			expect(screens.length).toBeGreaterThanOrEqual(8)
			expect(screens.length).toBeLessThanOrEqual(12)
			for (const screen of screens) expect(screenProblems(screen)).toEqual([])
			const types = screens.map((s) => s.type)
			expect(types).toContain("story")
			expect(types.filter((t) => t === "choose").length).toBeGreaterThanOrEqual(3)
			expect(types.at(-1)).toBe("done")
			for (const key of screens.flatMap(picturesOf)) expect(drawn(key), `${id}: ${key}`).toBe(true)
			expect(prekFor(lesson.standards, lesson.skills ?? [])).toContain(prek)
			const check = unit.checks.find((c) => c.id === checkId)
			expect(check, checkId).toBeDefined()
			expect(check?.skills?.some((s) => lesson.skills?.includes(s))).toBe(true)
			expect(lesson.printablePdfs).toEqual([`content/k2/printables/${id.slice(3, 6)}/${id}.pdf`])
			for (const pdf of lesson.printablePdfs ?? [])
				expect(existsSync(join(REPO_ROOT, pdf))).toBe(true)
		}
	})
})
