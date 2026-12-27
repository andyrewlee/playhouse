/**
 * The unit warm-up check (docs/socratic-teaching.md section 1): before a unit, 3 to 5 tiny tasks,
 * easy to hard, show what the child already knows, so the parent can skim what she has and slow
 * down where she doesn't. No teaching during the warm-up.
 *
 * Results are diagnostic, not mastery: they are kept apart from the attempt log, so they never move
 * a review box, a mastery state, or which lessons count as met.
 *
 * warmupGame and warmupResults are pure; the storage helpers at the end keep results on this device.
 */
import type { CourseLesson, Screen } from "@playhouse/curriculum"
import type { Attempt } from "./mastery"
import { hasFields, keptRecord } from "./kept"
import { reviewPrompt } from "./review"

/** Items in a warm-up: 3 to 5. */
export const WARMUP_MIN = 3
export const WARMUP_MAX = 5

/** One-tap screens first: they are the quickest way to see what she knows. */
const QUICK = new Set<Screen["type"]>([
	"choose",
	"flash",
	"count",
	"equation",
	"pattern",
	"blend",
	"read-word",
	"number-line",
	"next-word",
])

export type WarmupLesson = Pick<CourseLesson, "id" | "title" | "interactive">

export interface WarmupItem {
	lessonId: string
	title: string
	screenIndex: number
	screen: Screen
}

function candidates(lesson: WarmupLesson): number[] {
	const screens = lesson.interactive?.screens ?? []
	const ok = screens.map((_, i) => (reviewPrompt(lesson, i) ? i : -1)).filter((i) => i >= 0)
	const quick = ok.filter((i) => QUICK.has(screens[i]!.type))
	return quick.length ? quick : ok
}

/** `k` indexes spread evenly over 0..n-1, first and last included. */
function spread(n: number, k: number): number[] {
	if (n <= k) return Array.from({ length: n }, (_, i) => i)
	if (k === 1) return [0]
	return [...new Set(Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1))))]
}

/**
 * The warm-up for a unit's lessons, in teaching order: up to 5 lessons spread over the unit, one
 * scored screen each (the lesson's last quick one, the fullest check of its skill), in teaching
 * order, so it runs easy to hard. With fewer than 3 such lessons, a second screen of a lesson fills
 * in where there is one. A unit with no scored screens has no warm-up (an empty list).
 */
export function warmupGame(lessons: readonly WarmupLesson[]): WarmupItem[] {
	const playable = lessons
		.map((l) => ({ lesson: l, pool: candidates(l) }))
		.filter((x) => x.pool.length > 0)
	const chosen = spread(playable.length, WARMUP_MAX).map((i) => playable[i]!)
	const item = (l: WarmupLesson, screenIndex: number): WarmupItem => ({
		lessonId: l.id,
		title: l.title,
		screenIndex,
		screen: reviewPrompt(l, screenIndex)!,
	})
	const items = chosen.map(({ lesson, pool }) => item(lesson, pool.at(-1)!))
	for (const { lesson, pool } of chosen) {
		if (items.length >= WARMUP_MIN) break
		const extra = pool.slice(0, -1).at(-1)
		if (extra === undefined) continue
		const at = items.findIndex((it) => it.lessonId === lesson.id)
		items.splice(at, 0, item(lesson, extra))
	}
	return items
}

/** What the warm-up showed for a lesson: "skim" (she showed it), "care" (not yet) or not checked. */
export type WarmupMark = "skim" | "care"

export interface WarmupRecord {
	/** Day it was played (YYYY-MM-DD). */
	day: string
	marks: Record<string, WarmupMark>
}

/**
 * The marks from a played warm-up: a lesson is "skim" when every one of its items was answered
 * right first time, else "care". Rows carry "screen N" in their note (as the lesson player logs them).
 * Items with no row (she stopped early) are left unmarked.
 */
export function warmupResults(
	items: readonly WarmupItem[],
	rows: readonly Attempt[],
): Record<string, WarmupMark> {
	const out: Record<string, WarmupMark> = {}
	for (const r of rows) {
		const n = /screen (\d+)/.exec(r.note)
		const it = n ? items[Number(n[1]) - 1] : undefined
		if (!it) continue
		const right = r.result === "correct" && r.hint_level === 0
		out[it.lessonId] = right && out[it.lessonId] !== "care" ? "skim" : "care"
	}
	return out
}

/** The unit's lessons sorted by what the warm-up showed, in teaching order. */
export function warmupSummary(
	lessons: readonly Pick<CourseLesson, "id">[],
	marks: Record<string, WarmupMark>,
): { skim: string[]; care: string[]; unchecked: string[] } {
	const out = { skim: [] as string[], care: [] as string[], unchecked: [] as string[] }
	for (const l of lessons) {
		const m = marks[l.id]
		if (m === "skim") out.skim.push(l.id)
		else if (m === "care") out.care.push(l.id)
		else out.unchecked.push(l.id)
	}
	return out
}

// ---------------------------------------------------------------- storage (this device only)

const KEY = "playhouse-warmup-v1"

export const loadWarmups = (): Record<string, WarmupRecord> =>
	keptRecord(
		KEY,
		(e): e is WarmupRecord =>
			hasFields(e, { day: "string", marks: "object" }) && (e as WarmupRecord).marks !== null,
	)

/** Save a unit's warm-up (the latest one replaces the one before). */
export function saveWarmup(unitId: string, record: WarmupRecord): Record<string, WarmupRecord> {
	const all = { ...loadWarmups(), [unitId]: record }
	try {
		localStorage.setItem(KEY, JSON.stringify(all))
	} catch {
		// Storage full or blocked: the result shows for this visit only.
	}
	return all
}
