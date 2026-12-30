/**
 * A year of homeschool, worked out from the course and what a family has marked done.
 *
 * Each level has a few tracks that run side by side (math, English, science and history). A track is a list
 * of steps, one step for one day: a lesson that takes three days is three steps, and each unit ends with a
 * day for its check. The plan is 36 weeks of 5 days. A track gets as many days a week as it needs to finish
 * in that time, and the rest of its days are for practice, so there is room to be sick, slow or curious.
 *
 * Nothing here is a deadline. The next step is always the next one not done, whatever the date.
 *
 * Pure functions, used by the app's Today and Year pages and by the tools a family's agent has.
 */
import type { CourseLesson, CourseLevel, CourseUnit } from "./course"
import { gradeOfLevel, isElementary, LEVEL_IDS, LEVEL_NAMES } from "./levels"
import { againKey, againNotes, counting, momentOf, type LogEntry } from "./log"
import type { LevelId } from "./types"
import { levelOfId, passedOver } from "./catchup"

export const YEAR_WEEKS = 36
export const YEAR_DAYS = 180

export type TrackId = "lessons" | "phonics" | "math" | "english" | "world"

/** One day's work in a track. */
export interface Step {
	/** What the log keeps: "g3-m06-l02:1" (day 1 of a lesson) or "g3-m06:check". */
	readonly key: string
	readonly track: TrackId
	readonly unitId: string
	/** The year-end check of this level: is the child ready for the next one? */
	readonly ready?: LevelId
	/** None for a unit's check. */
	readonly lessonId?: string
	/** Which day of the lesson this is, from 1. */
	readonly session: number
	readonly sessions: number
	readonly minutes: number
	/** It was done before, and the family put it back on the list. */
	readonly again?: true
}

export interface Track {
	readonly id: TrackId
	readonly name: string
	readonly steps: readonly Step[]
	/** Steps a week, so the track ends within the year. */
	readonly perWeek: number
	/** The child's own grade, on a track that starts in a lower one to catch up to it (catchup.ts). */
	readonly catchUp?: LevelId | undefined
}

export const SUBJECT_IDS = [
	"english",
	"math",
	"science",
	"history",
	"arts",
	"movement",
	"other",
] as const
export type SubjectId = (typeof SUBJECT_IDS)[number]
export const SUBJECT_NAMES: Readonly<Record<SubjectId, string>> = {
	english: "English language arts",
	math: "Math",
	science: "Science",
	history: "History and social studies",
	arts: "Art and music",
	movement: "Health and movement",
	other: "Other",
}

// ---------------------------------------------------------------- tracks

/** The letter that names a unit's strand from Kindergarten up: "g3-m06" is "m". */
const letterOf = (unitId: string): string => /^[^-]+-([a-z])\d/.exec(unitId)?.[1] ?? ""

/**
 * Lists woven into one, each spread evenly over the whole, so reading, writing, language and word study run
 * side by side all year. `after` keeps a lesson behind the ones it builds on.
 */
function weave<A>(
	lists: ReadonlyArray<readonly A[]>,
	after: (item: A, placed: Set<A>) => boolean,
): A[] {
	const queues = lists.filter((l) => l.length > 0).map((l) => ({ l, at: 0 }))
	const out: A[] = []
	const placed = new Set<A>()
	const total = queues.reduce((n, q) => n + q.l.length, 0)
	while (out.length < total) {
		const waiting = queues
			.filter((q) => q.at < q.l.length)
			.sort((a, b) => (a.at + 0.5) / a.l.length - (b.at + 0.5) / b.l.length)
		const q = waiting.find((w) => after(w.l[w.at]!, placed)) ?? waiting[0]!
		const item = q.l[q.at++]!
		out.push(item)
		placed.add(item)
	}
	return out
}

/** Science and history units by turns, each kept whole, so what a child knows about a topic can build. */
function byTurns<A>(a: readonly A[], b: readonly A[]): A[] {
	const out: A[] = []
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		if (a[i]) out.push(a[i]!)
		if (b[i]) out.push(b[i]!)
	}
	return out
}

const CHECK_MINUTES = 30
/** A sitting's minutes where most of a grade's checks say something else on their page. */
const SHORT_CHECKS: Partial<Record<LevelId, number>> = {
	k3: 15,
	g1: 15,
	g2: 20,
	g6: 20,
	g7: 25,
	g8: 25,
}
/** The year-end check is long, so it takes days: this many for math, for English, and for science and history, each after its last unit. */
const READY_DAYS = {
	k3: { math: 2, english: 2, world: 2 },
	grades: { math: 3, english: 4, world: 2 },
} as const
type ReadyTrack = keyof (typeof READY_DAYS)["grades"]
const READY_MINUTES = 40
/**
 * How long each day of the year-end check takes where it isn't about 40 minutes, as the level's guide says. One
 * number is for every day of it. The guide splits a long day into sittings.
 */
const LONG_READY: Partial<
	Record<LevelId, Partial<Record<ReadyTrack, number | readonly number[]>>>
> = {
	k3: { world: 15 },
	g2: { math: [40, 60, 60], english: [80, 40, 80, 80] },
	g3: { math: [30, 30, 60], english: [40, 50, 60, 100] },
	g4: { math: [30, 30, 60], english: [40, 50, 50, 120] },
	g5: { math: [55, 55, 60], english: [80, 80, 80, 130], world: 45 },
	g6: { math: 80, english: [100, 120, 120, 140] },
	g7: { math: [50, 50, 80], english: [100, 120, 120, 150], world: 60 },
	g8: { math: [50, 50, 80], english: [60, 60, 90, 150], world: 60 },
}
const readyMinutes = (level: LevelId, track: ReadyTrack, day: number): number => {
	const long = LONG_READY[level]?.[track] ?? READY_MINUTES
	return typeof long === "number" ? long : (long[day - 1] ?? READY_MINUTES)
}
/** Grade 6 to 8 unit checks are 35 to 50 minutes of work, so they take two days. */
const LONG_CHECKS: ReadonlySet<LevelId> = new Set<LevelId>(["g6", "g7", "g8"])
/**
 * The minutes of each sitting of the checks that take longer or shorter than their grade's others, as the
 * unit's own check says ("How to run the check"): the middle of it where the page gives a range. Each sitting is
 * a day in the plan. A check longer than a day's lesson takes two where its page splits it and the year has room.
 * Some math checks stay at one day though they are long: the Friday mixed math (`content/mix`) follows the pace of
 * the lessons, so one more day before them would ask for what isn't taught yet.
 */
