import { jsonText, storedText } from "@playhouse/family/storage"
import type { CheckItem, LevelId, StandardCode } from "@playhouse/curriculum"
import { noteCleared } from "./cleared"
import { loadAttempts, type Attempt } from "./mastery"

/**
 * Progress notes on this device, synced with the family account when signed in. Same shape as the repo's
 * progress.local.json (see .claude/skills/log-progress/SKILL.md), so the exported file can be
 * dropped into the repo root and read by the log-progress and plan-week skills.
 */
export type Status = "not-yet" | "emerging" | "got-it"

export interface ProgressEntry {
	date: string
	level: LevelId
	unit: number
	week: number
	note: string
	milestones: string[]
	standards: StandardCode[]
	status: Status
	/** The moment, as an ISO string, so the latest of two answers in a day can be told on two devices. */
	at?: string
	/** Which check or lesson the entry came from (extra field the skill ignores). */
	source?: string
}

export interface Progress {
	level: LevelId
	currentUnit: number
	currentWeek: number
	entries: ProgressEntry[]
	milestones: Record<string, Status>
	/** Latest answer for each check item, keyed by checkKey(). Extra field for the app. */
	checks: Record<string, Status>
}

export const STATUS_LABEL: Record<Status, string> = {
	"not-yet": "Not yet",
	emerging: "Getting there",
	"got-it": "Got it",
}
export const STATUS_ORDER: Status[] = ["not-yet", "emerging", "got-it"]

const KEY = "playhouse-progress-v1"

function store(): Storage | null {
	try {
		return typeof localStorage !== "undefined" ? localStorage : null
	} catch {
		return null
	}
}

export function emptyProgress(level: LevelId = "k1"): Progress {
	return { level, currentUnit: 1, currentWeek: 1, entries: [], milestones: {}, checks: {} }
}

export function loadProgress(): Progress {
	try {
		const raw = store()?.getItem(KEY)
		if (!raw) return emptyProgress()
		const p = JSON.parse(jsonText(raw)) as Partial<Progress>
		return {
			...emptyProgress(p.level ?? "k1"),
			...p,
			entries: Array.isArray(p.entries)
				? p.entries.filter((e) => e && typeof e.date === "string")
				: [],
			milestones: p.milestones ?? {},
			checks: p.checks ?? {},
		}
	} catch {
		return emptyProgress()
	}
}

export function saveProgress(p: Progress): boolean {
	try {
		const storage = store()
		if (!storage) return false
		storage.setItem(KEY, storedText(JSON.stringify(p)))
		return true
	} catch {
		return false
	}
}

export function clearProgress(): void {
	store()?.removeItem(KEY)
	noteCleared("progress")
}

export function today(): string {
	const d = new Date()
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Where a check lives: level readiness (unit 0), unit assessment (week 0) or a week's checks. */
export interface CheckPlace {
	level: LevelId
	unit: number
	week: number
}

export function checkKey(place: CheckPlace, itemId: string): string {
	return `${place.level}/${place.unit}/${place.week}/${itemId}`
}

/** Never downgrade a milestone that was "got-it" because of one off day (log-progress rule). */
function mergeMilestone(prev: Status | undefined, next: Status): Status {
	if (prev === "got-it") return "got-it"
	return next
}

export function recordCheck(
	p: Progress,
	place: CheckPlace,
	item: CheckItem,
	status: Status,
	date = today(),
	at?: string,
): Progress {
	const key = checkKey(place, item.id)
	const milestones = { ...p.milestones }
	if (item.milestone)
		milestones[item.milestone] = mergeMilestone(milestones[item.milestone], status)
	const entry: ProgressEntry = {
		date,
		level: place.level,
		unit: place.unit,
		week: place.week,
		note: `Check: ${item.prompt} (${STATUS_LABEL[status]})`,
		milestones: item.milestone ? [item.milestone] : [],
		standards: [...item.standards],
		status,
		source: `check:${key}`,
		...(at === undefined ? {} : { at }),
	}
	// Replace today's entry for the same check rather than piling up repeats.
	const entries = p.entries.filter((e) => !(e.source === entry.source && e.date === date))
	return {
		...p,
		...where(place),
		milestones,
		checks: { ...p.checks, [key]: status },
		entries: [...entries, entry],
	}
}

/** Where the family is now, for the exported file: the level, plus the unit and week when known. */
function where(
	place: CheckPlace,
): Pick<Progress, "level"> & Partial<Pick<Progress, "currentUnit" | "currentWeek">> {
	return {
		level: place.level,
		...(place.unit > 0 ? { currentUnit: place.unit } : {}),
		...(place.week > 0 ? { currentWeek: place.week } : {}),
	}
}

export function statusFromScore(correct: number, total: number): Status {
	if (total <= 0) return "not-yet"
	if (correct >= total) return "got-it"
	if (correct / total >= 0.5) return "emerging"
	return "not-yet"
}

export function recordLessonCheck(
	p: Progress,
	place: CheckPlace,
	lesson: { key: string; title: string; standards: StandardCode[] },
	correct: number,
	total: number,
	date = today(),
	at?: string,
): Progress {
	const status = statusFromScore(correct, total)
	const entry: ProgressEntry = {
		date,
		level: place.level,
		unit: place.unit,
		week: place.week,
		note: `Quick check, ${lesson.title}: ${correct} of ${total} right on the first try`,
		milestones: [],
		standards: [...lesson.standards],
		status,
		source: `lesson:${lesson.key}`,
		...(at === undefined ? {} : { at }),
	}
	return { ...p, ...where(place), entries: [...p.entries, entry] }
}

/** The best status seen for each standard in a level (from checks and quick checks). */
export function standardsStatus(p: Progress, level: LevelId): Record<StandardCode, Status> {
	const out: Record<StandardCode, Status> = {}
	for (const e of p.entries) {
		if (e.level !== level) continue
		for (const s of e.standards) {
			const prev = out[s]
			if (!prev || STATUS_ORDER.indexOf(e.status) > STATUS_ORDER.indexOf(prev)) out[s] = e.status
		}
	}
	return out
}

/**
 * The progress.local.json file contents (without the app-only "checks" map), plus the attempt log
 * (one row per scored response, fields as in docs/research/spacing-retrieval-mastery.md).
 */
export function exportProgress(p: Progress, attempts: Attempt[] = loadAttempts()): string {
	const { checks: _checks, ...file } = p
	return `${JSON.stringify({ ...file, attempts }, null, 2)}\n`
}

/** Save progress.local.json to this device through the browser's download. Nothing is uploaded. */
export function downloadProgress(p: Progress, attempts: Attempt[] = loadAttempts()): void {
	const blob = new Blob([exportProgress(p, attempts)], { type: "application/json" })
	const url = URL.createObjectURL(blob)
	const a = document.createElement("a")
	a.href = url
	a.download = "progress.local.json"
	document.body.appendChild(a)
	a.click()
	a.remove()
	setTimeout(() => URL.revokeObjectURL(url), 1000)
}
