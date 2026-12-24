/**
 * On-screen time limits from docs/research/screen-and-lesson-design.md: per lesson K1 7, K2 10,
 * K3 12 minutes; per day 15, 20 and 25. From age 6 (the grade levels) the cap stays gentle: 15 minutes
 * a lesson in Grades 1 and 2 and 20 from Grade 3, and 60 minutes a day. When a limit is reached the player stops gently and
 * hands over to the off-screen activity. Kept on this device only.
 */
import type { LevelId } from "@playhouse/curriculum"

export const LESSON_CAP_MIN: Record<LevelId, number> = {
	k1: 7,
	k2: 10,
	k3: 12,
	g1: 15,
	g2: 15,
	g3: 20,
	g4: 20,
	g5: 20,
	g6: 20,
	g7: 20,
	g8: 20,
}
export const DAILY_CAP_MIN: Record<LevelId, number> = {
	k1: 15,
	k2: 20,
	k3: 25,
	g1: 60,
	g2: 60,
	g3: 60,
	g4: 60,
	g5: 60,
	g6: 60,
	g7: 60,
	g8: 60,
}

const KEY = "playhouse-screen-time-v1"

function todayKey(now = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Milliseconds of child screen time used today. */
export function usedToday(now = new Date()): number {
	try {
		const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { day?: string; ms?: number }
		return raw.day === todayKey(now) ? (raw.ms ?? 0) : 0
	} catch {
		return 0
	}
}

export function addUsed(ms: number, now = new Date()): number {
	const total = usedToday(now) + Math.max(0, ms)
	try {
		localStorage.setItem(KEY, JSON.stringify({ day: todayKey(now), ms: total }))
	} catch {
		// ignore
	}
	return total
}

/** The level's per-lesson cap. An authored screenMin is a planning guide, not an earlier stop. */
export function lessonCapMs(level: LevelId): number {
	return LESSON_CAP_MIN[level] * 60_000
}

export function dailyCapMs(level: LevelId): number {
	return DAILY_CAP_MIN[level] * 60_000
}

/** Which limit, if any, stops play now. */
export function limitReached(
	level: LevelId,
	lessonMs: number,
	dayMs: number,
): "lesson" | "day" | null {
	if (dayMs >= dailyCapMs(level)) return "day"
	if (lessonMs >= lessonCapMs(level)) return "lesson"
	return null
}
