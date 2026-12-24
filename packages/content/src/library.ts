/**
 * What the Library page lists beyond lessons: each lesson's game, worksheet and check, and each
 * unit's hands-on activities, small enough to load at once (generated/app/library.json). The parts
 * themselves stay in the per-level files.
 */
import type { Course, TeacherSection } from "@playhouse/curriculum"

export interface LibraryLesson {
	/** The kinds of game screen the lesson plays, most used first: "sort", "number-line". */
	readonly games: ReadonlyArray<string>
	/** The lesson's worksheet, as a path under content/, or null. */
	readonly worksheet: string | null
	/** How many check-for-understanding questions it has. */
	readonly checks: number
}

export interface LibraryActivity {
	readonly title: string
	readonly minutes: number | null
}

export interface LibraryUnit {
	readonly activities: ReadonlyArray<LibraryActivity>
	/** How many questions the end-of-unit check has. */
	readonly checks: number
}

export interface LibraryIndex {
	readonly lessons: Readonly<Record<string, LibraryLesson>>
	readonly units: Readonly<Record<string, LibraryUnit>>
}

/** Screens that show or say something; the rest are played. */
const NOT_GAMES = new Set(["show", "done", "listen", "story"])

const minutesOf = (section: TeacherSection): number | null => {
	const found = /\*\*Time:?\*\*:?\s*(?:about\s+)?(\d+)/iu.exec(section.markdown)
	return found ? Number(found[1]) : null
}

export const libraryOf = (course: Course): LibraryIndex => {
	const lessons: Record<string, LibraryLesson> = {}
	const units: Record<string, LibraryUnit> = {}
	for (const level of course.levels)
		for (const unit of level.units) {
			units[unit.id] = {
				activities: unit.activities.map((a) => ({ title: a.heading, minutes: minutesOf(a) })),
				checks: unit.checks.length,
			}
			for (const lesson of unit.lessons) {
				const count = new Map<string, number>()
				for (const { type } of lesson.interactive?.screens ?? [])
					if (!NOT_GAMES.has(type)) count.set(type, (count.get(type) ?? 0) + 1)
				lessons[lesson.id] = {
					games: [...count].sort((a, b) => b[1] - a[1]).map(([type]) => type),
					worksheet: lesson.printablePdfs[0] ?? null,
					checks: lesson.checks.length,
				}
			}
		}
	return { lessons, units }
}
