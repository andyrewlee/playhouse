/**
 * Spaced review and mastery, following docs/research/spacing-retrieval-mastery.md.
 *
 * Every scored response is one Attempt row (the research note's field names). The app logs one row
 * per scored screen; a parent's off-screen tap is one row too. For the review boxes and the mastery
 * states, the rows of one sitting (same session and skill) are folded into one result, so a lesson
 * with eight screens moves a skill one box, not eight. A skill here is a course lesson id.
 *
 * Everything in this file is a pure function except the small localStorage helpers at the end.
 */
import { isPrekLevel, type LevelId } from "@playhouse/curriculum"
import { hasFields, keptList } from "./kept"

export type Source = "app" | "printable" | "hands_on" | "everyday"
export type PromptType = "recognize_choice" | "recall_say" | "produce_write" | "apply_new_example"
export type AttemptResult = "correct" | "incorrect" | "no_response"
export type HintLevel = 0 | 1 | 2 | 3
export type ScoredBy = "app_auto" | "parent" | "parent_observed"

export interface Attempt {
	attempt_id: string
	child_id: string
	skill_id: string
	standard: string | null
	timestamp: string
	session_id: string
	source: Source
	prompt_type: PromptType
	num_choices: number | null
	result: AttemptResult
	hint_level: HintLevel
	scored_by: ScoredBy
	box_before: number | null
	box_after: number | null
	context: { before_nap_or_bed: boolean; child_state: "fresh" | "ok" | "tired_or_upset" | null }
	note: string
	evidence_ref: string | null
	/**
	 * Practice or exposure only, such as tracing a letter on screen: kept in the log (it shows the
	 * child met the skill) but never scored for the review boxes or mastery. Letter formation is
	 * judged from pencil on paper, so only a parent's off-screen check counts for it.
	 */
	practice?: boolean
	/** What was asked, and the wrong choices she made first, for a question she didn't get at once. */
	asked?: string
	chose?: string[]
}

/**
 * The last step of the hint ladder (level 3) shows the answer and the child taps it. She still
 * finishes the item herself, but it counts as "not yet" for mastery: a modelled answer is not a
 * retrieval (spacing-retrieval-mastery.md: hint 3 is "full model and child imitates").
 */
export function answerShown(hint: HintLevel): boolean {
	return hint >= 3
}

/** The result to log for an item the child finished, given the highest hint step it needed. */
export function scoredResult(hint: HintLevel): AttemptResult {
	return answerShown(hint) ? "incorrect" : "correct"
}

/** Rows that count for the review boxes and mastery: scored, and not a modelled answer. */
export function countsAsCorrect(a: Attempt): boolean {
	return a.result === "correct" && !answerShown(a.hint_level)
}

/** Rows that are practice only (on-screen tracing and the like): never scored. */
export function isPracticeOnly(a: Attempt): boolean {
	return a.practice === true
}

/**
 * A question missed in a moving game: practice, so it is never scored, but its lesson comes back for
 * review the next day (`reviewState`).
 */
export function missedInGame(a: Attempt): boolean {
	return isPracticeOnly(a) && a.chose !== undefined
}

/** The questions of a skill missed in a game since its last sitting, oldest first. */
export function gameMisses(attempts: Attempt[], skill: string): Attempt[] {
	const missed = attempts.filter((a) => a.skill_id === skill && missedInGame(a))
	if (missed.length === 0) return missed
	const last = sittings(attempts, skill).at(-1)?.time ?? 0
	return missed
		.filter((a) => Date.parse(a.timestamp) > last)
		.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
}

/** Days until the next review for each box (0 to 7). Box 7 depends on the level. */
export function intervalDays(box: number, level: LevelId): number {
	const table = [0, 1, 1, 3, 7, 14, 30]
	// The pre-K years review the top box monthly; from Kindergarten on, every two months.
	if (box >= 7) return isPrekLevel(level) ? 30 : 60
	return table[Math.max(0, box)] ?? 1
}

export type MasteryState = "not-started" | "emerging" | "developing" | "secure" | "slipping"

export const MASTERY_LABEL: Record<MasteryState, string> = {
	"not-started": "Not started",
	emerging: "Emerging",
	developing: "Developing",
	secure: "Secure",
	slipping: "Slipping",
}

/** One sitting of one skill: every row of a session folded into one result. */
export interface Sitting {
	skill_id: string
	session_id: string
	day: string
	time: number
	source: Source
	recall: boolean
	correct: boolean
	/** At least half of its screens were right on the first try; guessing gets through with less. */
	firstTry: boolean
	hint: HintLevel
}

