import {
	applyLevelPart,
	LEVEL_NAMES,
	type Course,
	type CourseLevel,
	type LevelPart,
	type LevelId,
	type Together,
} from "@playhouse/curriculum"

/** The course's built files, read by name: the outline, and each level's own part. */
export interface CourseFiles {
	readonly json: (name: string) => Promise<unknown>
}

/** Levels kept whole in memory. One is up to 20 MB once read, and a Worker has 128 MB. */
const KEPT = 2

/** The level a lesson, unit or level id is in: ids start with their level ("g3-m04-l01"). */
export const levelOfId = (id: string): string => id.trim().toLowerCase().split("-")[0] ?? ""

/**
 * The course, holding little of it at a time: the outline (every level, unit and lesson, without
 * their long parts), and whole only the levels that are asked for.
 */
export const makeCourses = (files: CourseFiles) => {
	let outline: Promise<Course> | undefined
	const whole = new Map<string, Promise<CourseLevel>>()

	const getOutline = () =>
		(outline ??= files.json("outline.json").then(
			(found) => found as Course,
			(error: unknown) => {
				outline = undefined
				throw error
			},
		))

	const getLevel = (id: string, thin: CourseLevel): Promise<CourseLevel> => {
		const kept = whole.get(id)
		whole.delete(id)
		const level =
			kept ??
			files.json(`level-${id}.json`).then((part) => {
				const full = structuredClone(thin)
				applyLevelPart(full, part as LevelPart)
				return full
			})
		whole.set(id, level)
		level.catch(() => whole.delete(id))
		for (const old of whole.keys()) {
			if (whole.size <= KEPT) break
			whole.delete(old)
		}
		return level
	}

	return {
		/** The course with the levels these ids are in whole, and the rest as the outline has them. */
		withLevelsOf: async (ids: ReadonlyArray<string>): Promise<Course> => {
			const course = await getOutline()
			const wanted = new Set(ids.map(levelOfId))
			return {
				...course,
				levels: await Promise.all(
					course.levels.map((level) =>
						wanted.has(level.id) ? getLevel(level.id, level) : Promise.resolve(level),
					),
				),
			}
		},
		/** What the corner of a lesson's or unit's worksheet says: the grade and the name, the family's own if it has one. */
		pageName: async (level: LevelId, id: string, own?: string): Promise<string> => {
			const units = (await getOutline()).levels.find((each) => each.id === level)?.units ?? []
			const title =
				own ??
				units.find((unit) => unit.id === id)?.title ??
				units.flatMap((unit) => unit.lessons).find((lesson) => lesson.id === id)?.title
			return title === undefined ? LEVEL_NAMES[level] : `${LEVEL_NAMES[level]} · ${title}`
		},
		/** A level's books and weekly ideas; nothing when the build has none. */
		together: (level: LevelId): Promise<Together | undefined> =>
			files.json(`together-${level}.json`).then(
				(found) => found as Together,
				() => undefined,
			),
		levelIds: async (): Promise<ReadonlyArray<LevelId>> =>
			(await getOutline()).levels.map((level) => level.id),
	}
}
export type Courses = ReturnType<typeof makeCourses>
