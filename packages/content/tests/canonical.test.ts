/**
 * The canonical source format (docs/content-format.md): the importer on a small level written by hand, its
 * warnings for broken source, and the writer that the level converters use, which must round-trip through it.
 */
import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { lessonWords, type CourseLevel } from "@playhouse/curriculum"
import { roundTrip } from "../src/canonical/roundtrip"
import { formatJson, sectionsMarkdown, splitsCleanly, typeFirst } from "../src/canonical/write"
import { importCanonical, preamble } from "../src/import/canonical"
import { memoryFiles } from "../src/lib/files"
import { courseDifferences } from "../src/lib/compare"
import { ImportReport } from "../src/lib/util"

const ROOT = "/repo"
const LEVEL = join(ROOT, "content", "kx")
const UNIT = join(LEVEL, "units", "u01-shapes")

const json = (v: unknown) => JSON.stringify(v, null, 2)

const LESSON = {
	id: "kx-u01-l01",
	order: 1,
	title: "Circles Everywhere",
	strand: "math",
	domain: "geometry",
	standards: ["K.G.A.2"],
	skills: ["geo-shapes-2d-name"],
	items: ["geo-shapes-2d-name.circle"],
	objective: "I can find circles.",
	objectiveChild: "I can find circles.",
	durationMin: 15,
	sessions: 2,
	materials: ["a plate"],
	manipulatives: ["shape-cards"],
	vocabulary: ["circle", "round"],
	checks: [
		{
			id: "kx-u01-l01-check",
			prompt: "Point to a circle.",
			lookFor: "Points to the circle.",
			ifNotYet: "Trace a plate together.",
			standards: ["K.G.A.2"],
			lessons: ["kx-u01-l01"],
		},
	],
	printablePdfs: ["printables/u01/kx-u01-l01.pdf"],
	printableSpec: {
		page_title: "Circles",
		sections: [{ type: "shape_find", target: "circle", count: 4 }],
	},
	interactive: {
		screenMin: 5,
		screens: [
			{ type: "show", say: "This is a circle.", show: { shape: "circle" } },
			{
				type: "choose",
				say: "Tap the circle.",
				options: [{ shape: "circle" }, { shape: "square" }],
				answer: 0,
			},
			{
				type: "choose",
				say: "Tap the square.",
				options: [{ shape: "circle" }, { shape: "square" }],
				answer: 5,
			},
			{ type: "done", say: "You found circles!" },
		],
	},
}

const LESSON_MD = `# Circles Everywhere

A note for whoever edits this file.

## At a glance

Circles are round.

## Lesson script

### I do

**Say:** "Round and round."
`

/** The fixture level, with `extra` files added or replaced (undefined removes a file). */
function level(extra: Record<string, string | null | undefined> = {}): {
	level: CourseLevel | undefined
	warnings: string[]
} {
	const files: Record<string, string | null | undefined> = {
		[join(LEVEL, "level.json")]: json({
			id: "k2",
			name: "KX",
			ages: "4 to 5",
			summary: "A small test level.",
			guide: ["guide.md"],
			readiness: [
				{
					id: "kx-ready-01",
					prompt: "Name 3 shapes.",
					lookFor: "Names 3.",
					ifNotYet: "Shape walk.",
					standards: ["K.G.A.2"],
				},
			],
		}),
		[join(LEVEL, "guide.md")]: "# KX\n\n## How the year runs\n\nShapes first.\n",
		[join(LEVEL, "printables", "u01", "kx-u01-l01.pdf")]: null,
		[join(LEVEL, "manipulatives", "shape-cards.pdf")]: null,
		[join(UNIT, "unit.json")]: json({
			id: "kx-u01",
			number: 1,
			title: "Shapes",
			weeks: [1, 2],
			lessons: ["kx-u01-l01", "kx-u01-l02"],
			guide: ["unit.md", { heading: "Unit check", file: "check.md" }],
			checks: [
				{
					id: "kx-u01-c01",
					prompt: "Find a circle.",
					lookFor: "Finds one.",
					ifNotYet: "Plates.",
					standards: ["K.G.A.2"],
					lessons: ["kx-u01-l01"],
				},
			],
			manipulativePdfs: ["manipulatives/shape-cards.pdf"],
		}),
		[join(UNIT, "unit.md")]:
			"# Unit 1\n\nIntro the build ignores.\n\n## Big ideas\n\nShapes are everywhere.\n\n## Vocabulary\n\ncircle, square\n",
		[join(UNIT, "check.md")]: "# Unit 1 check\n\n## Day 1\n\nPlay Shape Hunt.\n",
		[join(UNIT, "activities.md")]:
			"# Activities\n\n## Shape Hunt\n\nFind 3 circles.\n\n## Plate Trace\n\nTrace a plate.\n",
		[join(UNIT, "lessons", "kx-u01-l01-circles.json")]: json(LESSON),
		[join(UNIT, "lessons", "kx-u01-l01-circles.md")]: LESSON_MD,
		[join(UNIT, "lessons", "kx-u01-l02-squares.json")]: json({
			...LESSON,
			id: "kx-u01-l02",
			order: 2,
			title: "Squares",
			checks: [],
			printablePdfs: [],
			interactive: undefined,
		}),
		[join(UNIT, "lessons", "kx-u01-l02-squares.md")]:
			"# Squares\n\n## At a glance\n\nFour sides.\n",
		...extra,
	}
	const report = new ImportReport()
	const files_ = memoryFiles(
		Object.entries(files).filter((e): e is [string, string | null] => e[1] !== undefined),
	)
	return { level: importCanonical(LEVEL, ROOT, report, files_), warnings: report.warnings }
}

