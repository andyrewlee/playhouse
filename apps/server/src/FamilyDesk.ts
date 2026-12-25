import {
	applyFamily,
	applyFamilyToTogether,
	catchUpOf,
	gradesFor,
	SUBJECT_LEVELS,
	SUBJECTS_APART,
	subjectLevelsOf,
	type SubjectApart,
} from "@playhouse/curriculum"
import { LEVEL_NAMES, LEVELS } from "@playhouse/family/api"
import type { Family, Level } from "@playhouse/family/api"
import { FamilySession, NotSaved, PICTURE_PREFIX } from "@playhouse/family/session"
import {
	againFor,
	daysOffFor,
	markFor,
	levelsReviewed,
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

/** The grades with word lessons. */
const WORD_LEVELS: ReadonlyArray<Level> = ["k3", "g1", "g2", "g3", "g4", "g5"]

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

const BIRTH = /\b(?:born|birth ?(?:day|date)|date of birth|d\.?o\.?b)\b/iu
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
const DATE = new RegExp(
	String.raw`\d{1,4}[-/.]\d{1,2}|\b(?:19|20)\d{2}\b|\b${MONTH}\.? \d|\b\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}`,
	"iu",
)
const LAST_NAME = /\b(?:last|family|full) name(?: is|'s|:| =)|\bsurname\b/iu

/** What an agent may not keep about a child, however it was asked to. */
const checkedPrivate = (words: ReadonlyArray<string>) => {
	for (const each of words) {
		if (BIRTH.test(each) && DATE.test(each))
			throw new NotSaved(
				"Not saved: that has a birthdate in it, and Playhouse keeps none. Their level is enough. Leave the date out.",
			)
		if (LAST_NAME.test(each))
			throw new NotSaved(
				"Not saved: that has a last name in it, and Playhouse keeps none. A first name or nickname is enough.",
			)
	}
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
		return { id, name, level, state: store.state(id), zone: store.zone() }
	}
	/** The course's outline with a kid's own titles: what the parent sees it called. */
	const outlineFor = async (kid: string, whole: ReadonlyArray<Level> = []) =>
		applyFamily(await parts.courses.withLevelsOf(whole), store.edits(kid))
	return {
		plan: async (asked, day) => {
			const kid = schoolKid(asked)
			const course = await outlineFor(kid.id, levelsReviewed(kid))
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
				// a child who reads ahead is given books to match
				books: forEnglish?.books ?? own.books,
				words: forEnglish?.words,
				reading: forEnglish?.reading,
				mix: forMath?.mix,
			}
			return planFor(course, kid, caller.appUrl, parts.now(), day, together)
		},
		records: async (asked, range) => {
			const kid = schoolKid(asked)
			return recordsFor(await outlineFor(kid.id), kid, caller.appUrl, parts.now(), range)
		},
		markDone: async (asked, given) => {
			mustWrite()
			const course = await outlineFor(store.kidOf(asked).id)
			// read after the course, so nothing comes between reading the log and saving it
			const kid = schoolKid(asked)
			const { log, said } = markFor(course, kid, parts.now(), given)
			store.putState(kid.id, "log", log)
			return said
		},
		doAgain: async (asked, given) => {
			mustWrite()
			const course = await outlineFor(store.kidOf(asked).id)
			const kid = schoolKid(asked)
			const { log, said } = againFor(course, kid, parts.now(), given)
			store.putState(kid.id, "log", log)
			return said
		},
		setDaysOff: (asked, given) => {
			mustWrite()
			checkedPrivate([given.why ?? ""])
			const kid = schoolKid(asked)
			const { said, ...off } = daysOffFor(kid, parts.now(), given)
			// with the kid's other settings, where the app reads and changes them too
			store.changeSettings(kid.id, off)
			return said
		},
		together: (level) => parts.courses.together(levelOf(level)),
		screenTypes: parts.screenTypes,
		coursePages: parts.coursePages,
		kids: (): object => {
			const family: Family = store.family()
			return {
				kids: family.kids.map((kid) => {
					const apart = Object.entries(subjectLevelsOf(kid.level, store.subjectsOf(kid.id)))
					return {
						...kid,
						levelName: LEVEL_NAMES[kid.level],
						...(apart.length > 0
							? {
									subjects: Object.fromEntries(
										apart.map(([subject, at]) => [subject, `${at} (${LEVEL_NAMES[at]})`]),
									),
								}
							: {}),
						...(Object.keys(store.catchUpFor(kid)).length > 0
							? { catchUp: store.catchUpFor(kid) }
							: {}),
						...(store.timersOf(kid.id) ? {} : { timers: "off: put no clock on their work" }),
					}
				}),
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
			checkedPrivate([...(change.interests ?? []), change.notes ?? ""])
			const kid = store.kidOf(asked)
			const level = change.level === undefined ? kid.level : levelOf(change.level)
			// everything is checked before anything is saved
			const given = Object.fromEntries(
				Object.entries(change.subjects ?? {}).flatMap(([subject, asked]) =>
					asked === undefined ? [] : [[subject, levelOf(asked)]],
				),
			)
			if (change.subjects) {
				for (const [subject, asked] of Object.entries(given))
					if (asked !== level && !gradesFor(level, subject as SubjectApart).includes(asked))
						throw new NotSaved(
							SUBJECT_LEVELS.includes(level)
								? "A subject's grade is Kindergarten or higher."
								: "Before Kindergarten only math can come from a grade of its own, and only from a later one.",
						)
			}
			const had = subjectLevelsOf(kid.level, store.subjectsOf(kid.id))
			const caught = store.catchUpFor(kid)
			const asks = change.catchUp && {
				math: change.catchUp.math ?? caught.math,
				extraMath: change.catchUp.extraMath ?? caught.extraMath,
				reading:
					change.catchUp.reading === undefined
						? caught.reading
						: change.catchUp.reading === "none"
							? undefined
							: levelOf(change.catchUp.reading),
			}
			const catchUp =
				asks && catchUpOf(level, subjectLevelsOf(level, { ...had, ...given }).math, asks)
			if (asks && catchUp) {
				if ((change.catchUp?.math || change.catchUp?.extraMath) && !catchUp.math)
					throw new NotSaved(
						"To catch up in math, also give the grade it starts from, below the kid's own level: subjects: { math }. extraMath needs math: true.",
					)
				if (
					(asks.reading && !WORD_LEVELS.includes(asks.reading)) ||
					asks.reading !== catchUp.reading
				)
					throw new NotSaved(
						"Word lessons come from Kindergarten to Grade 5, and from below the kid's own level.",
					)
			}
			const timers = store.timersOf(kid.id)
			store.updateKid(
				kid.id,
				{
					level,
					...(change.interests === undefined ? {} : { interests: change.interests }),
					...(change.notes === undefined ? {} : { notes: change.notes }),
					...(change.subjects
						? {
								subjects: { ...subjectLevelsOf(level, { ...had, ...given }) },
							}
						: {}),
					...(change.timers === undefined ? {} : { timers: change.timers }),
					...(catchUp ? { catchUp } : {}),
				},
				caller.by,
			)
			const was = [
				change.level !== undefined && level !== kid.level && `level: ${LEVEL_NAMES[kid.level]}`,
				change.interests !== undefined && `interests: ${kid.interests.join(", ") || "none"}`,
				change.notes !== undefined && `notes: ${kid.notes || "none"}`,
				...SUBJECTS_APART.map((subject) => {
					const before = had[subject] ?? kid.level
					return (
						given[subject] !== undefined &&
						given[subject] !== before &&
						`${subject}: ${LEVEL_NAMES[before]}`
					)
				}),
				catchUp !== undefined &&
					`catchUp: ${Object.keys(caught).length > 0 ? JSON.stringify(caught) : "not catching up"}`,
				change.timers !== undefined &&
					change.timers !== timers &&
					`timers: ${timers ? "on" : "off"}`,
			].filter((each) => each !== false)
			return [
				was.length > 0
					? `Saved for ${kid.name}. undo puts back what was there before:\n- ${was.join("\n- ")}`
					: `Saved for ${kid.name}.`,
				...(change.timers === false
					? [
							'Timers are off: the math mix is never timed, and a lesson or unit page that uses a timer tells the parent to play without it. The lessons themselves still say "timer" where they did. To take it out of the ones coming up, find them with list_lessons (a level, and anywhere: "timer"; it reads lessons only, so look at the unit\'s activities with get_unit too).',
						]
					: []),
			].join("\n")
		},
		progress: async (asked) => {
			const kid = store.kidOf(asked)
			const course = await outlineFor(kid.id)
			const known = new Map(
				course.levels.flatMap((level) =>
					level.units.flatMap((unit) => unit.lessons.map((lesson) => [lesson.id, lesson] as const)),
				),
			)
			const lessons = store.progress(kid.id)
			const missed = store.missed(kid.id)
			return {
				kid: kid.name,
				lessons: lessons.map((row) => ({
					lesson: row.skill,
					title: known.get(row.skill)?.title,
					standards: known.get(row.skill)?.standards,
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
								title: known.get(row.lesson)?.title,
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
			const had = store.pictures().find((each) => each.name === name)
			if (had !== undefined && given.replace !== true)
				throw new NotSaved(
					`Not saved: the family already has a picture "${name}" (${had.label}). Choose another name, or pass replace: true if the parent wants this one in its place.`,
				)
			store.putPicture(name, picture, caller.by)
			return `Saved. Use it in a screen, a moving game or a questions page as "${PICTURE_PREFIX}${name}".`
		},
		removePicture: (given) => {
			mustWrite()
			const name = given.trim().toLowerCase().replace(/^my:/u, "")
			if (!pictureNames().has(name)) throw new NotSaved(`There is no family picture "${name}".`)
			store.removePicture(name, caller.by)
			return `Removed ${PICTURE_PREFIX}${name}. undo brings it back.`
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
