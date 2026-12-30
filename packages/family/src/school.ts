/**
 * The school day and the school record, for a family's agent: what the app's Today, Year and School
 * records pages show, worked out with the same plan (`@playhouse/curriculum` school.ts). Pure functions
 * over the course's outline and what is kept of a kid.
 */
import {
	againKey,
	childStarts,
	changeDaysOff,
	checksToTry,
	childBy,
	childOf,
	cleanLog,
	daysOffOf,
	doneKeys,
	entryName,
	hoursOf,
	ideaWeek,
	isDay,
	LEVEL_IDS,
	LEVEL_NAMES,
	mergeLogs,
	momentFor,
	MOST_MINUTES,
	minutesOf,
	nextSteps,
	schoolDayOf,
	schoolWeekOf,
	schoolYearOf,
	stepName,
	unitStrand,
	SUBJECTS_APART,
	subjectLevelsOf,
	SUBJECT_IDS,
	SUBJECT_NAMES,
	ticked,
	weekdayOf,
	weekReached,
	wordDay,
	wordKey,
	bookKey,
	mixKey,
	readingWeeks,
	recorded,
	standing,
	weekAfter,
	weeksToGrade,
	YEAR_WEEKS,
	type Block,
	type Book,
	type Child,
	type Course,
	type CourseLevel,
	type DaysOff,
	type LevelId,
	type LogEntry,
	type Step,
	type SubjectApart,
	type SubjectId,
	type Together,
	type Track,
} from "@playhouse/curriculum"
import type { Attempt } from "@playhouse/curriculum/mastery"
import { reviewsFor } from "@playhouse/curriculum/reviews"
import { NotSaved } from "./session"

/** A kid as the plan needs them: their level, and what the app keeps of them (`settings`, `log` and so on). */
export interface SchoolKid {
	readonly name: string
	readonly level: LevelId
	readonly state: Readonly<Record<string, unknown>>
	/** The time zone the family is in, once their app has said. */
	readonly zone?: string | undefined
}

/** The day it is where the family is: in the evening in America it is already tomorrow in UTC. */
const dayIn = (now: Date, zone: string | undefined): string =>
	// a time that can't be read is no day
	Number.isNaN(now.getTime()) ? "" : clockIn(zone).format(now).slice(0, 10)

const clocks = new Map<string, Intl.DateTimeFormat>()
/** Tells the day and time there, as "2026-09-08 14:00:00". Kept, since a kid has thousands of answers to date. */
const clockIn = (zone = "UTC"): Intl.DateTimeFormat => {
	const kept = clocks.get(zone)
	if (kept) return kept
	const clock = (timeZone: string) =>
		new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "medium", timeZone })
	let made: Intl.DateTimeFormat
	try {
		made = clock(zone)
	} catch {
		// a zone there is none of
		return clockIn()
	}
	clocks.set(zone, made)
	return made
}

const askedDay = (day: string | undefined, now: Date, zone: string | undefined): string => {
	const given = day ?? dayIn(now, zone)
	if (!isDay(given)) throw new NotSaved(`"${String(given)}" isn't a date. Write it as 2026-09-08.`)
	return given
}

/** The outline of each subject's own grade, where the family chose another than the kid's. */
const apartOf = (course: Course, kid: SchoolKid): Child["apart"] => {
	const settings = kid.state["settings"] as { setup?: { subjects?: unknown } } | undefined
	const out: { -readonly [S in SubjectApart]?: CourseLevel } = {}
	const chosen = subjectLevelsOf(kid.level, settings?.setup?.subjects)
	for (const s of SUBJECTS_APART) {
		const level = course.levels.find((l) => l.id === chosen[s])
		if (level) out[s] = level
	}
	return out
}

