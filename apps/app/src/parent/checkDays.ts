/**
 * The days of a year-end check. The level's guide says which items belong to each ("- **Math day 1:** items 1 to
 * 16 (fractions)."), so the page can show a day at a time in the guide's own numbers.
 */
import type { CheckItem } from "@playhouse/curriculum"

export interface CheckDay {
	readonly name: string
	/** What it is about, in the guide's words. */
	readonly about: string
	readonly items: readonly CheckItem[]
}

/** An item's number in the guide: "17" for g3-ready-17, "2.12" for k3-ready-2-12, "4.M2" for k3-ready-4-m2. */
export const itemNumber = (id: string): string | undefined => {
	const tail = /-ready-(.+)$/.exec(id)?.[1]
	if (!tail) return undefined
	return tail.includes("-") ? tail.replace("-", ".").toUpperCase() : String(Number(tail))
}

const LINE = /^- \*\*((?:Math|English|Science|History) day \d):\*\* items ([^(]+)\(([^)]*)\)/gm

/** The check split into the guide's days, or nothing when the guide's list doesn't cover every item once. */
export function checkDays(
	guide: ReadonlyArray<{ readonly markdown: string }>,
	items: readonly CheckItem[],
): readonly CheckDay[] {
	const at = new Map(items.map((item, i) => [itemNumber(item.id), i]))
	const days = guide.flatMap(({ markdown }) =>
		[...markdown.matchAll(LINE)].map(([, name = "", ranges = "", about = ""]) => ({
			// Science and history have one day each, so "day 1" would promise another.
			name: name.replace(/^(Science|History) day 1$/, "$1 day"),
			about,
			items: ranges
				.split(/,| and /)
				.map((range) => range.trim())
				.filter(Boolean)
				.flatMap((range) => {
					const [from, to = from] = range.split(" to ").map((n) => at.get(n.trim()))
					return from === undefined || to === undefined ? [] : items.slice(from, to + 1)
				}),
		})),
	)
	const placed = days.flatMap((d) => d.items.map((i) => i.id))
	const whole = placed.length === items.length && new Set(placed).size === items.length
	return whole ? days : []
}