export function dayOf(iso: string): string {
	const d = new Date(iso)
	const pad = (n: number) => String(n).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function daysBetween(a: string, b: string): number {
	return Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86_400_000)
}

export function addDays(day: string, n: number): string {
	const d = new Date(`${day}T12:00:00`)
	d.setDate(d.getDate() + n)
	return dayOf(d.toISOString())
}

/**
 * Fold a session's rows for one skill into one result. The sitting is correct if more than half of
 * its screens were finished correctly (half right is "not yet", docs/socratic-teaching.md section 5), and its hint level is the level that covers three quarters of the screens,
 * so one hard screen does not undo a good lesson and a lesson of heavy help is not called easy.
 * Practice-only rows are left out, and an item finished only after the answer was shown counts
 * as not yet. A session of practice rows alone makes no sitting.
 */
export function sittings(attempts: Attempt[], skill?: string): Sitting[] {
	const groups = new Map<string, Attempt[]>()
	for (const a of attempts) {
		if (skill && a.skill_id !== skill) continue
		if (isPracticeOnly(a)) continue
		const k = `${a.skill_id}\u0000${a.session_id}`
		const g = groups.get(k)
		if (g) g.push(a)
		else groups.set(k, [a])
	}
	const out: Sitting[] = []
	for (const rows of groups.values()) {
		const first = rows[0]!
		const correct = rows.filter(countsAsCorrect).length
		const hints = rows.map((r) => (countsAsCorrect(r) ? r.hint_level : 3)).sort((a, b) => a - b)
		const hint = (hints[Math.max(0, Math.ceil(hints.length * 0.75) - 1)] ?? 0) as HintLevel
		const last = rows.reduce((t, r) => Math.max(t, Date.parse(r.timestamp)), 0)
		out.push({
			skill_id: first.skill_id,
			session_id: first.session_id,
			day: dayOf(first.timestamp),
			time: last,
			source: first.source,
			recall: rows.some((r) => r.prompt_type !== "recognize_choice"),
			correct: correct * 2 > rows.length,
			firstTry:
				rows.filter((r) => countsAsCorrect(r) && r.hint_level === 0).length * 2 >= rows.length,
			hint,
		})
	}
	return out.sort((a, b) => a.time - b.time)
}

export interface ReviewState {
	skill_id: string
	box: number
	/** Day the skill is next due (YYYY-MM-DD). */
	due: string
	lastDay: string
	/** Two misses in a row on separate days: the parent guide's re-teach is suggested. */
	reteach: boolean
	mastery: MasteryState
	/** The day a question of it was last missed in a game, when no review has followed. */
	missed?: string
}

/** The box after one sitting, by the research note's rules (without the separate-days rule). */
export function nextBox(box: number, s: Pick<Sitting, "correct" | "hint">): number {
	if (s.correct && s.hint === 0) return Math.min(7, box + 1)
	if (s.correct && s.hint === 1) return box
	return Math.max(1, box - 2)
}

/**
 * Secure and slipping over time: a skill turns secure the first sitting the secure rule holds;
 * a secure skill with misses on 2 separate days turns slipping; a slipping skill is secure again
 * once the secure rule holds on a correct sitting.
 */
export function secureTrack(list: Sitting[], level: LevelId): ("none" | "secure" | "slipping")[] {
	const out: ("none" | "secure" | "slipping")[] = []
	let state: "none" | "secure" | "slipping" = "none"
	let missDays = new Set<string>()
	for (let i = 0; i < list.length; i++) {
		const s = list[i]!
		const prefixSecure = isSecure(list.slice(0, i + 1), level)
		if (state === "none") {
			if (prefixSecure) state = "secure"
		} else if (!s.correct) {
			missDays.add(s.day)
			if (state === "secure" && missDays.size >= 2) {
				state = "slipping"
				missDays = new Set()
			}
		} else if (state === "slipping" && prefixSecure) {
			state = "secure"
			missDays = new Set()
		}
		out.push(state)
	}
	return out
}

/**
 * Where a skill starts before the child's first sitting on it. A letter lesson whose letters the
 * child already met in an earlier level starts at "developing" in box 3, due on the seed day: she
 * knows something, so it is not unknown, but she has not shown it here, so it is not secure.
 */
export interface Seed {
	state: "developing"
	/** Day the seed applies from (YYYY-MM-DD): the skill's first review is due then. */
	day: string
	/** Why, in plain words for the parent. */
	why: string
}

/** The review box a seeded skill starts in (the box a slipping skill re-enters at). */
export const SEED_BOX = 3