const read = (course: Course, kid: SchoolKid) => {
	const level = course.levels.find((l) => l.id === kid.level)
	if (!level) throw new NotSaved(`There is no level ${kid.level}.`)
	const units = new Map(course.levels.flatMap((l) => l.units.map((u) => [u.id, u] as const)))
	const lessons = new Map(
		course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((x) => [x.id, x] as const))),
	)
	const log = cleanLog(kid.state["log"])
	return {
		level,
		units,
		lessons,
		log,
		child: {
			// a day ends when the family's does, not when UTC's does
			...childOf(kid.level, { ...kid.state, log }, (at) => dayIn(new Date(at), kid.zone)),
			apart: apartOf(course, kid),
			levels: course.levels,
		},
		nameOf: (s: Step) => stepName(s, lessons.get(s.lessonId ?? ""), units.get(s.unitId)),
		strandOf: (id: string) => lessons.get(id)?.strand ?? unitStrand(units.get(id)),
	}
}

/** The grades a kid does English and math in: their words and books, and their math mix. */
export const weeklyLevelsOf = (kid: SchoolKid): { english: LevelId; math: LevelId } => {
	const settings = kid.state["settings"] as { setup?: { subjects?: unknown } } | undefined
	const { english = kid.level, math = kid.level } = subjectLevelsOf(
		kid.level,
		settings?.setup?.subjects,
	)
	// catching up, the mix waits for the kid's own grade
	const { catchUp } = childOf(kid.level, kid.state)
	return { english, math: catchUp?.math ? kid.level : math }
}

/**
 * The levels whose screens the plan has to read: letters met in an earlier level are reviewed in this one.
 * Letters are taught up to Kindergarten, so a grade needs none: each level is megabytes to read.
 */
export const levelsReviewed = (kid: SchoolKid): LevelId[] => {
	if (LEVEL_IDS.indexOf(kid.level) > LEVEL_IDS.indexOf("k3")) return []
	const below = LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(kid.level))
	const tried = new Set(keptOf(kid).map((a) => a.skill_id.split("-")[0]))
	const met = below.filter((level) => tried.has(level))
	return met.length > 0 ? [...met, kid.level] : []
}

const keptOf = ({ state }: SchoolKid): Attempt[] => {
	const kept = state["attempts"]
	if (!Array.isArray(kept)) return []
	return (kept as ReadonlyArray<Partial<Attempt> | null>).flatMap((a) =>
		typeof a?.skill_id === "string" && !Number.isNaN(Date.parse(a.timestamp ?? ""))
			? [{ ...(a as Attempt), note: a.note ?? "" }]
			: [],
	)
}

/** A kid's answers, each at the family's own time of day. */
const attemptsOf = (kid: SchoolKid): Attempt[] => {
	const clock = clockIn(kid.zone)
	return keptOf(kid).map((a) => ({
		...a,
		timestamp: clock.format(new Date(a.timestamp)).replace(" ", "T"),
	}))
}

/** The lessons Today asks the family to review, in its order. */
const reviewToday = (
	course: Course,
	kid: SchoolKid,
	child: Child,
	lessons: ReadonlyMap<string, { readonly title: string }>,
	today: string,
	appUrl: string,
) => {
	const setup = (
		kid.state["settings"] as
			| { setup?: { placedLevel?: unknown; placedOn?: unknown } | undefined }
			| undefined
	)?.setup
	const placed = { level: setup?.placedLevel, day: setup?.placedOn }
	return reviewsFor(course.levels, child, attemptsOf(kid), placed, today).map((d) => ({
		lesson: d.skill_id,
		what: lessons.get(d.skill_id)?.title ?? d.skill_id,
		...(d.reteach ? { teachAgainFirst: true } : {}),
		link: `${appUrl}/#/lesson/${encodeURIComponent(d.skill_id)}`,
	}))
}

