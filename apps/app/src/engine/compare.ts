/**
 * "Compare with public school": real questions from the national test (NAEP), each with the share of public
 * school students who got it right. A round takes twenty, spread over the subject's topics and new ones
 * first. The score is read beside what those students averaged on the very same questions, with what luck
 * alone can do said plainly. Pure functions, and the rounds kept on this device.
 *
 * The questions are in `packages/content/national/` (tools/national-questions says where they come from).
 */
import { gradeOfLevel, type LevelId } from "@playhouse/curriculum"

export const COMPARE_SUBJECTS = ["math", "science", "social"] as const
export type CompareSubject = (typeof COMPARE_SUBJECTS)[number]
export const COMPARE_NAMES: Readonly<Record<CompareSubject, string>> = {
	math: "Math",
	science: "Science",
	social: "Social studies",
}
export type CompareGrade = 4 | 8
export const ROUND = 20

export type AskPart =
	| { readonly p: string }
	| { readonly table: ReadonlyArray<ReadonlyArray<string>> }
	| { readonly img: string; readonly alt: string; readonly w: number; readonly h: number }

export interface NationalQuestion {
	readonly id: string
	readonly subject: CompareSubject
	readonly grade: CompareGrade
	readonly year: number
	readonly area: string
	readonly calculator?: true | undefined
	/** The one picture shows the whole question, choices and all; `choices` are just the letters. */
	readonly whole?: true | undefined
	readonly ask: readonly AskPart[]
	readonly choices: readonly string[]
	readonly answer: number
	/** The share of public school students who picked each choice, in percent. */
	readonly percent: readonly number[]
}

/** One round: what was asked, and what was picked (null for "I don't know"). */
export interface CompareRound {
	readonly at: string
	readonly subject: CompareSubject
	readonly grade: CompareGrade
	readonly picks: ReadonlyArray<{ readonly id: string; readonly pick: number | null }>
}

/** The test nearest a level: the Grade 4 one from Grade 3, the Grade 8 one from Grade 6, none before. */
export function gradeFor(level: LevelId): CompareGrade | null {
	const grade = gradeOfLevel(level) ?? 0
	return grade >= 6 ? 8 : grade >= 3 ? 4 : null
}

