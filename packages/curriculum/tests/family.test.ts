import { describe, expect, test } from "bun:test"
import {
	applyFamily,
	applyFamilyToOutline,
	applyFamilyToPart,
	editSections,
	emptyFamily,
	headingKey,
	isEmptyFamily,
	joinCourse,
	parseFamily,
	splitCourse,
	unknownFamilyIds,
	type Course,
	type CourseLesson,
	type FamilyEdits,
} from "../src"

const lesson = (id: string): CourseLesson => ({
	id,
	level: "k2",
	unitId: "k2-u01",
	order: 1,
	title: "Rhyme Time",
	strand: "literacy",
	standards: ["RF.K.2.a"],
	foundations: [],
	objective: "Hear rhymes.",
	durationMin: 15,
	materials: ["rhyme cards"],
	manipulatives: [],
	vocabulary: ["rhyme"],
	review: [],
	prerequisites: [],
	teacherEdition: [
		{ heading: "Goal", markdown: "Hear rhymes." },
		{ heading: "Hands-on", markdown: "Rhyme Basket." },
		{ heading: "Questions to ask", markdown: "Warm-up: ..." },
	],
	interactive: {
		screenMin: 6,
		parentIntro: "Sit together.",
		screens: [{ type: "show", say: "Cat, hat.", show: { picture: "cat" } }],
	},
	printablePdfs: ["printables/u01/x.pdf"],
	checks: [
		{
			id: "c1",
			prompt: "Say cat. What rhymes?",
			lookFor: "Says hat.",
			ifNotYet: "Sing it.",
			ifEasy: "Make up one.",
			standards: ["RF.K.2.a"],
		},
	],
	source: "content/k2/units/u01/lessons/x.json",
})

const course = (): Course => ({
	generatedAt: "",
	levels: [
		{
			id: "k2",
			name: "K2",
			ages: "4 to 5",
			summary: "",
			guide: [{ heading: "Level guide", markdown: "..." }],
			readiness: [
				{
					id: "r1",
					prompt: "Rhyme?",
					lookFor: "Yes.",
					ifNotYet: "Later.",
					standards: ["RF.K.2.a"],
				},
			],
			units: [
				{
					id: "k2-u01",
					level: "k2",
					number: 1,
					title: "All About Me",
					guide: [{ heading: "Overview", markdown: "Me and my family." }],
					activities: [
						{ heading: "Rhyme Basket", markdown: "Feed the bear." },
						{ heading: "Name Hunt", markdown: "Find letters." },
					],
					checks: [
						{
							id: "u1",
							prompt: "Name?",
							lookFor: "Says it.",
							ifNotYet: "Practise.",
							standards: ["RF.K.2.a"],
						},
					],
					manipulativePdfs: ["manipulatives/cards.pdf"],
					lessons: [lesson("k2-u01-l01"), lesson("k2-u01-l02")],
				},
			],
		},
	],
})

const edits = (): FamilyEdits => ({
	version: 1,
	lessons: {
		"k2-u01-l01": {
			title: "Dino Rhymes",
			materials: ["toy dinosaurs"],
			screens: [{ type: "show", say: "Dino, rhino.", show: { picture: "cat" } }],
			sections: { "hands-on": "Dino dig.", "Questions to ask": null, "Our song": "Sing it." },
		},
	},
	units: {
		"k2-u01": {
			activities: { "Rhyme Basket": "Feed the dinosaur.", "Stomp Game": "Stomp each rhyme." },
		},
	},
})

/** Edits to every kind of material. */
const everything = (): FamilyEdits => {
	const e = edits()
	Object.assign(e.lessons["k2-u01-l01"]!, {
		objectiveChild: "I can rhyme with dinosaurs.",
		sessions: 2,
		manipulatives: ["dino counters"],
		checks: { c1: { prompt: "Say dino. What rhymes?", ifEasy: null } },
		worksheets: { pages: [{ kind: "coloring", pictures: ["cat"] }], coursePages: "replace" },
		games: [
			{
				kind: "rhyme",
				pairs: [
					["cat", "hat"],
					["fox", "box"],
				],
			},
		],
	})
	e.units["k2-u01"] = {
		...e.units["k2-u01"],
		title: "All About Us",
		theme: "family",
		guide: { Overview: "Our family and our pets." },
		checks: { u1: { lookFor: "Says their name." } },
		pages: {
			pages: [{ kind: "manipulative", item: "letter-tiles", letters: ["d", "i", "n", "o"] }],
			coursePages: "keep",
		},
	}
	e.levels = {
		k2: { guide: { "Level guide": "Our year." }, readiness: { r1: { prompt: "Can they rhyme?" } } },
	}
	return e
}

