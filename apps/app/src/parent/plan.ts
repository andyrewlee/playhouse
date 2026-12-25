/**
 * The parent's Today page, as pure functions over the course and the on-device marks: which lesson
 * comes next (picking up where the family left off), what it needs, its off-screen part, the daily
 * routines, this week's five days and progress at a glance.
 */
import { isElementary, type CourseLesson, type LevelId } from "@playhouse/curriculum"
import { COURSE, courseLevel, courseUnit, type CourseIndex } from "../course/data"
import { fillText } from "../course/personalize"
import { dayOf, reviewState, type Attempt, type MasteryState, type Seed } from "../engine/mastery"
import type { Played } from "../engine/played"
import { letterSeeds } from "../engine/seeds"
import { loadSettings } from "../engine/settings"
import { placementOf, type PlacementRecord } from "../state/setup"
import { placementSeeds } from "./strands"

/**
 * A level's lessons in the order a family meets them. When every lesson has a week (K1 and K3),
 * they go week by week, so K3's math, phonics and reading units, which run side by side, take
 * turns. Otherwise (K2) they go unit by unit.
 */
export function planOrder(level: LevelId, index: CourseIndex = COURSE): CourseLesson[] {
	const list = index.ordered.get(level) ?? []
	if (list.length === 0 || list.some((l) => l.week === undefined)) return list
	const unitNum = (l: CourseLesson) => index.units.get(l.unitId)?.number ?? 0
	return [...list].sort(
		(a, b) => (a.week ?? 0) - (b.week ?? 0) || unitNum(a) - unitNum(b) || a.order - b.order,
	)
}

/**
 * Where each lesson of `level` starts before its first sitting: letter lessons whose letters the
 * child met in an earlier level start at "developing" (engine/seeds.ts), and so do the lessons the
 * placement check put behind a strand's start in the level the family placed into (strands.ts).
 * Pass these to every reviewState and dueToday call, so the review schedule and the mastery chips
 * agree. The placement defaults to the one saved on this device.
 */
export function levelSeeds(
	level: LevelId,
	attempts: Attempt[],
	day: string = dayOf(new Date().toISOString()),
	index: CourseIndex = COURSE,
	placement: PlacementRecord | undefined = placementOf(loadSettings()),
): Record<string, Seed> {
	const levels = [...index.ordered].map(([lv, lessons]) => ({ level: lv, lessons }))
	const placed =
		placement && placement.level === level
			? placementSeeds(planOrder(level, index), placement.strands, placement.day)
			: {}
	return { ...placed, ...letterSeeds(levels, level, attempts, { day }) }
}

/** Seeds for every level the lessons belong to. */
function seedsFor(lessons: CourseLesson[], attempts: Attempt[]): Record<string, Seed> {
	const out: Record<string, Seed> = {}
	for (const level of new Set(lessons.map((l) => l.level)))
		Object.assign(out, levelSeeds(level, attempts))
	return out
}

/** Rows written by the Review game carry this note prefix, so a review never reads as a lesson left halfway. */
export const REVIEW_NOTE = "review"

/**
 * A lesson counts as done once its screen part was played to the end or anything was logged for
 * it, outside the Review game: a first try in the Review game (or a review of a seeded letter
 * lesson) does not stand in for the lesson itself.
 */
export function touchedSet(attempts: Attempt[], played: Played): Set<string> {
	const out = new Set(Object.keys(played))
	for (const a of attempts) if (!a.note.startsWith(REVIEW_NOTE)) out.add(a.skill_id)
	return out
}

export interface NextPick {
	lesson: CourseLesson
	/** resume: the screen part was started and not finished. start: nothing done yet. next: the one after the last done. */
	why: "resume" | "start" | "next"
}

/**
 * Today's lesson. A lesson whose screen part was left halfway comes first. Otherwise it is the
 * first lesson not done after the furthest one done (from the starting unit the family chose),
 * then any gap left behind, then anything before the starting unit.
 */
export function pickNext(
	plan: CourseLesson[],
	attempts: Attempt[],
	played: Played,
	startUnit?: string,
): NextPick | null {
	if (plan.length === 0) return null
	const ids = new Set(plan.map((l) => l.id))
	const lastApp = attempts
		.filter((a) => a.source === "app" && ids.has(a.skill_id) && !a.note.startsWith(REVIEW_NOTE))
		.reduce<Attempt | undefined>(
			(best, a) => (!best || Date.parse(a.timestamp) >= Date.parse(best.timestamp) ? a : best),
			undefined,
		)
	if (lastApp && !played[lastApp.skill_id]) {
		const lesson = plan.find((l) => l.id === lastApp.skill_id)
		if (lesson) return { lesson, why: "resume" }
	}
	const done = touchedSet(attempts, played)
	const start = Math.max(0, startUnit ? plan.findIndex((l) => l.unitId === startUnit) : 0)
	let furthest = -1
	for (let i = start; i < plan.length; i++) if (done.has(plan[i]!.id)) furthest = i
	const from = furthest >= 0 ? furthest + 1 : start
	const order = [...range(from, plan.length), ...range(start, from), ...range(0, start)]
	const i = order.find((k) => !done.has(plan[k]!.id))
	if (i === undefined) return null
	const anyDone = plan.some((l) => done.has(l.id))
	return { lesson: plan[i]!, why: anyDone ? "next" : "start" }
}

