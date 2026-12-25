/**
 * Catching up: the shortest honest way back to a child's own grade, for a family that asks for it.
 *
 * Math: from the grade where the child is, only the units that are the major work of their grade, or every unit
 * if the parent would rather, then all of the child's own grade. Which work is major is Student Achievement
 * Partners' list for the Common Core ("Focus in Mathematics", achievethecore.org/page/634). It adds the units
 * behind fluencies those pages ask for that aren't major work. The same pages warn that what is left out leaves
 * gaps, so the app says that it is left out.
 *
 * Reading: the word lessons of the lower grades, a few minutes a day beside the child's own grade's English,
 * whose texts the grown-up reads aloud.
 */
import type { CourseUnit } from "./course"
import { LEVEL_IDS } from "./levels"
import type { LevelId } from "./types"
import type { Step, Track } from "./year"

export interface CatchUp {
	/** Math goes up to the child's grade from the one it is in now: by the units that grade stands on, or by every unit. */
	readonly math?: true | "every"
	/** A second math lesson on four days a week. */
	readonly extraMath?: true
	/** The grade the word lessons start from. */
	readonly reading?: LevelId
}

const at = (level: LevelId): number => LEVEL_IDS.indexOf(level)
/** The first grade that can be caught up from: before it a level is one plan. */
const FIRST = LEVEL_IDS.indexOf("k3")

/** What was kept of the choice, with anything that no longer holds left out. */
export function catchUpOf(level: LevelId, math: LevelId | undefined, kept: unknown): CatchUp {
	if (typeof kept !== "object" || kept === null) return {}
	const { math: on, extraMath, reading } = kept as Record<string, unknown>
	const from = LEVEL_IDS.find((l) => l === reading)
	const behind = math !== undefined && at(math) >= FIRST && at(math) < at(level)
	return {
		...((on === true || on === "every") && behind ? { math: on } : {}),
		...((on === true || on === "every") && behind && extraMath === true ? { extraMath: true } : {}),
		...(from && at(from) >= FIRST && at(from) < at(level) ? { reading: from } : {}),
	}
}

/** The grades from one up to another, without the last. */
export const levelsUpTo = (from: LevelId, to: LevelId): LevelId[] =>
	LEVEL_IDS.slice(at(from), at(to))

/**
 * The clusters marked "Major" in Student Achievement Partners' "Where to Focus" pages for Kindergarten to Grade 8
 * (achievethecore.org/page/634), read from the marks on the pages themselves.
 */
const MAJOR = new Set(
	[
		"K.CC.A K.CC.B K.CC.C K.OA.A K.NBT.A",
		"1.OA.A 1.OA.B 1.OA.C 1.OA.D 1.NBT.A 1.NBT.B 1.NBT.C 1.MD.A",
		"2.OA.A 2.OA.B 2.NBT.A 2.NBT.B 2.MD.A 2.MD.B",
		"3.OA.A 3.OA.B 3.OA.C 3.OA.D 3.NF.A 3.MD.A 3.MD.C",
		"4.OA.A 4.NBT.A 4.NBT.B 4.NF.A 4.NF.B 4.NF.C",
		"5.NBT.A 5.NBT.B 5.NF.A 5.NF.B 5.MD.C",
		"6.RP.A 6.NS.A 6.NS.C 6.EE.A 6.EE.B 6.EE.C",
		"7.RP.A 7.NS.A 7.EE.A 7.EE.B",
		"8.EE.A 8.EE.B 8.EE.C 8.F.A 8.F.B 8.G.A 8.G.B",
	].flatMap((grade) => grade.split(" ")),
)
/** Fluencies the same pages require that aren't in a major cluster: adding to 1,000, long division, decimals. */
const FLUENT = new Set(["3.NBT.A.2", "6.NS.B.2", "6.NS.B.3"])

/** Whether later grades stand on a unit: at least half its lessons are major work or a required fluency. */
export function standsUnder(unit: Pick<CourseUnit, "lessons">): boolean {
	const counts = unit.lessons.filter((l) =>
		l.standards.some((s) => FLUENT.has(s) || MAJOR.has(s.split(".").slice(0, 3).join("."))),
	)
	return unit.lessons.length > 0 && counts.length * 2 >= unit.lessons.length
}

export const levelOfId = (id: string): LevelId | undefined =>
	LEVEL_IDS.find((l) => id.startsWith(`${l}-`))

/** Whether a step of a catching-up track is still from before the child's own grade. */
export const isBelow = (track: Track, step: Pick<Step, "unitId">): boolean => {
	const level = levelOfId(step.unitId)
	return track.catchUp !== undefined && level !== undefined && at(level) < at(track.catchUp)
}

const checksOf = (track: Track, unitId: string) =>
	track.steps.filter((s) => s.unitId === unitId && !s.lessonId && !s.ready)

/**
 * Units below the child's own grade whose check is done and whose lessons aren't all: the child knew the rest.
 * In the child's own grade a check ticked early takes nothing off the plan.
 */
export function passedOver(
	tracks: readonly Track[],
	done: ReadonlySet<string>,
): { readonly unitId: string; readonly checks: readonly Step[] }[] {
	return tracks.flatMap((track) => {
		if (!track.catchUp) return []
		return [...new Set(track.steps.map((s) => s.unitId))].flatMap((unitId) => {
			if (!isBelow(track, { unitId })) return []
			const checks = checksOf(track, unitId)
			const left = track.steps.some((s) => s.unitId === unitId && s.lessonId && !done.has(s.key))
			const passed = checks.length > 0 && checks.every((s) => done.has(s.key))
			return left && passed ? [{ unitId, checks }] : []
		})
	})
}

/** The checks of a unit about to begin, for a child who may know it already; none once it is begun. */
export function checksToTry(track: Track, next: Step | undefined): readonly Step[] {
	if (!next?.lessonId || !isBelow(track, next)) return []
	const first = track.steps.find((s) => s.unitId === next.unitId)
	return first?.key === next.key ? checksOf(track, next.unitId) : []
}

/** School weeks until the lessons from before the child's own grade are done, with so many school days in each. */
export function weeksToGrade(
	track: Track,
	done: ReadonlySet<string>,
	days: number,
	from?: string,
): number {
	const start = Math.max(0, from ? track.steps.findIndex((s) => s.lessonId === from) : 0)
	const left = track.steps.slice(start).filter((s) => isBelow(track, s) && !done.has(s.key)).length
	return Math.ceil(left / ((track.perWeek * days) / 5))
}
