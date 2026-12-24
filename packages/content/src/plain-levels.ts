/**
 * The course's authors call the three early levels K1, K2 and K3, and say so all through the prose
 * ("that list goes to K2"). A parent reads those as grades, so the build says each level's name.
 */
import { type Course, LEVEL_NAMES } from "@playhouse/curriculum"

/** Not in a file's name or path, such as "teachers-edition/K2-Unit-01.pdf". */
const CODE = /(?<![\w/])K([123])(?!\w|-Unit|\.\w)/gu

export const plainLevels = (text: string): string =>
	text.replaceAll(CODE, (_, n: "1" | "2" | "3") => LEVEL_NAMES[`k${n}`])

const inAll = (value: unknown): unknown =>
	typeof value === "string"
		? plainLevels(value)
		: Array.isArray(value)
			? value.map(inAll)
			: value !== null && typeof value === "object"
				? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, inAll(part)]))
				: value

/** The course with K1, K2 and K3 written out. The grades say "Grade 3" already. */
export const withPlainLevels = (course: Course): Course => ({
	...course,
	levels: course.levels.map((level) =>
		level.id.startsWith("k") ? (inAll(level) as typeof level) : level,
	),
})
