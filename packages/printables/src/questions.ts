/**
 * Each lesson's "Questions to ask" (docs/socratic-teaching.md), set out for a grown-up at the table:
 *
 * - drawQuestions: one lesson's five parts as a two-column box (part on the left, what to ask on the
 *   right), placed right after the lesson's header in a unit's teacher's edition.
 * - questionCard: a one-page card per unit with the routine and each lesson's "Ask, don't tell"
 *   questions, to keep by you during the lessons.
 * - questionsByLesson: every lesson's box, unit by unit, for the level's teacher's guide.
 *
 * The level teams write the section as Markdown: "- **Warm-up:** ..." for each of the five parts.
 */
import type { CourseLesson, CourseLevel, CourseUnit } from "@playhouse/curriculum"
import { ACCENT, INK, MUTED } from "./draw"
import { fillPlaceholders, parseInline, plain } from "./markdown"
import { Flow, TE_LAYOUT, measureRich, type Span } from "./teacher"

const { ML, W, TOP, BOTTOM, GAP } = TE_LAYOUT

/** The five parts, in the order a lesson uses them. */
export const QUESTION_LABELS = [
	"Warm-up",
	"Ask, don't tell",
	"If your child is stuck",
	"When they get it right",
	"Come back to it",
] as const

export interface QuestionPart {
	/** One of QUESTION_LABELS, another bold label the team used, or "" for a line without one. */
	label: string
	/** Markdown text of the part. */
	text: string
}

const FILL = "#FFF8E6"
const BAR = "#E0A100"
const LABEL_W = 118

/** True for the lesson section that holds its questions. */
export function isQuestionsHeading(heading: string): boolean {
	return /questions to ask/i.test(heading)
}

/** Split the section's Markdown into its parts: list items with a bold "Label:" lead, other lines as they are. */
export function questionParts(markdown: string): QuestionPart[] {
	const out: QuestionPart[] = []
	for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
		const line = raw.trim()
		if (!line || /^#{1,6}\s/.test(line)) continue
		const item = /^(?:[-*+]|\d{1,3}[.)])\s+(.*)$/.exec(line)
		if (!item && raw.startsWith(" ") && out.length) {
			out[out.length - 1]!.text += ` ${line}`
			continue
		}
		const body = item ? item[1]! : line
		const lead = /^(?:\*\*|__)([^*_]+?):?(?:\*\*|__):?\s*(.*)$/.exec(body)
		if (lead) out.push({ label: lead[1]!.trim().replace(/:$/, ""), text: lead[2]!.trim() })
		else if (!item && out.length && !out[out.length - 1]!.label)
			out[out.length - 1]!.text += ` ${body}`
		else out.push({ label: "", text: body })
	}
	return out.filter((p) => p.text || p.label)
}

/** A lesson's questions, with {{child_name}} filled in. Empty when it has none. */
export function lessonQuestions(lesson: CourseLesson, childName?: string): QuestionPart[] {
	const section = lesson.teacherEdition.find((s) => isQuestionsHeading(s.heading))
	if (!section) return []
	return questionParts(fillPlaceholders(section.markdown, childName))
}

/** The questions inside a part's text: quoted lines that ask something, else every quote, else the text. */
export function askedQuestions(text: string): string[] {
	const t = plain(text)
	const quotes = [...t.matchAll(/"([^"]+)"|“([^”]+)”/g)]
		.map((m) => (m[1] ?? m[2]!).trim())
		.filter(Boolean)
	const asking = quotes.filter((q) => q.includes("?"))
	// Lesson-specific questions first; the short all-purpose ones ("How do you know?") after them.
	if (asking.length)
		return [...asking.filter((q) => q.length >= 22), ...asking.filter((q) => q.length < 22)]
	if (quotes.length) return quotes
	return t.trim() ? [t.trim()] : []
}

function partSpans(text: string): Span[] {
	return parseInline(text)
}

function rowHeight(f: Flow, p: QuestionPart, size: number, textW: number): number {
	if (!p.label) return measureRich(partSpans(p.text), textW + LABEL_W, size)
	return Math.max(
		f.measure(p.label, { font: "Bold", size, width: LABEL_W - 8 }),
		measureRich(partSpans(p.text), textW, size),
	)
}

/** The title and the rows, from the current y. `flowing` lets a row move to the next page on its own. */
function drawRows(
	f: Flow,
	parts: QuestionPart[],
	title: string,
	size: number,
	flowing: boolean,
): void {
	const pad = 9
	const x0 = ML + pad + 6
	const textW = W - pad * 2 - 6 - LABEL_W
	f.text(title, { font: "Bold", size: size + 1, color: ACCENT, x: x0, width: W - pad * 2 - 6 })
	f.space(5)
	parts.forEach((p, i) => {
		if (i) f.space(4)
		if (flowing) f.ensure(Math.min(rowHeight(f, p, size, textW), size * 4))
		const y = f.y
		if (p.label) {
			f.doc
				.font("Bold")
				.fontSize(size)
				.fillColor(INK)
				.text(p.label, x0, y, { width: LABEL_W - 8, lineGap: GAP })
			f.y = y
			f.rich(partSpans(p.text), { size, x: x0 + LABEL_W, width: textW })
			f.y = Math.max(f.y, y + f.measure(p.label, { font: "Bold", size, width: LABEL_W - 8 }))
		} else {
			f.rich(partSpans(p.text), { size, x: x0, width: textW + LABEL_W })
		}
	})
}

