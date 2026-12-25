/**
 * The first-run choices (age, level and starting unit), kept inside the saved settings object
 * through the existing settings atom, so they live in this browser's localStorage with the rest.
 * loadSettings keeps unknown fields, so older copies of the app simply ignore them.
 *
 * The placement check adds a starting lesson per strand (parent/strands.ts), with the level and
 * day it placed into. Choosing a unit by hand clears those, so the family's own choice wins.
 */
import {
	catchUpOf,
	LEVEL_IDS,
	SUBJECT_LEVELS,
	subjectLevelsOf,
	type CatchUp,
	type LevelId,
	type SubjectApart,
	type SubjectLevels,
	type TrackId,
} from "@playhouse/curriculum"
import { readLevel } from "../engine/fluency"
import type { Settings } from "../engine/settings"
import type { StrandStarts } from "../parent/strands"

export interface Setup {
	done: boolean
	age?: number | undefined
	/** The starting unit chosen for each level (a course unit id). */
	starts: Partial<Record<LevelId, string>>
	/** Where each subject starts, when the family chose a unit partway into the year. */
	from?: Partial<Record<TrackId, string>>
	/** Subjects taken from another grade than the child's own. */
	subjects?: SubjectLevels
	/** How the family is catching up to the child's own grade, if it is (curriculum catchup.ts). */
	catchUp?: CatchUp
	/** From the placement check: a starting lesson per strand. */
	strands?: StrandStarts
	/** The level the placement check placed into. */
	placedLevel?: LevelId | undefined
	/** The day of the placement check (YYYY-MM-DD). */
	placedOn?: string | undefined
}

/** A saved placement: where each strand starts, in which level, from which day. */
export interface PlacementRecord {
	strands: StrandStarts
	level: LevelId
	day: string
}

type WithSetup = Settings & { setup?: Setup }

export function setupOf(s: Settings): Setup {
	const raw = (s as WithSetup).setup
	const out: Setup = { done: raw?.done === true, age: raw?.age, starts: raw?.starts ?? {} }
	const subjects = subjectLevelsOf(s.current.level, raw?.subjects)
	if (Object.keys(subjects).length > 0) out.subjects = subjects
	const catchUp = catchUpOf(s.current.level, subjects.math, raw?.catchUp)
	if (Object.keys(catchUp).length > 0) out.catchUp = catchUp
	if (raw?.from) out.from = raw.from
	if (raw?.strands && raw.placedLevel && raw.placedOn) {
		out.strands = raw.strands
		out.placedLevel = raw.placedLevel
		out.placedOn = raw.placedOn
	}
	return out
}

/** The grade of the one-minute read (engine/fluency.ts). */
export const readLevelOf = (s: Settings): LevelId =>
	readLevel(s.current.level, setupOf(s).subjects?.english)

/** The saved placement, if the family used the placement check's suggestion. */
export function placementOf(s: Settings): PlacementRecord | undefined {
	const setup = setupOf(s)
	if (!setup.strands || !setup.placedLevel || !setup.placedOn) return undefined
	return { strands: setup.strands, level: setup.placedLevel, day: setup.placedOn }
}

/**
 * Settings with the level chosen and, when given, where to start in it. A placement (strands and
 * its day) is saved with it; a unit chosen without one clears an earlier placement.
 */
export function withSetup(
	s: Settings,
	choice: {
		level: LevelId
		age?: number | undefined
		unitId?: string | undefined
		from?: Setup["from"]
		strands?: StrandStarts | undefined
		placedOn?: string | undefined
		catchUp?: CatchUp | undefined
	},
): Settings {
	const prev = setupOf(s)
	const starts = { ...prev.starts }
	if (choice.unitId) starts[choice.level] = choice.unitId
	const setup: Setup = { done: true, age: choice.age ?? prev.age, starts }
	const from = choice.unitId ? choice.from : prev.from
	if (from && !choice.strands && Object.keys(from).length > 0) setup.from = from
	if (choice.strands && choice.placedOn) {
		setup.strands = choice.strands
		setup.placedLevel = choice.level
		setup.placedOn = choice.placedOn
		setup.subjects = placedSubjects(choice.level, choice.strands, choice.catchUp)
		if (choice.catchUp && Object.keys(choice.catchUp).length > 0) setup.catchUp = choice.catchUp
	} else if (!choice.unitId && prev.strands) {
		setup.strands = prev.strands
		setup.placedLevel = prev.placedLevel
		setup.placedOn = prev.placedOn
	}
	// Only opening the same level again keeps the subjects' own grades.
	if (!choice.strands && !choice.unitId && choice.level === s.current.level) {
		if (prev.subjects) setup.subjects = prev.subjects
		if (prev.catchUp) setup.catchUp = prev.catchUp
	}
	const next: WithSetup = { ...s, current: { ...s.current, level: choice.level }, setup }
	return next
}