function range(a: number, b: number): number[] {
	const out: number[] = []
	for (let i = a; i < b; i++) out.push(i)
	return out
}

/** The lessons after `first` that are still to do, in plan order. */
export function upcoming(
	plan: CourseLesson[],
	done: Set<string>,
	first: CourseLesson | undefined,
	n: number,
): CourseLesson[] {
	if (!first || n <= 0) return []
	const at = plan.findIndex((l) => l.id === first.id)
	const out: CourseLesson[] = []
	for (let i = at + 1; i < plan.length && out.length < n; i++)
		if (!done.has(plan[i]!.id)) out.push(plan[i]!)
	return out
}

// ---------------------------------------------------------------- what the lesson needs

/** The lesson's materials, short, without the file paths of its printables. */
export function needsFor(lesson: CourseLesson, name = ""): string[] {
	return lesson.materials
		.map((m) =>
			fillText(m, name)
				.replace(/\s*\([^)]*\.pdf\)/gi, "")
				.replace(/\s+/g, " ")
				.trim(),
		)
		.filter(Boolean)
}

/** What a home that has begun already has in its box, or what comes with the lesson. */
const IN_THE_BOX =
	/\b(paper|pencils?|pens?|markers?|crayons?|cards?|sticky notes?|tape|scissors|glue|notebook|eraser|highlighters?|ruler|timer|dice|die|slips?|strips?|sheets?|pages?|passage|story|poem|text|read-aloud|printed|chart|tiles|mats?|counters|lessons?|optional)\b/i

/** The things of a lesson worth looking for some days ahead: not paper, pencils and the like. */
export const findAhead = (lesson: CourseLesson, name = ""): string[] =>
	needsFor(lesson, name).filter((m) => !IN_THE_BOX.test(m))

const DAYS_AHEAD =
	/\b((?:\d+|two|three|four|five|six|seven|ten)(?: (?:or|to) \w+)? days?) (?:ahead|before|earlier)\b/i
const NIGHT_BEFORE = /\b(?:night|evening|day) before\b(?! day [2-9])|\bovernight\b(?!:)/i

/**
 * What a lesson's Prep asks for before the day itself: how many days ahead something has to be started
 * ("7 days"), and whether some of it is for the evening before.
 */
export function startsEarly(lesson: CourseLesson): {
	readonly days: string | null
	readonly night: boolean
} {
	const prep = lesson.teacherEdition.find((s) => /^prep\b/i.test(s.heading))?.markdown ?? ""
	const days = DAYS_AHEAD.exec(plain(prep))?.[1] ?? null
	return { days, night: NIGHT_BEFORE.test(prep) }
}

