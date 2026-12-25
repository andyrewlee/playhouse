/**
 * A weekly practice goal for the grown-up (after Math Academy's
 * daily goal and Once's finding that short, regular sessions add up).
 *
 * The parent picks 3 to 5 practice days a week, or none. A practice day is any day with something
 * logged on this device: something ticked on Today, a screen lesson, the review game, or an off-screen check the grown-up
 * marked. A week can be marked as a holiday, and then it doesn't count at all. There is no streak,
 * no points and nothing for the child: it is a calm count on the parent's Today page.
 */
import { recorded, type LogEntry } from "@playhouse/curriculum"
import { addDays, dayOf, type Attempt } from "../engine/mastery"
import type { Played } from "../engine/played"
import type { Settings } from "../engine/settings"

/** The goals a parent can pick, in days a week. */
export const GOAL_CHOICES = [3, 4, 5] as const

/** Holiday weeks kept, newest last (older ones no longer matter). */
const HOLIDAYS_KEPT = 26

/** The Monday of the week holding `day` (YYYY-MM-DD). */
export function mondayOf(day: string): string {
	const dow = new Date(`${day}T12:00:00`).getDay() // 0 Sunday
	return addDays(day, dow === 0 ? -6 : 1 - dow)
}

/** The days from Monday to Sunday of the week starting `monday` that had any practice logged. */
export function practiceDays(
	attempts: Attempt[],
	played: Played,
	monday: string,
	log: readonly LogEntry[] = [],
): string[] {
	const end = addDays(monday, 6)
	const days = new Set<string>()
	const add = (d: string) => {
		if (d >= monday && d <= end) days.add(d)
	}
	for (const a of attempts) add(dayOf(a.timestamp))
	for (const p of Object.values(played)) add(p.last)
	for (const e of recorded(log)) add(e.day)
	return [...days].sort()
}

export interface WeekGoal {
	monday: string
	/** Days a week the parent aims for. */
	target: number
	/** Days with practice so far this week. */
	done: number
	/** This week is marked as a holiday: it doesn't count. */
	holiday: boolean
	met: boolean
	/** Days left in the week after today. */
	daysLeft: number
}

/** This week's goal on `today`, or null when the parent turned the goal off. */
export function weekGoal(
	settings: Pick<Settings, "weeklyGoal" | "holidayWeeks">,
	attempts: Attempt[],
	played: Played,
	today: string,
	log: readonly LogEntry[] = [],
): WeekGoal | null {
	const target = Math.round(settings.weeklyGoal ?? 0)
	if (target <= 0) return null
	const monday = mondayOf(today)
	const done = practiceDays(attempts, played, monday, log).length
	const holiday = (settings.holidayWeeks ?? []).includes(monday)
	const daysLeft = Math.round(
		(Date.parse(`${addDays(monday, 6)}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000,
	)
	return { monday, target, done, holiday, met: done >= target, daysLeft }
}

/** The goal in plain words for the grown-up: no pressure, no catching up. */
export function goalText(g: WeekGoal): string {
	const count = `${g.done} of ${g.target} practice days this week.`
	if (g.holiday) return "This week is a holiday, so it doesn't count. Enjoy the break."
	if (g.met)
		return `${count} You reached your goal. Anything more is a bonus, and rest days are fine too.`
	if (g.done + g.daysLeft + 1 < g.target)
		return `${count} No catching up needed. A few minutes on a good day is plenty.`
	return `${count} A few minutes counts, on screen or off.`
}

/** Mark the week starting `monday` as a holiday, or count it again. */
export function toggleHoliday(weeks: readonly string[], monday: string): string[] {
	if (weeks.includes(monday)) return weeks.filter((w) => w !== monday)
	return [...weeks, monday].sort().slice(-HOLIDAYS_KEPT)
}
