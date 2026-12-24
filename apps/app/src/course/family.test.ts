/**
 * The family's own changes in the app (course/family.ts): where they are read from, how they are
 * laid over the outline and each level's prose, and how the lesson page shows them.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, describe, expect, test } from "bun:test"
import {
	applyFamily,
	applyFamilyToOutline,
	splitCourse,
	type Course,
	type FamilyEdits,
} from "@playhouse/curriculum"
import raw from "@playhouse/content/course.json"
import { FamilyPages } from "../islands/course/parts"
import { FamilyNote } from "../islands/shared/FamilyNote"
import { renderView } from "../islands/testing"
import { gamesForLesson } from "./practice"
import { buildIndex } from "./data"
import { FAMILY_STORE_KEY } from "../account/Device"
import { loadFamily } from "./family"
import { LevelParts } from "./parts"

const registered = !GlobalRegistrator.isRegistered
if (registered) GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(async () => {
	if (registered) await GlobalRegistrator.unregister()
})
afterEach(() => {
	localStorage.removeItem(FAMILY_STORE_KEY)
})

const FULL = raw as unknown as Course
const first = FULL.levels.find((l) => l.id === "k2")!.units[0]!
const lesson = first.lessons[0]!

const EDITS: FamilyEdits = {
	version: 1,
	lessons: {
		[lesson.id]: {
			title: "Counting the cats",
			sections: { [lesson.teacherEdition[0]!.heading]: "Count the cats on the stairs together." },
			note: "Uses our cats",
			updatedAt: "2026-12-14T10:00:00.000Z",
		},
	},
	units: {},
}

describe("loading the family's changes", () => {
	test("nothing kept, or nothing in it, is the course as written", () => {
		expect(loadFamily()).toBeNull()
		localStorage.setItem(
			FAMILY_STORE_KEY,
			JSON.stringify({ version: 1, lessons: {}, units: {}, levels: {} }),
		)
		expect(loadFamily()).toBeNull()
	})

	test("the version kept on this device is read", () => {
		localStorage.setItem(FAMILY_STORE_KEY, JSON.stringify(EDITS))
		expect(loadFamily()).toEqual(EDITS)
	})

	test("one that can't be read is left out", () => {
		localStorage.setItem(FAMILY_STORE_KEY, "{")
		expect(loadFamily()).toBeNull()
		localStorage.setItem(
			FAMILY_STORE_KEY,
			JSON.stringify({ version: 1, lessons: { x: { standards: [] } }, units: {} }),
		)
		expect(loadFamily()).toBeNull()
	})
})

describe("laying the changes over the app's course", () => {
	test("outline and level parts, loaded by level, give the same lesson as applyFamily", async () => {
		const { outline, parts } = splitCourse(FULL)
		const index = buildIndex(applyFamilyToOutline(outline, EDITS))
		const store = new LevelParts(index, EDITS)
		store.setLoader(async (level) => structuredClone(parts.find((p) => p.level === level)!))
		await store.load(["k2"])
		const shown = index.lessons.get(lesson.id)!
		const expected = applyFamily(FULL, EDITS).levels.find((l) => l.id === "k2")!.units[0]!
			.lessons[0]!
		expect(shown.title).toBe("Counting the cats")
		expect(shown.teacherEdition).toEqual(expected.teacherEdition)
		expect(shown.teacherEdition[0]!.markdown).toBe("Count the cats on the stairs together.")
		expect(shown.interactive).toEqual(expected.interactive)
	})
})

const EVERYTHING: FamilyEdits = {
	version: 1,
	lessons: {
		[lesson.id]: {
			objectiveChild: "I can count the cats.",
			materials: ["our cats"],
			games: [{ kind: "count", max: 5, picture: "cat" }],
			worksheets: {
				pages: [{ kind: "count-circle", max: 5, picture: "cat" }],
				coursePages: "replace",
			},
		},
	},
	units: {
		[first.id]: {
			title: "Cats everywhere",
			guide: { [first.guide[0]!.heading]: "Our own unit guide." },
			pages: {
				pages: [{ kind: "manipulative", item: "letter-tiles", letters: ["c", "a", "t"] }],
				coursePages: "replace",
			},
			note: "Cat theme",
		},
	},
	levels: { k2: { guide: { "Our week": "Cats on Mondays." } } },
}

describe("every material", () => {
	test("the family's games take the place of the ones the app makes", () => {
		const changed = applyFamily(FULL, EVERYTHING).levels.find((l) => l.id === "k2")!.units[0]!
			.lessons[0]!
		expect(gamesForLesson(lesson).length).toBeGreaterThan(0)
		expect(gamesForLesson(changed)).toEqual([
			{ spec: { kind: "count", max: 5, picture: "cat" }, standards: lesson.standards },
		])
	})

	test("worksheets, unit and level guides reach the app through the outline and the level parts", async () => {
		const { outline, parts } = splitCourse(FULL)
		const index = buildIndex(applyFamilyToOutline(outline, EVERYTHING))
		const store = new LevelParts(index, EVERYTHING)
		store.setLoader(async (level) => structuredClone(parts.find((p) => p.level === level)!))
		// Materials are in the outline, for search and the planner, before the level loads.
		expect(index.lessons.get(lesson.id)!.materials).toEqual(["our cats"])
		await store.load(["k2"])
		const shown = index.lessons.get(lesson.id)!
		expect(shown.pages).toEqual([{ kind: "count-circle", max: 5, picture: "cat" }])
		expect(shown.printablePdfs).toEqual([])
		expect(shown.objectiveChild).toBe("I can count the cats.")
		expect(shown.materials).toEqual(["our cats"])
		expect(shown.games).toHaveLength(1)
		// The lesson next to it keeps the course's own printables and "I can" line.
		const next = index.lessons.get(first.lessons[1]!.id)!
		expect(next.printablePdfs).toEqual(first.lessons[1]!.printablePdfs)
		expect(next.printablePdfs.length).toBeGreaterThan(0)
		expect(next.objectiveChild).toBe(first.lessons[1]!.objectiveChild)
		const unit = index.units.get(first.id)!
		expect(unit.title).toBe("Cats everywhere")
		expect(unit.guide[0]!.markdown).toBe("Our own unit guide.")
		expect(unit.manipulativePdfs).toEqual([])
		expect(first.manipulativePdfs.length).toBeGreaterThan(0)
		const level = index.levels.get("k2")!
		expect(level.guide.at(-1)).toEqual({ heading: "Our week", markdown: "Cats on Mondays." })
	})

	test("the family's worksheets are listed in plain words", async () => {
		const html = await renderView((h) =>
			FamilyPages(
				h,
				[{ kind: "letter-trace", letter: "c", case: "both", picture: "cat" }],
				"Your family's worksheets",
				"sub",
			),
		)
		expect(html).toContain("Your family's worksheets")
		expect(html).toContain("Trace a letter")
		expect(html).toContain("letter c; case both; picture cat")
		// Nothing at all without pages: the probe's own <div> stays empty.
		expect(await renderView((h) => FamilyPages(h, undefined, "x", "sub"))).toBe("<div></div>")
	})

	test("the unit and level pages say what changed", async () => {
		const family = EVERYTHING
		expect(await renderView((h) => FamilyNote(h, { unitId: first.id, family }))).toContain(
			"This unit is personalized: Cat theme",
		)
		expect(await renderView((h) => FamilyNote(h, { levelId: "k2", family }))).toContain(
			"This level's guide is personalized.",
		)
	})
})

describe("showing the changes", () => {
	test("the lesson page says when a lesson is changed", async () => {
		const html = await renderView((h) =>
			FamilyNote(h, {
				lessonId: lesson.id,
				unitId: first.id,
				family: EDITS,
			}),
		)
		expect(html).toContain("This lesson is personalized: Uses our cats")
		// Nothing at all for a lesson the family didn't change: the probe's own <div> stays empty.
		expect(await renderView((h) => FamilyNote(h, { lessonId: "other", family: EDITS }))).toBe(
			"<div></div>",
		)
	})
})