/** Markdown to one plain line: no emphasis marks, list bullets or headings. */
export function plain(md: string): string {
	return md
		.replace(/^#+\s*/gm, "")
		.replace(/^\s*[-*]\s+/gm, "")
		.replace(/\*\*|__|`/g, "")
		.replace(/(^|\s)\*(\S)/g, "$1$2")
		.replace(/(\S)\*(\s|$)/g, "$1$2")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/\s+/g, " ")
		.trim()
}

/** Cut at a sentence end before `max` characters when there is one, else at a word. */
export function clip(text: string, max = 260): string {
	if (text.length <= max) return text
	const cut = text.slice(0, max)
	const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "))
	if (stop > max / 3) return cut.slice(0, stop + 1)
	return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}...`
}

const OFFSCREEN_HEADING = /off-screen|offscreen|everyday|hands-on|connect to life|guided play/i

/** The lesson's off-screen activity: the one its "All done" screen names, else the first everyday idea in its guide. */
export function offscreenFor(lesson: CourseLesson, name = ""): string {
	const done = lesson.interactive?.screens.at(-1)
	if (done?.type === "done" && done.offscreen) return clip(fillText(done.offscreen, name))
	const section = lesson.teacherEdition.find((s) => OFFSCREEN_HEADING.test(s.heading))
	if (section) {
		const first = section.markdown
			.split(/\n\s*\n|\n(?=\s*[-*]\s)/)
			.map(plain)
			.find((p) => p.length > 0)
		if (first) return clip(fillText(first, name))
	}
	const check = lesson.checks[0]?.prompt
	return check
		? clip(fillText(plain(check), name))
		: "Do the activity in the lesson guide together, away from the screen."
}

// ---------------------------------------------------------------- daily routines

export interface Routine {
	title: string
	text: string
}

/** The short daily routines from the level guides that sit outside the lessons. */
export function dailyRoutines(level: LevelId): Routine[] {
	if (isElementary(level)) {
		return [
			{
				title: "Reading",
				text: "About 20 minutes with a book your child picks: they read to you, you read to them, or both. Talk about one part.",
			},
			{
				title: "Math talk",
				text: "One number question in your day: how many more, how much change, how many in each group.",
			},
			{
				title: "Writing",
				text: "A few sentences in a notebook: a list, a note, a story or something your child noticed.",
			},
		]
	}
	if (level === "k3") {
		return [
			{
				title: "Read aloud",
				text: "About 15 minutes of a story or a fact book. Ask one question about it.",
			},
			{
				title: "Counting",
				text: "Count on from any number while you walk, set the table or wait.",
			},
			{ title: "Song or rhyme", text: "Sing a song or say a rhyme together. Clap the beats." },
		]
	}
	return [
		{
			title: "Book of the week",
			text: "Read this week's book again. Pause, ask a question and add a word to what your child says.",
		},
		{
			title: "Counting",
			text: "Count something in your day: stairs, snack crackers, toes in the bath.",
		},
		{
			title: "Song or rhyme",
			text:
				level === "k1"
					? "Sing a counting song or a nursery rhyme together."
					: "Sing the alphabet song while pointing at the letters, or a counting song.",
		},
	]
}

// ---------------------------------------------------------------- this week

export interface WeekDay {
	day: string
	label: string
	isToday: boolean
	isPast: boolean
	/** Lessons played or logged on that day. */
	done: CourseLesson[]
	/** The lesson planned for that day (today and later days with nothing done yet). */
	planned?: CourseLesson | undefined
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri"]

/**
 * Monday to Friday of this week (or next week on a weekend), what was done each day and what comes
 * next. `schedule` is the lessons later days are planned from (the plan without optional extras);
 * a lesson done from anywhere in `plan` still shows on its day.
 */
export function weekAtGlance(
	plan: CourseLesson[],
	attempts: Attempt[],
	played: Played,
	next: CourseLesson | undefined,
	now: Date,
	schedule: CourseLesson[] = plan,
): WeekDay[] {
	const today = dayOf(now.toISOString())
	const dow = now.getDay() // 0 Sunday
	const monday = new Date(now)
	monday.setHours(12, 0, 0, 0)
	monday.setDate(now.getDate() + (dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow))
	const byId = new Map(plan.map((l) => [l.id, l]))
	const doneOn = new Map<string, Set<string>>()
	const add = (day: string, id: string) => {
		if (!byId.has(id)) return
		const set = doneOn.get(day) ?? new Set<string>()
		set.add(id)
		doneOn.set(day, set)
	}
	for (const [id, p] of Object.entries(played)) add(p.last, id)
	for (const a of attempts) if (!a.note.startsWith(REVIEW_NOTE)) add(dayOf(a.timestamp), a.skill_id)
	const days: WeekDay[] = DAY_LABELS.map((label, i) => {
		const d = new Date(monday)
		d.setDate(monday.getDate() + i)
		const day = dayOf(d.toISOString())
		const done = [...(doneOn.get(day) ?? [])].map((id) => byId.get(id)!)
		return { day, label, isToday: day === today, isPast: day < today, done }
	})
	// One planned lesson for today (if nothing is done yet) and each later day.
	const queue = next ? [next, ...upcoming(schedule, touchedSet(attempts, played), next, 5)] : []
	for (const d of days) {
		if (d.isPast || (d.isToday && d.done.length > 0)) continue
		d.planned = queue.shift()
	}
	return days
}

// ---------------------------------------------------------------- progress at a glance

export interface Glance {
	total: number
	done: number
	mastery: Record<MasteryState, number>
}

export function masteryMap(
	lessons: CourseLesson[],
	attempts: Attempt[],
	seeds: Readonly<Record<string, Seed>> = seedsFor(lessons, attempts),
): Map<string, MasteryState> {
	const out = new Map<string, MasteryState>()
	const mine = new Set(attempts.map((a) => a.skill_id))
	for (const l of lessons) {
		const seed = seeds[l.id]
		out.set(
			l.id,
			mine.has(l.id) || seed ? reviewState(attempts, l.id, l.level, seed).mastery : "not-started",
		)
	}
	return out
}

export function glance(
	plan: CourseLesson[],
	attempts: Attempt[],
	played: Played,
	seeds?: Readonly<Record<string, Seed>>,
	/** Lessons the family marked done. */
	marked: ReadonlySet<string> = new Set(),
): Glance {
	const done = new Set([...touchedSet(attempts, played), ...marked])
	const mastery: Record<MasteryState, number> = {
		"not-started": 0,
		emerging: 0,
		developing: 0,
		secure: 0,
		slipping: 0,
	}
	for (const state of masteryMap(plan, attempts, seeds).values()) mastery[state]++
	return { total: plan.length, done: plan.filter((l) => done.has(l.id)).length, mastery }
}

/** Where a lesson sits, for a line under its title: "K1 · Unit 3: Shapes · Week 2". */
export function where(lesson: CourseLesson): string {
	const unit = courseUnit(lesson.unitId)
	const level = courseLevel(lesson.level)
	return [
		level?.name,
		unit ? `Unit ${unit.number}: ${unit.title}` : "",
		lesson.week ? `Week ${lesson.week}` : "",
	]
		.filter(Boolean)
		.join(" · ")
}