const CHECK_SITTINGS: Readonly<Record<string, readonly number[]>> = {
	"k2-u01": [20, 20],
	"k2-u02": [15, 15],
	"k2-u04": [20, 20],
	"k2-u05": [15, 15],
	"k2-u06": [15, 15],
	"k3-h01": [20],
	"k3-h02": [20],
	"k3-h03": [20],
	"k3-r06": [15, 15],
	"k3-s01": [20],
	"k3-s02": [25],
	"k3-s03": [25],
	"g1-f01": [15, 10],
	"g1-f02": [20],
	"g1-f03": [20],
	"g1-h01": [25],
	"g1-h02": [25],
	"g1-h03": [15, 15],
	"g1-h04": [25],
	"g1-l01": [20, 20],
	"g1-l02": [10, 10],
	"g1-m05": [20],
	"g1-r01": [20, 20],
	"g1-r02": [20, 20],
	"g1-s01": [20],
	"g1-s02": [25],
	"g1-s03": [25],
	"g1-s04": [20],
	"g1-w01": [15, 15, 15, 15, 15, 15],
	"g1-w02": [15, 15, 15, 15],
	"g2-h02": [25],
	"g2-h04": [30],
	"g2-l01": [25, 25],
	"g2-l02": [15, 15],
	"g2-m01": [30],
	"g2-m04": [30],
	"g2-m05": [35],
	"g2-m06": [40],
	"g2-m07": [30, 30],
	"g2-m08": [20, 20],
	"g2-r01": [25, 25],
	"g2-r02": [25, 25],
	"g2-s01": [35],
	"g2-s02": [35],
	"g2-s03": [20, 20],
	"g2-s04": [25, 25],
	"g2-w01": [20, 20, 20],
	"g2-w02": [20, 20, 20],
	"g3-l01": [25, 25, 25],
	"g3-l02": [25],
	"g3-m01": [20],
	"g3-m02": [20],
	"g3-m03": [20],
	"g3-m04": [25],
	"g3-m05": [25],
	"g3-m08": [45],
	"g3-m09": [20, 20],
	"g3-r01": [20, 20, 50, 40],
	"g3-r02": [30, 30, 45],
	"g3-s03": [35],
	"g3-s04": [35],
	"g3-w01": [30, 30, 30, 30],
	"g3-w02": [30, 30, 30, 30],
	"g3-w03": [30, 30, 60],
	"g4-h01": [25],
	"g4-h03": [25],
	"g4-h04": [25],
	"g4-l01": [15, 15, 15],
	"g4-l02": [25],
	"g4-m01": [25],
	"g4-m02": [25],
	"g4-m03": [20],
	"g4-m04": [25],
	"g4-m06": [35],
	"g4-m11": [25],
	"g4-m12": [25],
	"g4-m13": [25],
	"g4-r01": [35, 35, 60, 50],
	"g4-r02": [45, 45, 45],
	"g4-s01": [35],
	"g4-s04": [35],
	"g4-w01": [30, 30, 30, 30],
	"g4-w02": [30, 30, 30, 30],
	"g4-w03": [30, 30, 30, 60],
	"g5-f01": [25],
	"g5-h03": [35],
	"g5-h04": [35],
	"g5-l01": [20, 20, 20],
	"g5-l02": [25],
	"g5-m01": [25],
	"g5-m02": [25],
	"g5-m03": [40],
	"g5-m04": [35],
	"g5-m05": [40],
	"g5-m06": [40],
	"g5-m07": [35],
	"g5-m08": [35],
	"g5-m09": [35],
	"g5-m10": [35],
	"g5-r01": [30, 30, 65, 55],
	"g5-r02": [30, 30, 45],
	"g5-s01": [35],
	"g5-s02": [35],
	"g5-s03": [20, 20],
	"g5-s04": [20, 20],
	"g5-w01": [30, 30, 30, 30],
	"g5-w02": [30, 30, 30, 30],
	"g5-w03": [30, 30, 30, 70],
	"g6-h03": [25, 20],
	"g6-h04": [25, 25],
	"g6-l01": [30, 30, 30],
	"g6-l02": [25, 25],
	"g6-m01": [40],
	"g6-m02": [40],
	"g6-m03": [45],
	"g6-m04": [45],
	"g6-m05": [45],
	"g6-m06": [45],
	"g6-m07": [40],
	"g6-m08": [40],
	"g6-m09": [45],
	"g6-m10": [45],
	"g6-m11": [50],
	"g6-m12": [45],
	"g6-m13": [50],
	"g6-r01": [40, 40, 75, 65],
	"g6-r02": [60, 60, 45],
	"g6-r03": [60, 60],
	"g6-w01": [45, 45, 45, 45, 45],
	"g6-w02": [50, 50, 50, 50],
	"g6-w03": [50, 50, 50, 80],
	"g7-h01": [20, 20],
	"g7-h02": [20, 20],
	"g7-h03": [25, 20],
	"g7-l01": [15, 15, 15],
	"g7-l02": [15, 15, 15],
	"g7-m01": [20, 20],
	"g7-m02": [20, 20],
	"g7-m03": [20, 20],
	"g7-m04": [25, 20],
	"g7-m05": [20, 20],
	"g7-m06": [25, 20],
	"g7-m09": [25, 20],
	"g7-m10": [25, 20],
	"g7-r01": [40, 60, 80, 70],
	"g7-r02": [40, 60, 40, 40],
	"g7-r03": [50, 50],
	"g7-s01": [20, 15],
	"g7-s02": [20, 20],
	"g7-s03": [25, 20],
	"g7-w01": [35, 35, 35, 35, 35],
	"g7-w02": [40, 40, 40, 40],
	"g7-w03": [40, 40, 40, 80],
	"g8-h01": [20, 20],
	"g8-h02": [20, 20],
	"g8-h03": [20, 20],
	"g8-l01": [15, 15, 15],
	"g8-l02": [15, 15],
	"g8-m01": [20, 20],
	"g8-m02": [25, 20],
	"g8-m03": [20, 20],
	"g8-m04": [20, 20],
	"g8-m05": [25, 20],
	"g8-m06": [20, 20],
	"g8-m07": [20, 20],
	"g8-m08": [25, 20],
	"g8-m09": [25, 20],
	"g8-m10": [25, 20],
	"g8-m11": [25, 20],
	"g8-r01": [40, 40, 75, 75],
	"g8-r02": [45, 45, 45],
	"g8-s01": [20, 20],
	"g8-s03": [20, 20],
	"g8-s04": [25, 20],
	"g8-s05": [25, 20],
	"g8-w01": [35, 35, 35, 35, 35],
	"g8-w02": [40, 40, 40, 40],
	"g8-w03": [40, 40, 40, 90],
	"g8-w04": [40, 40, 40, 40],
}
/** Every sitting of a unit's check, in minutes. */
const checkSittings = (unitId: string, minutes: number, days: number): readonly number[] =>
	CHECK_SITTINGS[unitId] ?? Array.from({ length: days }, () => minutes)
/** Before Kindergarten a check is a few games, and a sitting is short. */
const PLAY_CHECK_MINUTES = 15
/** A Pre-K 4 lesson's minutes are its first day's; its second and third are a game or an activity. */
const K2_LATER_MINUTES = 10

function stepsOf(
	track: TrackId,
	lessons: readonly CourseLesson[],
	checked: ReadonlySet<string>,
	checkMinutes: number,
	checkDays = 1,
): Step[] {
	const left = new Map<string, number>()
	for (const l of lessons) left.set(l.unitId, (left.get(l.unitId) ?? 0) + 1)
	return lessons.flatMap((l) => {
		const sessions = Math.max(1, l.sessions ?? 1)
		const steps: Step[] = Array.from({ length: sessions }, (_, i) => ({
			key: `${l.id}:${i + 1}`,
			track,
			unitId: l.unitId,
			lessonId: l.id,
			session: i + 1,
			sessions,
			minutes: i > 0 && l.level === "k2" ? K2_LATER_MINUTES : l.durationMin,
		}))
		const rest = left.get(l.unitId)! - 1
		left.set(l.unitId, rest)
		if (rest === 0 && checked.has(l.unitId))
			for (const [i, minutes] of checkSittings(l.unitId, checkMinutes, checkDays).entries())
				steps.push({
					key: `${l.unitId}:check${i > 0 ? `-${i + 1}` : ""}`,
					track,
					unitId: l.unitId,
					session: i + 1,
					sessions: checkSittings(l.unitId, checkMinutes, checkDays).length,
					minutes,
				})
		return steps
	})
}

