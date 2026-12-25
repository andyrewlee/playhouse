import { describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PDFDocument } from "pdf-lib"
import {
	emptyFamily,
	PRINTABLE_KINDS,
	type FamilyEdits,
	type PrintableSpec,
} from "@playhouse/curriculum"
import { bundleSources, bundleUnit, drawnSource } from "../src/bundle"
import { renderCourseTeachersEdition } from "../src/course"
import { familyFilePath, readFamilyFile, renderPages, withFamily } from "../src/family"
import { parsePrintArgs, printCourse } from "../src/print"
import { fixtureCourse } from "./course-fixture"

const pages = async (b: Buffer | Uint8Array) => (await PDFDocument.load(b)).getPageCount()
const tmp = () => mkdtempSync(join(tmpdir(), "playhouse-family-"))

const family = (over: Partial<FamilyEdits> = {}): FamilyEdits => ({ ...emptyFamily(), ...over })
const worksheet: PrintableSpec = {
	kind: "letter-trace",
	letter: "b",
	case: "both",
	picture: "bear",
}
const mat: PrintableSpec = { kind: "manipulative", item: "letter-tiles", letters: ["b", "a", "t"] }

describe("family pages", () => {
	test("every worksheet kind's example draws", async () => {
		for (const [kind, { example }] of Object.entries(PRINTABLE_KINDS)) {
			const pdf = await renderPages("k3", `example ${kind}`, [example as PrintableSpec], {
				profile: { name: "Sam" } as never,
			})
			expect(await pages(pdf)).toBeGreaterThanOrEqual(1)
		}
	}, 60_000)

	test("added worksheets go after the lesson's PDFs, added manipulatives after the unit's", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const edits = family({
			lessons: {
				"k3-f01-l01": { worksheets: { pages: [worksheet, worksheet], coursePages: "keep" } },
			},
			units: { "k3-f01": { pages: { pages: [mat], coursePages: "keep" } } },
		})
		const k3 = withFamily(course, edits).levels[1]!
		const unit = k3.units[0]!
		expect(bundleSources(unit).map((s) => s.source)).toEqual([
			"a.pdf",
			"bad.pdf",
			drawnSource("k3-f01-l01"),
			"b.pdf",
			"m.pdf",
			"missing.pdf",
			drawnSource("k3-f01"),
		])
		const out = join(tmp(), "pages.pdf")
		const r = await bundleUnit(k3, unit, out, repoRoot)
		expect(r.parts.map((p) => [p.source, p.start, p.end])).toEqual([
			["a.pdf", 1, 2],
			["drawn:k3-f01-l01", 3, 4],
			["b.pdf", 5, 5],
			["m.pdf", 6, 8],
			["drawn:k3-f01", 9, 9],
		])
		expect(await pages(readFileSync(out))).toBe(9)
		// The teacher's edition points at the family's pages.
		const te = await renderCourseTeachersEdition(k3, unit, { repoRoot, studentPages: r } as never)
		expect(await pages(te)).toBeGreaterThan(1)
	})

	test("answers go after every child's page, on a sheet of their own", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const sums = {
			kind: "questions" as const,
			title: "Sums",
			items: [{ type: "problem" as const, text: "What is 2 + 2?", answer: "4" }],
		}
		// a lesson's own file with answers in it, as the label pages are
		writeFileSync(join(repoRoot, "b.pdf"), await renderPages("k3", "x", [sums]))
		const edits = family({
			lessons: { "k3-f01-l01": { worksheets: { pages: [sums], coursePages: "replace" } } },
			units: { "k3-f01": { pages: { pages: [mat], coursePages: "replace" } } },
		})
		const k3 = withFamily(course, edits).levels[1]!
		const r = await bundleUnit(k3, k3.units[0]!, join(tmp(), "p.pdf"), repoRoot)
		expect(r.parts.map((p) => [p.source, p.start, p.end])).toEqual([
			["drawn:k3-f01-l01", 1, 1],
			["b.pdf", 2, 2],
			["drawn:k3-f01", 3, 3],
		])
		// three pages, a blank side, then the two lessons' answers
		expect(r.pages).toBe(6)
	})

	test("replace drops the course's PDFs for that lesson or unit", async () => {
		const { course, repoRoot } = await fixtureCourse()
		const edits = family({
			lessons: { "k3-f01-l01": { worksheets: { pages: [worksheet], coursePages: "replace" } } },
			units: { "k3-f01": { pages: { pages: [mat], coursePages: "replace" } } },
		})
		const k3 = withFamily(course, edits).levels[1]!
		const unit = k3.units[0]!
		expect(bundleSources(unit).map((s) => s.source)).toEqual([
			drawnSource("k3-f01-l01"),
			"b.pdf",
			drawnSource("k3-f01"),
		])
		const r = await bundleUnit(k3, unit, join(tmp(), "p.pdf"), repoRoot)
		expect(r.pages).toBe(3)
		expect(r.missing).toEqual([])
		expect(r.unreadable).toEqual([])
	})

	test("the family file: missing, good and broken", () => {
		const dir = tmp()
		expect(familyFilePath({}, dir)).toBe(join(dir, "personal", "family.local.json"))
		expect(familyFilePath({ PLAYHOUSE_FAMILY_FILE: "x.json" }, dir)).toBe(join(dir, "x.json"))
		expect(readFamilyFile(join(dir, "none.json"))).toBeNull()
		const good = join(dir, "good.json")
		writeFileSync(
			good,
			JSON.stringify(family({ lessons: { "k3-f01-l01": { title: "Our title" } } })),
		)
		expect(readFamilyFile(good)?.lessons["k3-f01-l01"]?.title).toBe("Our title")
		const bad = join(dir, "bad.json")
		writeFileSync(
			bad,
			JSON.stringify(
				family({
					lessons: {
						x: {
							worksheets: { pages: [{ kind: "letter-trace", letter: "bb" }], coursePages: "keep" },
						},
					} as never,
				}),
			),
		)
		expect(() => readFamilyFile(bad)).toThrow(bad)
	})

	test("print args: --family and --no-family", () => {
		expect(parsePrintArgs(["--family", "/tmp/f.json"]).family).toBe("/tmp/f.json")
		expect(parsePrintArgs(["--no-family"]).family).toBe(false)
		expect(parsePrintArgs([]).family).toBeUndefined()
	})

	test("a whole print run draws the family's pages", async () => {
		const { course, repoRoot, coursePath } = await fixtureCourse()
		const k3 = withFamily(
			course,
			family({
				lessons: { "k3-f01-l02": { worksheets: { pages: [worksheet], coursePages: "keep" } } },
			}),
		)
		writeFileSync(coursePath, JSON.stringify(k3))
		const out = tmp()
		const r = await printCourse(
			{ out, course: coursePath, help: false, level: "k3" },
			undefined,
			repoRoot,
		)
		expect(r.files.some((f) => f.endsWith(".pdf"))).toBe(true)
		expect(r.warnings.some((w) => w.includes("family"))).toBe(false)
		expect(existsSync(out)).toBe(true)
	}, 60_000)
})
