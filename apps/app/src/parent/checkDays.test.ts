import { describe, expect, test } from "bun:test"
import {
	subjectOf,
	entryName,
	type CheckItem,
	type CourseLevel,
	type LevelId,
} from "@playhouse/curriculum"
import { checkDays, itemNumber, scheduledDay } from "./checkDays"

const item = (id: string) => ({ id }) as CheckItem
const parts = await Promise.all(
	["k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"].map(
		async (id) =>
			(await import(`../../../../packages/content/generated/app/level-${id}.json`)) as {
				level: string
				guide: CourseLevel["guide"]
				readiness: CheckItem[]
			},
	),
)

describe("the days of a year-end check", () => {
	test("items have the guide's numbers", () => {
		expect(["g3-ready-07", "k3-ready-2-12", "k3-ready-4-m2", "g3-m01-c1"].map(itemNumber)).toEqual([
			"7",
			"2.12",
			"4.M2",
			undefined,
		])
	})
	test("ranges, lists and single items, and nothing when one is left out", () => {
		const items = ["1", "2", "3", "4"].map((n) => item(`g3-ready-${n}`))
		const guide = (last: string) => [
			{
				markdown: `- **Math day 1:** items 1 to 2 (sums).\n- **English day 1:** items ${last} (words).`,
			},
		]
		expect(checkDays(guide("3 and 4"), items).map((d) => d.items.length)).toEqual([2, 2])
		expect(checkDays(guide("3"), items)).toEqual([])
	})
	test.each(parts)(
		"$level: every item is on one of Today's days",
		({ level, guide, readiness }) => {
			const id = level as LevelId
			const days = id === "k3" ? 6 : 9
			const guideDays = checkDays(guide, readiness)
			expect(guideDays).toHaveLength(days)
			expect(guideDays.filter((day) => day.independent).map((day) => day.name)).toEqual(
				/^g[3-8]$/.test(id) ? ["Math day 3", "English day 4"] : [],
			)
			if (id === "g2") expect(guideDays[1]?.pacing).toContain("Stop after item 18")
			if (id !== "k3") expect(guideDays.every((d) => d.materials.length > 0)).toBe(true)
			if (/^g[3-8]$/.test(id)) {
				expect(scheduledDay(guideDays, "math/3")?.materials.join(" ")).toContain(
					id + "-year-end-math-alone.pdf",
				)
				const english = scheduledDay(guideDays, "english/4")?.materials.join(" ")
				expect(english).toContain(id + "-year-end-reading-alone.pdf")
				expect(english).toContain(id + "-year-end-writing-alone.pdf")
				expect(scheduledDay(guideDays, "english/1")?.materials.join(" ")).not.toContain("alone.pdf")
			}
			const scheduled = ["math", "english", "world"].flatMap((part) =>
				Array.from(
					{ length: part === "world" || id === "k3" ? 2 : part === "math" ? 3 : 4 },
					(_, i) => scheduledDay(guideDays, part + "/" + (i + 1)),
				),
			)
			expect(scheduled).toEqual([...guideDays])
			for (const track of ["math", "english", "world"]) {
				for (let i = 1; i <= 4; i++) {
					const day = scheduledDay(guideDays, `${track}/${i}`)
					if (!day) continue
					const entry = { key: `${level}-ready-${track}:${i}`, day: "2026-09-08", minutes: 40 }
					const subject = day.name.split(" ")[0]!.toLowerCase()
					expect(subject).toBe(subjectOf(entry, () => undefined))
					const title = entryName(entry, new Map(), new Map()).toLowerCase()
					expect(title).toContain(": " + subject)
					if (track !== "world") expect(title).toContain("day " + i)
				}
			}
			expect(scheduledDay(guideDays, "world/3")).toBeUndefined()
		},
	)
})
