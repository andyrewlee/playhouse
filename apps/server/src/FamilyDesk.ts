import { applyFamilyToTogether, SUBJECT_LEVELS, subjectLevelsOf } from "@playhouse/curriculum"
import { LEVEL_NAMES, LEVELS } from "@playhouse/family/api"
import type { Family, Level } from "@playhouse/family/api"
import {
	FamilySession,
	familyPicturesIn,
	NotSaved,
	PICTURE_PREFIX,
} from "@playhouse/family/session"
import {
	markFor,
	planFor,
	weeklyLevelsOf,
	recordsFor,
	type SchoolKid,
} from "@playhouse/family/school"
import type { FamilyDesk } from "@playhouse/family/tools"
import type { CourseFiles } from "./CourseFiles.ts"
import type { Courses } from "./Courses.ts"
import type { FamilyStore } from "./FamilyStore.ts"
import { readPicture } from "./Pictures.ts"

export interface Caller {
	/** The agent's name, or null for the parent in the app. */
	readonly by: string | null
	readonly mayWrite: boolean
	readonly appUrl: string
}

export interface DeskParts {
	readonly store: FamilyStore
	readonly courses: Courses
	readonly draw: CourseFiles["draw"]
	readonly coursePages: CourseFiles["coursePages"]
	readonly screenTypes: () => Promise<string>
	readonly now: () => Date
}

const levelOf = (asked: string): Level => {
	const wanted = asked.trim().toLowerCase()
	const found = LEVELS.find(
		(level) => level === wanted || LEVEL_NAMES[level].toLowerCase() === wanted,
	)
	if (found === undefined)
		throw new NotSaved(`There is no level "${asked}". Levels: ${LEVELS.join(", ")}.`)
	return found
}

const checkedWords = (interests: ReadonlyArray<string> | undefined, notes: string | undefined) => {
	if (
		interests !== undefined &&
		(interests.length > 20 || interests.some((each) => each.length > 60))
	)
		throw new NotSaved("Keep interests to 20, each of 60 letters or fewer.")
	if (notes !== undefined && notes.length > 2000)
		throw new NotSaved("Keep the notes to 2,000 letters or fewer.")
}