/** Letters and numbers by turns, over all of these steps. */
function takingTurns(lessons: readonly Step[], isMath: (lessonId: string) => boolean): Step[] {
	const turns = weave(
		[lessons.filter((s) => !isMath(s.lessonId!)), lessons.filter((s) => isMath(s.lessonId!))],
		() => true,
	)
	// One list is longer, so now and then a lesson meets its own next day: the next step of another lesson goes
	// between. Only another lesson's, or its third day would come before its second.
	for (let i = 0; i + 1 < turns.length; i++) {
		if (turns[i]!.lessonId !== turns[i + 1]!.lessonId) continue
		const other = turns.findIndex((s, j) => j > i && s.lessonId !== turns[i]!.lessonId)
		if (other < 0) break
		turns.splice(i + 1, 0, ...turns.splice(other, 1))
	}
	return turns
}

/**
 * Letters and numbers side by side: inside each unit the two take turns, so every week has both, two lessons
 * on one day are never the same one, and a lesson's days fall on different days, which is what makes it stick.
 */
function sideBySide(steps: readonly Step[], isMath: (lessonId: string) => boolean): Step[] {
	const units = new Map<string, Step[]>()
	for (const s of steps) units.set(s.unitId, [...(units.get(s.unitId) ?? []), s])
	return [...units.values()].flatMap((unit) => [
		...takingTurns(
			unit.filter((s) => s.lessonId),
			isMath,
		),
		...unit.filter((s) => !s.lessonId),
	])
}

/**
 * The same for a child whose letters and numbers start in different units: they take turns all the way, so
 * neither waits weeks for the other, and what the child knows already comes last. A unit's check comes after
 * the last of its lessons.
 */
function sideBySidePlaced(
	steps: readonly Step[],
	isMath: (lessonId: string) => boolean,
	last: ReadonlySet<string>,
): Step[] {
	const lessons = steps.filter((s) => s.lessonId)
	const all = [
		...takingTurns(
			lessons.filter((s) => !last.has(s.lessonId!)),
			isMath,
		),
		...takingTurns(
			lessons.filter((s) => last.has(s.lessonId!)),
			isMath,
		),
	]
	const ends = new Map(all.map((s) => [s.unitId, s.key]))
	return all.flatMap((s) =>
		ends.get(s.unitId) === s.key
			? [s, ...steps.filter((c) => !c.lessonId && c.unitId === s.unitId)]
			: [s],
	)
}

export interface TracksOptions {
	/** Lessons left out of the year: the optional extras. */
	readonly skip?: ((lesson: CourseLesson) => boolean) | undefined
	/** The level's lessons in the order a family meets them, for the levels before Kindergarten. */
	readonly order?: readonly CourseLesson[] | undefined
	/** The lessons before the start a placement gave, for the levels before Kindergarten: they come last. */
	readonly last?: ReadonlySet<string> | undefined
}

/** The level's tracks. A unit ends with a day for its check: a sit-down one, or games before Kindergarten. */
export function tracksOf(level: CourseLevel, options: TracksOptions = {}): Track[] {
	const keep = (l: CourseLesson) => !options.skip?.(l)
	const make = (id: TrackId, name: string, lessons: CourseLesson[]): Track[] => {
		if (lessons.length === 0) return []
		const checked = new Set(lessons.map((l) => l.unitId))
		const play = id === "lessons"
		const inOrder = stepsOf(
			id,
			lessons,
			checked,
			play ? PLAY_CHECK_MINUTES : (SHORT_CHECKS[level.id] ?? CHECK_MINUTES),
			LONG_CHECKS.has(level.id) ? 2 : 1,
		)
		const math = new Set(lessons.filter((l) => l.strand === "math").map((l) => l.id))
		// Pre-K 3 already takes letters and numbers by turns; Pre-K 4 lists a unit's letters, then its numbers.
		const isMath = (lesson: string) => math.has(lesson)
		const steps =
			play && options.last?.size
				? sideBySidePlaced(inOrder, isMath, options.last)
				: level.id === "k2"
					? sideBySide(inOrder, isMath)
					: inOrder
		// The year ends with one look back over all of it: math after math's last unit, English after English's.
		const ready = (key: string, session: number, sessions: number, minutes: number): Step => ({
			key,
			track: id,
			unitId: lessons.at(-1)!.unitId,
			ready: level.id,
			session,
			sessions,
			minutes,
		})
		if (play) steps.push(ready(`${level.id}-ready:check`, 1, 1, PLAY_CHECK_MINUTES * 2))
		if (id === "math" || id === "english" || id === "world") {
			const days = READY_DAYS[level.id === "k3" ? "k3" : "grades"][id]
			for (let day = 1; day <= days; day++)
				steps.push(
					ready(`${level.id}-ready-${id}:${day}`, day, days, readyMinutes(level.id, id, day)),
				)
		}
		return [{ id, name, steps, perWeek: Math.max(1, Math.ceil(steps.length / YEAR_WEEKS)) }]
	}
	if (level.id !== "k3" && !isElementary(level.id)) {
		const all = options.order ?? level.units.flatMap((u) => u.lessons)
		return make("lessons", "Lesson", all.filter(keep))
	}
	const units = [...level.units].sort((a, b) => a.number - b.number)
	const lessonsOf = (letters: string) =>
		units.filter((u) => letters.includes(letterOf(u.id))).flatMap((u) => u.lessons.filter(keep))
	const after = (l: CourseLesson, placed: Set<CourseLesson>) => {
		const ids = new Set([...placed].map((p) => p.id))
		const english = /^[^-]+-[frwl]\d/
		return l.prerequisites.every(
			(p) => !p.startsWith(`${level.id}-`) || !english.test(p) || ids.has(p),
		)
	}
	const world = byTurns(
		units.filter((u) => letterOf(u.id) === "s"),
		units.filter((u) => letterOf(u.id) === "h"),
	).flatMap((u) => u.lessons.filter(keep))
	return [
		...(level.id === "k3" ? make("phonics", "Phonics", lessonsOf("f")) : []),
		...make("math", "Math", lessonsOf("m")),
		...make(
			"english",
			level.id === "k3" ? "Books and writing" : "English",
			weave((level.id === "k3" ? ["r"] : ["f", "r", "w", "l"]).map(lessonsOf), after),
		),
		...make("world", "Science and history", world),
	]
}

// ---------------------------------------------------------------- what is done

/** Lessons with something played or answered, and when last (log.ts `momentOf`) where that is known. */
export type Touched = ReadonlySet<string> | ReadonlyMap<string, string>

/**
 * Every step a family has done. A lesson played with nothing logged for it counts as done on all its days.
 * One put back on the list counts only from then on, and has its note's key here too.
 */
export function doneKeys(
	tracks: readonly Track[],
	log: readonly LogEntry[],
	touched: Touched = new Set(),
): Set<string> {
	const out = keysDone(tracks, log, touched)
	// A unit passed over by its check is done with, but for a lesson the family put back.
	const notes = againNotes(log)
	for (const { unitId } of passedOver(tracks, out))
		for (const t of tracks)
			for (const s of t.steps)
				if (s.unitId === unitId && !(s.lessonId && notes.has(s.lessonId))) out.add(s.key)
	return out
}

