/**
 * Lesson search for the parent: by title, skill, standard code (Common Core K in any common
 * spelling and grade, such as "K.CC.4", "3.NF.1" or "RF.K.2a", or a New York pre-K code such as
 * "PK.MATH.3") or any keyword in the lesson's objective, words, materials or unit.
 */
import type { CourseLesson } from "@playhouse/curriculum"
import { COURSE } from "../course/data"
import { COMPUTING_CODE, isExtra } from "./extras"

/** Words that find the computing lessons ("Thinking like a computer") by name. */
const COMPUTING_WORDS = "thinking like a computer computer science coding code robot robots ai"

export interface Hit {
	lesson: CourseLesson
	score: number
	/** Codes that matched a code search, to show beside the result. */
	codes: string[]
}

/** One spelling for every way of writing a code: lower case, no cluster letter, no dot before a sub-letter. */
export function looseCode(code: string): string {
	return code
		.trim()
		.toLowerCase()
		.replace(/^ccss\.(ela-literacy|math\.content)\./, "")
		.replace(
			/^([k1-8])\.(cc|oa|nbt|nf|md|g|rp|ns|ee|f|sp)\.[a-d](\.(?=\d)|$)/,
			(_m, grade: string, domain: string, dot: string) => `${grade}.${domain}${dot ? "." : ""}`,
		)
		.replace(/(\d)\.([a-f])$/, "$1$2")
		.replace(/\.$/, "")
}

/** True when the query looks like a standard code rather than words. */
export function isCodeQuery(q: string): boolean {
	return /^(ccss\.)?(ela-literacy\.|math\.content\.)?(pk\.|(rl|ri|rf|w|sl|l)\.[k1-8]\b|(rh|rst|whst)\.6|[k1-8]\.(cc|oa|nbt|nf|md|g|rp|ns|ee|f|sp)\b|mp\d)/i.test(
		q.trim(),
	)
}

/** A code matches the query exactly or as a whole-part prefix ("K.CC" finds K.CC.A.1, "PK.MATH.1" does not find PK.MATH.10). */
export function codeMatches(code: string, q: string): boolean {
	const c = looseCode(code)
	const want = looseCode(q)
	if (!want) return false
	if (c === want) return true
	return c.startsWith(want) && !/\d/.test(c.charAt(want.length))
}

const STOP = new Set([
	"a",
	"an",
	"and",
	"the",
	"of",
	"to",
	"in",
	"on",
	"for",
	"with",
	"my",
	"it",
	"is",
])

function words(q: string): string[] {
	return q
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 0 && !STOP.has(w))
}

export function searchLessons(
	query: string,
	lessons: Iterable<CourseLesson> = COURSE.lessons.values(),
	limit = 60,
): Hit[] {
	const q = query.trim()
	if (!q) return []
	const hits: Hit[] = []
	if (isCodeQuery(q)) {
		for (const l of lessons) {
			const codes = [...l.standards, ...(l.prek ?? [])].filter((c) => codeMatches(c, q))
			if (codes.length > 0)
				hits.push({
					lesson: l,
					score: 10 + (codes.some((c) => looseCode(c) === looseCode(q)) ? 5 : 0),
					codes,
				})
		}
	} else {
		const ws = words(q)
		if (ws.length === 0) return []
		const phrase = q.toLowerCase()
		for (const l of lessons) {
			const unit = COURSE.units.get(l.unitId)
			// Computing lessons answer to "thinking like a computer"; the optional extras rank first.
			const computing: [string, number][] = l.standards.includes(COMPUTING_CODE)
				? [[COMPUTING_WORDS, isExtra(l) ? 4 : 1]]
				: []
			const fields: [string, number][] = [
				...computing,
				[l.title.toLowerCase(), 5],
				[(l.skills ?? []).join(" ").replace(/-/g, " ").toLowerCase(), 3],
				[l.objective.toLowerCase(), 2],
				[
					[
						...l.vocabulary,
						...l.materials,
						l.domain ?? "",
						l.strand,
						unit?.title ?? "",
						unit?.theme ?? "",
					]
						.join(" ")
						.toLowerCase(),
					1,
				],
			]
			let score = 0
			let all = true
			for (const w of ws) {
				const re = new RegExp(`\\b${w}`)
				const best = fields.reduce(
					(s, [text, weight]) => (re.test(text) ? Math.max(s, weight) : s),
					0,
				)
				if (best === 0) {
					all = false
					break
				}
				score += best
			}
			if (l.id.toLowerCase() === phrase) {
				score += 20
				all = true
			}
			if (!all) continue
			if (l.title.toLowerCase().includes(phrase)) score += 5
			hits.push({ lesson: l, score, codes: [] })
		}
	}
	// Stable: equal scores keep the course order.
	return hits
		.map((h, i) => [h, i] as const)
		.sort((a, b) => b[0].score - a[0].score || a[1] - b[1])
		.slice(0, limit)
		.map(([h]) => h)
}
