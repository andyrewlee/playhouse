/**
 * A family's school day, worked out the same way by the app and by the tools an agent has: which lessons
 * are extras, the order a level is met in, where a placement starts each strand, and today's list from the
 * year's plan (year.ts). Pure functions over the course's outline and what is kept of a child.
 */
import type { CourseLesson, CourseLevel } from "./course"
import { LEVEL_IDS, LEVEL_NAMES } from "./levels"
import { isDay, ticked, type LogEntry } from "./log"
import type { LevelId } from "./types"
import {
	doneKeys,
	nextSchoolDay,
	nextSteps,
	planDay,
	tracksOf,
	weekdayOf,
	type Block,
	type DayPlan,
	type Step,
	type Track,
	type TrackId,
} from "./year"

// ---------------------------------------------------------------- extras and order

export const COMPUTING_CODE = "PK.CS"
const COMPUTING_DOMAIN = /comput/i
const COMPUTING_UNIT = /thinking like a computer/i

/**
 * An optional computing extra: tagged PK.CS, and either a computing lesson in its own right (its domain
 * names computing) or part of a "Thinking like a computer" unit.
 */
export function isExtraLesson(
	lesson: Pick<CourseLesson, "standards" | "domain">,
	unitTitle: string | undefined,
): boolean {
	if (!lesson.standards.includes(COMPUTING_CODE)) return false
	return COMPUTING_DOMAIN.test(lesson.domain ?? "") || COMPUTING_UNIT.test(unitTitle ?? "")
}

/**
 * A level's lessons in the order a family meets them. Lessons with a week go week by week, so units that run
 * side by side take turns. Those without (every grade's, and Kindergarten's science and history) go unit by
 * unit, after them.
 */
export function levelOrder(level: CourseLevel): CourseLesson[] {
	const units = [...level.units].sort((a, b) => a.number - b.number)
	const list = units.flatMap((u) => [...u.lessons].sort((a, b) => a.order - b.order))
	const week = (l: CourseLesson) => l.week ?? Number.MAX_SAFE_INTEGER
	const number = new Map(units.map((u) => [u.id, u.number]))
	return list.sort(
		(a, b) =>
			week(a) - week(b) ||
			(number.get(a.unitId) ?? 0) - (number.get(b.unitId) ?? 0) ||
			a.order - b.order,
	)
}

// ---------------------------------------------------------------- where each strand starts

export type PlacementStrand = "math" | "phonics" | "language"
export const PLACEMENT_STRANDS: readonly PlacementStrand[] = ["math", "phonics", "language"]
/** A starting lesson id for each strand. A strand with none starts at the beginning of each level. */
export type StrandStarts = Partial<Record<PlacementStrand, string>>

/** Literacy domains (as each level's source names them) that are phonics and reading. */
const PHONICS_DOMAINS = new Set([
	"phonological",
	"letters",
	"letters-sounds",
	"phonological-awareness",
	"Phonics and Word Reading",
	// The grades' units on spelling patterns, word parts and reading smoothly.
	"Foundations",
])

/** The placement strand of a lesson, or null for lessons placement leaves alone (computing, world). */
export function strandOf(lesson: Pick<CourseLesson, "strand" | "domain">): PlacementStrand | null {
	if (lesson.domain === "computing") return null
	if (lesson.strand === "math") return "math"
	if (lesson.strand !== "literacy") return null
	return PHONICS_DOMAINS.has(lesson.domain ?? "") ? "phonics" : "language"
}

const levelIndex = (lessonId: string): number => {
	const level = /^[a-z]\d/.exec(lessonId)?.[0] ?? ""
	return (LEVEL_IDS as readonly string[]).indexOf(level)
}

/**
 * Which lessons of a level's plan are behind each strand's start. A start in this level puts the strand's
 * lessons before it behind; a start in a later level puts all of them behind; a start in an earlier level,
 * or none, puts none behind.
 */
export function behindStrands(
	plan: readonly CourseLesson[],
	starts: StrandStarts | undefined,
): Set<string> {
	const out = new Set<string>()
	for (const strand of PLACEMENT_STRANDS) {
		const start = starts?.[strand]
		const mine = plan.filter((l) => strandOf(l) === strand)
		if (!start || levelIndex(start) < 0 || mine.length === 0) continue
		const apart = levelIndex(start) - levelIndex(mine[0]!.id)
		if (apart < 0) continue
		const at = apart > 0 ? mine.length : mine.findIndex((l) => l.id === start)
		for (const l of mine.slice(0, Math.max(0, at))) out.add(l.id)
	}
	return out
}

