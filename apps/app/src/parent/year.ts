/**
 * The family's school year in the app: the shared plan (`@playhouse/curriculum` school.ts) over this
 * device's course, settings and log, with the words and addresses the pages show. Pure functions.
 */
import {
	againNotes,
	counting,
	momentOf,
	childOf,
	childStarts,
	childTracks,
	daysOffOf,
	doneKeys,
	doneLessons,
	schoolDayOf,
	schoolWeekOf,
	stepName,
	unitStrand,
	SUBJECTS_APART,
	weeksToGrade,
	wordKey,
	YEAR_DAYS,
	isBelow,
	LEVEL_NAMES,
	levelOfId,
	levelsUpTo,
	mathNext,
	nextSteps,
	ticked,
	wasDone,
	trackPosition,
	type Child,
	type CourseLesson,
	type CourseLevel,
	type LevelId,
	type LogEntry,
	type SchoolDay,
	type Step,
	type SubjectApart,
	type Track,
	type TrackId,
} from "@playhouse/curriculum"
import { taughtDays, type Taught } from "@playhouse/curriculum/reviews"
import { COURSE, courseLesson, courseLevel, courseUnit } from "../course/data"
import { fillText } from "../course/personalize"
import { addDays, dayOf, type Attempt } from "../engine/mastery"
import type { Played } from "../engine/played"
import type { Settings } from "../engine/settings"
import { readLevelOf, setupOf, withCatchUp } from "../state/setup"
import { planOrder } from "./plan"

export type { SchoolDay } from "@playhouse/curriculum"

export interface Family {
	readonly settings: Settings
	readonly attempts: readonly Attempt[]
	readonly played: Played
	readonly log: readonly LogEntry[]
}

/** The outline of each subject's own grade, where it isn't the child's. */
export const subjectsApart = (settings: Settings): Child["apart"] => {
	const { subjects } = setupOf(settings)
	if (!subjects) return undefined
	const out: { -readonly [S in SubjectApart]?: CourseLevel } = {}
	for (const s of SUBJECTS_APART) {
		const level = subjects[s] && courseLevel(subjects[s])
		if (level) out[s] = level
	}
	return out
}

/** What catching up changes of the year: the choice, and every grade's outline to take it from. */
const catchingUp = (settings: Settings): Pick<Child, "catchUp" | "levels"> => {
	const { catchUp } = setupOf(settings)
	return catchUp ? { catchUp, levels: [...COURSE.levels.values()] } : {}
}

export const childFor = ({ settings, attempts, played, log }: Family): Child => ({
	...childOf(
		settings.current.level,
		{
			settings: { setup: setupOf(settings), daysOff: settings.daysOff },
			attempts,
			played,
			log,
		},
		dayOf,
	),
	apart: subjectsApart(settings),
	...catchingUp(settings),
})

/** The course's level the family is on. */
const levelFor = (family: Family) => {
	const level = courseLevel(family.settings.current.level)
	if (!level) throw new Error(`No level ${family.settings.current.level}`)
	return level
}

/** The level's tracks, without the optional extras, from where a placement put each strand. */
export function levelTracks(level: LevelId, settings?: Settings): Track[] {
	const found = courseLevel(level)
	if (!found) return []
	if (!settings) return childTracks(found, {})
	return childTracks(found, {
		strands: setupOf(settings).strands,
		...(level === settings.current.level
			? { apart: subjectsApart(settings), ...catchingUp(settings) }
			: {}),
	})
}

/** How far through a grade's year each lesson comes, 0 to 1, whatever its subject. */
export function lessonShares(level: LevelId): ReadonlyMap<string, number> {
	const out = new Map<string, number>()
	for (const { steps } of levelTracks(level))
		steps.forEach((s, i) => {
			if (s.lessonId && !out.has(s.lessonId)) out.set(s.lessonId, i / steps.length)
		})
	return out
}