/** Replay a skill's sittings into its box, due day, re-teach flag and mastery state. */
export function reviewState(
	attempts: Attempt[],
	skill: string,
	level: LevelId,
	seed?: Seed,
): ReviewState {
	const list = sittings(attempts, skill)
	const track = secureTrack(list, level)
	let box = seed ? SEED_BOX : 0
	let due = seed?.day ?? ""
	let lastDay = ""
	let reteach = false
	let missDay = ""
	for (let i = 0; i < list.length; i++) {
		const s = list[i]!
		let b = nextBox(box, s)
		if (!s.correct) {
			if (missDay && missDay !== s.day) {
				b = 1
				reteach = true
			}
			missDay = s.day
		} else {
			missDay = ""
			if (s.hint === 0) reteach = false
		}
		// Slipping: back to developing, re-entering the schedule at box 3.
		if (track[i] === "slipping" && track[i - 1] === "secure") b = 3
		box = b
		let gap = intervalDays(box, level)
		if (level === "k1" && track[i] !== "secure") gap = Math.min(gap, 14)
		// Sleep hook: the first review of a new skill is the next day.
		if (i === 0 && !seed) gap = Math.max(gap, 1)
		// What was forgotten is learned again the next day. The box only says how long to wait after that.
		if (!s.correct) gap = 1
		due = addDays(s.day, gap)
		lastDay = s.day
	}
	const last = track.at(-1)
	let mastery: MasteryState =
		last === "secure" ? "secure" : last === "slipping" ? "slipping" : masteryOf(list, level)
	// A seed is a floor until the child shows otherwise: never secure on a seed alone, and the
	// floor goes once she misses on two separate days in a row (the re-teach flag).
	if (seed && !reteach && (mastery === "not-started" || mastery === "emerging"))
		mastery = seed.state
	// A question missed in a game moves no box; it only brings the next review of a lesson she has
	// had forward, to the day after.
	const missed = due === "" ? undefined : gameMisses(attempts, skill).at(-1)?.timestamp
	if (missed === undefined) return { skill_id: skill, box, due, lastDay, reteach, mastery }
	const day = dayOf(missed)
	const back = addDays(day, 1)
	if (back < due) due = back
	return { skill_id: skill, box, due, lastDay, reteach, mastery, missed: day }
}

/** Mastery state from a list of sittings, oldest first, ignoring slipping. */
export function masteryOf(list: Sitting[], level: LevelId): MasteryState {
	if (list.length === 0) return "not-started"
	if (isSecure(list, level)) return "secure"
	const indep = list.filter((s) => s.correct && s.hint === 0)
	const hinted = list.filter((s) => s.correct && s.hint > 0)
	const indepDays = new Set(indep.map((s) => s.day))
	const hintedDays = new Set(hinted.map((s) => s.day))
	if ((indep.length >= 2 && indepDays.size >= 2) || (hinted.length >= 3 && hintedDays.size >= 2)) {
		return "developing"
	}
	if (list.some((s) => s.correct)) return "emerging"
	return "not-started"
}

function isSecure(list: Sitting[], level: LevelId): boolean {
	const last5 = list.slice(-5)
	const indep = last5.filter((s) => s.correct && s.hint === 0)
	if (indep.length < 4) return false
	const days = [...new Set(indep.map((s) => s.day))].sort()
	if (days.length < 3 || daysBetween(days[0]!, days.at(-1)!) < 7) return false
	const formats = new Set(indep.map((s) => formatOf(s.source)))
	if (formats.size < 2) return false
	if (level !== "k1" && !indep.some((s) => s.recall)) return false
	// A delayed check: a success 7 or more days after the attempt before it.
	let delayed = false
	for (let i = 1; i < list.length; i++) {
		const s = list[i]!
		if (s.correct && s.hint === 0 && daysBetween(list[i - 1]!.day, s.day) >= 7) delayed = true
	}
	return delayed
}

function formatOf(source: Source): string {
	return source === "app" ? "app" : source === "everyday" ? "everyday" : "hands-on"
}

export interface DueItem extends ReviewState {
	overdueDays: number
}

/**
 * Skills due today, most overdue first, then lowest box, cut to the daily budget. The rest are
 * postponed to tomorrow (returned separately so the parent can see them). Seeded skills (see
 * Seed) are due from their seed day even before the child's first sitting.
 */