/** Today's list, the week, how far the year has got, and what the parent reads tonight. */
export function planFor(
	course: Course,
	kid: SchoolKid,
	appUrl: string,
	now: Date,
	day?: string,
	together?: Together,
): object {
	const today = askedDay(day, now, kid.zone)
	const real = dayIn(now, kid.zone)
	if (today > dayAfter(real, MOST_AHEAD))
		throw new NotSaved(`The plan looks ${MOST_AHEAD} days ahead. Ask for a nearer day.`)
	const { level, units, lessons, child: asIs, nameOf } = read(course, kid)
	// a day to come starts from where the days before it will have got to
	const child = childBy(level, asIs, real, today)
	const school = schoolDayOf(level, child, today)
	const monday = dayAfter(today, -weekdayOf(today))
	const weekFrom = today <= real || weekdayOf(today) > 4 ? today : later(monday, real)
	const off = child.off?.[today]
	const notes = [
		...(school.plan.weekend ? ["It's the weekend: this is Monday's list."] : []),
		...(off === undefined
			? []
			: [
					`Taken off for: ${off}. Nothing is due: what is under "waiting" is for the next school day.`,
				]),
		...(today > real
			? ["This is a day to come: it assumes the days before it go as planned."]
			: []),
	]
	const step = (s: Step) => ({
		key: s.key,
		what: nameOf(s),
		subject: s.track,
		...(s.again ? { again: true } : {}),
		...(s.lessonId ? { lesson: s.lessonId } : { unit: s.unitId }),
	})
	const line = (b: Block) => ({
		...(b.kind === "step"
			? step(b.step)
			: { key: b.key, what: b.kind === "practice" ? b.practice.title : b.habit.title }),
		minutes: minutesOf(b),
		done: b.done,
	})
	const done = doneKeys(school.tracks, ticked(child.log), child.touchedBefore(today))
	const really = doneKeys(school.tracks, ticked(asIs.log), asIs.touchedBefore(today))
	const weekly = weeklyLevelsOf(kid)
	const starts = childStarts(child, school.tracks)
	return {
		kid: kid.name,
		level: level.name,
		day: today,
		...(notes.length > 0 ? { note: notes.join(" ") } : {}),
		...(off === undefined
			? { today: school.plan.blocks.map(line), minutes: school.plan.minutes }
			: { today: [], waiting: school.plan.blocks.map(line) }),
		// what is due on another day hangs on how the days between go
		...(today === real
			? { reviewsDue: reviewToday(course, kid, asIs, lessons, today, appUrl) }
			: {}),
		week: schoolWeekOf(level, childBy(level, asIs, real, weekFrom), weekFrom).map((d) => ({
			day: d.day,
			...(d.off === undefined ? {} : { off: d.off }),
			done: d.done.map(step),
			planned: d.planned.map(step),
		})),
		ifThereIsTime: school.more.map(step),
		parentReadsTonight: school.tonight.map((id) => ({
			unit: id,
			title: units.get(id)?.title ?? id,
			link: `${appUrl}/#/unit/${encodeURIComponent(id)}`,
		})),
		year: school.tracks.map((t) => ({
			subject: t.name,
			week: weekReached(t, really, starts[t.id]),
			of: YEAR_WEEKS,
			stepsDone: t.steps.filter((s) => really.has(s.key)).length,
			steps: t.steps.length,
			...(t.catchUp ? catchingUp(t, really, starts[t.id], kid) : {}),
		})),
		...(together
			? besideLessons(
					child.catchUp?.reading &&
						!school.plan.blocks.some((b) => b.key === wordKey(weekly.english))
						? { ...together, words: undefined }
						: together,
					day === undefined,
					ideaWeek(school.tracks, done),
					{
						words: daysOf(wordKey(weekly.english), child.log, today),
						mix: daysOf(mixKey(weekly.math), child.log, today),
						book: daysOf(bookKey(weekly.english), child.log, today),
					},
				)
			: {}),
		link: `${appUrl}/#/today`,
	}
}