/** `doneKeys` without the lessons of a unit passed over. */
function keysDone(
	tracks: readonly Track[],
	log: readonly LogEntry[],
	touched: Touched = new Set(),
): Set<string> {
	const notes = againNotes(log)
	const played = (id: string) => {
		const note = notes.get(id)
		if (!note) return touched.has(id)
		return touched instanceof Map && (touched.get(id) ?? "") > momentOf(note)
	}
	const out = new Set(counting(log).map((e) => e.key))
	const logged = new Set([...out].map((k) => k.split(":")[0]!))
	for (const t of tracks)
		for (const s of t.steps)
			if (s.lessonId && !logged.has(s.lessonId) && played(s.lessonId)) out.add(s.key)
	return out
}

/** Lessons with every one of their days done. */
export function doneLessons(tracks: readonly Track[], done: ReadonlySet<string>): Set<string> {
	const out = new Set<string>()
	const open = new Set<string>()
	for (const t of tracks)
		for (const s of t.steps) if (s.lessonId) (done.has(s.key) ? out : open).add(s.lessonId)
	for (const id of open) out.delete(id)
	return out
}

/** Whether a step was done, now or before the family put its lesson back on the list. */
export const wasDone = (done: ReadonlySet<string>, s: Step): boolean =>
	done.has(s.key) || (s.lessonId !== undefined && done.has(againKey(s.lessonId)))

/**
 * Where a lesson of the plan stands: not done yet, done, or waiting to be done again since `note`.
 * Undefined for a lesson the plan doesn't have.
 */
export function standing(
	tracks: readonly Track[],
	lessonId: string,
	log: readonly LogEntry[],
	touched: Touched,
): { readonly is: "new" | "begun" | "done" | "again"; readonly note?: LogEntry } | undefined {
	const steps = tracks.flatMap((t) => t.steps).filter((s) => s.lessonId === lessonId)
	if (steps.length === 0) return undefined
	const done = doneKeys(tracks, log, touched)
	if (steps.every((s) => done.has(s.key))) return { is: "done" }
	const note = againNotes(log).get(lessonId)
	if (note) return { is: "again", note }
	return { is: steps.some((s) => done.has(s.key)) ? "begun" : "new" }
}

/**
 * The next `n` steps of a track: a lesson to do again, then the first ones not done after the furthest one
 * done, then any gaps left behind. `from` is the lesson a placement or the family chose to start at; what is before it comes last.
 */
export function nextSteps(
	track: Track,
	done: ReadonlySet<string>,
	n: number,
	from?: string,
): Step[] {
	const { steps } = track
	const start = Math.max(0, from ? steps.findIndex((s) => s.lessonId === from) : 0)
	let furthest = start - 1
	// Catching up goes strictly in order: work already done in the child's own grade doesn't jump the lower ones.
	if (!track.catchUp)
		for (let i = start; i < steps.length; i++) if (done.has(steps[i]!.key)) furthest = i
	// Go back for the rest of a lesson that was begun before going on.
	const begun = steps.findIndex(
		(s, i) =>
			i >= start &&
			i < furthest &&
			!done.has(s.key) &&
			s.session > 1 &&
			done.has(`${s.lessonId}:${s.session - 1}`),
	)
	const order = [
		...steps.flatMap((s) =>
			!done.has(s.key) && wasDone(done, s) ? [{ ...s, again: true as const }] : [],
		),
		...(begun >= 0 ? steps.slice(begun, begun + 1) : []),
		...steps.slice(furthest + 1),
		...steps.slice(start, furthest + 1),
		...steps.slice(0, start),
	]
	const seen = new Set<string>()
	const out: Step[] = []
	for (const s of order) {
		if (out.length >= n) break
		if (done.has(s.key) || seen.has(s.key)) continue
		seen.add(s.key)
		out.push(s)
	}
	return out
}

/** Progress for opening practice and checks. Catch-up follows the first unfinished
 * step from the chosen start, even when work in a higher grade is already recorded. */
export function trackPosition(track: Track, done: ReadonlySet<string>, from?: string): number {
	const { steps } = track
	const start = Math.max(0, from ? steps.findIndex((s) => s.lessonId === from) : 0)
	if (!track.catchUp) return Math.max(start, steps.findLastIndex((s) => wasDone(done, s)) + 1)
	const open = steps.findIndex((s, i) => i >= start && !done.has(s.key))
	return open < 0 ? steps.length : open
}

/**
 * Whether a track is past a lesson: it is done, or it lies before where the family started or before
 * something later they have done, so it was skipped. A lesson that isn't in the track holds nothing up.
 */
export function pastLesson(
	track: Track | undefined,
	done: ReadonlySet<string>,
	lessonId: string,
	from?: string,
): boolean {
	const steps = track?.steps ?? []
	const last = steps.findLastIndex((s) => s.lessonId === lessonId)
	return !track || last < trackPosition(track, done, from)
}

// ---------------------------------------------------------------- the day

/** How many steps fall on Monday to Friday, for each number of steps a week. */
const PATTERNS: readonly (readonly number[])[] = [
	[0, 0, 0, 0, 0],
	[0, 0, 1, 0, 0],
	[0, 1, 0, 1, 0],
	[1, 0, 1, 0, 1],
	[1, 1, 1, 1, 0],
]

/** Steps of a track on a school day, 0 (Monday) to 4 (Friday). */
export function stepsOn(perWeek: number, weekday: number): number {
	const whole = Math.floor(perWeek / 5)
	return whole + PATTERNS[perWeek % 5]![weekday]!
}

/** A daily habit beside the lessons: the parts of a school day that aren't units. */
export interface Habit {
	readonly id: string
	readonly title: string
	readonly minutes: number
	readonly subject: SubjectId
	readonly text: string
}

/** Its line in the log. The grade is in it, so each grade's weeks start at the first. */
export const wordKey = (level: LevelId): string => `words:${level}`
/** The weekly math mix's line in the log, in the grade the child does math in. */
export const mixKey = (level: LevelId): string => `mix:${level}`
/** The weekly talk about a whole book, in the grade the child does English in. */
export const bookKey = (level: LevelId): string => `book:${level}`
/** A habit's name without the grade. */
export const habitKind = (key: string): string => /^(words|mix|book):/.exec(key)?.[1] ?? key
/** The math mix starts in Grade 2, and whole books in Grade 1, where the parent reads most of them aloud. */
const hasMix = (level: LevelId): boolean => (gradeOfLevel(level) ?? 0) >= 2
const hasBook = (level: LevelId): boolean => isElementary(level)
const WORD_WORK: Omit<Habit, "id"> = {
	title: "Word work",
	minutes: 10,
	subject: "english",
	text: "One spelling a week, a little every day: read it, build it, write it. Open it for today's words.",
}

/**
 * A little real writing every day, a different kind each weekday. The What Works Clearinghouse guide on
 * elementary writing (17) asks for daily time to write; the lessons teach how, and this is where it's used.
 */
