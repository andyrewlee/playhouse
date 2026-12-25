/**
 * How much a question asks the child to write, read from its own words, so a story doesn't get one
 * short line when whoever wrote the page didn't say how much room it needs.
 */
const COUNTS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6 }
const MOST = 10

/** Up to four words between "write a" and what is written, none of which start a new thought ("the number in the story"). */
const BETWEEN = String.raw`(?:(?!in\b|from\b|of\b|for\b|that\b|to\b|with\b|number\b|addition\b|subtraction\b|multiplication\b|division\b)[\w'-]+,?\s+){0,4}?`
const VERB = String.raw`\b(?:write|tell|make up|finish)\s+(?:(?:me|us)\s+)?`
const LONG = new RegExp(
	`${VERB}(?:a|an|your|the|one)\\s+${BETWEEN}(?:story|paragraph|essay|poem|report|speech|letter to|diary entry|summary)\\b`,
	"i",
)
const SENTENCES = new RegExp(
	`${VERB}(?:(a|an|one|your|the|some|two|three|four|five|six|[2-6])\\s+)?${BETWEEN}sentences?\\b`,
	"i",
)
const EXPLAIN =
	/\b(?:explain|describe|tell (?:why|how|what happen)|write (?:why|how|about|what happen)|in your own words)\b/i
const WHY = /\bwhy\b|\bhow (?:do|did|can|could) you (?:know|tell)\b/i

/**
 * Lines the words ask for, or 0 when a short answer will do. `chosen` is for a question answered by
 * picking, where "why" is answered by the choice.
 */
export function linesAsked(text: string, chosen = false): number {
	// a blank inside the words is where the answer goes
	if (/_{2,}/.test(text)) return 0
	if (LONG.test(text)) return 8
	const s = SENTENCES.exec(text)
	if (s) {
		const count = s[1]?.toLowerCase() ?? ""
		const many = COUNTS[count] ?? (Number(count) || (/sentences\b/i.test(s[0]) ? 3 : 1))
		return Math.min(MOST, many * 2)
	}
	if (EXPLAIN.test(text)) return 3
	return !chosen && WHY.test(text) ? 3 : 0
}