/** A small seeded random number maker, so a round can be made again in a test. */
function random(seed: string): () => number {
	let a = 2166136261
	for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
	return () => {
		a = (a + 0x6d2b79f5) | 0
		let t = Math.imul(a ^ (a >>> 15), 1 | a)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** Twenty questions: the topics by turns, ones not seen in an earlier round first, the easiest one first. */
export function pickRound(
	all: readonly NationalQuestion[],
	subject: CompareSubject,
	grade: CompareGrade,
	rounds: readonly CompareRound[],
	seed: string,
	size: number = ROUND,
): NationalQuestion[] {
	const next = random(seed)
	const seen = new Map<string, number>()
	for (const r of rounds) for (const p of r.picks) seen.set(p.id, (seen.get(p.id) ?? 0) + 1)
	const topics = new Map<string, Array<{ q: NationalQuestion; rank: number }>>()
	for (const q of all)
		if (q.subject === subject && q.grade === grade)
			topics.set(q.area, [
				...(topics.get(q.area) ?? []),
				{ q, rank: (seen.get(q.id) ?? 0) + next() },
			])
	const queues = [...topics.values()].map((l) => l.sort((a, b) => a.rank - b.rank))
	const out: NationalQuestion[] = []
	for (let i = 0; out.length < size && queues.some((l) => l[i]); i++)
		for (const l of queues) if (l[i] && out.length < size) out.push(l[i]!.q)
	const shuffled = out
		.map((q) => ({ q, r: next() }))
		.sort((a, b) => a.r - b.r)
		.map(({ q }) => q)
	const first = shuffled.reduce<NationalQuestion | undefined>(
		(best, q) => (!best || share(q) > share(best) ? q : best),
		undefined,
	)
	return first ? [first, ...shuffled.filter((q) => q !== first)] : []
}

/** The percent of public school students who got it right. */
export const share = (q: NationalQuestion): number => q.percent[q.answer] ?? 0

export type Verdict = "ahead" | "a little ahead" | "about the same" | "a little behind" | "behind"

export interface CompareScore {
	readonly right: number
	readonly of: number
	/** What public school students averaged on these questions, to one decimal place. */
	readonly public: number
	readonly verdict: Verdict
	readonly topics: ReadonlyArray<{
		readonly area: string
		readonly right: number
		readonly of: number
		readonly public: number
	}>
	readonly missed: ReadonlyArray<{ readonly q: NationalQuestion; readonly pick: number | null }>
}

const tenth = (n: number) => Math.round(n * 10) / 10

/**
 * The round's score. A child who does as well as the average student still lands a couple of questions either
 * side by luck, so it takes twice that spread to say "ahead" or "behind" and one to say "a little".
 */
export function scoreOf(round: CompareRound, all: readonly NationalQuestion[]): CompareScore {
	const byId = new Map(all.map((q) => [q.id, q]))
	const asked = round.picks.flatMap(({ id, pick }) => {
		const q = byId.get(id)
		return q ? [{ q, pick }] : []
	})
	const sum = (list: typeof asked) => ({
		right: list.filter((a) => a.pick === a.q.answer).length,
		of: list.length,
		public: tenth(list.reduce((n, a) => n + share(a.q) / 100, 0)),
	})
	const total = sum(asked)
	const spread = Math.sqrt(
		asked.reduce((n, a) => n + (share(a.q) / 100) * (1 - share(a.q) / 100), 0),
	)
	const apart = spread > 0 ? (total.right - total.public) / spread : 0
	const areas = [...new Set(asked.map((a) => a.q.area))].sort()
	return {
		...total,
		verdict:
			apart >= 2
				? "ahead"
				: apart >= 1
					? "a little ahead"
					: apart <= -2
						? "behind"
						: apart <= -1
							? "a little behind"
							: "about the same",
		topics: areas.map((area) => ({ area, ...sum(asked.filter((a) => a.q.area === area)) })),
		missed: asked.filter((a) => a.pick !== a.q.answer),
	}
}

/** What the score means, for the parent. */
export function verdictWords(score: CompareScore, name: string): string {
	const who = name || "Your child"
	switch (score.verdict) {
		case "ahead":
			return `${who} is ahead of the average public school student on these questions, by more than luck would explain.`
		case "a little ahead":
			return `${who} did a little better than the average public school student. Some of that could be luck, so try another round in a week or two.`
		case "about the same":
			return `${who} did about as well as the average public school student.`
		case "a little behind":
			return `${who} did a little worse than the average public school student. Some of that could be luck. Look at the topics below, go back to one, and try again in a month.`
		case "behind":
			return `${who} is behind the average public school student on these questions for now. That's worth knowing, and it can be fixed. Look at the topics below and go back to the weakest one first.`
	}
}

// ---------------------------------------------------------------- kept on this device

const KEY = "playhouse-compare-v1"

export const mergeRounds = (...lists: readonly unknown[]): CompareRound[] => {
	const out = new Map<string, CompareRound>()
	for (const list of lists)
		if (Array.isArray(list))
			for (const r of list as Array<Partial<CompareRound> | null>)
				if (
					r &&
					typeof r.at === "string" &&
					(COMPARE_SUBJECTS as readonly unknown[]).includes(r.subject) &&
					(r.grade === 4 || r.grade === 8) &&
					Array.isArray(r.picks)
				)
					out.set(r.at, r as CompareRound)
	return [...out.values()].sort((a, b) => (a.at < b.at ? -1 : 1))
}

export function loadRounds(): CompareRound[] {
	try {
		return mergeRounds(JSON.parse(localStorage.getItem(KEY) ?? "[]"))
	} catch {
		return []
	}
}

export function addRound(round: CompareRound): CompareRound[] {
	const all = mergeRounds(loadRounds(), [round])
	try {
		localStorage.setItem(KEY, JSON.stringify(all))
	} catch {
		// ignore
	}
	return all
}

/** The questions, loaded once, the first time the page opens. */
let loading: Promise<readonly NationalQuestion[]> | null = null
export const loadNational = (): Promise<readonly NationalQuestion[]> =>
	(loading ??= import("@playhouse/content/national/questions.json").then(
		(m) => m.default as unknown as readonly NationalQuestion[],
		(error: unknown) => {
			loading = null
			throw error
		},
	))