/** How far a subject has to go to the kid's own grade, and the check that would pass over the unit about to begin. */
function catchingUp(
	track: Track,
	done: ReadonlySet<string>,
	from: string | undefined,
	kid: SchoolKid,
) {
	const goal = (kid.state["settings"] as { weeklyGoal?: unknown } | undefined)?.weeklyGoal
	const days = typeof goal === "number" && goal > 0 ? goal : 5
	const checks = checksToTry(track, nextSteps(track, done, 1, from)[0])
	return {
		catchingUpTo: LEVEL_NAMES[kid.level],
		weeksUntilThere: weeksToGrade(track, done, days, from),
		...(checks.length > 0 ? { passOver: checks.map((s) => s.key) } : {}),
	}
}

/** How far ahead a plan is worked out: past that, too much will have changed. */
const MOST_AHEAD = 120
const dayAfter = (day: string, days: number): string =>
	new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const later = (a: string, b: string): string => (a > b ? a : b)

export interface DaysAsked {
	readonly days: ReadonlyArray<string>
	readonly why?: string | undefined
	readonly remove?: boolean | undefined
}

/** The most days off kept for one kid. */
const MOST_OFF = 200

/** A kid's days off with these added or taken away, and what to tell the parent. */
export function daysOffFor(
	kid: SchoolKid,
	now: Date,
	{ days, why, remove }: DaysAsked,
): { readonly daysOff: DaysOff; readonly said: string } {
	const asked = [...new Set(days.map((day) => askedDay(day, now, kid.zone)))].sort()
	const weekdays = asked.filter((day) => weekdayOf(day) < 5)
	if (weekdays.length === 0)
		throw new NotSaved(
			asked.length === 0
				? "Give at least one day."
				: "Those are weekend days: nothing is planned on them.",
		)
	const settings = kid.state["settings"]
	const before = daysOffOf(settings)
	const list = weekdays.join(", ")
	if (remove) {
		const gone = weekdays.filter((day) => before[day] !== undefined)
		if (gone.length === 0) throw new NotSaved(`None of those days are off for ${kid.name}.`)
		return {
			daysOff: changeDaysOff(settings, gone, null),
			said: `School is on again for ${kid.name}: ${gone.join(", ")}.`,
		}
	}
	const reason = why?.trim() || "a day off"
	if (reason.length > 60) throw new NotSaved("Say what the days are for in 60 letters or fewer.")
	const daysOff = changeDaysOff(settings, weekdays, reason)
	if (Object.keys(daysOff).length > MOST_OFF)
		throw new NotSaved(`Keep days off to ${MOST_OFF}. Take away some that are past.`)
	return {
		daysOff,
		said: `Off for ${kid.name} (${reason}): ${list}. The lessons planned then wait for the next school day. The parent sees it on Today and can take it back there, or you can with remove: true (undo doesn't reach it).`,
	}
}

/** Days a habit was done before today, as the app's pages count them. */
const daysOf = (key: string, log: ReadonlyArray<LogEntry>, today: string): number =>
	new Set(log.filter((e) => !e.off && e.key === key && e.day < today).map((e) => e.day)).size

/** This week's art, music and moving, its word work, math mix and book talk, and the books that fit the level. */
const besideLessons = (
	{ weeks, books, words, mix, reading }: Together,
	/** The lists are long and stay the same all year: once is enough. */
	withBooks: boolean,
	week: number,
	days: { readonly words: number; readonly mix: number; readonly book: number },
): object => {
	const at = words && words.length > 0 ? wordDay(days.words, words.length) : undefined
	const mixWeek = weekAfter(days.mix, mix?.length ?? 0)
	const all = readingWeeks(reading ?? [])
	const bookWeek = weekAfter(days.book, all.length)
	const now = all[bookWeek - 1]
	const ideas = weeks[Math.min(week, weeks.length) - 1]
	const brief = (b: Book) => ({
		title: b.title,
		by: b.by,
		why: b.why,
		...(b.care ? { goodToKnow: b.care } : {}),
	})
	return {
		...(ideas ? { thisWeekTogether: ideas } : {}),
		...(at ? { wordWork: { ...at, ...words![at.week - 1] } } : {}),
		...(mix && mix.length > 0
			? { mathMix: { week: mixWeek, problems: mix[mixWeek - 1]!.problems.length } }
			: {}),
		...(now
			? {
					bookTalk: {
						week: bookWeek,
						title: now.week.instead?.title ?? now.book.title,
						by: now.week.instead?.by ?? now.book.by,
						read: now.week.read,
						write: now.week.write,
					},
				}
			: {}),
		...(withBooks
			? {
					booksToReadAloud: books.together.map(brief),
					booksToReadAlone: books.alone.map(brief),
				}
			: {}),
	}
}

