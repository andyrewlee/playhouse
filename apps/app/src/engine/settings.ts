import type { ChangedAt, LevelId } from "@playhouse/curriculum"
import { noteCleared } from "./cleared"
import { keptRecord } from "./kept"
import type { Pace } from "./types"

/** Saved only in this browser's localStorage. Nothing is sent anywhere. */
export interface Settings {
	name: string
	rate: number
	pace: Pace
	sound: boolean
	/** Minutes before the gentle break reminder (0 turns it off). */
	breakMinutes: number
	/** Calmer screens: no movement or transitions. */
	reduceMotion: boolean
	/** "How do you know?" cards for the grown-up after some right answers (docs/socratic-teaching.md section 4). */
	askWhy: boolean
	/** The "Questions for you" button in course lessons: the lesson's questions to ask, for the grown-up. */
	questions: boolean
	/** The grown-up's weekly practice goal in days (3 to 5), 0 for off. Shown to the grown-up only. */
	weeklyGoal: number
	/** Weeks marked as a holiday, by their Monday (YYYY-MM-DD): they don't count toward the goal. */
	holidayWeeks: string[]
	/** Days with no school and what each is for, by date: nothing is planned on them. An agent sets them. */
	daysOff: Record<string, string>
	/** The grown-up's quick look back after a lesson (engine/selfcheck.ts). */
	selfCheck: boolean
	/** Training-wheel colours for new letter groups (sh, ch, th) on reading screens, fading as they become secure. */
	letterCues: boolean
	/** The "keep your voice on" line on blending screens (islands/player/VoiceMeter.ts). Off until the grown-up turns it on. */
	voiceMeter: boolean
	/** Camera games are played in a chair: leaning is stepping, both hands up is jumping. */
	seated: boolean
	/** Clocks on the child's work: the timed weeks of the math mix, and timers in games. */
	timers: boolean
	/** When each setting was last changed, so devices and an agent never undo each other's (@playhouse/curriculum settings.ts). */
	changedAt?: ChangedAt
	current: { level: LevelId; unit: number; week: number }
}

export const DEFAULT_SETTINGS: Settings = {
	name: "",
	rate: 0.9,
	pace: "steady",
	sound: true,
	breakMinutes: 10,
	reduceMotion: false,
	askWhy: true,
	questions: true,
	weeklyGoal: 4,
	holidayWeeks: [],
	daysOff: {},
	selfCheck: true,
	letterCues: true,
	voiceMeter: false,
	seated: false,
	timers: true,
	current: { level: "k1", unit: 1, week: 1 },
}

export const SETTINGS_KEY = "playhouse-settings-v1"
const KEY = SETTINGS_KEY
export const DONE_KEY = "playhouse-done-v1"

function store(): Storage | null {
	try {
		return typeof localStorage !== "undefined" ? localStorage : null
	} catch {
		return null
	}
}

export function loadSettings(): Settings {
	const raw = store()?.getItem(KEY)
	if (!raw) return DEFAULT_SETTINGS
	try {
		const parsed = JSON.parse(raw) as Partial<Settings>
		return {
			...DEFAULT_SETTINGS,
			...parsed,
			current: { ...DEFAULT_SETTINGS.current, ...parsed.current },
		}
	} catch {
		return DEFAULT_SETTINGS
	}
}

export function saveSettings(s: Settings): void {
	try {
		store()?.setItem(KEY, JSON.stringify(s))
	} catch {
		// a full store: the change holds until the page is left
	}
}

/** Lessons finished, keyed like "k1/1/2/0", so the week list can say which were played. Kept on this device only. */
export const loadDone = (): Record<string, number> =>
	keptRecord(DONE_KEY, (n): n is number => typeof n === "number")

export function markDone(key: string): Record<string, number> {
	const done = loadDone()
	done[key] = (done[key] ?? 0) + 1
	try {
		store()?.setItem(DONE_KEY, JSON.stringify(done))
	} catch {
		// a full store: the game still counts until the page is left
	}
	return done
}

export function clearDone(): void {
	store()?.removeItem(DONE_KEY)
	noteCleared("done")
}