describe("family edits", () => {
	test("lay over the course without changing it", () => {
		const c = course()
		const before = structuredClone(c)
		const out = applyFamily(c, edits())
		expect(c).toEqual(before)
		const l = out.levels[0]!.units[0]!.lessons[0]!
		expect(l.title).toBe("Dino Rhymes")
		expect(l.materials).toEqual(["toy dinosaurs"])
		expect(l.interactive?.screens[0]?.say).toBe("Dino, rhino.")
		expect(l.interactive?.parentIntro).toBe("Sit together.")
		expect(l.standards).toEqual(["RF.K.2.a"])
		expect(l.teacherEdition).toEqual([
			{ heading: "Goal", markdown: "Hear rhymes." },
			{ heading: "Hands-on", markdown: "Dino dig." },
			{ heading: "Our song", markdown: "Sing it." },
		])
		expect(out.levels[0]!.units[0]!.activities.map((a) => a.markdown)).toEqual([
			"Feed the dinosaur.",
			"Find letters.",
			"Stomp each rhyme.",
		])
		// the lesson without edits is the same object
		expect(out.levels[0]!.units[0]!.lessons[1]).toBe(c.levels[0]!.units[0]!.lessons[1]!)
	})

	test("give the same course through the app's split as on the whole course", () => {
		const c = course()
		const split = splitCourse(c)
		const viaSplit = joinCourse({
			outline: applyFamilyToOutline(split.outline, edits()),
			parts: split.parts.map((p) => applyFamilyToPart(p, edits())),
		})
		expect(viaSplit).toEqual(applyFamily(c, edits()))
	})

	test("no edits change nothing", () => {
		const c = course()
		expect(applyFamily(c, emptyFamily())).toBe(c)
		expect(applyFamily(c, null)).toBe(c)
		expect(isEmptyFamily(emptyFamily())).toBe(true)
		expect(isEmptyFamily(edits())).toBe(false)
	})

	test("headings match whatever their case, spacing or anchor", () => {
		expect(headingKey("  Book Nest  Picnic {#k1-act-u01-01}")).toBe("book nest picnic")
		expect(editSections([{ heading: "Goal", markdown: "a" }], { " GOAL ": "b" })).toEqual([
			{ heading: "Goal", markdown: "b" },
		])
	})

	test("name the lessons, units, levels and check items the course doesn't have", () => {
		const e = edits()
		e.lessons["k2-u09-l01"] = { title: "Gone" }
		e.lessons["k2-u01-l02"] = { checks: { nope: { prompt: "?" } } }
		e.levels = { g9: { guide: { A: "b" } } }
		expect(unknownFamilyIds(course(), e)).toEqual({
			lessons: ["k2-u09-l01"],
			units: [],
			levels: ["g9"],
			checks: ["k2-u01-l02: nope"],
		})
	})

	test("change every kind of material, keeping ids, standards and skills", () => {
		const c = course()
		const before = structuredClone(c)
		const out = applyFamily(c, everything())
		expect(c).toEqual(before)
		const level = out.levels[0]!
		const unit = level.units[0]!
		const l = unit.lessons[0]!
		expect(l.objectiveChild).toBe("I can rhyme with dinosaurs.")
		expect(l.sessions).toBe(2)
		expect(l.manipulatives).toEqual(["dino counters"])
		expect(l.checks).toEqual([
			{
				id: "c1",
				prompt: "Say dino. What rhymes?",
				lookFor: "Says hat.",
				ifNotYet: "Sing it.",
				standards: ["RF.K.2.a"],
			},
		])
		expect(l.pages).toEqual([{ kind: "coloring", pictures: ["cat"] }])
		expect(l.printablePdfs).toEqual([])
		expect(l.games?.[0]?.kind).toBe("rhyme")
		expect(l.standards).toEqual(["RF.K.2.a"])
		expect(unit.title).toBe("All About Us")
		expect(unit.theme).toBe("family")
		expect(unit.guide).toEqual([{ heading: "Overview", markdown: "Our family and our pets." }])
		expect(unit.checks[0]!.lookFor).toBe("Says their name.")
		expect(unit.pages?.length).toBe(1)
		expect(unit.manipulativePdfs).toEqual(["manipulatives/cards.pdf"])
		expect(level.guide[0]!.markdown).toBe("Our year.")
		expect(level.readiness[0]!.prompt).toBe("Can they rhyme?")
		// The other lesson keeps the course's own pages and checks.
		expect(unit.lessons[1]!.printablePdfs).toEqual(["printables/u01/x.pdf"])
	})

	test("give the same course through the app's split for every kind of material", () => {
		const c = course()
		const split = splitCourse(c)
		const viaSplit = joinCourse({
			outline: applyFamilyToOutline(split.outline, everything()),
			parts: split.parts.map((p) => applyFamilyToPart(p, everything())),
		})
		expect(viaSplit).toEqual(applyFamily(c, everything()))
	})

	test("lay edits to what only a level's pages read over that level's part, not the outline", () => {
		const e = everything()
		e.units["k2-u01"]!.pages!.coursePages = "replace"
		const split = splitCourse(course())
		const outline = applyFamilyToOutline(split.outline, e)
		const lesson = outline.levels[0]!.units[0]!.lessons[0]!
		expect("objectiveChild" in lesson).toBe(false)
		expect([lesson.printablePdfs, lesson.source]).toEqual([[], ""])
		expect(lesson.materials).toEqual(["toy dinosaurs"])
		expect(outline.levels[0]!.units[0]!.theme).toBe("family")
		const part = applyFamilyToPart(split.parts[0]!, e)
		expect(part.lessons["k2-u01-l01"]!.objectiveChild).toBe("I can rhyme with dinosaurs.")
		expect(part.lessons["k2-u01-l01"]!.printablePdfs).toEqual([])
		expect(part.lessons["k2-u01-l02"]!.printablePdfs).toEqual(["printables/u01/x.pdf"])
		expect(part.lessons["k2-u01-l01"]!.source).toBe("content/k2/units/u01/lessons/x.json")
		expect(part.units["k2-u01"]!.manipulativePdfs).toEqual([])
		// The course's own part is not changed.
		expect(split.parts[0]!.units["k2-u01"]!.manipulativePdfs).toEqual(["manipulatives/cards.pdf"])
		expect(joinCourse({ outline, parts: [part] })).toEqual(applyFamily(course(), e))
	})
})