export function dueToday(
	attempts: Attempt[],
	skills: string[],
	level: LevelId,
	day: string,
	budget: number,
	seeds: Readonly<Record<string, Seed>> = {},
): { due: DueItem[]; postponed: DueItem[] } {
	const all: DueItem[] = []
	for (const id of skills) {
		const st = reviewState(attempts, id, level, seeds[id])
		// Any sitting (even a miss) or a seed puts the skill on the schedule.
		if (!st.due) continue
		const overdue = daysBetween(st.due, day)
		if (overdue < 0) continue
		if (st.lastDay === day) continue // never test the same item twice in a day
		all.push({ ...st, overdueDays: overdue })
	}
	all.sort((a, b) => b.overdueDays - a.overdueDays || a.box - b.box)
	return { due: all.slice(0, budget), postponed: all.slice(budget) }
}

/** How many reviews fit in one day's screen time. */
export const REVIEW_BUDGET: Record<LevelId, number> = {
	k1: 2,
	k2: 3,
	k3: 4,
	g1: 5,
	g2: 5,
	g3: 6,
	g4: 6,
	g5: 6,
	g6: 6,
	g7: 6,
	g8: 6,
}

// ---------------------------------------------------------------- parent off-screen log

export type ParentMark = "own" | "help" | "not-yet"

export const PARENT_MARKS: { mark: ParentMark; label: string }[] = [
	{ mark: "own", label: "Got it on own" },
	{ mark: "help", label: "With a little help" },
	{ mark: "not-yet", label: "Not yet" },
]

export function parentAttempt(opts: {
	skill: string
	standard: string | null
	mark: ParentMark
	everyday?: boolean
	now?: Date
	childId?: string
	boxBefore?: number
	/** "produce_write" for a writing check on paper (the only evidence for letter formation). */
	promptType?: PromptType
}): Attempt {
	const now = opts.now ?? new Date()
	return {
		attempt_id: newId(),
		child_id: opts.childId ?? "c1",
		skill_id: opts.skill,
		standard: opts.standard,
		timestamp: now.toISOString(),
		session_id: `parent-${newId()}`,
		source: opts.everyday ? "everyday" : "hands_on",
		prompt_type: opts.promptType ?? "apply_new_example",
		num_choices: null,
		result: opts.mark === "not-yet" ? "incorrect" : "correct",
		hint_level: opts.mark === "help" ? 1 : 0,
		scored_by: opts.everyday ? "parent_observed" : "parent",
		box_before: opts.boxBefore ?? null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: "",
		evidence_ref: null,
	}
}

/**
 * A practice-only row for a screen the app shows but does not score, such as tracing a letter
 * with a finger. It records that the child met the skill (exposure) and never moves a review box
 * or a mastery state.
 */
export function practiceAttempt(opts: {
	skill: string
	standard: string | null
	session: string
	note: string
	now?: Date
	childId?: string
}): Attempt {
	const now = opts.now ?? new Date()
	return {
		attempt_id: newId(),
		child_id: opts.childId ?? "c1",
		skill_id: opts.skill,
		standard: opts.standard,
		timestamp: now.toISOString(),
		session_id: opts.session,
		source: "app",
		prompt_type: "produce_write",
		num_choices: null,
		result: "no_response",
		hint_level: 0,
		scored_by: "app_auto",
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: opts.note,
		evidence_ref: null,
		practice: true,
	}
}

/** Fill box_before and box_after on the rows of one session once it ends (with the skill's seed, if any). */
export function stampBoxes(
	all: Attempt[],
	session: Attempt[],
	skill: string,
	level: LevelId,
	seed?: Seed,
): Attempt[] {
	const before = reviewState(all, skill, level, seed).box
	const after = reviewState([...all, ...session], skill, level, seed).box
	return session.map((a) => ({ ...a, box_before: before, box_after: after }))
}

export function newId(): string {
	const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
	if (c?.randomUUID) return c.randomUUID()
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------------------------------------------------------------- storage (this device only)

export const ATTEMPTS_KEY = "playhouse-attempts-v1"
const KEY = ATTEMPTS_KEY

export const loadAttempts = (): Attempt[] =>
	keptList(KEY, (row): row is Attempt =>
		hasFields(row, { attempt_id: "string", skill_id: "string", timestamp: "string" }),
	)

/**
 * Keeps the answers on this device. After some years they no longer fit: then the oldest go from here,
 * never the newest, and a signed-in family's account still has them all.
 */
export function saveAttempts(list: readonly unknown[]): void {
	for (let from = 0; ; from += Math.ceil((list.length - from) / 4)) {
		try {
			localStorage.setItem(KEY, JSON.stringify(list.slice(from)))
			return
		} catch {
			// Storage blocked: progress stays in memory for this visit.
			if (from >= list.length) return
		}
	}
}