/** One family as a caller may use it. */
export const openDesk = (parts: DeskParts, caller: Caller): FamilyDesk => {
	const { store } = parts
	const mustWrite = () => {
		if (!caller.mayWrite)
			throw new NotSaved(
				"The parent let this agent read, not change things. They can connect it again and allow changes.",
			)
	}
	const pictureNames = () => new Set(store.pictures().map((picture) => picture.name))
	const schoolKid = (asked: string | undefined): SchoolKid & { readonly id: string } => {
		const { id, name, level } = store.kidOf(asked)
		return { id, name, level, state: store.state(id) }
	}
	return {
		plan: async (asked, day) => {
			const course = await parts.courses.withLevelsOf([])
			const kid = schoolKid(asked)
			const ofLevel = async (level: Level) => {
				const own = await parts.courses.together(level)
				return own && applyFamilyToTogether(own, level, store.edits(kid.id))
			}
			const own = await ofLevel(kid.level)
			const { english, math } = weeklyLevelsOf(kid)
			const forEnglish = english === kid.level ? own : await ofLevel(english)
			const forMath = math === kid.level ? own : await ofLevel(math)
			const together = own && {
				...own,
				words: forEnglish?.words,
				reading: forEnglish?.reading,
				mix: forMath?.mix,
			}
			return planFor(course, kid, caller.appUrl, parts.now(), day, together)
		},
		records: async (asked, range) => {
			const course = await parts.courses.withLevelsOf([])
			return recordsFor(course, schoolKid(asked), caller.appUrl, parts.now(), range)
		},
		markDone: async (asked, given) => {
			mustWrite()
			const course = await parts.courses.withLevelsOf([])
			const kid = schoolKid(asked)
			const { log, said } = markFor(course, kid, parts.now(), given)
			store.putState(kid.id, "log", log)
			return said
		},
		together: (level) => parts.courses.together(levelOf(level)),
		screenTypes: parts.screenTypes,
		coursePages: parts.coursePages,
		kids: (): object => {
			const family: Family = store.family()
			return {
				kids: family.kids.map((kid) => ({ ...kid, levelName: LEVEL_NAMES[kid.level] })),
				pictures: family.pictures.map(({ name, label }) => ({
					use: `${PICTURE_PREFIX}${name}`,
					shows: label,
				})),
				...(family.kids.length === 0
					? { next: `Ask the parent to add a kid at ${caller.appUrl}/#/kids` }
					: {}),
			}
		},
		updateKid: (asked, change) => {
			mustWrite()
			checkedWords(change.interests, change.notes)
			const kid = store.kidOf(asked)
			store.updateKid(kid.id, {
				...(change.level === undefined ? {} : { level: levelOf(change.level) }),
				...(change.interests === undefined ? {} : { interests: change.interests }),
				...(change.notes === undefined ? {} : { notes: change.notes }),
			})
			if (change.subjects) {
				const level = change.level === undefined ? kid.level : levelOf(change.level)
				if (!SUBJECT_LEVELS.includes(level))
					throw new NotSaved("Subjects have grades of their own from Kindergarten up.")
				const given = Object.fromEntries(
					Object.entries(change.subjects).flatMap(([subject, asked]) =>
						asked === undefined ? [] : [[subject, levelOf(asked)]],
					),
				)
				for (const asked of Object.values(given))
					if (!SUBJECT_LEVELS.includes(asked))
						throw new NotSaved("A subject's grade is Kindergarten or higher.")
				// Kept where the app's own Settings page keeps it, with the rest of the kid's settings.
				const settings = (store.state(kid.id)["settings"] ?? {}) as {
					setup?: { starts?: unknown; subjects?: object }
				}
				const subjects = subjectLevelsOf(level, { ...settings.setup?.subjects, ...given })
				store.putState(kid.id, "settings", {
					...settings,
					setup: { done: true, starts: {}, ...settings.setup, subjects },
				})
			}
			return `Saved for ${kid.name}.`
		},
		progress: (asked) => {
			const kid = store.kidOf(asked)
			const lessons = store.progress(kid.id)
			const missed = store.missed(kid.id)
			return {
				kid: kid.name,
				lessons: lessons.map((row) => ({
					lesson: row.skill,
					answers: row.answers,
					rightFirstTry: row.right,
					neededHints: row.helped,
					last: row.last,
				})),
				...(missed.length === 0
					? {}
					: {
							missedLately: missed.map(({ chose, ...row }) => ({
								...row,
								choseFirst: JSON.parse(chose) as unknown,
							})),
						}),
				...(lessons.length === 0
					? { note: `${kid.name} hasn't answered anything on screen yet.` }
					: {}),
			}
		},
		addPicture: (given) => {
			mustWrite()
			const { name, picture } = readPicture(given)
			store.putPicture(name, picture)
			return `Saved. Use it in a screen, a moving game or a questions page as "${PICTURE_PREFIX}${name}".`
		},
		removePicture: (given) => {
			mustWrite()
			const name = given.trim().toLowerCase().replace(/^my:/u, "")
			if (!pictureNames().has(name)) throw new NotSaved(`There is no family picture "${name}".`)
			for (const kid of store.family().kids) {
				const edits = store.edits(kid.id)
				const used = Object.entries(edits.lessons).find(([, edit]) =>
					familyPicturesIn(edit).includes(name),
				)
				if (used !== undefined)
					throw new NotSaved(`${kid.name}'s lesson ${used[0]} still shows it. Change that first.`)
				const unit = Object.entries(edits.units).find(([, edit]) =>
					familyPicturesIn(edit).includes(name),
				)
				if (unit !== undefined)
					throw new NotSaved(`${kid.name}'s unit ${unit[0]} still shows it. Change that first.`)
			}
			store.removePicture(name)
			return `Removed ${PICTURE_PREFIX}${name}.`
		},
		session: async (asked, ids, access) => {
			if (access === "write") mustWrite()
			const course = await parts.courses.withLevelsOf(ids)
			// after the course is read, so nothing comes between reading the kid's version and saving it
			const kid = store.kidOf(asked)
			return new FamilySession({
				store: store.editStore(kid.id),
				course,
				appUrl: caller.appUrl,
				by: caller.by,
				draw: (level, id, pages) => parts.draw(level, id, pages, store.picturesIn(pages)),
				pictures: pictureNames(),
				now: parts.now,
			})
		},
	}
}
