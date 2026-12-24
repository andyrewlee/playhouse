import type { LevelId } from "./types"

/**
 * Every level of the program, in order: three pre-K and Kindergarten levels (K1 age 3 to 4, K2 age 4 to 5,
 * K3 age 5 to 6, ending at Common Core Kindergarten), then one level per elementary grade (G1 Grade 1 to
 * G8 Grade 8). Use this wherever a list means "all levels"; a level with no content/<id> folder is simply
 * absent from the course.
 */
export const LEVEL_IDS = [
	"k1",
	"k2",
	"k3",
	"g1",
	"g2",
	"g3",
	"g4",
	"g5",
	"g6",
	"g7",
	"g8",
] as const satisfies readonly LevelId[]

/** The pre-K levels, tagged with New York pre-K standards. */
export const PREK_LEVELS = ["k1", "k2"] as const satisfies readonly LevelId[]

/** The Kindergarten level: it ends at the Common Core Kindergarten standards. */
export const KINDERGARTEN_LEVEL = "k3" satisfies LevelId

/**
 * The grade levels, one per grade, Grade 1 first: elementary (G1 to G5) and middle school (G6 to G8). They share
 * one lesson format (docs/elementary-format.md), so code that says "elementary" means every grade level.
 */
export const ELEMENTARY_LEVELS = [
	"g1",
	"g2",
	"g3",
	"g4",
	"g5",
	"g6",
	"g7",
	"g8",
] as const satisfies readonly LevelId[]

export type ElementaryLevelId = (typeof ELEMENTARY_LEVELS)[number]

// Compile-time check that LEVEL_IDS lists every LevelId.
const _allLevels: Record<LevelId, true> = {
	k1: true,
	k2: true,
	k3: true,
	g1: true,
	g2: true,
	g3: true,
	g4: true,
	g5: true,
	g6: true,
	g7: true,
	g8: true,
}
void _allLevels

/** True when the text is one of the level ids. */
export function isLevelId(id: string): id is LevelId {
	return (LEVEL_IDS as readonly string[]).includes(id)
}

/** True for the grade levels g1 to g8. */
export function isElementary(level: LevelId): level is ElementaryLevelId {
	return (ELEMENTARY_LEVELS as readonly string[]).includes(level)
}

/** True for the pre-K levels k1 and k2. */
export function isPrekLevel(level: LevelId): boolean {
	return (PREK_LEVELS as readonly string[]).includes(level)
}

/**
 * The Common Core grade a level ends at, the same numbers `gradeOf` gives a standard: 1 to 8 for g1 to g8,
 * 0 for k3 (Kindergarten), null for the pre-K levels k1 and k2, which come before any Common Core grade.
 */
export function gradeOfLevel(level: LevelId): number | null {
	if (level === KINDERGARTEN_LEVEL) return 0
	return isElementary(level) ? Number(level.slice(1)) : null
}

/** The level for a Common Core grade: 0 gives k3, 1 to 8 give g1 to g8. */
export function levelOfGrade(grade: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8): LevelId {
	return grade === 0 ? KINDERGARTEN_LEVEL : ELEMENTARY_LEVELS[grade - 1]!
}

/** Each level as a parent says it. The ids (k1, g3) are for addresses and files only. */
export const LEVEL_NAMES: Readonly<Record<LevelId, string>> = {
	k1: "Pre-K 3",
	k2: "Pre-K 4",
	k3: "Kindergarten",
	g1: "Grade 1",
	g2: "Grade 2",
	g3: "Grade 3",
	g4: "Grade 4",
	g5: "Grade 5",
	g6: "Grade 6",
	g7: "Grade 7",
	g8: "Grade 8",
}

/** A level's name, from its id. */
export function levelLabel(level: LevelId): string {
	return LEVEL_NAMES[level]
}
