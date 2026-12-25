/**
 * What is due for review today, worked out the same way by the app and by the tools an agent has: the answers
 * kept of a child (mastery.ts), what was practised inside a harder lesson, and lessons the family only ticked.
 *
 * A ticked lesson nobody has answered anything about counts as done with help, for review only: it is due the
 * day after it was finished, and any answer takes over from then. It never gets a mastery state, so Progress
 * and the records don't know of it.
 */
import type { CourseLesson, CourseLevel } from "./course"
import { counting, ticked, type LogEntry } from "./log"
import {
	addDays,
	dayOf,
	dueToday,
	gameMisses,
	intervalDays,
	REVIEW_BUDGET,
	sittings,
	type Attempt,
	type DueItem,
	type ReviewState,
	type Seed,
} from "./mastery"
import {
	behindStrands,
	childTracks,
	strandOf,
	type Child,
	type PlacementStrand,
	type StrandStarts,
} from "./school"
import { letterSeeds } from "./seeds"
import type { LevelId } from "./types"
import type { Track } from "./year"

export type ReviewLesson = Pick<CourseLesson, "id" | "title" | "standards" | "interactive"> &
	Partial<Pick<CourseLesson, "prerequisites" | "unitId">>

// ---------------------------------------------------------------- hidden review

/** The share of a review a clean sitting gives each lesson it builds on. */
export const HIDDEN_CREDIT = { prerequisite: 0.5, standard: 0.25 } as const

/** How many earlier lessons of the same unit, sharing a standard, a lesson builds on. */
export const HIDDEN_NEAR = 3

export interface BuildsOn {
	id: string
	weight: number
}

/**
 * What each lesson builds on, with the share of a review it gives: its prerequisites in the list
 * (a half), then up to HIDDEN_NEAR of the nearest earlier lessons in its own unit that share a
 * standard with it (a quarter). `lessons` is in teaching order.
 */
export function buildsOn(lessons: ReviewLesson[]): Map<string, BuildsOn[]> {
	const known = new Set(lessons.map((l) => l.id))
	const out = new Map<string, BuildsOn[]>()
	lessons.forEach((l, i) => {
		const list: BuildsOn[] = []
		for (const id of l.prerequisites ?? []) {
			if (id !== l.id && known.has(id) && !list.some((x) => x.id === id))
				list.push({ id, weight: HIDDEN_CREDIT.prerequisite })
		}
		if (l.unitId !== undefined) {
			const codes = new Set(l.standards)
			let near = 0
			for (let j = i - 1; j >= 0 && near < HIDDEN_NEAR; j--) {
				const e = lessons[j]!
				if (e.unitId !== l.unitId || !e.standards.some((c) => codes.has(c))) continue
				near++
				if (!list.some((x) => x.id === e.id))
					list.push({ id: e.id, weight: HIDDEN_CREDIT.standard })
			}
		}
		if (list.length) out.set(l.id, list)
	})
	return out
}

export interface HiddenCredit {
	/** The day of the clean sitting that gave the credit. */
	day: string
	weight: number
	/** The lesson whose sitting gave it. */
	from: string
}

/** Each skill's latest hidden credit: a sitting with every screen right and no help, of a lesson that builds on it. */
export function hiddenCredit(
	attempts: Attempt[],
	lessons: ReviewLesson[],
): Map<string, HiddenCredit> {
	const edges = buildsOn(lessons)
	const out = new Map<string, HiddenCredit>()
	for (const s of sittings(attempts)) {
		if (!s.correct || s.hint !== 0) continue
		for (const e of edges.get(s.skill_id) ?? []) {
			const had = out.get(e.id)
			if (!had || s.day > had.day || (s.day === had.day && e.weight > had.weight))
				out.set(e.id, { day: s.day, weight: e.weight, from: s.skill_id })
		}
	}
	return out
}

/**
 * The skill's due day once hidden credit is counted. Credit counts only after the skill's own
 * last sitting, and never for a skill that is slipping or waiting for a re-teach, or one the
 * child hasn't sat yet (a seeded skill still gets its first review on time).
 */
export function creditedDue(
	state: ReviewState,
	credit: HiddenCredit | undefined,
	level: LevelId,
): string {
	if (!credit || !state.lastDay || !state.due || state.reteach || state.mastery === "slipping")
		return state.due
	if (credit.day <= state.lastDay) return state.due
	if (state.missed !== undefined && state.missed >= credit.day) return state.due
	const pushed = addDays(
		credit.day,
		Math.max(1, Math.round(intervalDays(state.box, level) * credit.weight)),
	)
	return pushed > state.due ? pushed : state.due
}

// ---------------------------------------------------------------- lessons only ticked