/** The share of a grade's English behind the child: what they did, after where they began. */
export function englishShare(
	level: LevelId,
	met: ReadonlySet<string>,
	start: string | undefined,
): number {
	const ids = [
		...new Set(
			levelTracks(level)
				.filter((t) => t.id === "english")
				.flatMap((t) => t.steps.flatMap((s) => s.lessonId ?? [])),
		),
	]
	if (ids.length === 0) return 0
	const from = Math.max(
		0,
		ids.findIndex((id) => id === start || courseLesson(id)?.unitId === start),
	)
	return (from + ids.slice(from).filter((id) => met.has(id)).length) / ids.length
}

/** The lessons of the child's year when a subject comes from another grade; undefined when none does. */
export const yearLessons = (settings: Settings): CourseLesson[] | undefined => {
	if (!subjectsApart(settings) && !setupOf(settings).catchUp) return undefined
	const ids = new Set(
		levelTracks(settings.current.level, settings).flatMap((t) =>
			t.steps.flatMap((s) => s.lessonId ?? []),
		),
	)
	return [...ids].flatMap((id) => courseLesson(id) ?? [])
}

/** The lessons a child has this year, each subject from its own grade: what the reviews draw on. */
export const childLessons = (settings: Settings): CourseLesson[] =>
	yearLessons(settings) ?? planOrder(settings.current.level)

/** The lessons of the child's year the family finished by ticking them, and when: reviewed soon after. */
export const taughtLessons = (settings: Settings, log: readonly LogEntry[]): Taught =>
	taughtDays(levelTracks(settings.current.level, settings), log)

/**
 * The same completion rule as Today, including lessons outside this year's tracks.
 * A parent's explicit day ticks take precedence over playing the screen part, and a
 * request to teach it again sets aside the earlier work without erasing its record.
 */
export function lessonProgress({ settings, attempts, played, log }: Family) {
	const entries = ticked(log)
	const counted = counting(entries)
	const marked = new Set(counted.map((e) => e.key))
	const touched = touchedBefore(attempts, played, "9999-12-31")
	const done = new Set(touched.keys())
	for (const [id, note] of againNotes(entries)) {
		if ((touched.get(id) ?? "") <= momentOf(note)) done.delete(id)
	}
	const explicit = new Set([...marked].map((key) => key.split(":")[0]!))
	for (const id of explicit) {
		const lesson = courseLesson(id)
		if (!lesson) continue
		const days = daysOf(lesson, marked)
		if (days.done === days.of) done.add(id)
		else done.delete(id)
	}
	// Keep the latest actual finish for follow-up questions. A passed unit
	// check alone gives no date on which the child worked through a lesson.
	const finished = new Map<string, string>()
	for (const [id, moment] of touched) if (done.has(id)) finished.set(id, moment.slice(0, 10))
	for (const entry of counted) {
		const id = entry.key.split(":")[0]!
		if (done.has(id) && entry.day > (finished.get(id) ?? "")) finished.set(id, entry.day)
	}
	// A passed catch-up check can also settle a unit without individual ticks.
	if (setupOf(settings).catchUp) {
		const tracks = levelTracks(settings.current.level, settings)
		for (const id of doneLessons(tracks, doneKeys(tracks, entries, touched))) done.add(id)
	}
	return { done, marked, finished }
}

/**
 * A lesson's days as Today would tick them: the log's key and the minutes of each. A lesson the child's
 * plan doesn't have (another grade's, or an optional one) has them too, so it can be marked as well.
 */
export function lessonDays(
	lesson: Pick<CourseLesson, "id" | "sessions" | "durationMin">,
	settings: Settings,
): readonly { readonly key: string; readonly minutes: number }[] {
	const planned = levelTracks(settings.current.level, settings)
		.flatMap((t) => t.steps)
		.filter((s) => s.lessonId === lesson.id)
	return Array.from({ length: Math.max(1, lesson.sessions ?? 1) }, (_, i) => {
		const key = `${lesson.id}:${i + 1}`
		return { key, minutes: planned.find((s) => s.key === key)?.minutes ?? lesson.durationMin }
	})
}

