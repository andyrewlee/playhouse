/**
 * The days of a year-end check. The level's guide says which items belong to each ("- **Math day 1:** items 1 to
 * 16 (fractions)."), so the page can show a day at a time in the guide's own numbers.
 */
import type { CheckItem } from "@playhouse/curriculum"

export interface CheckDay {
	readonly name: string
	/** What it is about, in the guide's words. */
	readonly about: string
	readonly independent: boolean
	readonly pacing: string
	readonly materials: readonly string[]
	readonly items: readonly CheckItem[]
}

/** An item's number in the guide: "17" for g3-ready-17, "2.12" for k3-ready-2-12, "4.M2" for k3-ready-4-m2. */
export const itemNumber = (id: string): string | undefined => {
	// Pre-K 4 alternates subject areas, so an item's number differs from its position.
	const preschool = /^k2-u[0-9]{2}-([cm])([0-9]+)$/.exec(id)
	if (preschool) return (preschool[1] === "m" ? "M" : "") + Number(preschool[2])
	const tail = /-ready-(.+)$/.exec(id)?.[1]
	if (!tail) return undefined
	return tail.includes("-") ? tail.replace("-", ".").toUpperCase() : String(Number(tail))
}

const LINE =
	/^- \*\*((?:Math|English|Science|History) day \d):\*\* items ([^(]+)\(([^)]*)\)\.?([^\n]*)/gm

/** Keep the guide's material lists and student pages beside the sitting that needs them. */
function supplies(markdown: string, day: string) {
	const section = markdown.split(/^#{2,3} What you need\s*$/m)[1]?.split(/^#{2,3} /m)[0] ?? ""
	return [...section.matchAll(/^- \*\*([^:]+):\*\* (.+)$/gm)].flatMap(
		([, label = "", text = ""]) => {
			if (label === day) return [text]
			if (
				day.startsWith("Math") &&
				(label === "Math days" || (label === "Math days 1 and 2" && day !== "Math day 3"))
			)
				return [text]
			if (day.startsWith("English") && label.startsWith("English, ")) {
				if (label === "English, reading") return day === "English day 4" ? [] : [text]
				if (label.includes("any day") || day === "English day 3" || day === "English day 4")
					return [text]
			}
			if (
				/^(Science|History)/.test(day) &&
				label.startsWith("Science") &&
				label.includes("history")
			)
				return [text]
			return []
		},
	)
}

/** The check split into the guide's days, or nothing when the guide's list doesn't cover every item once. */
export function checkDays(
	guide: ReadonlyArray<{ readonly markdown: string }>,
	items: readonly CheckItem[],
): readonly CheckDay[] {
	const at = new Map(items.map((item, i) => [itemNumber(item.id), i]))
	const days = guide.flatMap(({ markdown }) =>
		[...markdown.matchAll(LINE)].map(([, name = "", ranges = "", about = "", pacing = ""]) => ({
			pacing: pacing.trim(),
			independent: /\balone\b/.test(about),
			materials: supplies(markdown, name),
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

/** The plan groups science and history as successive sittings of the world track.
 * Use the guide's own order so skipped item numbers never shift a sitting. */
export function scheduledDay(days: readonly CheckDay[], sitting?: string) {
	const match = /^(math|english|world)\/([1-9])$/.exec(sitting ?? "")
	if (!match) return undefined
	const part = match[1]
	return days.filter((day) =>
		part === "world"
			? /^(Science|History) day/.test(day.name)
			: day.name.toLowerCase().startsWith(part + " day"),
	)[Number(match[2]) - 1]
}
