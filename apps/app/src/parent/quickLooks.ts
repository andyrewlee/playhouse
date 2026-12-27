/**
 * The three quick looks a year of Kindergarten to Grade 2 (content/<level>/quick-looks.md): a few one-minute
 * lists in fall, winter and spring that show whether a child keeps up with the year. Today brings each one up
 * for the parent: the fall look in the first weeks, the others once the unit check they go with is done. A
 * look stays for about three weeks of lessons and then goes, so one that was missed never waits behind the next.
 *
 * What the parent saw is kept with the check notes. In Grades 1 and 2 the winter and spring looks are also
 * the last item of a unit's check, and share its answer.
 */
import type { CheckItem, LevelId } from "@playhouse/curriculum"
import { courseUnit } from "../course/data"
import { findLevel } from "../data"
import { checkKey, type CheckPlace, type Progress, type Status } from "../engine/progress"
import type { Settings } from "../engine/settings"
import type { Reached } from "./year"

export const LOOKS_HEADING = "Three quick looks a year"

export type LookPart = "reading" | "math"
export const LOOK_SEASONS = ["fall", "winter", "spring"] as const
export type LookSeason = (typeof LOOK_SEASONS)[number]

export interface Look {
	/** "g1-look-winter-math" */
	readonly id: string
	readonly level: LevelId
	readonly part: LookPart
	readonly season: LookSeason
	/** The unit it comes with: the first of its subject in fall, then the one whose check it follows. */
	readonly unitId: string
}

const UNITS: ReadonlyArray<readonly [LevelId, LookPart, readonly [string, string, string]]> = [
	["k3", "reading", ["f01", "f05", "f10"]],
	["k3", "math", ["m01", "m05", "m10"]],
	["g1", "reading", ["f01", "f02", "f03"]],
	["g1", "math", ["m01", "m04", "m06"]],
	["g2", "reading", ["f01", "f02", "f03"]],
	["g2", "math", ["m01", "m05", "m08"]],
]

export const LOOKS: readonly Look[] = UNITS.flatMap(([level, part, [fall, winter, spring]]) => {
	const look = (season: LookSeason, unit: string): Look => ({
		id: `${level}-look-${season}-${part}`,
		level,
		part,
		season,
		unitId: `${level}-${unit}`,
	})
	return [look("fall", fall), look("winter", winter), look("spring", spring)]
})

export const lookOf = (id: string): Look | undefined => LOOKS.find((l) => l.id === id)

/** "Winter look: reading" */
export const lookTitle = ({ season, part }: Look): string =>
	`${season[0]!.toUpperCase()}${season.slice(1)} look: ${part === "math" ? "numbers" : "reading"}`

// ---------------------------------------------------------------- what the parent saw

const unitPlace = (look: Look): CheckPlace => ({
	level: look.level,
	unit: courseUnit(look.unitId)?.number ?? 0,
	week: 0,
})
const unitItem = (look: Look) => `${look.unitId}-check-look`

/** Where a look's answer is kept, and the item it answers. */
export function lookCheck(look: Look): { place: CheckPlace; item: CheckItem } {
	const shared = look.level !== "k3" && look.season !== "fall"
	const id = shared ? unitItem(look) : look.id
	const written = shared
		? findLevel(look.level)
				?.units.flatMap((u) => u.assessment)
				.find((i) => i.id === id)
		: undefined
	return {
		place: shared ? unitPlace(look) : { level: look.level, unit: 0, week: 0 },
		item: written ?? { id, prompt: lookTitle(look), lookFor: "", ifNotYet: "", standards: [] },
	}
}

const keyOf = (look: Look): string => {
	const { place, item } = lookCheck(look)
	return checkKey(place, item.id)
}

/** What the parent marked for a look, if they did it. */
export function lookStatus(progress: Progress, look: Look): Status | undefined {
	const own = progress.checks[keyOf(look)]
	if (own !== undefined || look.level !== "k3" || look.season === "fall") return own
	// Kindergarten's unit check has one answer for reading and numbers. A low one doesn't say which was low.
	const reading = LOOKS.find(
		(l) => l.level === look.level && l.season === look.season && l.part === "reading",
	)!
	const both = progress.checks[checkKey(unitPlace(reading), unitItem(reading))]
	return look.part === "math" && both === "not-yet" ? undefined : both
}

export interface LowLook {
	readonly look: Look
	/** The look before it was low too: the page says to ask for an evaluation. */
	readonly again: boolean
}

/** The latest look of a subject, when a line of it was in "Extra help now". One is enough. */
export function lowLook(progress: Progress, level: LevelId, part: LookPart): LowLook | undefined {
	const done = LOOKS.filter(
		(l) => l.level === level && l.part === part && lookStatus(progress, l) !== undefined,
	)
	const look = done.at(-1)
	if (!look || lookStatus(progress, look) !== "not-yet") return undefined
	const before = LOOK_SEASONS[LOOK_SEASONS.indexOf(look.season) - 1]
	const last = done.find((l) => l.season === before)
	return { look, again: last !== undefined && lookStatus(progress, last) === "not-yet" }
}

// ---------------------------------------------------------------- when it comes up

/** Weeks of a subject's lessons a look stays on Today. */
const WEEKS_UP = 3

type WithLooks = Settings & { skippedLooks?: readonly string[] }

const skipped = (settings: Settings): readonly string[] =>
	(settings as WithLooks).skippedLooks ?? []

/** Settings with some looks put away for good. */
export const skipLooks = (settings: Settings, ids: readonly string[]): Settings => {
	const next: WithLooks = {
		...settings,
		skippedLooks: [...new Set([...skipped(settings), ...ids])],
	}
	return next
}

const isUp = (look: Look, reached: readonly Reached[]): boolean => {
	const at = reached.find(({ track }) => track.steps.some((s) => s.unitId === look.unitId))
	if (!at) return false
	const { track, position } = at
	// A catch-up track can span several school years. Its first week belongs only to the first grade.
	const gradeStart = track.steps.findIndex((s) => s.unitId.startsWith(look.level + "-"))
	if (track.catchUp && !track.steps[position]?.unitId.startsWith(look.level + "-")) return false
	const from =
		look.season === "fall"
			? gradeStart
			: track.steps.findIndex((s) => s.key === `${look.unitId}:check`) + 1
	return (
		(look.season === "fall" || from > 0) &&
		position >= from &&
		position < from + WEEKS_UP * track.perWeek
	)
}

/**
 * The looks to show today, reading before numbers. None on the family's very first day, nor once the year's
 * lessons are over. One marked today stays until tomorrow, with what to do next.
 */
export function looksUp(
	reached: readonly Reached[],
	{ progress, settings }: { readonly progress: Progress; readonly settings: Settings },
	today: string,
): Look[] {
	if (!reached.some((r) => r.begun)) return []
	if (reached.every((r) => r.position >= r.track.steps.length)) return []
	const away = skipped(settings)
	return LOOKS.filter(
		(look) =>
			!away.includes(look.id) &&
			isUp(look, reached) &&
			(lookStatus(progress, look) === undefined ||
				progress.entries.some((e) => e.date === today && e.source === `check:${keyOf(look)}`)),
	)
}
