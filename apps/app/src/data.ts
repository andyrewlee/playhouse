import type { LevelId } from "@playhouse/curriculum"
import type { GameSpec } from "./engine/gradegames"
import { COURSE, courseLevelIds } from "./course/data"
import { PARTS } from "./course/parts"
import {
	practiceLevel,
	type PracticeGame,
	type PracticeLevel,
	type PracticeUnit,
	type PracticeWeek,
} from "./course/practice"

/**
 * Each level's practice games, made from the real course (course/practice.ts) when first asked for.
 * The games come from a level's screens, which arrive with its part (course/parts.ts), so a level
 * made before its part arrived is made again once it has.
 */
const made = new Map<string, { level: PracticeLevel; ready: boolean }>()

function practice(id: string): PracticeLevel | undefined {
	const level = COURSE.levels.get(id)
	if (!level) return undefined
	const ready = PARTS.isReady(id)
	const hit = made.get(id)
	if (hit && (hit.ready || !ready)) return hit.level
	const out = practiceLevel(level)
	made.set(id, { level: out, ready })
	return out
}

/** The practice games of every level, by level, unit and week. */
export function practiceLevels(): PracticeLevel[] {
	return courseLevelIds().flatMap((id) => practice(id) ?? [])
}

export function findLevel(id: LevelId): PracticeLevel | undefined {
	return practice(id)
}

export function findUnit(level: LevelId, unit: number): PracticeUnit | undefined {
	return findLevel(level)?.units.find((u) => u.number === unit)
}

export function findWeek(level: LevelId, unit: number, week: number): PracticeWeek | undefined {
	return findUnit(level, unit)?.weeks.find((w) => w.inUnit === week)
}

export function findGame(
	level: LevelId,
	unit: number,
	week: number,
	index: number,
): PracticeGame | undefined {
	return findWeek(level, unit, week)?.games.find((game) => game.index === index)
}

export function findLesson(
	level: LevelId,
	unit: number,
	week: number,
	index: number,
): GameSpec | undefined {
	return findGame(level, unit, week, index)?.spec
}

/** True for a level this build has (K1 to K3, and a grade level once it has lessons). */
export function isLevelId(x: string | undefined): x is LevelId {
	return x !== undefined && (courseLevelIds() as string[]).includes(x)
}