/** Lessons with every day ticked, and the day the last of them was. */
export type Taught = ReadonlyMap<string, string>

/** The lessons a family finished by ticking them. One put back to do again counts once it is done again. */
export function taughtDays(
	tracks: readonly Track[],
	log: readonly LogEntry[],
): Map<string, string> {
	const days = new Map<string, string>()
	for (const e of counting(ticked(log))) if ((days.get(e.key) ?? "") < e.day) days.set(e.key, e.day)
	const out = new Map<string, string>()
	const open = new Set<string>()
	for (const t of tracks)
		for (const { key, lessonId } of t.steps) {
			if (!lessonId) continue
			const day = days.get(key)
			if (day === undefined) open.add(lessonId)
			else if ((out.get(lessonId) ?? "") < day) out.set(lessonId, day)
		}
	for (const id of open) out.delete(id)
	return out
}

/** The places in a day kept for the ticked lessons that have waited longest. */
const placesForOld = (budget: number) => (budget >= 4 ? 2 : 1)

const isWeekday = (day: string) => ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())

/** Compares days as plain text: a year of turns sorts them tens of thousands of times. */
const byDay = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * Ticked lessons in the order the days from the first of them to today would ask about them. A family that
 * only ticks never answers, so a lesson asked about once gives its place to others and comes round again:
 * each day has the newest not asked about yet, and places kept for the longest waiting. Worked out from the
 * ticks alone. A weekday nothing was finished on counts only after the last tick.
 */
function turns(
	waiting: readonly DueItem[],
	taught: Taught,
	day: string,
	budget: number,
): DueItem[] {
	const ends = [...new Set(taught.values())].filter((d) => d < day).sort()
	const last = ends.at(-1)
	if (last === undefined) return []
	const days = ends.slice(1)
	for (let d = addDays(last, 1); d < day; d = addDays(d, 1)) if (isWeekday(d)) days.push(d)
	const asked = new Map<string, string>()
	const newest = waiting.toSorted((a, b) => byDay(b.lastDay, a.lastDay))
	const oldest = newest.toReversed()
	const order = (on: string): DueItem[] => {
		const ready = (d: DueItem) => d.lastDay < on
		const fresh = newest
			.filter((d) => ready(d) && !asked.has(d.skill_id))
			.slice(0, budget - placesForOld(budget))
		const longest = oldest
			.filter((d) => ready(d) && !fresh.includes(d))
			.sort((a, b) => byDay(asked.get(a.skill_id) ?? "", asked.get(b.skill_id) ?? ""))
		return [...fresh, ...longest]
	}
	for (const d of days) for (const { skill_id } of order(d).slice(0, budget)) asked.set(skill_id, d)
	return order(day)
}

/**
 * Ticked lessons that had no answer before today and are due: the ones missed in a game first, then each in
 * its turn. Those answered today keep their turn, so an answer doesn't bring another lesson in.
 */
function dueByTick(
	attempts: Attempt[],
	lessons: readonly ReviewLesson[],
	level: LevelId,
	day: string,
	seeds: Readonly<Record<string, Seed>>,
	taught: Taught,
): DueItem[] {
	if (taught.size === 0) return []
	const answered = new Set(sittings(attempts).flatMap((s) => (s.day < day ? [s.skill_id] : [])))
	const out: DueItem[] = []
	for (const { id } of lessons) {
		const lastDay = taught.get(id)
		if (lastDay === undefined || lastDay >= day || answered.has(id) || seeds[id]) continue
		const missed = gameMisses(attempts, id).at(-1)
		out.push({
			skill_id: id,
			box: 1,
			due: addDays(lastDay, 1),
			lastDay,
			reteach: false,
			mastery: "not-started",
			overdueDays: 0,
			...(missed ? { missed: dayOf(missed.timestamp) } : {}),
		})
	}
	return turns(out, taught, day, REVIEW_BUDGET[level]).sort(
		(a, b) => Number(b.missed !== undefined) - Number(a.missed !== undefined),
	)
}

/**
 * Like dueToday, but leaves out the skills that hidden credit pushed past today; those come back
 * as `credited`, so the parent can see they were practised inside a harder lesson. Lessons only
 * ticked follow the answered ones, with one place in the day kept for them.
 */