/** The plan with what is behind each strand's start moved to the end, in order. */
export function placedFrom(plan: CourseLesson[], starts: StrandStarts | undefined): CourseLesson[] {
	const behind = behindStrands(plan, starts)
	if (behind.size === 0) return plan
	return [...plan.filter((l) => !behind.has(l.id)), ...plan.filter((l) => behind.has(l.id))]
}

// ---------------------------------------------------------------- the child's year

/** The subjects that can be taken from another grade than the child's own. */
export const SUBJECTS_APART = ["math", "english", "world"] as const
export type SubjectApart = (typeof SUBJECTS_APART)[number]
/** The grade of each subject that isn't the child's own: math from Grade 5 in a Grade 4 year. */
export type SubjectLevels = Partial<Record<SubjectApart, LevelId>>
/** Subjects have their own lines from Kindergarten on. */
export const SUBJECT_LEVELS: readonly LevelId[] = LEVEL_IDS.filter((l) => l !== "k1" && l !== "k2")

/** Kindergarten's English is two lines, phonics and books; everybody else's is one. */
const TRACKS_OF: Record<SubjectApart, readonly TrackId[]> = {
	math: ["math"],
	english: ["phonics", "english"],
	world: ["world"],
}

/** What was kept of the subjects' grades, with anything that can't be used left out. */
export function subjectLevelsOf(level: LevelId, kept: unknown): SubjectLevels {
	const out: SubjectLevels = {}
	if (typeof kept !== "object" || kept === null || !SUBJECT_LEVELS.includes(level)) return out
	for (const s of SUBJECTS_APART) {
		const at = SUBJECT_LEVELS.find((l) => l === (kept as Record<string, unknown>)[s])
		if (at && at !== level) out[s] = at
	}
	return out
}

/** Days the family takes off, by date, each with what it is for. Kept in the child's settings. */
export type DaysOff = Readonly<Record<string, string>>

/** The days off in what is kept of a child's settings, whatever is there. */
export function daysOffOf(settings: unknown): DaysOff {
	const kept = (settings as { daysOff?: unknown } | null | undefined)?.daysOff
	return typeof kept !== "object" || kept === null
		? {}
		: Object.fromEntries(
				Object.entries(kept).filter(
					(each): each is [string, string] => isDay(each[0]) && typeof each[1] === "string",
				),
			)
}

/** When each day was last taken off or made a school day again, in milliseconds. Kept beside `daysOff`. */
export type DaysOffAt = Readonly<Record<string, number>>
type OffKept = { readonly daysOff: DaysOff; readonly daysOffAt?: DaysOffAt }

const daysOffAtOf = (settings: unknown): DaysOffAt => {
	const kept = (settings as { daysOffAt?: unknown } | null | undefined)?.daysOffAt
	return typeof kept !== "object" || kept === null
		? {}
		: Object.fromEntries(
				Object.entries(kept).filter(
					(each): each is [string, number] => isDay(each[0]) && Number.isFinite(each[1]),
				),
			)
}

const byDay = <A>(days: Readonly<Record<string, A>>): Record<string, A> =>
	Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)))

/** These days taken off, for `why`, or made school days again (null), in a child's settings. */
export function changeDaysOff(
	settings: unknown,
	days: readonly string[],
	why: string | null,
	now: number,
): OffKept {
	const daysOff: Record<string, string> = { ...daysOffOf(settings) }
	const daysOffAt: Record<string, number> = { ...daysOffAtOf(settings) }
	for (const day of days) {
		if (why === null) delete daysOff[day]
		else daysOff[day] = why
		// always after what this copy knew, even if the other clock was ahead
		daysOffAt[day] = Math.max(now, (daysOffAt[day] ?? 0) + 1)
	}
	return { daysOff: byDay(daysOff), daysOffAt: byDay(daysOffAt) }
}

/**
 * The days off of two copies of a child's settings, each day as it was last changed. A day only one
 * copy has is kept, unless the other took it off later.
 */
export function mergeDaysOff(there: unknown, here: unknown): OffKept {
	const [a, b] = [there, here].map((copy) => ({ off: daysOffOf(copy), at: daysOffAtOf(copy) }))
	const daysOff: Record<string, string> = {}
	const daysOffAt: Record<string, number> = {}
	for (const day of new Set([a!, b!].flatMap(({ off, at }) => Object.keys({ ...off, ...at })))) {
		const [before, after] = [a!.at[day] ?? 0, b!.at[day] ?? 0]
		const why =
			before > after ? a!.off[day] : (b!.off[day] ?? (after === 0 ? a!.off[day] : undefined))
		if (why !== undefined) daysOff[day] = why
		const at = Math.max(before, after)
		if (at > 0) daysOffAt[day] = at
	}
	return {
		daysOff: byDay(daysOff),
		...(Object.keys(daysOffAt).length > 0 ? { daysOffAt: byDay(daysOffAt) } : {}),
	}
}

