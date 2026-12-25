/**
 * The course written by the level teams: the outline from packages/content/generated/app/outline.json
 * (every level, unit and lesson, with each level's prose, screens and checks left out; course/parts.ts
 * loads those one level at a time).
 * K1 to K3 with no lessons in that file yet are filled with the small sample level, marked as a sample. A grade
 * level (G1 to G5) is in the app only once course.json has lessons for it: it never shows a sample.
 */
import {
	applyFamilyToOutline,
	isElementary,
	LEVEL_IDS,
	type Course,
	type CourseLesson,
	type CourseLevel,
	type CourseUnit,
	type FamilyEdits,
	type LevelId,
} from "@playhouse/curriculum"
import raw from "@playhouse/content/app/outline.json"
import { FAMILY } from "./family"
import { sampleLevel } from "./fixture"

export interface CourseIndex {
	course: Course
	/** Levels that show the sample because course.json has no lessons for them. */
	samples: Set<LevelId>
	levels: Map<string, CourseLevel>
	units: Map<string, CourseUnit>
	lessons: Map<string, CourseLesson>
	/** Lessons of each level in teaching order. */
	ordered: Map<LevelId, CourseLesson[]>
}

function lessonCount(l: CourseLevel | undefined): number {
	return l ? l.units.reduce((n, u) => n + u.lessons.length, 0) : 0
}

export function buildIndex(source: Course | null | undefined): CourseIndex {
	const samples = new Set<LevelId>()
	const levelsOut: CourseLevel[] = LEVEL_IDS.flatMap((id): CourseLevel[] => {
		const real = source?.levels?.find((l) => l.id === id)
		if (real && lessonCount(real) > 0) return [real]
		if (isElementary(id)) return []
		samples.add(id)
		const s = sampleLevel(id)
		return [
			real
				? {
						...s,
						name: real.name || s.name,
						ages: real.ages || s.ages,
						summary: real.summary || s.summary,
						guide: [...real.guide, ...s.guide],
					}
				: s,
		]
	})
	const course: Course = { generatedAt: source?.generatedAt ?? "", levels: levelsOut }
	const levels = new Map<string, CourseLevel>()
	const units = new Map<string, CourseUnit>()
	const lessons = new Map<string, CourseLesson>()
	const ordered = new Map<LevelId, CourseLesson[]>()
	for (const l of course.levels) {
		levels.set(l.id, l)
		const list: CourseLesson[] = []
		for (const u of [...l.units].sort((a, b) => a.number - b.number)) {
			units.set(u.id, u)
			for (const les of [...u.lessons].sort(
				(a, b) => (a.week ?? 0) - (b.week ?? 0) || a.order - b.order,
			)) {
				lessons.set(les.id, les)
				list.push(les)
			}
		}
		ordered.set(l.id, list)
	}
	return { course, samples, levels, units, lessons, ordered }
}

/** The course with the family's own changes laid over it (course/family.ts). */
export const COURSE = buildIndex(applyFamilyToOutline(raw as unknown as Course, FAMILY))

/** The course as another kid of the family has it: with their changes, and none of those laid over it here. */
export const courseWith = (edits: FamilyEdits | null): CourseIndex =>
	buildIndex(applyFamilyToOutline(raw as unknown as Course, edits))

/** The levels this build has, in order: K1 to K3 always, and each grade level that has lessons. */
export function courseLevelIds(index: CourseIndex = COURSE): LevelId[] {
	return index.course.levels.map((l) => l.id)
}

export function courseLevel(id: string): CourseLevel | undefined {
	return COURSE.levels.get(id)
}
export function courseUnit(id: string): CourseUnit | undefined {
	return COURSE.units.get(id)
}
export function courseLesson(id: string): CourseLesson | undefined {
	return COURSE.lessons.get(id)
}

/** True when this build is the single HTML file, where the PDFs are not next to the page. */
export const SINGLE_FILE = import.meta.env?.MODE === "single"

/** Where a printed page is served (printables-plugin.ts): "content/k1/a.pdf" is at /printables/k1/a.pdf. */
export function repoHref(path: string): string {
	return `/printables/${path.replace(/^\/+/, "").replace(/^content\//, "")}`
}
