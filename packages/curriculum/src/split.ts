/**
 * The course split for the lessons app, so a device downloads only the levels it shows.
 *
 * Most of course.json belongs to one level's pages: the grown-up's prose (each lesson's teacher's
 * edition, each unit's guide and hands-on activities, the level's guide), the screens the child
 * plays, and the check items (each lesson's, each unit's and the level's readiness check). So do the
 * fields only a lesson's or unit's own page reads: each lesson's "I can" line, printable PDFs,
 * source path and own meanings of words, and each unit's manipulative PDFs and the meanings of its words. The app bundles an outline of every level with
 * those left out (as empty strings and lists, and no screens or "I can" line, so the outline is
 * still a valid `Course`), and loads one `LevelPart` per level when a page needs it. What stays in
 * the outline is what pages read across levels (Today and the planner, search, standards, the skill
 * map, progress, placement): titles, standards, skills, objectives, materials, vocabulary, unit
 * themes, prerequisites and the like.
 *
 * The convention, for anything that adds levels or changes lessons:
 * - One part per level, keyed by the level id (`level-<id>.json`). A new level (Grades 6 to 8, say)
 *   gets its part from the same build with no code to change.
 * - The outline and the parts are a pure function of course.json: `splitCourse` makes them and
 *   `applyLevelPart` puts a part back. `joinCourse(splitCourse(c))` deep-equals `c`.
 * - Anything that changes a lesson (a level team, a parent's edits) changes course.json, or calls
 *   `applyLevelPart` with that level's new part; the app never edits the split files by hand.
 */
import type { Course, CourseLesson, CourseLevel, TeacherSection, UnitWord } from "./course"
import type { CheckItem, LevelId } from "./types"

/** What one lesson keeps in its level's part. */
export interface LessonPart {
	teacherEdition: TeacherSection[]
	checks: CheckItem[]
	/** Left out when the lesson has no screens. */
	interactive?: CourseLesson["interactive"]
	/** The "I can" line for the child; left out when the lesson has none. */
	objectiveChild?: string
	/** Meanings that are this lesson's own; left out when its unit's are right for all its words. */
	words?: UnitWord[]
	printablePdfs: string[]
	source: string
}

/** What one unit keeps in its level's part. */
export interface UnitPart {
	guide: TeacherSection[]
	activities: TeacherSection[]
	checks: CheckItem[]
	manipulativePdfs: string[]
	/** Left out when no word of the unit has a meaning. */
	words?: UnitWord[]
}

/** One level's part of the course, by unit and lesson id. */
export interface LevelPart {
	level: LevelId
	/** The level's guide. */
	guide: TeacherSection[]
	/** The level's readiness check. */
	readiness: CheckItem[]
	units: Record<string, UnitPart>
	lessons: Record<string, LessonPart>
	/**
	 * The official Common Core wording of every code the level's lessons name, by code (see official.ts).
	 * Only the lesson page shows it, so it travels with the level instead of in the app's bundle. Left out
	 * when the split was made without the official text.
	 */
	official?: Record<string, string>
}

/** Looks up a code's official wording: `officialText` from "@playhouse/curriculum/official". */
export type OfficialLookup = (code: string) => string | undefined

export interface SplitCourse {
	/** Every level, unit and lesson, with each level's part left out. */
	outline: Course
	/** One part per level, in the course's level order. */
	parts: LevelPart[]
}

/** The part of one level, taken out of it (the level itself is not changed). */
export function levelPart(level: CourseLevel, officialText?: OfficialLookup): LevelPart {
	const units: LevelPart["units"] = {}
	const lessons: LevelPart["lessons"] = {}
	const official: Record<string, string> = {}
	for (const u of level.units) {
		units[u.id] = {
			guide: u.guide,
			activities: u.activities,
			checks: u.checks,
			manipulativePdfs: u.manipulativePdfs,
			...(u.words === undefined ? {} : { words: u.words }),
		}
		for (const l of u.lessons) {
			lessons[l.id] = {
				teacherEdition: l.teacherEdition,
				checks: l.checks,
				...(l.interactive === undefined ? {} : { interactive: l.interactive }),
				...(l.objectiveChild === undefined ? {} : { objectiveChild: l.objectiveChild }),
				...(l.words === undefined ? {} : { words: l.words }),
				printablePdfs: l.printablePdfs,
				source: l.source,
			}
			if (officialText)
				for (const code of l.standards ?? []) {
					const text = officialText(code)
					if (text) official[code] = text
				}
		}
	}
	return {
		level: level.id,
		guide: level.guide,
		readiness: level.readiness,
		units,
		lessons,
		...(officialText ? { official } : {}),
	}
}

function lessonOutline(lesson: CourseLesson): CourseLesson {
	const { interactive: _screens, objectiveChild: _iCan, words: _words, ...rest } = lesson
	return { ...rest, teacherEdition: [], checks: [], printablePdfs: [], source: "" }
}

/** The level with its part left out: new objects, so the course passed in is not changed. */
export function levelOutline(level: CourseLevel): CourseLevel {
	return {
		...level,
		guide: [],
		readiness: [],
		units: level.units.map(({ words: _words, ...u }) => ({
			...u,
			guide: [],
			activities: [],
			checks: [],
			manipulativePdfs: [],
			lessons: u.lessons.map(lessonOutline),
		})),
	}
}

/** `officialText`, when given, puts each level's official standard wording into its part. */
export function splitCourse(course: Course, officialText?: OfficialLookup): SplitCourse {
	return {
		outline: { ...course, levels: course.levels.map(levelOutline) },
		parts: course.levels.map((level) => levelPart(level, officialText)),
	}
}

/**
 * Put a level's part back into its outline, in place: the level, unit and lesson objects keep
 * their identity, so every index that points at them sees the part. Ids in the part that the
 * level doesn't have are ignored.
 */
export function applyLevelPart(level: CourseLevel, part: LevelPart): void {
	level.guide = part.guide
	level.readiness = part.readiness
	for (const u of level.units) {
		const unit = part.units[u.id]
		if (unit) {
			u.guide = unit.guide
			u.activities = unit.activities
			u.checks = unit.checks
			u.manipulativePdfs = unit.manipulativePdfs
			if (unit.words !== undefined) u.words = unit.words
		}
		for (const l of u.lessons) {
			const lesson = part.lessons[l.id]
			if (!lesson) continue
			l.teacherEdition = lesson.teacherEdition
			l.checks = lesson.checks
			if (lesson.interactive !== undefined) l.interactive = lesson.interactive
			if (lesson.objectiveChild !== undefined) l.objectiveChild = lesson.objectiveChild
			if (lesson.words !== undefined) l.words = lesson.words
			l.printablePdfs = lesson.printablePdfs
			l.source = lesson.source
		}
	}
}

/** The whole course again from its split: a copy, so the split passed in is not changed. */
export function joinCourse(split: SplitCourse): Course {
	const course = structuredClone(split.outline)
	for (const p of split.parts) {
		const level = course.levels.find((l) => l.id === p.level)
		if (level) applyLevelPart(level, p)
	}
	return course
}
