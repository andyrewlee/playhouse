import { describe, expect, test } from "bun:test"
import { type CheckItem, type CourseLevel, type LevelId } from "@playhouse/curriculum"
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
			const scheduled = ["math", "english", "world"].flatMap((part) =>
				Array.from(
					{ length: part === "world" || id === "k3" ? 2 : part === "math" ? 3 : 4 },
					(_, i) => scheduledDay(guideDays, part + "/" + (i + 1)),
				),
			)
			expect(scheduled).toEqual([...guideDays])
			expect(scheduledDay(guideDays, "world/3")).toBeUndefined()
		},
	)
})
