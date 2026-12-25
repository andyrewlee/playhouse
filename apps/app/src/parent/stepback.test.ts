import { describe, expect, test } from "bun:test"
import type { CourseLesson, CourseUnit } from "@playhouse/curriculum"
import type { CourseIndex } from "../course/data"
import type { Attempt } from "../engine/mastery"
import { REVIEW_NOTE } from "./plan"
import { dayName, hardTwice, stepBack, stepBacks, stepBackText, STEP_BACK_DAYS } from "./stepback"

function lesson(id: string, order: number, over: Partial<CourseLesson> = {}): CourseLesson {
	return {
		id,
		title: `Lesson ${id}`,
		level: "k2",
		unitId: "u1",
		order,
		strand: "literacy",
		standards: ["RF.K.2.a"],
		foundations: [],
		objective: "",
		durationMin: 10,
		materials: [],
		manipulatives: [],
		vocabulary: [],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		printablePdfs: [],
		checks: [],
		source: "test",
		...over,
	}
}

const A = lesson("a", 1)
const B = lesson("b", 2)
const C = lesson("c", 3, { prerequisites: ["a", "missing"] })
const D = lesson("d", 4)
const FIRST = lesson("first", 1, { unitId: "u2" })

function indexOf(lessons: CourseLesson[]): CourseIndex {
	const units = new Map<string, CourseUnit>()
	for (const l of lessons) {
		const u = units.get(l.unitId) ?? ({ id: l.unitId, lessons: [] } as unknown as CourseUnit)
		u.lessons.push(l)
		units.set(l.unitId, u)
	}
	return {
		lessons: new Map(lessons.map((l) => [l.id, l])),
		units,
	} as unknown as CourseIndex
}
const INDEX = indexOf([A, B, C, D, FIRST])

let n = 0
/** One sitting of `id` on `day`: `right` of `total` screens finished without the answer shown. */
function sitting(
	id: string,
	day: string,
	right: number,
	total = 4,
	note = "screen 1 (choose)",
): Attempt[] {
	const session = `s${n++}`
	return Array.from({ length: total }, (_, i) => ({
		attempt_id: `${session}-${i}`,
		child_id: "c1",
		skill_id: id,
		standard: null,
		timestamp: `${day}T10:0${i}:00.000Z`,
		session_id: session,
		source: "app" as const,
		prompt_type: "recognize_choice" as const,
		num_choices: 2,
		result: i < right ? ("correct" as const) : ("incorrect" as const),
		hint_level: i < right ? (0 as const) : (3 as const),
		scored_by: "app_auto" as const,
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note,
		evidence_ref: null,
	}))
}

describe("step back when stuck", () => {
	test("hard twice means the last two lesson sittings were both below the bar", () => {
		expect(hardTwice(sitting("d", "2026-12-01", 1), "d")).toBeNull()
		const twice = [...sitting("d", "2026-12-01", 1), ...sitting("d", "2026-12-02", 2)]
		expect(hardTwice(twice, "d")?.map((s) => s.day)).toEqual(["2026-12-01", "2026-12-02"])
		// Half right is still below the bar; a good sitting after them clears it.
		expect(hardTwice([...twice, ...sitting("d", "2026-12-03", 3)], "d")).toBeNull()
		// Review game rows are not sittings of the lesson.
		const review = sitting("d", "2026-12-03", 0, 1, `${REVIEW_NOTE}: screen 2 (choose)`)
		expect(hardTwice([...sitting("d", "2026-12-01", 1), ...review], "d")).toBeNull()
	})

	test("tapping until one is right is hard too; one slip or a single hint is not", () => {
		const tries = (day: string, ...hints: (0 | 1 | 2)[]): Attempt[] =>
			sitting("d", day, hints.length, hints.length).map((a, i) => ({
				...a,
				hint_level: hints[i]!,
			}))
		const guess = [...tries("2026-12-01", 0, 1, 2, 2), ...tries("2026-12-02", 1, 0, 1, 2)]
		expect(hardTwice(guess, "d")).not.toBeNull()
		const slip = [...tries("2026-12-01", 0, 1, 0, 0), ...tries("2026-12-02", 0, 0, 1, 1)]
		expect(hardTwice(slip, "d")).toBeNull()
	})

	test("steps back to a prerequisite in the course, else the lesson before it in the unit", () => {
		const hard = (id: string) => [...sitting(id, "2026-12-01", 0), ...sitting(id, "2026-12-02", 1)]
		const c = stepBack(C, hard("c"), "2026-12-03", INDEX)!
		expect(c.target?.id).toBe("a")
		expect(c.via).toBe("prerequisite")
		expect(c.comeBack).toBe(`2026-12-0${2 + STEP_BACK_DAYS}`)
		expect(c.ready).toBe(false)
		const d = stepBack(D, hard("d"), "2026-12-03", INDEX)!
		expect(d.target?.id).toBe("c")
		expect(d.via).toBe("previous")
		const first = stepBack(FIRST, hard("first"), "2026-12-03", INDEX)!
		expect(first.target).toBeUndefined()
		expect(first.via).toBeNull()
	})

	test("the weakest prerequisite comes first", () => {
		const E = lesson("e", 5, { prerequisites: ["a", "b"] })
		const idx = indexOf([A, B, E])
		const log = [
			...sitting("a", "2026-11-20", 0),
			...sitting("b", "2026-11-20", 4),
			...sitting("b", "2026-11-22", 4),
			...sitting("e", "2026-12-01", 0),
			...sitting("e", "2026-12-02", 0),
		]
		// a was missed (not started), b was right twice (developing): step back to a.
		expect(stepBack(E, log, "2026-12-02", idx)?.target?.id).toBe("a")
	})

	test("ready on the come-back day, gone two weeks later, newest first in the list", () => {
		const log = [
			...sitting("c", "2026-11-01", 0),
			...sitting("c", "2026-11-02", 0),
			...sitting("d", "2026-12-01", 1),
			...sitting("d", "2026-12-02", 1),
		]
		expect(stepBack(D, log, "2026-12-05", INDEX)?.ready).toBe(true)
		expect(stepBack(C, log, "2026-12-05", INDEX)).toBeNull()
		expect(
			stepBacks([A, B, C, D], log.slice(0, 8), "2026-11-04", INDEX).map((s) => s.lesson.id),
		).toEqual(["c"])
		const both = [...sitting("c", "2026-12-01", 0), ...sitting("c", "2026-12-03", 0), ...log]
		expect(stepBacks([A, B, C, D], both, "2026-12-04", INDEX).map((s) => s.lesson.id)).toEqual([
			"c",
			"d",
		])
	})

	test("plain, warm words for the parent, with no em dashes", () => {
		const log = [...sitting("c", "2026-12-01", 0), ...sitting("c", "2026-12-02", 0)]
		const s = stepBack(C, log, "2026-12-03", INDEX)!
		const text = stepBackText(s, { lesson: "Blend 3 sounds", target: "Blend 2 sounds" }, "Saturday")
		expect(text).toBe(
			'"Blend 3 sounds" was hard twice, and that\'s normal. Practise "Blend 2 sounds", the lesson it builds on, and come back to it on Saturday.',
		)
		const ready = stepBackText({ ...s, ready: true }, { lesson: "Blend 3 sounds" }, "Saturday")
		expect(ready).toContain("try it again")
		for (const t of [text, ready]) expect(t).not.toContain("—")
		expect(dayName("2026-12-05", "2026-12-03")).toMatch(/Saturday|samedi|Samstag|\S/)
	})
})