/** What is kept of a child that the plan needs. Read with `childOf`, which takes anything. */
export interface Child {
	/** The outline of each subject's own grade, where it isn't `level`. */
	readonly apart?: Partial<Record<SubjectApart, CourseLevel>> | undefined
	readonly level: LevelId
	/** The unit the family chose to start each level at. */
	readonly units: Partial<Record<LevelId, string>>
	readonly strands?: StrandStarts | undefined
	readonly log: readonly LogEntry[]
	/** Days with no school (a trip, a visit), and what each is for. */
	readonly off?: DaysOff | undefined
	/** Lessons with something played or answered before a day, outside the Review game. */
	readonly touchedBefore: (day: string) => ReadonlySet<string>
}

const TRACK_OF: Record<PlacementStrand, TrackId> = {
	math: "math",
	phonics: "phonics",
	language: "english",
}

/** The level's tracks, without the optional extras, from where a placement put each strand. */
export function childTracks(level: CourseLevel, child: Pick<Child, "strands" | "apart">): Track[] {
	const own = tracksIn(level, child)
	if (!SUBJECTS_APART.some((s) => child.apart?.[s])) return own
	return SUBJECTS_APART.flatMap((s) => {
		const other = child.apart?.[s]
		const mine = (tracks: Track[]) => tracks.filter((t) => TRACKS_OF[s].includes(t.id))
		if (!other) return mine(own)
		return mine(tracksIn(other, child)).map((t) => ({
			...t,
			name: `${t.name}, ${LEVEL_NAMES[other.id]}`,
		}))
	})
}

/** One level's own tracks. */
function tracksIn(level: CourseLevel, child: Pick<Child, "strands">): Track[] {
	const titles = new Map(level.units.map((u) => [u.id, u.title]))
	const skip = (l: CourseLesson) => isExtraLesson(l, titles.get(l.unitId))
	return tracksOf(level, {
		skip,
		order: placedFrom(
			levelOrder(level).filter((l) => !skip(l)),
			child.strands,
		),
	})
}

/** The lesson each track starts at: from the placement check, or the unit the family chose. */
export function childStarts(
	child: Pick<Child, "level" | "strands" | "units">,
	tracks: readonly Track[],
): Partial<Record<TrackId, string>> {
	const out: Partial<Record<TrackId, string>> = {}
	if (child.strands) {
		for (const strand of PLACEMENT_STRANDS) {
			const lesson = child.strands[strand]
			const track = tracks.find((t) => t.id === TRACK_OF[strand])
			if (lesson && track?.steps.some((s) => s.lessonId === lesson)) out[track.id] = lesson
		}
		return out
	}
	const unit = child.units[child.level]
	for (const t of tracks) {
		const first = unit ? t.steps.find((s) => s.unitId === unit) : undefined
		if (first?.lessonId) out[t.id] = first.lessonId
	}
	return out
}

export interface SchoolDay {
	readonly plan: DayPlan
	readonly tracks: readonly Track[]
	/** The first thing not done yet today, or undefined. */
	readonly now: Block | undefined
	/** What comes after today's list, for a day that goes well. */
	readonly more: readonly Step[]
	/** Units starting on the next school day: their parent guides are for this evening. */
	readonly tonight: readonly string[]
	/** The next school day, to get ready for this evening: on a weekend or a day off, the list that is waiting. */
	readonly next: { readonly day: string; readonly steps: readonly Step[] }
	/** The steps of about a week after that, for what has to be bought or found in time. */
	readonly soon: readonly Step[]
}

const doing = (plan: DayPlan): LogEntry[] =>
	plan.blocks.map((b) => ({ day: plan.day, key: b.key, minutes: 0 }))

/** Today's list, what to do now, what could come next and what to read tonight. */
export function schoolDayOf(level: CourseLevel, child: Child, today: string): SchoolDay {
	const tracks = childTracks(level, child)
	const starts = childStarts(child, tracks)
	const touched = child.touchedBefore(today)
	const log = ticked(child.log)
	const plan = planDay({
		level: level.id,
		english: child.apart?.english?.id,
		math: child.apart?.math?.id,
		tracks,
		log,
		touched,
		starts,
		today,
	})
	// As if today's list were done: what the next day brings. On a day of rest the list waits instead.
	const resting = plan.weekend || child.off?.[today] !== undefined
	const ahead = [...log, ...doing(plan)]
	let tomorrow = nextSchoolDay(today)
	while (child.off?.[tomorrow] !== undefined) tomorrow = nextSchoolDay(tomorrow)
	const next = planDay({
		level: level.id,
		english: child.apart?.english?.id,
		math: child.apart?.math?.id,
		tracks,
		log: resting ? log : ahead,
		touched,
		starts,
		today: tomorrow,
	})
	const done = doneKeys(tracks, ahead, touched)
	const afterNext = doneKeys(tracks, [...(resting ? log : ahead), ...doing(next)], touched)
	return {
		plan,
		tracks,
		now: plan.blocks.find((b) => !b.done),
		more: tracks.flatMap((t) => nextSteps(t, done, 1, starts[t.id])),
		tonight: next.starting,
		next: {
			day: tomorrow,
			steps: next.blocks.flatMap((b) => (b.kind === "step" ? [b.step] : [])),
		},
		soon: tracks.flatMap((t) => nextSteps(t, afterNext, t.perWeek, starts[t.id])),
	}
}