/** Days, hours by subject and what was taught between two dates: this school year when none are given. */
export function recordsFor(
	course: Course,
	kid: SchoolKid,
	appUrl: string,
	now: Date,
	range: { readonly from?: string | undefined; readonly to?: string | undefined },
): object {
	const year = schoolYearOf(askedDay(range.to, now, kid.zone))
	const from = askedDay(range.from ?? year.from, now, kid.zone)
	const to = askedDay(range.to ?? year.to, now, kid.zone)
	if (from > to) throw new NotSaved(`${from} is after ${to}. Give the earlier date as from.`)
	const { log, lessons, units, strandOf } = read(course, kid)
	const kept = recorded(ticked(log)).filter((e) => e.day >= from && e.day <= to)
	const hours = hoursOf(kept, from, to, strandOf)
	const recent = 200
	return {
		kid: kid.name,
		from,
		to,
		days: hours.days,
		hours: Math.round(hours.minutes / 6) / 10,
		hoursBySubject: Object.fromEntries(
			SUBJECT_IDS.filter((s) => hours.bySubject[s] > 0).map((s) => [
				SUBJECT_NAMES[s],
				Math.round(hours.bySubject[s] / 6) / 10,
			]),
		),
		done: kept.slice(-recent).map((e) => ({
			day: e.day,
			key: e.key,
			what: entryName(e, lessons, units),
			minutes: e.minutes,
		})),
		...(kept.length > recent
			? {
					note: `Only the latest ${recent} of ${kept.length} things are listed. Give from and to for others.`,
				}
			: {}),
		link: `${appUrl}/#/records`,
	}
}

/** A kid's log with a lesson put back on the list, or taken off it again, and what to tell the parent. */
export function againFor(
	course: Course,
	kid: SchoolKid,
	now: Date,
	{ lesson: asked, remove }: { readonly lesson: string; readonly remove?: boolean | undefined },
): { readonly log: LogEntry[]; readonly said: string } {
	const today = dayIn(now, kid.zone)
	const { level, child, log, lessons } = read(course, kid)
	const id = asked.trim().toLowerCase()
	const title = lessons.get(id)?.title
	if (title === undefined)
		throw new NotSaved(`There is no lesson "${asked}". Give its id, from get_plan or list_lessons.`)
	const { tracks } = schoolDayOf(level, child, today)
	const days = tracks.flatMap((t) => t.steps).filter((s) => s.lessonId === id).length
	const stands = standing(tracks, id, ticked(log), child.touchedBefore(dayAfter(today, 1)))
	const at = momentFor(log, { day: today, key: againKey(id) }, now.toISOString())
	const kept = ticked(log).some((e) => e.key.startsWith(`${id}:`))
	const record = kept
		? "The days it was done before stay in the school record."
		: "It was tried on screen but never ticked, so the school record has no day for it (mark_done adds one)."
	if (remove) {
		if (!stands?.note) throw new NotSaved(`"${title}" isn't waiting to be done again.`)
		return {
			log: mergeLogs(log, [
				{ ...stands.note, at: momentFor(log, stands.note, now.toISOString()), off: true },
			]),
			said: `Took "${title}" off ${kid.name}'s list again. The plan goes on from it, as before.${kept ? "" : ` ${record}`}`,
		}
	}
	if (!stands)
		throw new NotSaved(
			`"${title}" isn't in ${kid.name}'s plan, so it can't go back on the list. The parent can open it at any time.`,
		)
	if (stands.is === "again") throw new NotSaved(`"${title}" is on the list to do again already.`)
	if (stands.is === "new")
		throw new NotSaved(`${kid.name} hasn't done "${title}" yet: it comes in its turn.`)
	const next = mergeLogs(log, [{ day: today, key: againKey(id), minutes: 0, at }])
	const { plan, next: ahead } = schoolDayOf(level, { ...child, log: next }, today)
	const isToday = plan.blocks.some((b) => b.kind === "step" && !b.done && b.step.lessonId === id)
	return {
		log: next,
		said: `"${title}" is back on ${kid.name}'s list, from ${isToday ? "today" : ahead.day}${days > 1 ? `, for its ${days} days` : ""}. What comes after it waits. ${record} The parent can take it off on the lesson's page, and you can with remove: true (undo doesn't reach it).${isToday ? " A tick on today's list now counts as doing it again, so leave it unticked until then." : ""}`,
	}
}