/**
 * One lesson's questions as a box: each part's name on the left, what to ask on the right. Kept on
 * one page; a box taller than a page is drawn as plain rows that flow on.
 */
export function drawQuestions(
	f: Flow,
	parts: QuestionPart[],
	o: { title?: string; size?: number } = {},
): void {
	if (!parts.length) return
	const size = o.size ?? 10.5
	const title = o.title ?? "Questions to ask"
	const pad = 9
	const inner = Flow.heightOf((g) => drawRows(g, parts, title, size, false))
	const h = inner + pad * 2
	if (h > BOTTOM - TOP) {
		f.ensure(80)
		drawRows(f, parts, title, size, true)
		f.space(8)
		return
	}
	f.ensure(h)
	const top = f.y
	f.doc.save().roundedRect(ML, top, W, h, 5).fill(FILL).restore()
	f.doc.save().rect(ML, top, 4, h).fill(BAR).restore()
	f.y = top + pad
	drawRows(f, parts, title, size, false)
	f.y = top + h
	f.space(8)
}

// ------------------------------------------------------------------ the unit card
/** The routine in one line per part, for the top of the card and the level guide. */
export const ROUTINE: readonly [label: string, what: string][] = [
	["Warm-up", "One quick question first, to see what your child already knows. No teaching yet."],
	[
		"Ask, don't tell",
		'Ask, then wait: count to five in your head. Ask "How do you know?" and let Teddy make a mistake to spot.',
	],
	[
		"If your child is stuck",
		"Ask a smaller question, then offer two choices. Then show them, and let them do the next one.",
	],
	[
		"When they get it right",
		'Ask "How do you know?" or "Show me another way." Then try it somewhere new.',
	],
	[
		"Come back to it",
		"A day or two later, ask again in everyday life, without saying it's a check.",
	],
]

export interface CardRow {
	lesson: string
	ask: string[]
}

/** Each lesson's "Ask, don't tell" questions for the card, at most `per` a lesson. */
export function cardRows(lessons: CourseLesson[], per = 3, childName?: string): CardRow[] {
	return lessons
		.map((l, i) => {
			const parts = lessonQuestions(l, childName)
			const ask =
				parts.find((p) => /ask,? don.?t tell/i.test(p.label)) ??
				parts.find((p) => p.label) ??
				parts[0]
			return {
				lesson: `${i + 1}. ${fillPlaceholders(l.title, childName)}`,
				ask: ask ? askedQuestions(ask.text).slice(0, per) : [],
			}
		})
		.filter((r) => r.ask.length)
}

function drawCard(
	f: Flow,
	unit: CourseUnit,
	rows: CardRow[],
	childName: string | undefined,
	size: number,
): void {
	f.h1(
		`Questions to ask: Unit ${unit.number}`,
		`${fillPlaceholders(unit.title, childName)}. Keep this page by you during the lessons. Each lesson's full questions are on its first page.`,
	)
	f.table(
		["Every lesson", "What to do"],
		[LABEL_W + 14, W - LABEL_W - 14],
		ROUTINE.map(([l, w]) => [l, w]),
		{ size, shadeFirst: true },
	)
	f.table(
		["Lesson", "Ask, don't tell"],
		[170, W - 170],
		rows.map((r) => [r.lesson, r.ask.map((q) => `"${q}"`).join("\n")]),
		{ size, shadeFirst: true },
	)
}

/**
 * A one-page "Questions to ask" card for the unit, starting on a new page. It drops to fewer questions
 * a lesson until it fits one page; a unit too long even then flows on to a second page.
 */
export function questionCard(
	f: Flow,
	unit: CourseUnit,
	lessons: CourseLesson[],
	childName?: string,
): boolean {
	if (!lessons.some((l) => lessonQuestions(l).length)) return false
	let rows = cardRows(lessons, 1, childName)
	for (const per of [3, 2, 1]) {
		const tryRows = cardRows(lessons, per, childName)
		if (Flow.heightOf((g) => drawCard(g, unit, tryRows, childName, 10)) !== Infinity) {
			rows = tryRows
			break
		}
	}
	f.newPage()
	drawCard(f, unit, rows, childName, 10)
	return true
}

// ------------------------------------------------------------------ the level guide
/** Every lesson's questions, unit by unit, for the level's teacher's guide. */
export function questionsByLesson(
	f: Flow,
	level: CourseLevel,
	lessonsOf: (u: CourseUnit) => CourseLesson[],
	childName?: string,
): number {
	let n = 0
	const units = level.units.filter((u) => u.lessons.some((l) => lessonQuestions(l).length))
	if (!units.length) return 0
	f.newPage()
	f.h1(
		"Questions to ask, lesson by lesson",
		"Every lesson uses the same five steps. Here are each lesson's own questions, so you can plan a week at a glance.",
	)
	f.table(
		["Step", "What to do"],
		[LABEL_W + 14, W - LABEL_W - 14],
		ROUTINE.map(([l, w]) => [l, w]),
		{ size: 10, shadeFirst: true },
	)
	for (const u of units) {
		f.h2(`Unit ${u.number}: ${fillPlaceholders(u.title, childName)}`, 160)
		lessonsOf(u).forEach((l, i) => {
			const parts = lessonQuestions(l, childName)
			if (!parts.length) return
			drawQuestions(f, parts, {
				title: `Lesson ${i + 1}: ${fillPlaceholders(l.title, childName)}  (${l.id})`,
				size: 10,
			})
			n++
		})
	}
	f.text("Each unit's teacher's edition has these on a one-page card too.", {
		size: 10,
		color: MUTED,
	})
	return n
}
