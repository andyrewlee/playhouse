/**
 * A short self-check for the grown-up after a lesson: a private,
 * free stand-in for the coaching Once gives its tutors, built on the habits in
 * docs/socratic-teaching.md. Three questions, each answered "Yes" or "Not this time", at most
 * once a day, and a gentle weekly summary on Today. Nothing is scored, and the answers stay in
 * this browser's localStorage only.
 */

export type SelfCheckKey = "asked" | "waited" | "explained"
export type SelfAnswer = "yes" | "not-yet"
export type SelfAnswers = Partial<Record<SelfCheckKey, SelfAnswer>>

export interface SelfCheckQuestion {
	key: SelfCheckKey
	question: string
	/** In the weekly summary: "You {did} in 2 of 3 lessons". */
	did: string
	/** One small thing to try next time. */
	tip: string
}

/** From docs/socratic-teaching.md sections 2 and 4: ask, wait, then ask why. */
export const SELF_CHECK_QUESTIONS: SelfCheckQuestion[] = [
	{
		key: "asked",
		question: "Did I ask a question before telling?",
		did: "asked before telling",
		tip: 'Next time, try "What do you notice?" before you explain.',
	},
	{
		key: "waited",
		question: "Did I wait a slow count of five before helping?",
		did: "waited before helping",
		tip: "Silence is thinking time. Count to five in your head, then give a smaller hint, not the answer.",
	},
	{
		key: "explained",
		question: "Did my child explain their thinking?",
		did: "heard your child explain",
		tip: 'After a right answer, now and then ask "How do you know?" and let your child show you.',
	},
]

export interface SelfCheck {
	/** YYYY-MM-DD. */
	day: string
	/** The lesson it followed. */
	lesson: string
	answers: SelfAnswers
}

/** Entries kept on the device (about half a year of daily use). */
const KEPT = 200

/** Offered at most once a day, unless the grown-up switched it off in Settings. */
export function offerSelfCheck(list: SelfCheck[], day: string, enabled = true): boolean {
	return enabled && !list.some((c) => c.day === day)
}

export function addSelfCheck(list: SelfCheck[], entry: SelfCheck): SelfCheck[] {
	return [...list, entry].slice(-KEPT)
}

export interface SelfCheckWeek {
	/** Self-checks saved this week. */
	checks: number
	/** For each question: how many answers, and how many were yes. */
	counts: Record<SelfCheckKey, { yes: number; answered: number }>
	/** The habit to try next: the one with the fewest yeses, if any was "not this time". */
	focus?: SelfCheckQuestion
}

/** This week's self-checks, Monday `monday` to Sunday (both YYYY-MM-DD). */
export function selfCheckWeek(list: SelfCheck[], monday: string, sunday: string): SelfCheckWeek {
	const week = list.filter((c) => c.day >= monday && c.day <= sunday)
	const counts = {} as SelfCheckWeek["counts"]
	for (const q of SELF_CHECK_QUESTIONS) {
		const answers = week
			.map((c) => c.answers[q.key])
			.filter((a): a is SelfAnswer => a !== undefined)
		counts[q.key] = { yes: answers.filter((a) => a === "yes").length, answered: answers.length }
	}
	let focus: SelfCheckQuestion | undefined
	let worst = 1
	for (const q of SELF_CHECK_QUESTIONS) {
		const { yes, answered } = counts[q.key]
		if (answered === 0) continue
		const share = yes / answered
		if (share < worst) {
			worst = share
			focus = q
		}
	}
	return { checks: week.length, counts, ...(focus ? { focus } : {}) }
}

/** The weekly summary in plain, kind words, or null when there is nothing this week. */
export function selfCheckText(w: SelfCheckWeek): string | null {
	if (w.checks === 0) return null
	const parts = SELF_CHECK_QUESTIONS.filter((q) => w.counts[q.key].answered > 0).map(
		(q) => `${q.did} ${w.counts[q.key].yes} of ${w.counts[q.key].answered} times`,
	)
	const looked = `You looked back on ${w.checks === 1 ? "1 lesson" : `${w.checks} lessons`} this week.`
	const did = parts.length ? ` You ${joinAnd(parts)}.` : ""
	const next = w.focus
		? ` One idea for next week: ${w.focus.tip}`
		: parts.length
			? " Lovely habits. Keep them going."
			: ""
	return `${looked}${did}${next}`
}

function joinAnd(parts: string[]): string {
	if (parts.length <= 1) return parts.join("")
	return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

// ---------------------------------------------------------------- storage (this device only)

const KEY = "playhouse-selfcheck-v1"

export function loadSelfChecks(): SelfCheck[] {
	try {
		const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null
		const list = raw ? (JSON.parse(raw) as unknown) : []
		return Array.isArray(list) ? (list as SelfCheck[]) : []
	} catch {
		return []
	}
}

export function saveSelfChecks(list: SelfCheck[]): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(list))
	} catch {
		// Storage full or blocked: kept in memory for this visit.
	}
}