/** The days of a lesson that were marked done (`marked` has the log's keys), out of all it takes. */
export const daysOf = (
	lesson: Pick<CourseLesson, "id" | "sessions">,
	marked: ReadonlySet<string>,
): { readonly done: number; readonly of: number } => {
	const of = Math.max(1, lesson.sessions ?? 1)
	const days = Array.from({ length: of }, (_, i) => `${lesson.id}:${i + 1}`)
	return { done: days.filter((key) => marked.has(key)).length, of }
}

/** Lessons played to the end or marked by a grown-up before `day`, outside the Review game. */
export const touchedBefore = (
	attempts: readonly Attempt[],
	played: Played,
	day: string,
): ReadonlyMap<string, string> => childOf("k1", { attempts, played }, dayOf).touchedBefore(day)

/** Today's list, what to do now, what could come next and what to read tonight. */
export const schoolDay = (family: Family, today: string): SchoolDay =>
	schoolDayOf(levelFor(family), childFor(family), today)

/** The grade a child before Kindergarten could go on to in math, once this year's is known (`mathNext`). */
export const mathToGoOn = (family: Family, today: string): LevelId | undefined =>
	mathNext(levelFor(family), childFor(family), addDays(today, 1))

/** The lesson each subject starts at, for a family that didn't begin at the beginning. */
export const startsOf = (family: Family, tracks: readonly Track[]) =>
	childStarts(childFor(family), tracks)

/** A day so many weeks on, in words. */
export const dateIn = (today: string, weeks: number): string =>
	new Date(`${addDays(today, weeks * 7)}T12:00:00`).toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	})

/** When a catching-up track reaches the child's own grade, if every lesson is done on its day; null once there. */
export function gradeReached(family: Family, id: TrackId, today: string): string | null {
	const weeks = weeksToReach(family, id, today)
	return weeks > 0 ? dateIn(today, weeks) : null
}

/** School weeks until then, at the days a week the family keeps; 0 once there, or when it isn't catching up. */
export function weeksToReach(family: Family, id: TrackId, today: string): number {
	const { settings, attempts, played, log } = family
	const tracks = levelTracks(settings.current.level, settings)
	const track = tracks.find((t) => t.id === id && t.catchUp)
	if (!track) return 0
	const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(today, 1)))
	const days = settings.weeklyGoal > 0 ? settings.weeklyGoal : 5
	return weeksToGrade(track, done, days, startsOf(family, tracks)[id])
}

/** The two ways to catch up in math, in words, with the weeks each would take from today. */
export function mathWays(
	family: Family,
	today: string,
): readonly { readonly way: true | "every"; readonly label: string; readonly weeks: number }[] {
	const { settings } = family
	const own = LEVEL_NAMES[settings.current.level]
	const from = setupOf(settings).subjects?.math
	if (!from) return []
	const between = levelsUpTo(from, settings.current.level).map((l) => LEVEL_NAMES[l])
	const weeks = (way: true | "every") => {
		const catchUp = { ...setupOf(settings).catchUp, math: way }
		return weeksToReach({ ...family, settings: withCatchUp(settings, catchUp) }, "math", today)
	}
	const about = (way: true | "every") => {
		const n = weeks(way)
		return { weeks: n, time: n > 0 ? `, about ${n} weeks` : "" }
	}
	const [quick, whole] = [about(true), about("every")]
	return [
		{
			way: true,
			weeks: quick.weeks,
			label: `Catch up faster: only the units ${own} is built on${quick.time}`,
		},
		{ way: "every", weeks: whole.weeks, label: `Every unit of ${inWords(between)}${whole.time}` },
	]
}
/** "Grade 4", "Grades 4 and 5", "Kindergarten, Grade 1 and Grade 2". */
const inWords = (names: readonly string[]): string => {
	const all = names.length > 1 && names.every((n) => n.startsWith("Grade "))
	const short = all ? names.map((n) => n.slice(6)) : names
	const list =
		short.length < 2 ? short.join("") : `${short.slice(0, -1).join(", ")} and ${short.at(-1)}`
	return all ? `Grades ${list}` : list
}