/**
 * The grades a placement found apart from its level: math by its lesson, English by the lower of its
 * two. A start before Kindergarten is Kindergarten's beginning, the first grade a subject can come from.
 * With word lessons of their own to catch up by, reading words doesn't hold the rest of English back.
 */
export function placedSubjects(
	level: LevelId,
	strands: StrandStarts,
	catchUp: CatchUp = {},
): SubjectLevels {
	const english = [
		catchUp.reading ? undefined : gradeOf(strands.phonics),
		gradeOf(strands.language),
	]
		.filter((l) => l !== undefined)
		.sort((a, b) => LEVEL_IDS.indexOf(a) - LEVEL_IDS.indexOf(b))[0]
	// Before Kindergarten only a later grade's math stands apart, Pre-K 4's too.
	const math = SUBJECT_LEVELS.includes(level) ? gradeOf(strands.math) : levelAt(strands.math)
	return subjectLevelsOf(level, { math, english })
}

const levelAt = (lesson: string | undefined): LevelId | undefined =>
	LEVEL_IDS.find((l) => lesson?.startsWith(`${l}-`))

/** The grade a subject comes from when it starts at a lesson. */
function gradeOf(lesson: string | undefined): LevelId | undefined {
	const at = levelAt(lesson)
	return at && !SUBJECT_LEVELS.includes(at) ? SUBJECT_LEVELS[0] : at
}

/** What the starting check offers a child who is well behind. */
export interface CatchUpOffer {
	/** The grade they catch up to: the level the family starts in. */
	readonly level: LevelId
	/** The grade math starts from, when the parent is asked how it catches up. */
	readonly math?: LevelId | undefined
	/** The grade the word lessons start from. */
	readonly reading?: LevelId | undefined
}

/**
 * Math two grades back or more is asked about, for the quick way leaves units out: the family then starts in the
 * child's usual grade, whatever else is behind. Word lessons, which leave nothing out, are offered from Grade 3
 * when reading words is behind the level at all. Null when there is neither.
 */
export function catchUpFor(
	usual: LevelId,
	placed: LevelId,
	strands: StrandStarts,
): CatchUpOffer | null {
	const at = (l: LevelId) => LEVEL_IDS.indexOf(l)
	const behind = (level: LevelId, from: LevelId | undefined) =>
		from && SUBJECT_LEVELS.includes(level) ? at(level) - at(from) : 0
	const goal = at(placed) > at(usual) ? placed : usual
	const [math, words] = [gradeOf(strands.math), gradeOf(strands.phonics)]
	const asked = behind(goal, math) >= 2
	const level = asked ? goal : placed
	const reading = at(level) >= at("g3") && behind(level, words) > 0
	return asked || reading
		? { level, ...(asked ? { math } : {}), ...(reading ? { reading: words } : {}) }
		: null
}

/** Settings with the family's way of catching up. */
export function withCatchUp(s: Settings, catchUp: CatchUp): Settings {
	const next: WithSetup = { ...s, setup: { ...setupOf(s), catchUp } }
	return next
}

/** Settings with one subject taken from a grade, or from the child's own again. */
export function withSubject(s: Settings, subject: SubjectApart, level: LevelId): Settings {
	const setup = setupOf(s)
	const subjects = subjectLevelsOf(s.current.level, { ...setup.subjects, [subject]: level })
	const next: WithSetup = { ...s, setup: { ...setup, subjects } }
	return next
}

/** Mark setup as seen without changing anything else (the "skip" button). */
export function skipSetup(s: Settings): Settings {
	const next: WithSetup = { ...s, setup: { ...setupOf(s), done: true } }
	return next
}