describe("the canonical importer", () => {
	const { level: l, warnings } = level()
	const lv = l!

	test("reads the level, its guide files and readiness", () => {
		expect(lv).toMatchObject({
			id: "k2",
			name: "KX",
			ages: "4 to 5",
			summary: "A small test level.",
		})
		expect(lv.guide).toEqual([{ heading: "How the year runs", markdown: "Shapes first." }])
		expect(lv.readiness.map((c) => c.id)).toEqual(["kx-ready-01"])
	})

	test("reads a unit: guide entries in order, activities, checks without their lessons, manipulatives", () => {
		const u = lv.units[0]!
		expect(u).toMatchObject({
			id: "kx-u01",
			level: "k2",
			number: 1,
			title: "Shapes",
			weeks: [1, 2],
		})
		expect(u.guide.map((s) => s.heading)).toEqual(["Big ideas", "Vocabulary", "Unit check"])
		expect(u.guide[2]!.markdown).toBe("# Unit 1 check\n\n## Day 1\n\nPlay Shape Hunt.")
		expect(u.activities.map((a) => a.heading)).toEqual(["Shape Hunt", "Plate Trace"])
		expect(u.checks).toEqual([
			{
				id: "kx-u01-c01",
				prompt: "Find a circle.",
				lookFor: "Finds one.",
				ifNotYet: "Plates.",
				standards: ["K.G.A.2"],
			},
		])
		expect(u.manipulativePdfs).toEqual(["content/kx/manipulatives/shape-cards.pdf"])
	})

	test("reads a lesson: fields, the build's own fields, teacher's edition and source", () => {
		const lesson = lv.units[0]!.lessons[0]!
		expect(lesson).toMatchObject({
			id: "kx-u01-l01",
			level: "k2",
			unitId: "kx-u01",
			order: 1,
			strand: "math",
			standards: ["K.G.A.2"],
			foundations: [],
			review: [],
			prerequisites: [],
			printablePdfs: ["content/kx/printables/u01/kx-u01-l01.pdf"],
			source: "content/kx/units/u01-shapes/lessons/kx-u01-l01-circles.md",
		})
		expect(lesson.teacherEdition.map((s) => s.heading)).toEqual(["At a glance", "Lesson script"])
		expect(lesson.teacherEdition[1]!.markdown).toContain("### I do")
		expect(lesson.checks[0]).not.toHaveProperty("lessons")
		expect(lesson).not.toHaveProperty("items")
		expect(lesson.interactive?.screenMin).toBe(5)
	})

	test("a vocabulary entry may carry a meaning; the build keeps the word", () => {
		const { level: withMeaning } = level({
			[join(UNIT, "lessons", "kx-u01-l01-circles.json")]: json({
				...LESSON,
				vocabulary: [{ word: "circle", meaning: "a round shape" }, "round"],
			}),
		})
		expect(withMeaning!.units[0]!.lessons[0]!.vocabulary).toEqual(["circle", "round"])
	})

	test("a word that means something else in a later lesson keeps that lesson's meaning", () => {
		const { level: two } = level({
			[join(UNIT, "lessons", "kx-u01-l01-circles.json")]: json({
				...LESSON,
				vocabulary: [{ word: "scale", meaning: "a tool that weighs" }, "round"],
			}),
			[join(UNIT, "lessons", "kx-u01-l02-squares.json")]: json({
				...LESSON,
				id: "kx-u01-l02",
				vocabulary: [{ word: "Scale", meaning: "the numbers beside a graph" }],
			}),
		})
		const unit = two!.units[0]!
		const [first, second] = unit.lessons
		expect(unit.words).toEqual([{ word: "scale", meaning: "a tool that weighs" }])
		expect(first).not.toHaveProperty("words")
		expect(lessonWords(first!, unit)).toEqual([
			{ word: "scale", meaning: "a tool that weighs" },
			{ word: "round", meaning: undefined },
		])
		expect(lessonWords(second!, unit)).toEqual([
			{ word: "Scale", meaning: "the numbers beside a graph" },
		])
	})

	test("lessons run in the order unit.json lists them", () => {
		expect(lv.units[0]!.lessons.map((x) => x.id)).toEqual(["kx-u01-l01", "kx-u01-l02"])
	})

	test("a wrong screen is dropped with a warning and kept under unsupported", () => {
		const i = lv.units[0]!.lessons[0]!.interactive!
		expect(i.screens.map((s) => s.type)).toEqual(["show", "choose", "done"])
		expect(i.unsupported?.map((u) => u.type)).toEqual(["choose"])
		expect(warnings).toEqual([
			"k2: kx-u01-l01 screen 3 (choose) dropped: choose answer out of range",
		])
	})

	test("screens come out in the model's field order, whatever order the source writes", () => {
		expect(Object.keys(lv.units[0]!.lessons[0]!.interactive!.screens[1]!)).toEqual([
			"say",
			"type",
			"options",
			"answer",
		])
	})

	test("fields keep a fixed order in the build output", () => {
		expect(Object.keys(lv)).toEqual([
			"id",
			"name",
			"ages",
			"summary",
			"guide",
			"units",
			"readiness",
		])
		expect(Object.keys(lv.units[0]!).slice(0, 9)).toEqual([
			"id",
			"level",
			"number",
			"title",
			"guide",
			"activities",
			"checks",
			"manipulativePdfs",
			"lessons",
		])
	})
})