export function dueWithCredit(
	attempts: Attempt[],
	lessons: ReviewLesson[],
	level: LevelId,
	day: string,
	budget: number,
	seeds: Readonly<Record<string, Seed>> = {},
	taught: Taught = new Map(),
): { due: DueItem[]; postponed: DueItem[]; credited: string[] } {
	const all = dueToday(
		attempts,
		lessons.map((l) => l.id),
		level,
		day,
		Number.POSITIVE_INFINITY,
		seeds,
	).due
	const credit = hiddenCredit(attempts, lessons)
	const credited: string[] = []
	const notCredited = (d: DueItem) => {
		if (creditedDue(d, credit.get(d.skill_id), level) <= day) return true
		credited.push(d.skill_id)
		return false
	}
	const due = all.filter(notCredited)
	// No more of them in a day than its usual reviews, those already answered today counted.
	const today = new Set(
		sittings(attempts).flatMap((s) =>
			s.day === day && (taught.get(s.skill_id) ?? day) < day ? [s.skill_id] : [],
		),
	)
	const room = Math.max(0, REVIEW_BUDGET[level] - today.size)
	const byTick = dueByTick(attempts, lessons, level, day, seeds, taught).filter(
		(d) => !today.has(d.skill_id) && notCredited(d),
	)
	const [first, ...others] = byTick.slice(0, room)
	if (first) due.splice(REVIEW_BUDGET[level] - 1, 0, first)
	due.push(...others)
	return {
		due: due.slice(0, budget),
		postponed: [...due.slice(budget), ...byTick.slice(room)],
		credited,
	}
}

// ---------------------------------------------------------------- where a placement starts review

export const STRANDS: { id: PlacementStrand; label: string }[] = [
	{ id: "math", label: "Math" },
	{ id: "phonics", label: "Phonics and reading" },
	{ id: "language", label: "Language" },
]

/** Days between one batch of placed-out lessons coming due and the next. */
const SEEDS_PER_DAY = 3

/**
 * Seeds for the lessons a placement put behind, in the plan of the level the family placed into:
 * each starts at "developing", so the first review checks it. The ones just below each start come
 * due first (on the placement day), and the rest follow a few a day, so review never piles up.
 */
export function placementSeeds(
	plan: readonly CourseLesson[],
	starts: StrandStarts | undefined,
	day: string,
): Record<string, Seed> {
	const behind = behindStrands(plan, starts)
	const out: Record<string, Seed> = {}
	for (const { id: strand, label } of STRANDS) {
		const mine = plan.filter((l) => behind.has(l.id) && strandOf(l) === strand).reverse()
		mine.forEach((l, k) => {
			out[l.id] = {
				state: "developing",
				day: addDays(day, Math.floor(k / SEEDS_PER_DAY)),
				why: `The placement check started ${label.toLowerCase()} after this lesson, so review checks it.`,
			}
		})
	}
	return out
}

// ---------------------------------------------------------------- the day's reviews

/** A level's lessons in the order a family meets them: week by week where every lesson has one. */
export function lessonsInOrder(level: CourseLevel): CourseLesson[] {
	const all = level.units.flatMap((u) => u.lessons.map((lesson) => ({ lesson, unit: u.number })))
	const weekly = all.every(({ lesson }) => lesson.week !== undefined)
	const week = ({ lesson }: (typeof all)[number]) => lesson.week ?? 0
	return all
		.sort(
			(a, b) =>
				(weekly ? week(a) - week(b) || a.unit - b.unit : a.unit - b.unit || week(a) - week(b)) ||
				a.lesson.order - b.lesson.order,
		)
		.map(({ lesson }) => lesson)
}

/**
 * The reviews Today shows a family, for the tools their agent has. `levels` has the screens of every level the
 * child has answers in, since the letters they know from an earlier one are read from those.
 */
export function reviewsFor(
	levels: readonly CourseLevel[],
	child: Child,
	attempts: Attempt[],
	placed: { readonly level?: unknown; readonly day?: unknown } | undefined,
	today: string,
): DueItem[] {
	const level = levels.find((l) => l.id === child.level)
	if (!level) return []
	const tracks = childTracks(level, child)
	const own = lessonsInOrder(level)
	const known = new Map(
		levels.flatMap((l) => l.units.flatMap((u) => u.lessons)).map((l) => [l.id, l]),
	)
	const plan =
		Object.keys(child.apart ?? {}).length === 0 && !child.catchUp
			? own
			: [...new Set(tracks.flatMap((t) => t.steps.flatMap((s) => s.lessonId ?? [])))].flatMap(
					(id) => known.get(id) ?? [],
				)
	const seeds = {
		...(placed?.level === child.level && typeof placed.day === "string"
			? placementSeeds(own, child.strands, placed.day)
			: {}),
		...letterSeeds(
			levels.map((l) => ({ level: l.id, lessons: l.units.flatMap((u) => u.lessons) })),
			child.level,
			attempts,
			{ day: today },
		),
	}
	return dueWithCredit(
		attempts,
		plan,
		child.level,
		today,
		REVIEW_BUDGET[child.level],
		seeds,
		taughtDays(tracks, child.log),
	).due
}
