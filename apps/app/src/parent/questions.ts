/**
 * "Questions to ask": every lesson's teacher's edition has this section, five bold-labelled bullets
 * that follow docs/socratic-teaching.md (Warm-up, Ask don't tell, If your child is stuck, When they
 * get it right, Come back to it). These pure functions read it for the lesson page, the
 * "Questions for you" panel in a lesson, and Today's "Ask again today" list, which picks lessons
 * finished one to three days ago from this device's own records.
 */
import type { CourseLesson } from "@playhouse/curriculum"
import { COURSE, type CourseIndex } from "../course/data"
import { fillText } from "../course/personalize"
import { dayOf, type Attempt } from "../engine/mastery"
import type { Played } from "../engine/played"
import { plain, REVIEW_NOTE } from "./plan"

export type QuestionKey = "warmup" | "ask" | "stuck" | "right" | "comeBack" | "other"

export interface Question {
	key: QuestionKey
	/** The label as the parent reads it, e.g. "If your child is stuck". */
	label: string
	/** The bullet's text, inline Markdown (bold, italic), with any links turned into plain text. */
	text: string
}

/** The five parts in teaching order, with the label used when the source spells it differently. */
export const QUESTION_PARTS: { key: QuestionKey; label: string; match: RegExp }[] = [
	{ key: "warmup", label: "Warm-up", match: /^warm[\s-]?up/i },
	{ key: "ask", label: "Ask, don't tell", match: /^ask/i },
	{ key: "stuck", label: "If your child is stuck", match: /stuck/i },
	{ key: "right", label: "When they get it right", match: /right/i },
	{ key: "comeBack", label: "Come back to it", match: /come back/i },
]

export const QUESTIONS_HEADING = /^questions to ask$/i

/** True for the teacher's edition section that holds the questions. */
export function isQuestionsSection(heading: string): boolean {
	return QUESTIONS_HEADING.test(heading.trim())
}

const noLinks = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")

/**
 * The lesson's questions, in the order written, with the child's name filled in for the parent.
 * A bullet whose label is not one of the five keeps its own label. Returns an empty
 * list when the lesson has no such section.
 */
export function questionsToAsk(
	lesson: Pick<CourseLesson, "teacherEdition">,
	name = "",
): Question[] {
	const section = lesson.teacherEdition.find((s) => isQuestionsSection(s.heading))
	if (!section) return []
	const out: Question[] = []
	let current: Question | null = null
	for (const line of section.markdown.split("\n")) {
		const bullet = /^\s*[-*]\s+(?:\*\*|__)(.+?)(?::\s*(?:\*\*|__)|(?:\*\*|__)\s*:?)\s*(.*)$/.exec(
			line,
		)
		if (bullet) {
			const label = bullet[1]!.replace(/:$/, "").trim()
			const part = QUESTION_PARTS.find((p) => p.match.test(label))
			current = {
				key: part?.key ?? "other",
				label,
				text: bullet[2]!.trim(),
			}
			out.push(current)
		} else if (current && line.trim() && !/^\s*[-*]\s/.test(line)) {
			current.text = `${current.text} ${line.trim()}`
		} else if (/^\s*[-*]\s/.test(line)) {
			current = null
		}
	}
	return out
		.filter((q) => q.text.length > 0)
		.map((q) => ({ ...q, text: fillText(noLinks(q.text), name, "parent") }))
}

/** The "Come back to it" line, as plain text, or undefined when the lesson has none. */
export function comeBackLine(
	lesson: Pick<CourseLesson, "teacherEdition">,
	name = "",
): string | undefined {
	const q = questionsToAsk(lesson, name).find((x) => x.key === "comeBack")
	return q ? plain(q.text) : undefined
}

// ---------------------------------------------------------------- Ask again today

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
	const t = (d: string) => {
		const [y, m, day] = d.split("-").map(Number)
		return Date.UTC(y ?? 1970, (m ?? 1) - 1, day ?? 1)
	}
	return Math.round((t(to) - t(from)) / 86_400_000)
}

/**
 * The last day each lesson was finished on this device: its screen part played to the end, or the
 * parent's own log of the off-screen part. App rows from a half-played lesson and Review game rows
 * do not count.
 */
export function finishedDays(played: Played, attempts: Attempt[]): Map<string, string> {
	const out = new Map<string, string>()
	const add = (id: string, day: string) => {
		const prev = out.get(id)
		if (!prev || day > prev) out.set(id, day)
	}
	for (const [id, p] of Object.entries(played)) if (p.last) add(id, p.last)
	for (const a of attempts) {
		if (a.source === "app" || a.note.startsWith(REVIEW_NOTE)) continue
		add(a.skill_id, dayOf(a.timestamp))
	}
	return out
}

export interface AskAgain {
	lesson: CourseLesson
	/** 1 to 3. */
	daysAgo: number
	text: string
}

/** The window for "Ask again today": finished at least this many days ago, and at most the next. */
export const ASK_AGAIN_DAYS = [1, 3] as const

/**
 * One or two "Come back to it" questions for today, from lessons finished one to three days ago,
 * most recent first (ties in course order). Lessons finished today or earlier than that are left
 * for the review schedule.
 */
export function askAgainToday(
	played: Played,
	attempts: Attempt[],
	today: string,
	opts: { name?: string; max?: number; index?: CourseIndex } = {},
): AskAgain[] {
	const index = opts.index ?? COURSE
	const order = new Map([...index.lessons.keys()].map((id, i) => [id, i]))
	const picks: AskAgain[] = []
	for (const [id, day] of finishedDays(played, attempts)) {
		const lesson = index.lessons.get(id)
		if (!lesson) continue
		const ago = daysBetween(day, today)
		if (ago < ASK_AGAIN_DAYS[0] || ago > ASK_AGAIN_DAYS[1]) continue
		const text = comeBackLine(lesson, opts.name)
		if (text) picks.push({ lesson, daysAgo: ago, text })
	}
	return picks
		.sort(
			(a, b) =>
				a.daysAgo - b.daysAgo || (order.get(a.lesson.id) ?? 0) - (order.get(b.lesson.id) ?? 0),
		)
		.slice(0, opts.max ?? 2)
}