/** The grade of the one-minute read: the word lessons', for a child catching up in them, else the child's English. */
export function minuteReadLevel(family: Family, today: string): LevelId {
	const { settings, attempts, played, log } = family
	const usual = readLevelOf(settings)
	if (!setupOf(settings).catchUp?.reading) return usual
	const tracks = levelTracks(settings.current.level, settings)
	const words = tracks.find((t) => t.id === "phonics" && t.catchUp)
	if (!words) return usual
	const done = doneKeys(tracks, log, touchedBefore(attempts, played, addDays(today, 1)))
	const next = nextSteps(words, done, 1, startsOf(family, tracks).phonics)[0]
	return (next && isBelow(words, next) && levelOfId(next.unitId)) || usual
}

/**
 * How many days of a grade's Word work a child has behind them, which picks the Grade 1 one-minute stories.
 * Catching up, the word lessons take its place, so it is as far as they have come through that grade's.
 */
export function wordDaysDone({ settings, log }: Family, level: LevelId): number {
	const words = levelTracks(settings.current.level, settings).find(
		(t) => t.id === "phonics" && t.catchUp,
	)
	const steps = words?.steps.filter((s) => levelOfId(s.unitId) === level) ?? []
	const marked = new Set(ticked(log).map((e) => e.key))
	const share = steps.length > 0 ? steps.filter((s) => marked.has(s.key)).length / steps.length : 0
	const days = new Set(ticked(log).flatMap((e) => (e.key === wordKey(level) ? [e.day] : []))).size
	return Math.max(days, Math.floor(share * YEAR_DAYS))
}

/**
 * What to do before a lesson: those it builds on from below the child's grade that the quick way through math
 * leaves out, and that aren't done.
 */
export function leftOutBefore(
	lesson: Pick<CourseLesson, "prerequisites">,
	family: Family,
): CourseLesson[] {
	const { settings, attempts, played, log } = family
	const { catchUp, subjects } = setupOf(settings)
	if (catchUp?.math !== true || !subjects?.math) return []
	const below = new Set(levelsUpTo(subjects.math, settings.current.level))
	const planned = new Set(
		levelTracks(settings.current.level, settings).flatMap((t) =>
			t.steps.flatMap((s) => s.lessonId ?? []),
		),
	)
	const { done } = lessonProgress({ settings, attempts, played, log })
	return lesson.prerequisites.flatMap((id) => {
		const l = courseLesson(id)
		if (!l || l.strand !== "math" || !below.has(l.level) || planned.has(id)) return []
		return done.has(id) ? [] : [l]
	})
}

/** How far a family is through a track. */
export interface Reached {
	readonly track: Track
	/** The next position from the chosen start, in order for a catch-up track. */
	readonly position: number
	/** Something in it is done. */
	readonly begun: boolean
}

/** How far each track had come when `today` began, so what hangs on it stays put all day. */
export function reachedBefore(
	family: Family,
	tracks: readonly Track[],
	today: string,
): readonly Reached[] {
	const child = childFor(family)
	const starts = childStarts(child, tracks)
	const done = doneKeys(
		tracks,
		ticked(family.log).filter((e) => e.day < today),
		child.touchedBefore(today),
	)
	return tracks.map((track) => {
		const position = trackPosition(track, done, starts[track.id])
		return {
			track,
			position,
			begun: track.steps.some((s) => wasDone(done, s)),
		}
	})
}

/** What the child's home offers first: today's next lesson with something on screen. */
export function nextOnScreen(day: SchoolDay): Step | undefined {
	const steps = [
		...day.plan.blocks.flatMap((b) => (b.kind === "step" && !b.done ? [b.step] : [])),
		...day.more,
	]
	return steps.find((s) => s.lessonId && hasScreens(s))
}