export interface Marked {
	readonly day?: string | undefined
	readonly key?: string | undefined
	readonly title?: string | undefined
	readonly subject?: string | undefined
	readonly minutes?: number | undefined
	readonly remove?: boolean | undefined
}

/** A kid's log with a thing marked done on a day, or taken off, and what to tell the parent. */
export function markFor(
	course: Course,
	kid: SchoolKid,
	now: Date,
	given: Marked,
): { readonly log: LogEntry[]; readonly said: string } {
	const day = askedDay(given.day, now, kid.zone)
	// today somewhere on Earth: a school record has nothing in it that hasn't happened
	const latest = kid.zone
		? dayIn(now, kid.zone)
		: dayIn(new Date(now.getTime() + 14 * 3_600_000), undefined)
	if (!given.remove && day > latest)
		throw new NotSaved(`${day} hasn't come yet. Mark it once it is done.`)
	const { level, child, log, lessons, units } = read(course, kid)
	const save = (entry: LogEntry): { log: LogEntry[]; said: string } => {
		const at = momentFor(log, entry, now.toISOString())
		const next = given.remove ? { ...entry, at, off: true as const } : { ...entry, at }
		return {
			log: mergeLogs(log, [next]),
			said: `${given.remove ? "Took off" : "Marked done"} for ${kid.name} on ${day}: ${entryName(entry, lessons, units)}.`,
		}
	}
	const minutes = given.minutes
	if (minutes !== undefined && !(minutes > 0 && minutes <= MOST_MINUTES))
		throw new NotSaved(`Minutes go from 1 to ${MOST_MINUTES}.`)
	const was = given.key ? ticked(log).find((e) => e.day === day && e.key === given.key) : undefined
	if (given.remove) {
		if (!was) throw new NotSaved(`Nothing with that key is marked on ${day}. See get_records.`)
		return save(was)
	}
	if (given.key) {
		const school = schoolDayOf(level, child, day)
		const step = school.tracks.flatMap((t) => t.steps).find((s) => s.key === given.key)
		const block = school.plan.blocks.find((b) => b.key === given.key)
		if (!step && !block && !was)
			throw new NotSaved(`"${given.key}" isn't a key on the plan. Use one from get_plan.`)
		return save({
			...was,
			day,
			key: given.key,
			minutes: minutes ?? was?.minutes ?? step?.minutes ?? (block ? minutesOf(block) : 0),
		})
	}
	const title = given.title?.trim()
	if (!title || title.length > 120)
		throw new NotSaved("Give a key from get_plan, or a title of 120 letters or fewer.")
	if (minutes === undefined) throw new NotSaved("Say how many minutes it took.")
	const subject = (given.subject ?? "other") as SubjectId
	if (!SUBJECT_IDS.includes(subject))
		throw new NotSaved(`There is no subject "${subject}". Subjects: ${SUBJECT_IDS.join(", ")}.`)
	// two things added in the same moment are two things
	let n = now.getTime()
	while (log.some((e) => e.day === day && e.key === `other:${n}`)) n++
	return save({ day, key: `other:${n}`, minutes, title, subject })
}