const WRITING: readonly string[] = [
	"A few lines about something that really happened. Drawing first is fine. Don't fix the spelling: ask one question about it.",
	"What did science or history show? Your child explains it in their own words, with a labeled drawing.",
	"Something for somebody: a letter, a list, a sign, a card, the rules of a game.",
	"The long piece that goes with this season's book, one step more.",
	"Pick the best page of the week, make one part better, and read it out loud to someone.",
]
const WRITING_OLDER: readonly string[] = [
	"A page about the book they are reading: a line worth copying out, and why.",
	"Science or history in their own words, with the notes closed. Then open them and fix what's wrong.",
	"One side of an argument from dinner or the news, with the best reason first and the other side answered.",
	"The long piece that goes with this season's book. Open it for this week's step.",
	"Read this week's pages out loud. Cut a sentence, fix a paragraph, and show it to someone.",
]
/** Handwriting is short and often: three days a week in Grades 1 and 2, as their guide asks. */
const lettersDay = (weekday: number): boolean => weekday % 2 === 0
const writing = (grade: number, weekday: number): Habit => ({
	id: "write",
	title: grade <= 2 && lettersDay(weekday) ? "Letters, then write something" : "Write something",
	minutes:
		(grade <= 1 ? 10 : grade <= 2 ? 15 : grade <= 5 ? 20 : 25) +
		(grade <= 2 && lettersDay(weekday) ? 5 : 0),
	subject: "english",
	text: `${
		!lettersDay(weekday) || grade > 5
			? ""
			: grade <= 2
				? "Five minutes of letters first. Do one group from “Handwriting and typing” in the guide. Then: "
				: "Now and then, let your child type it. “Handwriting and typing” in the guide says how to begin. "
	}${(grade <= 5 ? WRITING : WRITING_OLDER)[weekday % 5]!}`,
})

/** The lesson that begins math facts, adding within 5: Kindergarten's quick practice starts once it is done. */
export const FACTS_BEGIN = "k3-m06-l06"
/** Taken from play time, so the day gets no longer. */
const KINDER_PRACTICE_MINUTES = 3

/** The habits of a level's day. What the research on reading, practice and memory asks for, kept short. */
export function habitsOf(
	level: LevelId,
	weekday: number,
	english: LevelId = level,
	math: LevelId = level,
	/** Whether Kindergarten's math is past `FACTS_BEGIN`. */
	facts = false,
	/** Whether the weekly math mix and the weekly book talk are for this day. */
	{ mix, book, words = true }: { mix: boolean; book: boolean; words?: boolean } = {
		mix: weekday === 4,
		book: weekday === 3,
	},
): Habit[] {
	const grade = gradeOfLevel(level) ?? 0
	if (!isElementary(level)) {
		const k = level === "k3"
		const practice = k && facts ? KINDER_PRACTICE_MINUTES : 0
		const letters = k && weekday < 4
		return [
			...(practice
				? [
						{
							id: "practice",
							title: "Quick practice",
							minutes: practice,
							subject: "math" as const,
							text: "A round of math facts or the Review game, side by side. Three minutes is plenty: stop in the middle if you like, and what was answered is kept.",
						},
					]
				: []),
			...(letters
				? [
						{
							id: "letters",
							title: "Handwriting",
							minutes: 10,
							subject: "english" as const,
							text: "One letter: big in the air, then in salt or sand, then a few on paper, from the top down. One day a week, do a number. “Handwriting” in the guide's Daily routines has the order and what to say. Stop while your child still wants more.",
						},
					]
				: []),
			...(k
				? [
						{
							id: "own-reading",
							title: "Your child reads to you",
							minutes: 5,
							subject: "english" as const,
							text: "Their newest little book from the phonics lessons, twice, then an old favorite. No little book yet? Say the sounds of a word, /s/ /a/ /t/, and let your child say the word.",
						},
					]
				: []),
			{
				id: "read-aloud",
				title: "Read aloud together",
				minutes: k ? 20 : 15,
				subject: "english",
				text: "Read a story or a fact book. Stop once or twice to wonder about something. Read favorites again.",
			},
			{
				id: "song",
				title: "A song or a rhyme",
				minutes: 5,
				subject: "arts",
				text: k
					? "Sing a song or say a rhyme together and clap the beats. Then count out loud together, a little further each week."
					: "Sing a counting song or say a nursery rhyme together.",
			},
			{
				id: "make",
				title: "Draw, build or pretend",
				minutes: k ? (letters ? 10 : 20) - practice : 25,
				subject: "arts",
				text: k
					? "Crayons, blocks, dough or dressing up, for as long as they like. Let your child lead, and talk about what they are making."
					: "Crayons, blocks, dough or dressing up. Let your child lead, and talk about what they are making.",
			},
			{
				id: "move",
				title: "Play outside",
				minutes: 60,
				subject: "movement",
				text: "Run, climb, throw and dig. An hour or more over the day.",
			},
		]
	}
	const older = grade >= 6
	/** The parent reads Grade 1's whole book aloud, so on the day they talk about it, that is the reading aloud. */
	const bookIsReadAloud = book && english === "g1" && hasBook(english)
	const out: Habit[] = [
		mix && hasMix(math)
			? {
					id: mixKey(math),
					title: "Weekly math mix",
					minutes: grade <= 2 ? 20 : 30,
					subject: "math",
					text: "One page of problems, old and new in any order. Deciding what kind each one is does half the teaching.",
				}
			: {
					id: "practice",
					title: "Quick practice",
					minutes: 10,
					subject: "math",
					text:
						grade <= 5
							? "The Review game, then a round of math facts. Mixing old and new is what makes it stick."
							: "The Review game, with questions from earlier units mixed up on purpose, then a round of math facts.",
				},
		...(isElementary(english) && words
			? [
					{
						...WORD_WORK,
						id: wordKey(english),
						...(gradeOfLevel(english)! >= 6
							? {
									text: "A root or a few strong words a week, a little every day. Open it for today's.",
								}
							: {}),
					},
				]
			: []),
		...(book && hasBook(english)
			? [
					{
						id: bookKey(english),
						title: "Talk about the book",
						minutes: 20,
						subject: "english" as const,
						text: "The whole book you are reading together. Open it for this week's part, good questions, and what to listen for.",
					},
				]
			: []),
		writing(grade, weekday),
		{
			id: "own-reading",
			// a young reader reads aloud to the grown-up, so it isn't work to do alone
			title: grade <= 2 ? "Your child reads to you" : "Reading on their own",
			minutes: grade <= 2 ? 15 : grade <= 5 ? 25 : 30,
			subject: "english",
			text:
				grade <= 2
					? "A book your child can mostly read, out loud to you. Help with a hard word after they have tried it."
					: "A book your child picked. Ask one real question about it afterward.",
		},
		...(bookIsReadAloud
			? []
			: [
					{
						id: "read-aloud",
						title: "Read aloud together",
						minutes: older ? 15 : 20,
						subject: "english" as const,
						text: older
							? "Yes, still. A novel, a poem or a news story a bit above what they'd pick alone, read by either of you, then talked about."
							: "A book harder than they could read alone. This is where big words and big ideas come from.",
					},
				]),
		weekday % 2 === 0
			? {
					id: "move",
					title: "Move",
					minutes: 60,
					subject: "movement",
					text: "An hour of running, riding, swimming, dancing or a sport, over the day.",
				}
			: {
					id: "make",
					title: "Art or music",
					minutes: 30,
					subject: "arts",
					text: "Draw, paint, build, sing or play an instrument. Open it for this week's idea.",
				},
	]
	return out
}