/** The app's part of a lesson is on its last day, after the teaching; before Kindergarten, on any of its days. */
export const hasScreens = (step: Step): boolean =>
	(step.session === step.sessions || step.track === "lessons") &&
	(courseLesson(step.lessonId ?? "")?.interactive?.screens.length ?? 0) > 0

/** Where a step is taught: its lesson at that day, or the unit's check. */
/** Where a unit's check is given and what the child did is marked. */
export function unitCheckPath(unitId: string): string {
	const unit = courseUnit(unitId)
	return unit
		? `check/${unit.level}/${unit.number}`
		: `unit/${encodeURIComponent(unitId)}?at=checks`
}

export function stepPath(step: Step): string {
	if (step.ready)
		return step.sessions > 1
			? `check/${step.ready}/ready/${step.track}/${step.session}`
			: `check/${step.ready}`
	if (!step.lessonId) return unitCheckPath(step.unitId)
	const lesson = `lesson/${encodeURIComponent(step.lessonId)}`
	return step.sessions > 1 ? `${lesson}?at=day-${step.session}` : lesson
}

export const stepTitle = (step: Step, name = ""): string =>
	fillText(stepName(step, courseLesson(step.lessonId ?? ""), courseUnit(step.unitId)), name)

/** The strand of a lesson or a unit, for the record's subjects. */
export const strandOfId = (id: string): string | undefined =>
	courseLesson(id)?.strand ?? unitStrand(COURSE.units.get(id))

export interface PlannedDay {
	readonly day: string
	readonly label: string
	readonly isToday: boolean
	readonly isPast: boolean
	/** What was marked done or played that day, by lesson or unit check, once each. */
	readonly done: ReadonlyArray<{ readonly title: string; readonly path: string }>
	readonly planned: ReadonlyArray<{ readonly title: string; readonly path: string }>
	/** What the day is taken off for. */
	readonly off?: string | undefined
}

const LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri"]

/** Monday to Friday of this week (next week on a weekend): what was done, and what is planned from today on. */
export function schoolWeek(family: Family, today: string, name = ""): PlannedDay[] {
	const level = levelFor(family)
	const mixed = new Set(yearLessons(family.settings)?.map((lesson) => lesson.id))
	const link = (step: Step) => ({ title: stepTitle(step, name), path: stepPath(step) })
	return schoolWeekOf(level, childFor(family), today).map((d, i) => {
		const seen = new Map(d.done.map((s) => [s.lessonId ?? s.key, link(s)] as const))
		const planned = new Set(d.planned.map((s) => s.lessonId))
		for (const [id, p] of Object.entries(family.played)) {
			const lesson =
				p.last === d.day && !seen.has(id) && !planned.has(id) ? courseLesson(id) : undefined
			if (lesson && (lesson.level === level.id || mixed.has(id)))
				seen.set(id, {
					title: fillText(lesson.title, name),
					path: `lesson/${encodeURIComponent(id)}`,
				})
		}
		return {
			day: d.day,
			label: LABELS[i] ?? "",
			isToday: d.isToday,
			isPast: d.isPast,
			done: [...seen.values()],
			planned: d.planned.map(link),
			off: d.off,
		}
	})
}

/** The days off from `today` on, those for one thing together, the soonest first. */
export function daysOffAhead(
	settings: Settings,
	today: string,
): ReadonlyArray<{ readonly why: string; readonly days: ReadonlyArray<string> }> {
	const out = new Map<string, string[]>()
	for (const [day, why] of Object.entries(daysOffOf(settings)).sort(([a], [b]) => (a < b ? -1 : 1)))
		if (day >= today) out.set(why, [...(out.get(why) ?? []), day])
	return [...out].map(([why, days]) => ({ why, days }))
}

/** "2 hours 55 minutes", "45 minutes". */
export function duration(minutes: number): string {
	const h = Math.floor(minutes / 60)
	const m = Math.round(minutes % 60)
	const part = (n: number, word: string) => (n ? `${n} ${word}${n === 1 ? "" : "s"}` : "")
	return [part(h, "hour"), part(m, "minute")].filter(Boolean).join(" ") || "0 minutes"
}
