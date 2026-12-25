/**
 * The course's own prose points at lessons and units by id ("Revisit k3-m01-l03"), which means nothing on paper.
 * Before a guide is printed each id becomes the lesson's or unit's name. The app does the same with links
 * (apps/app/src/course/names.ts).
 */
import type { CourseLevel } from "@playhouse/curriculum"

type Titles = ReadonlyMap<string, string>

const ID =
	/(\s*\()?(?<![\w/#-])`?([kg]\d-[a-z]\d\d(?:-[a-z]\d{1,2})?)(-check)?`?(?![\w/]|-\w|\.\w)(\))?/g

/** "k3-pr-number-cards-0-20" is "number cards 0 to 20". */
export const cardName = (id: string): string =>
	id
		.replace(/^[kg]\d-pr-/, "")
		.replace(/(\d+)-(\d+)/g, "$1 to $2")
		.replaceAll("-", " ")

/** Every lesson's and unit's name in a level, by id. */
export const titlesOf = (level: CourseLevel): Titles =>
	new Map(
		level.units.flatMap(
			(u) => [[u.id, u.title], ...u.lessons.map((l) => [l.id, l.title])] as [string, string][],
		),
	)

/** Prose with names in place of ids. An id this level does not have stays as it is. */
export function named(text: string, titles: Titles): string {
	let out = ""
	let last = 0
	for (const m of text.matchAll(ID)) {
		const [whole, open, id, check, close] = m
		const title = titles.get(id!)
		if (!title) continue
		const before = text.slice(last, m.index)
		const end = m.index + whole.length
		const lower = title.toLowerCase()
		// "Rhyme Time (k2-u01-l01)": the name is already just before.
		if (
			open &&
			close &&
			!check &&
			before
				.replace(/[*_"”]*$/, "")
				.toLowerCase()
				.endsWith(lower)
		) {
			out += before
			last = end
			continue
		}
		out += before + (open ?? "")
		// "g6-m01-l01 What a ratio is": the name is just after.
		const next = /^[*_]*(?:: | )/.exec(text.slice(end))?.[0]
		if (
			next &&
			!check &&
			text
				.slice(end + next.length)
				.toLowerCase()
				.startsWith(lower)
		) {
			// "**g3-m01-l01** Equal groups": the bold closes after the name.
			out += title + next.replace(/[: ]/g, "")
			last = end + next.length + title.length
			continue
		}
		out += `"${title}${check ? ": unit check" : ""}"${close ?? ""}`
		last = end
	}
	return out + text.slice(last)
}

/** The parts of the course that people read as prose. Ids, files and codes keep their form. */
const PROSE = new Set([
	"heading",
	"markdown",
	"prompt",
	"lookFor",
	"ifNotYet",
	"ifEasy",
	"milestone",
])

/** A copy of a level or unit whose prose has names in place of ids. */
export function withNames<T>(value: T, titles: Titles, key = ""): T {
	if (typeof value === "string") return (PROSE.has(key) ? named(value, titles) : value) as T
	if (Array.isArray(value)) return value.map((v) => withNames(v, titles, key)) as T
	if (value === null || typeof value !== "object") return value
	return Object.fromEntries(
		Object.entries(value).map(([k, v]) => [k, k === "interactive" ? v : withNames(v, titles, k)]),
	) as T
}