/** What a track asks for on a day with no new lesson, so math and English happen every day. */
export interface PracticeDay {
	readonly track: TrackId
	readonly title: string
	readonly text: string
	readonly minutes: number
}
function practiceDay(track: Track, level: LevelId, over: boolean): PracticeDay | undefined {
	const grade = gradeOfLevel(level) ?? 0
	const minutes = grade <= 2 ? 20 : 30
	const next =
		grade < 8
			? " When the year-end check went well, you can go on: in Settings, under “Each subject's grade”, choose the next grade for it."
			: ""
	if (over && track.id === "math")
		return {
			track: "math",
			title: "Math practice day",
			text: `This year's math lessons are done. A little every day keeps it: play a game from the unit that was hardest, or try ${grade >= 2 ? "“Harder problems” at the end of a unit's guide" : "“If your child is ready for more” in a lesson they liked"}.${next}`,
			minutes,
		}
	if (over && track.id === "english" && level !== "k3")
		return {
			track: "english",
			title: "Reading and writing day",
			text: `This year's lessons are done. Read a longer stretch and talk about it, or make a piece of writing your child is proud of even better.${next}`,
			minutes,
		}
	if (track.id === "math")
		return {
			track: "math",
			title: "Math practice day",
			text: "No new lesson. Go back to problems your child missed, play one of this unit's math games, or catch up.",
			minutes,
		}
	if (track.id === "lessons")
		return {
			track: "lessons",
			title: "Play it again",
			text: "No new lesson. Pick a game from this unit's activities, do one your child liked again, or let them teach it to a stuffed animal.",
			minutes: 10,
		}
	if (track.id === "english" && level !== "k3")
		return {
			track: "english",
			title: "Reading and writing day",
			text: "No new lesson. Finish or polish a piece of writing, or read a longer stretch and talk about it.",
			minutes,
		}
	return undefined
}

/** One line of the day's list. */
export type Block =
	| {
			readonly kind: "step"
			readonly key: string
			readonly track: Track
			readonly step: Step
			readonly done: boolean
	  }
	| {
			readonly kind: "practice"
			readonly key: string
			readonly practice: PracticeDay
			readonly done: boolean
	  }
	| { readonly kind: "habit"; readonly key: string; readonly habit: Habit; readonly done: boolean }

export interface DayPlan {
	readonly day: string
	/** 0 Monday to 4 Friday. On a weekend it is Monday's list, to do then or now. */
	readonly weekday: number
	readonly weekend: boolean
	readonly blocks: readonly Block[]
	readonly minutes: number
	/** Units that start with this day's steps: their parent guides are worth reading the evening before. */
	readonly starting: readonly string[]
}

export interface PlanInput {
	readonly level: LevelId
	/** The grade its words and whole books come from, when English isn't from `level`. */
	readonly english?: LevelId | undefined
	/** The grade its math mix comes from, when math isn't from `level`. */
	readonly math?: LevelId | undefined
	readonly tracks: readonly Track[]
	readonly log: readonly LogEntry[]
	/** Lessons with something played or answered before today, for families who never tap Done. */
	readonly touched?: Touched | undefined
	/** Where each track starts: a lesson id. */
	readonly starts?: Partial<Record<TrackId, string>> | undefined
	/** YYYY-MM-DD. */
	readonly today: string
}

const daysBefore = (day: string, n: number): string => {
	const d = new Date(`${day}T12:00:00Z`)
	d.setUTCDate(d.getUTCDate() - n)
	return d.toISOString().slice(0, 10)
}

/** How many of a track's steps were done from one day up to another, played lessons with no tick too. */
function doneSince(
	track: Track,
	log: readonly LogEntry[],
	touched: Touched | undefined,
	from: string,
	to: string,
): number {
	const during = (day: string) => day >= from && day < to
	const keys = new Set(track.steps.map((s) => s.key))
	const ticks = log.filter((e) => keys.has(e.key) && during(e.day)).map((e) => e.key)
	const ticked = new Set(ticks.map((key) => key.split(":")[0]!))
	const lessons = new Set(track.steps.flatMap((s) => s.lessonId ?? []))
	const played =
		touched instanceof Map
			? [...(touched as ReadonlyMap<string, string>)].filter(
					([id, when]) => lessons.has(id) && !ticked.has(id) && during(when.slice(0, 10)),
				)
			: []
	return new Set(ticks).size + played.length
}

/** The page advances once per date, after the day is over, just as on the weekly page. */
function pagesDone(log: readonly LogEntry[], key: string, today: string): number {
	const dates = new Set<string>()
	for (const e of log) if (e.key === key && e.day < today) dates.add(e.day)
	return dates.size
}

/**
 * A mix can draw on any lesson through the end of its week. Wait for those lessons even on a
 * short school week. If the last one is today's math, put the mix after it. A placement counts
 * earlier work as known. A catch-up track has extra steps and a different pace, so count only
 * the target grade at its ordinary pace.
 */
function mixTiming(
	math: Track,
	planned: readonly Step[],
	level: LevelId,
	done: ReadonlySet<string>,
	log: readonly LogEntry[],
	today: string,
	from?: string,
): "before" | "after" | "wait" {
	const key = mixKey(level)
	const weeks = pagesDone(log, key, today)
	if (weeks >= YEAR_WEEKS) return "wait"
	const steps = math.steps.filter((s) => levelOfId(s.unitId) === level)
	const pace = Math.ceil(steps.length / YEAR_WEEKS)
	const start = from
		? Math.max(
				0,
				steps.findIndex((s) => s.lessonId === from),
			)
		: 0
	const due = steps.slice(start, (weeks + 1) * pace).filter((s) => s.lessonId && !done.has(s.key))
	if (!due.length) return "before"
	return due.every((s) => planned.some((p) => p.key === s.key)) ? "after" : "wait"
}

/** 0 Monday to 6 Sunday. */
export const weekdayOf = (day: string): number => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7

/**
 * The list for a day. It is worked out from what was done before that day, so marking a thing done ticks it
 * and never makes the list grow.
 */