describe("the canonical importer warns instead of throwing", () => {
	const lessonJson = join(UNIT, "lessons", "kx-u01-l02-squares.json")

	test("a typo in a field name names the file and the key", () => {
		const { level: l, warnings } = level({
			[lessonJson]: json({ ...LESSON, id: "kx-u01-l02", titel: "Squares" }),
		})
		expect(l!.units[0]!.lessons.map((x) => x.id)).toEqual(["kx-u01-l01"])
		expect(warnings.join("\n")).toContain(
			"content/kx/units/u01-shapes/lessons/kx-u01-l02-squares.json does not match the format",
		)
		expect(warnings.join("\n")).toContain("titel")
	})

	test("an unknown standard code, broken JSON and a missing level.json", () => {
		expect(
			level({
				[lessonJson]: json({ ...LESSON, id: "kx-u01-l02", standards: ["K.CC.4"] }),
			}).warnings.join("\n"),
		).toContain("K.CC.4")
		const spelled = level({
			[lessonJson]: json({ ...LESSON, id: "kx-u01-l02", standards: ["RF.K.1d"] }),
		})
		expect(spelled.warnings.join("\n")).toContain('write "RF.K.1d" as "RF.K.1.d"')
		expect(level({ [lessonJson]: "{ not json" }).warnings.join("\n")).toContain("is not valid JSON")
		const missing = level({ [join(LEVEL, "level.json")]: undefined })
		expect(missing.level).toBeUndefined()
	})

	test("missing files, stray Markdown, unlisted lessons, title mismatch, unknown lesson references", () => {
		const { warnings } = level({
			[join(UNIT, "lessons", "notes.md")]: "scratch",
			[join(UNIT, "lessons", "kx-u01-l03-extra.json")]: json({
				...LESSON,
				id: "kx-u01-l03",
				title: "Extra",
				printablePdfs: ["printables/nope.pdf"],
				checks: [{ ...LESSON.checks[0]!, id: "kx-u01-l03-check", lessons: ["kx-u09-l09"] }],
			}),
			[join(UNIT, "lessons", "kx-u01-l03-extra.md")]: "# Not Extra\n\n## At a glance\n\nHi.\n",
		})
		const w = warnings.join("\n")
		expect(w).toContain("notes.md has no .json file beside it")
		expect(w).toContain("is not in kx-u01's lessons list")
		expect(w).toContain('is headed "Not Extra" but the lesson\'s title is "Extra"')
		expect(w).toContain("printable content/kx/printables/nope.pdf does not exist")
		expect(w).toContain("check kx-u01-l03-check names lesson kx-u09-l09")
	})

	test("a listed lesson with no file, and a duplicate id", () => {
		const { warnings } = level({
			[join(UNIT, "lessons", "kx-u01-l02-squares.json")]: json({
				...LESSON,
				title: "Circles Everywhere",
			}),
			[join(UNIT, "lessons", "kx-u01-l02-squares.md")]: undefined,
		})
		const w = warnings.join("\n")
		expect(w).toContain("kx-u01 lists lesson kx-u01-l02, but no file")
		expect(w).toContain("lesson kx-u01-l01 is in two files")
	})
})