describe("parseFamily", () => {
	test("reads a family file", () => {
		const r = parseFamily(JSON.stringify(edits()))
		expect(r.ok).toBe(true)
		if (r.ok) expect(r.edits).toEqual(edits())
	})

	test("says what is wrong instead of throwing", () => {
		expect(parseFamily("{not json").ok).toBe(false)
		expect(parseFamily({ version: 2, lessons: {}, units: {} }).ok).toBe(false)
		expect(
			parseFamily({ version: 1, lessons: { x: { standards: ["K.CC.A.1"] } }, units: {} }).ok,
		).toBe(false)
		expect(
			parseFamily({ version: 1, lessons: { x: { screens: [{ type: "nope" }] } }, units: {} }).ok,
		).toBe(false)
		// Worksheets and games are checked specs; a check item's standards can't change.
		const page = (p: unknown) =>
			parseFamily({
				version: 1,
				lessons: { x: { worksheets: { pages: [p], coursePages: "keep" } } },
				units: {},
			}).ok
		expect(page({ kind: "coloring", pictures: ["cat"] })).toBe(true)
		expect(page({ kind: "coloring", pictures: ["not-a-picture"] })).toBe(false)
		expect(page({ kind: "number-trace", number: 500 })).toBe(false)
		expect(page({ kind: "drawing-board" })).toBe(false)
		expect(
			parseFamily({ version: 1, lessons: { x: { games: [{ kind: "count", max: 0 }] } }, units: {} })
				.ok,
		).toBe(false)
		expect(
			parseFamily({ version: 1, lessons: { x: { checks: { c1: { standards: [] } } } }, units: {} })
				.ok,
		).toBe(false)
		expect(parseFamily(everything()).ok).toBe(true)
	})
})