export function planDay(input: PlanInput): DayPlan {
	const { level, tracks, log, today } = input
	const actual = weekdayOf(today)
	const weekend = actual > 4
	const weekday = weekend ? 0 : actual
	// A lesson put back today is on today's list, unless its subject's work was done by then.
	const fresh = new Set<LogEntry>()
	for (const [id, note] of againNotes(log)) {
		if (note.day !== today) continue
		const mine = new Set(
			tracks.find((t) => t.steps.some((s) => s.lessonId === id))?.steps.map((s) => s.key),
		)
		if (!log.some((e) => e.day === today && mine.has(e.key) && momentOf(e) <= momentOf(note)))
			fresh.add(note)
	}
	// A unit passed over today makes room for the next one today.
	const soFar = log.filter((e) => e.day <= today)
	const over = new Set(
		passedOver(tracks, keysDone(tracks, soFar, input.touched)).flatMap((u) =>
			u.checks.map((s) => s.key),
		),
	)
	const before = doneKeys(
		tracks,
		log.filter((e) => e.day < today || fresh.has(e) || (e.day === today && over.has(e.key))),
		input.touched,
	)
	const now = new Set(log.filter((e) => e.day === today).map((e) => e.key))
	const math = tracks.find((t) => t.id === "math")
	const facts = pastLesson(math, before, FACTS_BEGIN, input.starts?.math)
	// Count a full seven days for attendance, but let a weekly habit recur on the same weekday.
	const missed = (days: number, kind: string, minimum = 3) => {
		const start = daysBefore(today, days)
		// A Friday make-up belongs to the previous week when Thursday comes around.
		const since = daysBefore(today, kind === "book" && weekday === 3 ? 5 : 6)
		const attendance = new Set<string>()
		for (const e of log) {
			if (e.day >= today) continue
			if (e.day >= since && habitKind(e.key) === kind) return false
			if (e.day >= start) attendance.add(e.day)
		}
		return attendance.size >= minimum
	}
	// A family may always be away on the same weekday. Count teaching days in
	// these tracks, so a subject does not fall behind for a whole year.
	const keys = new Set(tracks.flatMap((t) => t.steps.map((s) => s.key)))
	const firstDay = log.reduce(
		(start, e) => (e.day < start && keys.has(e.key) ? e.day : start),
		today,
	)
	const taught = new Set<string>()
	let latest = firstDay
	for (const e of log) {
		if (
			e.day < firstDay ||
			e.day >= today ||
			(!keys.has(e.key) && !HABIT_SUBJECT[habitKind(e.key)])
		)
			continue
		taught.add(e.day)
		if (e.day > latest) latest = e.day
	}
	const days = taught.size
	const selections = tracks.map((track) => {
		// A track starts on whatever day a family does.
		const begun = track.steps.some((s) => before.has(s.key))
		const trackLevel = (track.id === "math" ? input.math : input.english) ?? level
		// A practice day is a lesson instead when the week is a lesson short, so a day off costs none.
		const short =
			weekday > 0 &&
			practiceDay(track, trackLevel, false) !== undefined &&
			(track.id === "math" || track.id === "english") &&
			doneSince(track, log, input.touched, daysBefore(today, weekday), today) <
				[0, 1, 2, 3].slice(0, weekday).reduce((n, d) => n + stepsOn(track.perWeek, d), 0)
		const rotate = days >= 5 && (track.id === "world" || track.id === "lessons" || level === "k3")
		const n = rotate
			? stepsOn(track.perWeek, days % 5)
			: Math.max(stepsOn(track.perWeek, weekday), begun && !short ? 0 : 1)
		const steps = nextSteps(track, before, n, input.starts?.[track.id])
		// Two short Pre-K activities can share a day. Two days of one check cannot.
		if (
			track.id === "lessons" &&
			steps.length > 1 &&
			(steps.some((s) => !s.lessonId) || steps[0]!.lessonId === steps[1]!.lessonId)
		)
			steps.length = 1
		return { track, trackLevel, steps }
	})
	// A family that only ticks lessons cannot advance a day with only habits.
	// After one such day, offer the next lesson even if the cycle hasn't moved.
	if (
		days >= 5 &&
		selections.every(({ steps }) => steps.length === 0) &&
		nextSchoolDay(latest) < today
	) {
		for (const { track, steps } of selections) {
			steps.push(...nextSteps(track, before, 1, input.starts?.[track.id]))
			if (steps.length) break
		}
	}
	// The guides give each part of the year-end check its own day. Give the track
	// with fewer days a week first pick, then the one with more sittings left.
	const checks = selections.flatMap(({ track, steps }) =>
		steps.filter((s) => s.ready).map((step) => ({ track, step })),
	)
	const firstCheck = checks.sort(
		(a, b) =>
			a.track.perWeek - b.track.perWeek ||
			b.step.sessions - b.step.session - (a.step.sessions - a.step.session),
	)[0]?.step
	// Catching up in math, the mix waits for the child's own grade: a lower grade's asks for units left out.
	// Catching up in reading, the word lesson is the word work.
	const catching = math?.catchUp !== undefined
	const mathNow = math && nextSteps(math, before, 1, input.starts?.math)[0]
	const inGrade = !catching || !mathNow || levelOfId(mathNow.unitId) === level
	const mixLevel = catching ? level : (input.math ?? level)
	const mixDay =
		inGrade &&
		hasMix(mixLevel) &&
		(weekday === 4 ||
			(weekday <= 2 && missed(7, "mix")) ||
			// A Friday start ends on Thursday. Offer the final page on the last
			// teaching day, still subject to the lesson prerequisites in mixTiming.
			(days === YEAR_DAYS - 1 && pagesDone(log, mixKey(mixLevel), today) === YEAR_WEEKS - 1))
	const mathPlan = selections.find((s) => s.track === math)
	const mix =
		mixDay && mathPlan
			? mixTiming(mathPlan.track, mathPlan.steps, mixLevel, before, log, today, input.starts?.math)
			: "wait"
	const english = input.english ?? level
	const weekly = habitsOf(level, weekday, english, mixLevel, facts, {
		mix: mix !== "wait",
		// Thursday is the usual book day. A family teaching Saturday through Tuesday
		// also needs an opportunity, without repeating the talk later in the week.
		book:
			hasBook(english) &&
			((weekday === 3 && missed(7, "book", 0)) ||
				(weekday === 4 && missed(4, "book", 2)) ||
				((weekday === 2 || weekday === 0) && missed(7, "book"))) &&
			pagesDone(log, bookKey(english), today) < YEAR_WEEKS,
		words:
			isElementary(english) &&
			pagesDone(log, wordKey(english), today) < YEAR_DAYS &&
			!tracks.some(
				(t) =>
					t.id === "phonics" &&
					t.catchUp &&
					nextSteps(t, before, 1, input.starts?.phonics).length > 0,
			),
	})
	const lessons = selections.flatMap(({ track, trackLevel, steps }): Block[] => {
		if (steps.length > 0)
			return steps
				.filter((s) => !s.ready || s === firstCheck)
				.map((step) => ({
					kind: "step",
					key: step.key,
					track,
					step,
					done: now.has(step.key),
				}))
		// On a Friday with no lesson, the weekly mix is the practice.
		const practice =
			// before Kindergarten the letters' lesson is enough for a day with no math
			track.id === "math" &&
			(tracks.some((t) => t.id === "lessons") || weekly.some((h) => habitKind(h.id) === "mix"))
				? undefined
				: practiceDay(
						track,
						trackLevel,
						nextSteps(track, before, 1, input.starts?.[track.id]).length === 0,
					)
		const key = `practice:${track.id}`
		return practice ? [{ kind: "practice", key, practice, done: now.has(key) }] : []
	})
	const habits = weekly.map((habit): Block => ({
		kind: "habit",
		key: habit.id,
		habit,
		done: now.has(habit.id),
	}))
	// A quick review warms up the day, and the rest of the habits follow the lessons.
	const warmsUp = (b: Block) =>
		b.key === "practice" || (mix === "before" && habitKind(b.key) === "mix")
	const blocks = [...habits.filter(warmsUp), ...lessons, ...habits.filter((b) => !warmsUp(b))]
	const first = new Map<string, string>()
	for (const t of tracks)
		for (const s of t.steps) if (!first.has(s.unitId)) first.set(s.unitId, s.key)
	return {
		day: today,
		weekday,
		weekend,
		blocks,
		minutes: blocks.reduce((n, b) => n + minutesOf(b), 0),
		starting: blocks.flatMap((b) =>
			b.kind === "step" && first.get(b.step.unitId) === b.step.key ? [b.step.unitId] : [],
		),
	}
}

export const minutesOf = (b: Block): number =>
	b.kind === "step" ? b.step.minutes : b.kind === "practice" ? b.practice.minutes : b.habit.minutes

/** The school day after `day`. */
export function nextSchoolDay(day: string): string {
	const d = new Date(`${day}T12:00:00Z`)
	do d.setUTCDate(d.getUTCDate() + 1)
	while (d.getUTCDay() === 0 || d.getUTCDay() === 6)
	return d.toISOString().slice(0, 10)
}

// ---------------------------------------------------------------- the year

export interface UnitWeeks {
	readonly unitId: string
	readonly track: TrackId
	/** The weeks it falls in when a family does every step on its day. */
	readonly from: number
	readonly to: number
	readonly steps: number
	readonly done: number
}

/** Each unit of a track with its weeks, in the order they start. */
export function unitWeeks(track: Track, done: ReadonlySet<string>): UnitWeeks[] {
	const out = new Map<string, { from: number; to: number; steps: number; done: number }>()
	track.steps.forEach((s, i) => {
		const week = Math.floor(i / track.perWeek) + 1
		const u = out.get(s.unitId) ?? { from: week, to: week, steps: 0, done: 0 }
		u.to = week
		u.steps++
		if (done.has(s.key)) u.done++
		out.set(s.unitId, u)
	})
	return [...out].map(([unitId, u]) => ({ unitId, track: track.id, ...u }))
}