describe("writing the canonical format", () => {
	test("formatJson keeps short things on one line and breaks long ones", () => {
		expect(formatJson({ a: [1, 2], b: { c: "d" } })).toBe('{"a": [1, 2], "b": {"c": "d"}}\n')
		const long = formatJson({ screens: [{ type: "choose", say: "x".repeat(90), options: [1, 2] }] })
		expect(long).toBe(
			`{\n  "screens": [\n    {\n      "type": "choose",\n      "say": "${"x".repeat(90)}",\n      "options": [1, 2]\n    }\n  ]\n}\n`,
		)
		expect(JSON.parse(long)).toEqual({
			screens: [{ type: "choose", say: "x".repeat(90), options: [1, 2] }],
		})
	})

	test("sections, preambles and sections that can't be split again", () => {
		const md = sectionsMarkdown(
			[
				{ heading: "A", markdown: "one" },
				{ heading: "B", markdown: "" },
			],
			"# T",
		)
		expect(md).toBe("# T\n\n## A\n\none\n\n## B\n")
		expect(preamble(md)).toBe("# T\n")
		expect(splitsCleanly({ heading: "A", markdown: "### fine\n```\n## in code\n```" })).toBe(true)
		expect(splitsCleanly({ heading: "A", markdown: "text\n## Inside" })).toBe(false)
		expect(Object.keys(typeFirst({ say: "s", type: "done" }))).toEqual(["type", "say"])
	})

	test("a level written by levelFiles imports back the same", () => {
		const lv = level().level!
		// The broken screen can't be written; take it out first.
		const lesson = lv.units[0]!.lessons[0]!
		const { unsupported: _dropped, ...interactive } = lesson.interactive!
		lesson.interactive = interactive
		const { warnings, comparison } = roundTrip(lv, "content/kx")
		expect(warnings).toEqual([])
		expect(comparison.differences).toEqual([])
	})

	test("compare tells identical, same content and different apart", () => {
		const a = { generatedAt: "1", levels: [{ id: "k2", name: "a" }] } as never
		expect(
			courseDifferences(a, { generatedAt: "2", levels: [{ id: "k2", name: "a" }] } as never)
				.verdict,
		).toBe("identical")
		expect(
			courseDifferences(a, { levels: [{ name: "a", id: "k2" }], generatedAt: "2" } as never)
				.verdict,
		).toBe("same content")
		const d = courseDifferences(a, { generatedAt: "1", levels: [{ id: "k2", name: "b" }] } as never)
		expect(d.verdict).toBe("different")
		expect(d.differences).toEqual(['$.levels[0].name: "a" became "b"'])
		const moved = { generatedAt: "1", levels: [{ id: "k2", name: "a", source: "x.md" }] } as never
		expect(courseDifferences(a, moved).verdict).toBe("different")
		expect(courseDifferences(a, moved, undefined, ["source"]).verdict).toBe("identical")
	})
})

describe("nested guide files, heading anchors and extra facts", () => {
	const { level: l, warnings } = level({
		[join(LEVEL, "level.json")]: json({
			id: "k2",
			name: "KX",
			ages: "4 to 5",
			summary: "A small test level.",
			guide: ["guide.md", { heading: "Scope and sequence", file: "scope.md", nest: true }],
			extra: { weeks: 36, session: { totalMin: "10-15" } },
		}),
		[join(LEVEL, "scope.md")]:
			"# KX scope\n\nThe year.\n\n## Unit 1\n\n### Week 1\n\n```\n## not a heading\n```\n",
		[join(UNIT, "activities.md")]:
			"# Activities\n\n## Shape Hunt {#kx-act-01}\n\nFind 3 circles.\n\n## Plate Trace\n\nTrace a plate.\n",
		[join(UNIT, "unit.json")]: json({
			id: "kx-u01",
			number: 1,
			title: "Shapes",
			lessons: ["kx-u01-l01", "kx-u01-l02"],
			guide: [],
			extra: { movementGame: "freeze dance" },
		}),
	})

	test("a nested file drops its title and moves its headings down, outside code", () => {
		// The fixture's one deliberately wrong screen is the only warning.
		expect(warnings.filter((w) => !w.includes("answer out of range"))).toEqual([])
		expect(l!.guide.at(-1)).toEqual({
			heading: "Scope and sequence",
			markdown: "The year.\n\n### Unit 1\n\n#### Week 1\n\n```\n## not a heading\n```",
		})
	})

	test("an anchor stays in the file and out of the heading", () => {
		expect(l!.units[0]!.activities.map((a) => a.heading)).toEqual(["Shape Hunt", "Plate Trace"])
	})

	test("extra is accepted and is not in the course", () => {
		expect(JSON.stringify(l)).not.toContain("movementGame")
		expect(JSON.stringify(l)).not.toContain("totalMin")
	})
})