export interface SchoolWeekDay {
	readonly day: string
	readonly isToday: boolean
	readonly isPast: boolean
	/** Steps ticked that day. */
	readonly done: readonly Step[]
	/** Steps still to do, from today on. */
	readonly planned: readonly Step[]
	/** What the day is taken off for: nothing is planned on it, and the lessons wait. */
	readonly off?: string | undefined
}

/**
 * The child as they will be on `day` if every school day from `today` until then goes as planned: what a
 * plan for next week starts from. Days off and weekends bring nothing.
 */
export function childBy(level: CourseLevel, child: Child, today: string, day: string): Child {
	let then = child
	const first = weekdayOf(today) > 4 ? nextSchoolDay(today) : today
	for (let at = first; at < day; at = nextSchoolDay(at))
		if (child.off?.[at] === undefined)
			then = { ...then, log: [...then.log, ...doing(schoolDayOf(level, then, at).plan)] }
	return then
}

/** Monday to Friday of this week (next week on a weekend): what was ticked, and what is planned. */
export function schoolWeekOf(level: CourseLevel, child: Child, today: string): SchoolWeekDay[] {
	const tracks = childTracks(level, child)
	const starts = childStarts(child, tracks)
	const touched = child.touchedBefore(today)
	const steps = new Map(tracks.flatMap((t) => t.steps.map((s) => [s.key, s] as const)))
	const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7
	const log = ticked(child.log)
	let ahead = log
	return [0, 1, 2, 3, 4].map((i) => {
		const d = new Date(`${today}T12:00:00Z`)
		d.setUTCDate(d.getUTCDate() - weekday + i + (weekday > 4 ? 7 : 0))
		const day = d.toISOString().slice(0, 10)
		const isPast = day < today
		const done = log.flatMap((e) => (e.day === day ? (steps.get(e.key) ?? []) : []))
		const off = child.off?.[day]
		if (isPast || off !== undefined)
			return { day, isToday: day === today, isPast, done, planned: [], off }
		const plan = planDay({
			level: level.id,
			english: child.apart?.english?.id,
			math: child.apart?.math?.id,
			tracks,
			log: ahead,
			touched,
			starts,
			today: day,
		})
		ahead = [...ahead, ...doing(plan)]
		return {
			day,
			isToday: day === today,
			isPast,
			done,
			planned: plan.blocks.flatMap((b) => (b.kind === "step" && !b.done ? [b.step] : [])),
		}
	})
}

/** What the app keeps of a child between devices, as the plan needs it. Anything unreadable is left out. */
export function childOf(
	level: LevelId,
	state: {
		readonly settings?: unknown
		readonly attempts?: unknown
		readonly played?: unknown
		readonly log?: readonly LogEntry[] | undefined
	},
	/** The day a timestamp falls on where the family is; in UTC when left out. */
	dayOf: (iso: string) => string = (iso) => iso.slice(0, 10),
): Child {
	const setup = (state.settings as { setup?: { starts?: unknown; strands?: unknown } } | undefined)
		?.setup
	const object = (x: unknown) => (typeof x === "object" && x !== null ? x : {})
	return {
		level,
		units: object(setup?.starts) as Child["units"],
		strands: setup?.strands ? (object(setup.strands) as StrandStarts) : undefined,
		log: state.log ?? [],
		off: daysOffOf(state.settings),
		touchedBefore: (day) => {
			const out = new Set<string>()
			for (const [id, p] of Object.entries(object(state.played)))
				if (typeof p?.last === "string" && p.last < day) out.add(id)
			for (const a of Array.isArray(state.attempts) ? state.attempts : [])
				if (
					typeof a?.skill_id === "string" &&
					typeof a.timestamp === "string" &&
					!String(a.note ?? "").startsWith("review") &&
					dayOf(a.timestamp) < day
				)
					out.add(a.skill_id)
			return out
		},
	}
}