const startOf = (track: Track, from: string | undefined): number =>
	Math.max(0, from ? track.steps.findIndex((s) => s.lessonId === from) : 0)

/** The week of the plan a track has reached: 1 at the start, or later for a family that began further in. */
export function weekReached(track: Track, done: ReadonlySet<string>, from?: string): number {
	const start = startOf(track, from)
	const n = start + track.steps.slice(start).filter((s) => done.has(s.key)).length
	return Math.min(YEAR_WEEKS, Math.floor(n / track.perWeek) + 1)
}

/**
 * School weeks until a track's lessons are done, with so many school days in each. What lies before where the
 * family began isn't counted: it comes last, for those who want it.
 */
export function weeksLeft(
	track: Track,
	done: ReadonlySet<string>,
	days: number,
	from?: string,
): number {
	const left = track.steps.slice(startOf(track, from)).filter((s) => !done.has(s.key)).length
	// Math and English have practice days, which make room for the lessons of a day off.
	const pace = track.catchUp
		? (track.perWeek * days) / 5
		: track.id === "math" || (track.id === "english" && track.perWeek > 3)
			? Math.min(track.perWeek, days)
			: (track.perWeek * days) / 5
	return Math.ceil(left / pace)
}

// ---------------------------------------------------------------- the record

/** A shared unit check has one duration. Only assign it to a single
 * subject when all the lessons have that subject. */
export function unitStrand(unit: CourseUnit | undefined): string | undefined {
	const first = unit?.lessons[0]?.strand
	return unit?.lessons.every((lesson) => lesson.strand === first) ? first : undefined
}

/** The subject a log entry counts toward. */
export function subjectOf(
	entry: LogEntry,
	strandOf: (lessonOrUnit: string) => string | undefined,
): SubjectId {
	if (entry.subject) return entry.subject
	if (entry.key === "practice" || entry.key === "practice:math") return "math"
	if (entry.key === "practice:english" || entry.key === "practice:lessons") return "english"
	const habit = HABIT_SUBJECT[habitKind(entry.key)]
	if (habit) return habit
	const ready = yearEndSitting(entry.key)
	if (ready) return ready.subject
	const strand = strandOf(entry.key.split(":")[0]!)
	if (strand === "math" || strand === "science" || strand === "history") return strand
	if (strand === "literacy") return "english"
	return "other"
}
const HABIT_SUBJECT: Readonly<Record<string, SubjectId>> = {
	words: "english",
	book: "english",
	mix: "math",
	write: "english",
	letters: "english",
	"own-reading": "english",
	"read-aloud": "english",
	song: "arts",
	make: "arts",
	move: "movement",
}

export interface Hours {
	/** Days with anything on them. */
	readonly days: number
	readonly minutes: number
	readonly bySubject: Readonly<Record<SubjectId, number>>
}

/** Days and minutes between two dates (both counted), in all and by subject. */
export function hoursOf(
	log: readonly LogEntry[],
	from: string,
	to: string,
	strandOf: (lessonOrUnit: string) => string | undefined,
): Hours {
	const bySubject = Object.fromEntries(SUBJECT_IDS.map((s) => [s, 0])) as Record<SubjectId, number>
	const days = new Set<string>()
	let minutes = 0
	for (const e of log) {
		if (e.day < from || e.day > to || e.minutes <= 0) continue
		days.add(e.day)
		minutes += e.minutes
		bySubject[subjectOf(e, strandOf)] += e.minutes
	}
	return { days: days.size, minutes, bySubject }
}

/** Report dates only. Lesson progress continues across the boundary. Months run from 1 to 12. */
export function schoolYearOf(
	day: string,
	firstMonth = 7,
): { from: string; to: string; name: string } {
	const month = Number.isInteger(firstMonth) && firstMonth >= 1 && firstMonth <= 12 ? firstMonth : 7
	const [y, m] = day.split("-").map(Number) as [number, number]
	const start = m >= month ? y : y - 1
	const from = String(start) + "-" + String(month).padStart(2, "0") + "-01"
	// Day zero is the last day of the previous month, including February 29 in leap years.
	const to = new Date(Date.UTC(start + 1, month - 1, 0)).toISOString().slice(0, 10)
	return { from, to, name: month === 1 ? String(start) : start + " to " + (start + 1) }
}

/** The guides give science and history one day each on the shared world track.
 * The preschool check covers several subjects in one sitting. */
export function yearEndSitting(
	key: string,
): { level: LevelId; subject: SubjectId; title: string } | undefined {
	const match = /^([a-z]\d)-ready(?:-(math|english|world):([1-4])|:check)$/.exec(key)
	if (!match) return undefined
	const level = match[1] as LevelId
	const index = LEVEL_IDS.indexOf(level)
	if (index < 0) return undefined
	const next = LEVEL_IDS[index + 1]
	const title = `Ready for ${next ? LEVEL_NAMES[next] : "high school"}? The year-end check`
	const track = match[2] as ReadyTrack | undefined
	if (!track) return { level, subject: "other", title }
	const day = Number(match[3])
	const days = READY_DAYS[level === "k3" ? "k3" : "grades"][track]
	if (day > days) return undefined
	if (track === "world") {
		const subject = day === 1 ? "science" : "history"
		return { level, subject, title: `${title}: ${subject}` }
	}
	return {
		level,
		subject: track,
		title: `${title}: ${track === "math" ? "math" : "English"} · day ${day} of ${days}`,
	}
}

/** What a step is called: "Unit fractions: one equal part · day 1 of 2" or "Unit check: Fractions". */
export function stepName(
	step: Step,
	lesson: CourseLesson | undefined,
	unit: CourseUnit | undefined,
): string {
	const day = step.sessions > 1 ? ` · day ${step.session} of ${step.sessions}` : ""
	if (step.ready) return yearEndSitting(step.key)?.title ?? "Year-end check"
	if (!step.lessonId) return `Unit check: ${unit?.title ?? step.unitId}${day}`
	const title = lesson?.title ?? step.lessonId
	return `${title}${day}`
}

const HABIT_NAMES: Readonly<Record<string, string>> = {
	practice: "Quick practice",
	"practice:math": "Math practice day",
	"practice:english": "Reading and writing day",
	"practice:lessons": "Played it again",
	words: "Word work",
	book: "Talked about the book",
	mix: "Weekly math mix",
	write: "Writing",
	letters: "Handwriting",
	"own-reading": "Reading a book",
	"read-aloud": "Read aloud together",
	song: "A song or a rhyme",
	make: "Art or music",
	move: "Moving and playing",
}

/** What a log entry was, in words. */
export function entryName(
	e: LogEntry,
	lessons: ReadonlyMap<string, CourseLesson>,
	units: ReadonlyMap<string, CourseUnit>,
): string {
	if (e.title) return e.title
	const habit = HABIT_NAMES[habitKind(e.key)]
	if (habit) return habit
	const [id = "", part = ""] = e.key.split(":")
	const ready = yearEndSitting(e.key)
	if (ready) return ready.title
	if (part.startsWith("check")) return `Unit check: ${units.get(id)?.title ?? id}`
	const lesson = lessons.get(id)
	const title = lesson?.title ?? id
	return (lesson?.sessions ?? 1) > 1 ? `${title} · day ${part}` : title
}
