/**
 * The answer audit: pure checks that every scored screen in the course marks the right answer right
 * and teaches nothing false. Each check reads one screen (and the screens before it in the lesson)
 * and returns findings:
 *
 * - "error": the screen is wrong for certain (the answer is not what the screen asks for, two options
 *   are both right, the say names a number the picture does not show, a hint gives the answer away).
 * - "review": a check that rests on a guess (spelling-based sounds and rhymes, wording) found
 *   something a person should look at. Reviewed screens are listed, with a reason, in
 *   tests/answer-audit.test.ts.
 *
 * What can't be checked by machine (story questions, "which one is alive?") is not flagged.
 */
import { WORDS } from "@playhouse/art"
import {
	equationResult,
	robotTurns,
	runProgram,
	shortestPath,
	toBlocks,
	type Course,
	type DebugStep,
	type Direction,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import {
	NUMBER_WORDS,
	firstSound,
	lastSound,
	middleVowel,
	normSound,
	numbersIn,
	pictureWord,
	rhymes,
	soundCount,
	soundsIn,
	spellable,
	syllables,
	visualNumber,
	visualWord,
} from "./lib/spelling"

/** The spelling helpers the audit uses, re-exported for its tests. */
export {
	firstSound,
	lastSound,
	middleVowel,
	normSound,
	numbersIn,
	pictureWord,
	rhymes,
	rime,
	soundCount,
	soundsIn,
	spellable,
	syllables,
	visualNumber,
	visualWord,
} from "./lib/spelling"

export type Severity = "error" | "review"

export interface Finding {
	rule: string
	severity: Severity
	message: string
}

export interface AuditIssue extends Finding {
	lesson: string
	/** Index of the screen in the lesson's interactive screens. */
	screen: number
	type: Screen["type"]
	say: string
}

// ---------------------------------------------------------------- shared helpers

const sameVisual = (a: Visual, b: Visual): boolean =>
	JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b))
const sortKeys = (v: object): [string, unknown][] =>
	Object.entries(v).sort(([a], [b]) => a.localeCompare(b))

const SOUND_NAMES: Record<string, string> = {
	eh: "e",
	ih: "i",
	ah: "a",
	uh: "u",
	aw: "o",
	ks: "ks",
	kw: "kw",
}

// ---------------------------------------------------------------- the checks

type Ctx = { earlier: Screen[] }

const err = (rule: string, message: string): Finding => ({ rule, severity: "error", message })
const review = (rule: string, message: string): Finding => ({ rule, severity: "review", message })

const SCORED = new Set<Screen["type"]>([
	"choose",
	"count",
	"flash",
	"sort",
	"build",
	"order",
	"pattern",
	"blend",
	"build-word",
	"read-word",
	"equation",
	"number-line",
	"model",
	"place",
	"program",
	"debug",
	"teach-robot",
	"next-word",
])

export const isScored = (s: Screen): boolean => SCORED.has(s.type)

/** All findings for one screen. `earlier` is the lesson's screens before it. */
export function auditScreen(s: Screen, earlier: Screen[] = []): Finding[] {
	const ctx: Ctx = { earlier }
	const out: Finding[] = []
	switch (s.type) {
		case "count":
			out.push(...checkCount(s))
			break
		case "flash":
			if (s.answer !== s.dots)
				out.push(err("flash-answer", `answer ${s.answer} but ${s.dots} dots`))
			out.push(...numberOptions(s.options, s.answer))
			break
		case "equation":
			out.push(...checkEquation(s))
			break
		case "number-line":
			out.push(...checkNumberLine(s))
			break
		case "build":
			out.push(...checkBuild(s, ctx))
			break
		case "place":
			out.push(...checkPlace(s))
			break
		case "pattern":
			out.push(...checkPattern(s))
			break
		case "order":
			out.push(...checkOrder(s))
			break
		case "sort":
			out.push(...checkSort(s))
			break
		case "choose":
			out.push(...checkChoose(s))
			break
		case "read-word":
			out.push(...checkReadWord(s))
			break
		case "blend":
			out.push(...checkBlend(s))
			break
		case "build-word":
			out.push(...checkBuildWord(s))
			break
		case "program":
			out.push(...checkProgram(s))
			break
		case "debug":
			out.push(...checkDebug(s))
			break
		case "teach-robot":
			out.push(...checkRobot(s))
			break
		case "next-word":
			out.push(...checkNextWord(s))
			break
		case "show":
			out.push(...checkShow(s))
			break
		case "listen":
			if (!s.word?.trim() && !s.phoneme)
				out.push(err("listen-word", "listen screen has no word or sound to hear"))
			break
		default:
			break
	}
	if (isScored(s)) out.push(...checkHints(s))
	return out
}

/** Every finding in the course, lesson by lesson. */
export function auditCourse(course: Course): AuditIssue[] {
	const out: AuditIssue[] = []
	for (const level of course.levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons) {
				const screens = lesson.interactive?.screens ?? []
				screens.forEach((s, i) => {
					for (const f of auditScreen(s, screens.slice(0, i)))
						out.push({ ...f, lesson: lesson.id, screen: i, type: s.type, say: s.say })
				})
			}
	return out
}

function numberOptions(options: number[], answer: number): Finding[] {
	const out: Finding[] = []
	if (!options.includes(answer))
		out.push(
			err("answer-option", `answer ${answer} is not among the options ${options.join(", ")}`),
		)
	if (new Set(options).size !== options.length)
		out.push(err("duplicate-option", `options repeat: ${options.join(", ")}`))
	return out
}

const ARITHMETIC =
	/\b(more|away|left|ate|eat|eats|eaten|gone|popped|flew|hop|hopped|came|come|join|joined|add|take|took|leave|leaves|fell|plus|minus|then|now)\b/i

function plural(word: string): string[] {
	return [word, `${word}s`, `${word}es`, word.replace(/y$/, "ies"), word.replace(/f$/, "ves")]
}

function checkCount(s: Extract<Screen, { type: "count" }>): Finding[] {
	const out = numberOptions(s.options, s.answer)
	if (s.answer !== s.count)
		out.push(err("count-answer", `answer ${s.answer} but ${s.count} pictures`))
	const nums = numbersIn(s.say, { quantitiesOnly: true })
	const word = pictureWord(s.picture)
	// "6 frogs" said about the frogs on the screen must be the count, unless the story changes it.
	const named = [
		...s.say
			.toLowerCase()
			.matchAll(new RegExp(`\\b(\\w+)[ -](${plural(word).map(escape).join("|")})\\b`, "g")),
	].flatMap((m) => numbersIn(m[1]!))
	if (!ARITHMETIC.test(s.say)) {
		for (const n of named)
			if (n !== s.count)
				out.push(err("count-say", `say names ${n} ${word} but ${s.count} are shown`))
		if (named.includes(s.count) || (nums.length === 1 && nums[0] === s.count && s.count > 1))
			out.push(review("say-gives-answer", `say states the count ${s.count}`))
	}
	return out
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

function checkEquation(s: Extract<Screen, { type: "equation" }>): Finding[] {
	const out = numberOptions(s.options, s.answer)
	const result = equationResult(s)
	const value = s.unknown === "a" ? s.a : s.unknown === "b" ? s.b : result
	if (s.op === "÷" && s.b === 0)
		out.push(err("equation-divide-by-zero", `${s.a} ÷ 0 divides by zero`))
	else if (s.op === "÷" && !Number.isInteger(result))
		out.push(err("equation-remainder", `${s.a} ÷ ${s.b} has a remainder`))
	if (result < 0) out.push(err("equation-negative", `${s.a} ${s.op} ${s.b} is below zero`))
	if (s.answer !== value)
		out.push(
			err(
				"equation-answer",
				`answer ${s.answer} but the missing ${s.unknown ?? "result"} is ${value}`,
			),
		)
	const allowed = new Set([s.a, s.b, result])
	const stray = numbersIn(s.say, { quantitiesOnly: true }).filter((n) => !allowed.has(n))
	if (stray.length)
		out.push(
			err(
				"equation-say",
				`say names ${stray.join(", ")}, not in ${s.a} ${s.op} ${s.b} = ${result}`,
			),
		)
	if (s.op === "×" || s.op === "÷") {
		if (
			/\b(plus|minus|take away|in all|altogether)\b/i.test(s.say) &&
			!/\b(times|groups? of|rows? of|each|share|divided|equal)\b/i.test(s.say)
		)
			out.push(
				review(
					"equation-op",
					`say sounds like adding or taking away, but the fact ${s.op === "×" ? "multiplies" : "divides"}`,
				),
			)
		return out
	}
	const both = /\bplus\b/i.test(s.say) && /\bminus\b/i.test(s.say)
	if (both) return out
	if (
		s.op === "+" &&
		/\b(take away|minus|fewer|left)\b/i.test(s.say) &&
		!/\b(more|plus|add|in all|rest|altogether)\b/i.test(s.say)
	)
		out.push(review("equation-op", "say sounds like taking away, but the fact adds"))
	if (s.op === "-" && /\b(plus|in all|altogether|more came|join)\b/i.test(s.say))
		out.push(review("equation-op", "say sounds like adding, but the fact takes away"))
	return out
}

function checkNumberLine(s: Extract<Screen, { type: "number-line" }>): Finding[] {
	const out: Finding[] = []
	const step = s.step ?? 1
	const lo = Math.min(s.from, s.to),
		hi = Math.max(s.from, s.to)
	const onLine = (n: number) => n >= lo && n <= hi && (n - s.from) % step === 0
	for (const m of s.missing)
		if (!onLine(m))
			out.push(
				err("number-line-missing", `${m} is not on the line ${s.from} to ${s.to} by ${step}`),
			)
	if (s.options) {
		for (const m of s.missing)
			if (!s.options.includes(m))
				out.push(
					err("answer-option", `missing ${m} is not among the options ${s.options.join(", ")}`),
				)
		if (new Set(s.options).size !== s.options.length)
			out.push(err("duplicate-option", `options repeat: ${s.options.join(", ")}`))
	}
	const hop =
		/start (?:on|at) (\d+)\.? hop (\d+|one|two|three|four|five|six|seven|eight|nine|ten) (forward|back)/i.exec(
			s.say,
		)
	if (hop) {
		const start = Number(hop[1]),
			n = numbersIn(hop[2]!)[0] ?? Number(hop[2]),
			land = hop[3]!.toLowerCase() === "forward" ? start + n : start - n
		if (!onLine(start))
			out.push(err("number-line-start", `start ${start} is not on the line ${s.from} to ${s.to}`))
		if (!s.missing.includes(land))
			out.push(
				err(
					"number-line-hop",
					`start on ${start}, hop ${n} ${hop[3]} lands on ${land}, but the answer is ${s.missing.join(", ")}`,
				),
			)
	}
	return out
}

const CAPACITY: Record<string, number> = {
	"five-frame": 5,
	"ten-frame": 10,
	"double-ten-frame": 20,
}

function checkBuild(s: Extract<Screen, { type: "build" }>, ctx: Ctx): Finding[] {
	const out: Finding[] = []
	if (s.firstPart !== undefined && (s.firstPart < 1 || s.firstPart >= s.target))
		out.push(
			err("build-parts", `first part ${s.firstPart} does not leave two parts of ${s.target}`),
		)
	const cap = CAPACITY[s.container]
	if (cap !== undefined && s.target > cap)
		out.push(err("build-capacity", `${s.target} does not fit a ${s.container}`))
	const nums = numbersIn(s.say, { quantitiesOnly: true })
	const sum = nums.reduce((a, b) => a + b, 0)
	const product = nums.length === 2 ? nums[0]! * nums[1]! : NaN
	const fills = /\b(full|fill)\b/i.test(s.say) && !nums.length && s.target === cap
	const told = (t: string) => {
		const n = numbersIn(t, { quantitiesOnly: true })
		return n.includes(s.target) || (n.length > 1 && n.reduce((a, b) => a + b, 0) === s.target)
	}
	const fromBefore = ctx.earlier
		.slice(-3)
		.some(
			(e) =>
				(e.type === "count" && e.count === s.target) ||
				told(e.say) ||
				(e.type === "story" && e.pages.some((p) => told(p.say))),
		)
	const said =
		nums.includes(s.target) ||
		(nums.length > 1 && (sum === s.target || product === s.target)) ||
		fills
	if (!said && nums.length === 0 && !fromBefore)
		out.push(review("build-target", `say gives no number; the target is ${s.target}`))
	else if (!said && nums.length)
		out.push(err("build-target", `say names ${nums.join(", ")} but the target is ${s.target}`))
	else if (nums.length && !nums.includes(s.target) && !(sum === s.target || product === s.target)) {
		out.push(err("build-target", `say names ${nums.join(", ")} but the target is ${s.target}`))
	}
	if (s.firstPart !== undefined && nums.length && !nums.includes(s.firstPart))
		out.push(err("build-parts", `say names ${nums.join(", ")} but ${s.firstPart} must be red`))
	return out
}

function checkPlace(s: Extract<Screen, { type: "place" }>): Finding[] {
	const out: Finding[] = []
	s.items.forEach((it, i) => {
		const n = visualNumber(it)
		if (n === undefined) return
		const matches = s.spots
			.map((sp, j) => ((sp.dots ?? visualNumber(sp)) === n ? j : -1))
			.filter((j) => j >= 0)
		if (matches.length && !matches.includes(s.answer[i]!))
			out.push(
				err("place-number", `${n} goes on spot ${s.answer[i]}, not on the spot showing ${n}`),
			)
	})
	const nums = numbersIn(s.say, { quantitiesOnly: true })
	for (const sp of s.spots)
		if (sp.dots && sp.picture && nums.length && !nums.includes(sp.dots))
			out.push(err("place-say", `say names ${nums.join(", ")} but a spot shows ${sp.dots}`))
	return out
}

/** The smallest repeating unit that fits every known token (gaps are "?", "gap" or "_"). */
export function patternPeriod(seq: readonly string[]): number | undefined {
	const isGap = (t: string) => /^(\?|gap|_|blank)$/i.test(t)
	for (let p = 1; p <= Math.floor(seq.length / 2); p++) {
		let ok = true
		for (let i = 0; i < seq.length && ok; i++) {
			const t = seq[i]!
			if (isGap(t)) continue
			for (let j = i % p; j < seq.length; j += p) if (!isGap(seq[j]!) && seq[j] !== t) ok = false
		}
		if (ok) {
			// The unit must be seen whole once with no gaps in it.
			const unit = Array.from({ length: p }, (_, k) =>
				seq.filter((_, i) => i % p === k).find((t) => !isGap(t)),
			)
			if (unit.every((u) => u !== undefined)) return p
		}
	}
	return undefined
}

function checkPattern(s: Extract<Screen, { type: "pattern" }>): Finding[] {
	const out: Finding[] = []
	const isGap = (t: string) => /^(\?|gap|_|blank)$/i.test(t)
	const seq = [...s.sequence]
	let gap = seq.findIndex(isGap)
	if (gap < 0) {
		seq.push("?")
		gap = seq.length - 1
	}
	const p = patternPeriod(seq)
	if (p === undefined)
		return [err("pattern-period", `no repeating unit in ${s.sequence.join(", ")}`)]
	const expected = seq.find((t, i) => !isGap(t) && i % p === gap % p)!
	const right = s.options.map((o, i) => (o === expected ? i : -1)).filter((i) => i >= 0)
	if (!right.length) out.push(err("pattern-answer", `${expected} comes next but is not an option`))
	else if (right.length > 1) out.push(err("duplicate-option", `${expected} is an option twice`))
	else if (right[0] !== s.answer)
		out.push(
			err("pattern-answer", `${expected} comes next but the answer is ${s.options[s.answer]}`),
		)
	return out
}

function monotonic(values: number[]): "up" | "down" | undefined {
	if (values.every((v, i) => i === 0 || v > values[i - 1]!)) return "up"
	if (values.every((v, i) => i === 0 || v < values[i - 1]!)) return "down"
	return undefined
}

function checkOrder(s: Extract<Screen, { type: "order" }>): Finding[] {
	const out: Finding[] = []
	const down =
		/\b(biggest|largest|longest|tallest|heaviest|most|greatest|count(ing)? (down|back)|backward|big to small|long to short|tall to short)\b.{0,40}\b(first|to)\b|\bdown\b|count back|from (big|long|tall|heavy)/i.test(
			s.say,
		)
	const nums = s.items.map(visualNumber)
	if (nums.every((n) => n !== undefined)) {
		const dir = monotonic(nums as number[])
		if (!dir) out.push(err("order-numbers", `${nums.join(", ")} is not in order`))
		else if (dir === "down" && !down)
			out.push(
				review(
					"order-direction",
					`items go down (${nums.join(", ")}) but the say does not ask for that`,
				),
			)
		else if (dir === "up" && down)
			out.push(err("order-direction", `say asks for biggest first but ${nums.join(", ")} goes up`))
		return out
	}
	const letters = s.items.map((v) => v.letter)
	if (letters.every((l) => l)) {
		const codes = letters.map((l) => l!.toLowerCase().charCodeAt(0))
		if (monotonic(codes) !== "up")
			out.push(err("order-letters", `${letters.join(", ")} is not in ABC order`))
		return out
	}
	const sizes = s.items.map((v) => v.size)
	const samePic = new Set(s.items.map((v) => v.picture ?? v.shape ?? v.token)).size === 1
	if (samePic && sizes.every((z) => z !== undefined)) {
		const dir = monotonic(sizes as number[])
		const small = /\b(smallest|shortest|littlest|lightest|small to big|short to long)\b/i.test(
			s.say,
		)
		if (!dir) out.push(err("order-sizes", `sizes ${sizes.join(", ")} are not in order`))
		else if (dir === "down" && small)
			out.push(err("order-direction", "say asks for smallest first but the sizes go down"))
		else if (
			dir === "up" &&
			/\b(biggest|largest|longest|tallest)\b.{0,30}\bfirst\b|big to small|long to short|tall to short/i.test(
				s.say,
			)
		)
			out.push(err("order-direction", "say asks for biggest first but the sizes go up"))
	}
	return out
}

const SHAPE_SIDES: Record<string, number> = {
	triangle: 3,
	square: 4,
	rectangle: 4,
	rhombus: 4,
	trapezoid: 4,
	pentagon: 5,
	hexagon: 6,
	octagon: 8,
	circle: 0,
	oval: 0,
}

function sortRule(
	bin: Visual,
	say: string,
	bins: Visual[],
): ((it: Visual) => boolean | undefined) | undefined {
	const t = bin.text?.trim().toLowerCase()
	if (bin.letter && bins.every((b) => b.letter)) {
		const l = bin.letter.toLowerCase()
		if (/middle|vowel/i.test(say))
			return (it) =>
				it.text || it.picture ? (middleVowel(visualWord(it)!) ?? undefined) === l : undefined
		if (/partner|big letter|small letter|uppercase|lowercase|capital/i.test(say))
			return (it) => (it.letter ? it.letter.toLowerCase() === l : undefined)
		if (/word/i.test(say) && !/sound|start|first/i.test(say)) return undefined
		return (it) => {
			if (it.letter) return it.letter.toLowerCase() === l
			const w = visualWord(it)
			return w
				? firstSound(w) === normSound(l) ||
						(l === "c" && firstSound(w) === "k") ||
						(l === "q" && firstSound(w) === "kw") ||
						(l === "x" && w.endsWith("x"))
				: undefined
		}
	}
	if (bin.shape && !bin.picture) {
		if (/corner|side/i.test(say))
			return (it) =>
				it.shape && SHAPE_SIDES[it.shape] !== undefined
					? SHAPE_SIDES[it.shape] === SHAPE_SIDES[bin.shape!]
					: undefined
		return (it) => (it.shape ? it.shape === bin.shape : undefined)
	}
	if (bin.numeral !== undefined) {
		const n = Number(bin.numeral)
		return (it) => {
			const v = visualNumber(it) ?? (it.text ? numbersIn(it.text)[0] : undefined)
			return v === undefined ? undefined : v === n
		}
	}
	if (!t) return undefined
	let m: RegExpExecArray | null
	if ((m = /^-([a-z]+)$/.exec(t)))
		return (it) => (visualWord(it) ? visualWord(it)!.endsWith(m![1]!) : undefined)
	if ((m = /^rhymes with ([a-z]+)$/.exec(t)))
		return (it) => (visualWord(it) ? rhymes(visualWord(it)!, m![1]!) : undefined)
	if ((m = /^(\d+) claps?$/.exec(t))) {
		const n = Number(m[1])
		return (it) => {
			const w =
				it.picture && (WORDS as Record<string, { syllables: number } | undefined>)[it.picture]
			return w ? w.syllables === n : undefined
		}
	}
	if (t === "uppercase" || t === "lowercase")
		return (it) =>
			it.letter ? (it.letter === it.letter.toUpperCase()) === (t === "uppercase") : undefined
	if ((m = /^\/([a-z])\/ in the middle$/.exec(t)))
		return (it) => (visualWord(it) ? middleVowel(visualWord(it)!) === m![1] : undefined)
	if ((m = /^(\d+) \+ (\d+) = (\d+)$/.exec(t)) || (m = /^(\d+) = (\d+) \+ (\d+)$/.exec(t))) {
		const nums = numbersIn(t)
		if (/^\d+ \+/.test(t) && nums[0]! + nums[1]! !== nums[2]) return () => false
		if (/^\d+ =/.test(t) && nums[1]! + nums[2]! !== nums[0]) return () => false
		return undefined
	}
	if ((m = /^10 and (\d+)$/.exec(t))) {
		const n = 10 + Number(m[1])
		return (it) => {
			const v = visualNumber(it) ?? (it.text ? numbersIn(it.text)[0] : undefined)
			return v === undefined ? undefined : v === n
		}
	}
	if (t === "red" || t === "not red")
		return (it) => (it.token ? it.token.includes("red") === (t === "red") : undefined)
	return undefined
}

function checkSort(s: Extract<Screen, { type: "sort" }>): Finding[] {
	const out: Finding[] = []
	const rules = s.bins.map((b) => sortRule(b, s.say, s.bins))
	// A bin's own fact must be true ("3 + 2 = 5").
	s.bins.forEach((b, i) => {
		if (rules[i] && rules[i]!({}) === false && /[+=]/.test(b.text ?? ""))
			out.push(err("sort-bin", `bin "${b.text}" is not a true fact`))
	})
	if (!rules.some(Boolean)) return out
	s.items.forEach((it, i) => {
		const name = visualWord(it) ?? JSON.stringify(it)
		const mine = rules[it.bin]?.(it)
		const others = rules.map((r, j) => (j !== it.bin && r ? r(it) : undefined))
		if (mine === false)
			out.push(
				(others.some((o) => o === true) ? err : review)(
					"sort-item",
					`item ${i} (${name}) is in bin ${it.bin} (${describe(s.bins[it.bin]!)}) but does not fit it`,
				),
			)
		else if (mine === undefined && others.some((o) => o === true) && rules[it.bin])
			out.push(review("sort-item", `item ${i} (${name}) fits another bin`))
		else if (mine === true && others.some((o) => o === true))
			out.push(err("sort-item", `item ${i} (${name}) fits two bins`))
	})
	return out
}

const describe = (v: Visual): string =>
	v.text ?? v.letter ?? v.shape ?? v.picture ?? String(v.numeral ?? v.dots ?? v.token ?? "?")

// ---------------------------------------------------------------- choose

/** What a choose screen's say asks for, when it can be read mechanically. */
type Target =
	| { kind: "number"; n: number; guess?: boolean }
	| { kind: "lettersound"; sound: string }
	| { kind: "ending"; end: string }
	| { kind: "size"; dir: "max" | "min" }
	| { kind: "sides"; n: number }
	| { kind: "pair"; n: number }
	| { kind: "claps"; n: number }
	| { kind: "solid"; solid: boolean }
	| { kind: "isa"; what: "letter" | "number" }
	| { kind: "letter"; l: string; case?: "upper" | "lower" | undefined }
	| { kind: "word"; w: string; loose?: boolean }
	| { kind: "shape"; shape: string }
	| { kind: "rhyme"; w: string }
	| { kind: "first"; sound: string }
	| { kind: "last"; sound: string }
	| { kind: "middle"; vowel: string }
	| { kind: "most" }
	| { kind: "least" }

const SHAPES =
	"circle|square|triangle|rectangle|rhombus|trapezoid|hexagon|oval|star|heart|pentagon|octagon|cube|sphere|cone|cylinder"

/** The question part of a say: its last sentence that asks something, or the whole say. */
function question(say: string): string {
	const parts = say.split(/(?<=[.?!])\s+/)
	const asks = parts.filter((p) => /\?|\b(tap|find|which|what|show)\b/i.test(p))
	return asks.join(" ") || say
}

export function chooseTarget(say: string): Target | undefined {
	const q = question(say).replace(/[‘’]/g, "'")
	let m: RegExpExecArray | null
	const last = (re: RegExp) =>
		[...q.matchAll(re)].filter((x) => !/^(it|this|that|a capital|capital)$/i.test(x[1]!)).at(-1) ??
		null
	if ((m = last(/\brhymes? with '?([a-z]+)'?/gi))) return { kind: "rhyme", w: m[1]!.toLowerCase() }
	if (
		(m = last(
			/\b(?:starts?|begins?) (?:with|like)(?: the sound)?(?: of)? (\/[a-z]{1,3}\/|a capital|[a-z]+)/gi,
		))
	) {
		const raw = m[1]!.toLowerCase()
		if (raw.startsWith("/")) return { kind: "first", sound: normSound(raw.slice(1, -1)) }
		if (/like/i.test(m[0])) return { kind: "first", sound: firstSound(raw) }
		if (/^([a-z])\1+$/.test(raw) || raw.length === 1)
			return { kind: "first", sound: normSound(raw) }
		if (SOUND_NAMES[raw]) return { kind: "first", sound: SOUND_NAMES[raw]! }
		return undefined
	}
	if ((m = last(/\bends? with(?: the sound)? (\/[a-z]{1,3}\/|[a-z-]+)/gi))) {
		const raw = m[1]!.toLowerCase().replace(/\//g, "")
		if (raw.startsWith("-")) return { kind: "ending", end: raw.slice(1) }
		if (raw.length <= 3) return { kind: "last", sound: normSound(raw) }
		return undefined
	}
	if ((m = /\/([aeiou])\/ in the middle/i.exec(q)))
		return { kind: "middle", vowel: m[1]!.toLowerCase() }
	if (
		(m = /\btap (?:the )?word:? '?([a-z]+)'?\.?$/i.exec(q)) ||
		(m = /\bwhich one spells '?([a-z]+)'?\?/i.exec(q)) ||
		(m = /\bwhich one (?:is|says) '([a-z]+)'/i.exec(q))
	)
		return { kind: "word", w: m[1]!.toLowerCase() }
	if ((m = /\bwhich one is ([a-z]+)\?/i.exec(q)) && numbersIn(m[1]!).length === 0)
		return { kind: "word", w: m[1]!.toLowerCase(), loose: true }
	if ((m = new RegExp(`\\btap the (${SHAPES})\\b`, "i").exec(q)) && !/not/i.test(q))
		return { kind: "shape", shape: m[1]!.toLowerCase() }
	if (
		(m =
			/\btap (?:the )?(big|small|little|capital|uppercase|lowercase)? ?(?:letter )?([a-z])\b\.?$/i.exec(
				q,
			)) &&
		!/sound|says/i.test(q)
	) {
		const c = m[1]?.toLowerCase()
		return {
			kind: "letter",
			l: m[2]!.toLowerCase(),
			case: c === "big" || c === "capital" || c === "uppercase" ? "upper" : c ? "lower" : undefined,
		}
	}
	const more = moreTargets(say, q)
	if (more) return more
	if (
		(m = /\b(?:tap|find)(?: the)?(?: number| numeral)? (\d+)\b/i.exec(q)) ||
		(m = /\bwhich (?:card|one) (?:shows|has) (\d+)\b/i.exec(q)) ||
		(m = /\bwhich one is (\w+)\?/i.exec(q))
	) {
		const n = numbersIn(m[1]!)[0]
		if (n !== undefined) return { kind: "number", n }
	}
	if (
		(m = /\bone more than (\w+)/i.exec(q)) ||
		(m = /\bwhat comes (?:right )?after (\w+)/i.exec(q))
	) {
		const n = numbersIn(m[1]!)[0]
		if (n !== undefined) return { kind: "number", n: n + 1 }
	}
	if (
		(m = /\bone (?:less|fewer) than (\w+)/i.exec(q)) ||
		(m = /\bwhat comes (?:right |just )?before (\w+)/i.exec(q))
	) {
		const n = numbersIn(m[1]!)[0]
		if (n !== undefined) return { kind: "number", n: n - 1 }
	}
	if (
		/\bwhich (?:number|card|group|one|plate|tower) (?:is|has|shows|means)? ?(?:more|greater|bigger|the most)\b|\bwhich (?:has|is) (?:more|the most)\b/i.test(
			q,
		) &&
		!/\bthan\b/i.test(q)
	)
		return { kind: "most" }
	if (
		/\bwhich (?:number|card|group|one|plate|tower) (?:is|has|shows|means)? ?(?:fewer|less|smaller|the fewest|the least)\b|\bwhich (?:has|is) (?:fewer|less|the fewest)\b/i.test(
			q,
		) &&
		!/\bthan\b/i.test(q)
	)
		return { kind: "least" }
	return undefined
}

const LETTER_SOUND: Record<string, string> = { c: "k", q: "kw", x: "ks" }

/** "Say cat. Change /k/ to /h/." or "Say at. Add /h/ to the start." -> the new word, spelled by sound. */
function changedWord(say: string): string | undefined {
	let m = /\bsay (\w+)\. change \/([a-z]+)\/ to \/([a-z]+)\//i.exec(say)
	if (m) {
		const w = soundSpelling(m[1]!)
		const from = soundSpelling(m[2]!),
			to = soundSpelling(m[3]!)
		return w.includes(from) ? w.replace(from, to) : undefined
	}
	m = /\bsay (\w+)\. add \/([a-z]+)\/ to the start/i.exec(say)
	if (m) return soundSpelling(m[2]! + m[1]!)
	return undefined
}

/** Numbers a "how many now?" story gives, worked out: "5 ducks ... 3 swim away" -> 2. */
function storyAnswer(say: string): number | undefined {
	const t = say.toLowerCase()
	if (
		!/how many|which number/.test(t) ||
		/\bwhich (number|one|group)\b[^.?!]*\b(more|less|fewer|greater|bigger|smaller)\b/.test(t)
	)
		return undefined
	if (
		/\ball (\d+ |\w+ )?(are |were )?(eaten|gone|fly away|flew away|swam away|swim away|ran away)\b/.test(
			t,
		)
	)
		return 0
	let m: RegExpExecArray | null
	if ((m = /\b(\d+|\w+) is ten and how many more/.exec(t))) return (numbersIn(m[1]!)[0] ?? NaN) - 10
	if ((m = /\bten and (\d+|\w+) more\b/.exec(t))) return 10 + (numbersIn(m[1]!)[0] ?? NaN)
	if ((m = /counted[^.?!]*?:\s*((?:\d+, )+\d+)\./.exec(t))) return numbersIn(m[1]!).at(-1)
	if ((m = /\bhow many more make (\d+|\w+)/.exec(t))) {
		const whole = numbersIn(m[1]!)[0]!
		const first = numbersIn(t.slice(0, m.index), { quantitiesOnly: true })[0]
		return first === undefined ? undefined : whole - first
	}
	if (/\bnone (were|was) (taken|eaten)|\bspread|\bfrom right to left/.test(t))
		return numbersIn(t, { quantitiesOnly: true })[0]
	const nums = numbersIn(t.replace(/\b(one|1) more (time|thing)\b/g, ""), { quantitiesOnly: true })
	if (nums.length !== 2) return undefined
	const [a, b] = nums as [number, number]
	if (/\beach\b/.test(t)) return a * b
	if (
		/\b(away|eat|eats|ate|eaten|delivered|popped|fell|taken|took|flew|swam|hopped off|left the)\b/.test(
			t,
		)
	)
		return a - b
	if (
		/\b(more|came|come|lands?|joins?|joined|gives?|put in|in all|all together|altogether|and)\b/.test(
			t,
		)
	)
		return a + b
	return undefined
}

const SOLIDS = new Set(["cube", "sphere", "cone", "cylinder", "pyramid", "prism"])

function moreTargets(say: string, q: string): Target | undefined {
	let m: RegExpExecArray | null
	const n = (w: string) => numbersIn(w)[0]
	const trimmed = say.trim()
	if (
		(m =
			/\b(?:which (?:pair|two numbers|one) makes?|which could be true for|which two parts make)\D*?(\d+)/i.exec(
				say,
			)) &&
		!/\bwhich could be true\?$/i.test(q)
	)
		return { kind: "pair", n: Number(m[1]) }
	if ((m = /\b(\d+) ([+-]) (\d+) = \?/.exec(say)))
		return {
			kind: "number",
			n: m[2] === "+" ? Number(m[1]) + Number(m[3]) : Number(m[1]) - Number(m[3]),
		}
	if ((m = /((?:\d+, ){2,}\d+)(?:\.\.\.|,)? what comes next/i.exec(say))) {
		const seq = numbersIn(m[1]!)
		const d = seq[1]! - seq[0]!
		if (seq.every((x, i) => i === 0 || x - seq[i - 1]! === d))
			return { kind: "number", n: seq.at(-1)! + d }
	}
	if ((m = /\bright (under|below|above) (\d+) on the chart/i.exec(say)))
		return { kind: "number", n: Number(m[2]) + (m[1] === "above" ? -10 : 10) }
	if (/\b(means|is) none\b|\bthat means none\b/i.test(q)) return { kind: "number", n: 0 }
	if (
		(m = /^([a-z_]+): which letter makes it say (\w+)/i.exec(trimmed)) &&
		m[1]!.length === m[2]!.length
	) {
		const at = m[1]!.indexOf("_")
		if (at >= 0) return { kind: "letter", l: m[2]![at]!.toLowerCase() }
	}
	if ((m = /^(\w+) ends with (\w+)\. tap/i.exec(trimmed)))
		return { kind: "lettersound", sound: normSound(m[2]!) }
	if ((m = /\bwhich has (\w+) in the middle/i.exec(q)))
		return { kind: "middle", vowel: normSound(m[1]!) }
	if ((m = /\/([a-z]{1,2})\/ \.\.\. ([a-z]+)\b/i.exec(say)))
		return { kind: "word", w: soundSpelling(m[1]! + m[2]!), loose: true }
	if ((m = /^(?:.*\. )?([a-z]+(?: \.\.\. [a-z]+)+)\.? what word/i.exec(trimmed)))
		return { kind: "word", w: m[1]!.replace(/ \.\.\. /g, ""), loose: true }
	if ((m = /\b(\w+)\. add silent e/i.exec(say)))
		return { kind: "word", w: `${m[1]!.toLowerCase()}e` }
	if ((m = /\bwhich word says (\w+)\?/i.exec(q))) return { kind: "word", w: m[1]!.toLowerCase() }
	if ((m = /\btap the (solid|flat) shape(?! that has)/i.exec(q)))
		return { kind: "solid", solid: m[1]!.toLowerCase() === "solid" }
	if ((m = /\bwhich one is a (letter|number)\?/i.exec(q)))
		return { kind: "isa", what: m[1]!.toLowerCase() as "letter" | "number" }
	if ((m = /\bbig ([a-z])\. tap its little partner/i.exec(say)))
		return { kind: "letter", l: m[1]!.toLowerCase(), case: "lower" }
	if ((m = /\bfind the (big|little|small) ([a-z])\b/i.exec(q)))
		return { kind: "letter", l: m[2]!.toLowerCase(), case: m[1] === "big" ? "upper" : "lower" }
	if ((m = /\b(?:has|with) (\w+) claps?\b/i.exec(q)) && n(m[1]!) !== undefined)
		return { kind: "claps", n: n(m[1]!)! }
	if (/\bpawn ahead\b/i.test(q)) return { kind: "most" }
	if (
		(m = /\bletter (?:that )?(?:says|makes)(?: the sound)? (\/[a-z]{1,3}\/|[a-z]+)/i.exec(q)) ||
		(m = /\bwhich letter says (\/[a-z]{1,3}\/|[a-z]+)/i.exec(q))
	) {
		const raw = m[1]!.toLowerCase().replace(/\//g, "")
		if (!["it", "the", "that"].includes(raw) && (raw.length <= 3 || /^([a-z])\1+$/.test(raw)))
			return { kind: "lettersound", sound: SOUND_NAMES[raw] ?? normSound(raw) }
	}
	if (
		(m = /\bletter for the first sound in (\w+)/i.exec(q)) ||
		(m = /\bwhich letter does (\w+) start with/i.exec(say)) ||
		(m = /^(\w+)\. tap the letter for (?:its|the) first sound\.?$/i.exec(say.trim()))
	)
		return { kind: "lettersound", sound: firstSound(m[1]!) }
	if ((m = /^(\w+) starts with (\w+)\. tap/i.exec(say.trim())))
		return { kind: "lettersound", sound: SOUND_NAMES[m[2]!.toLowerCase()] ?? normSound(m[2]!) }
	if ((m = /^(\w+)\. which one rhymes\?/i.exec(say.trim())))
		return { kind: "rhyme", w: m[1]!.toLowerCase() }
	if (
		(m = /\bhow many (?:claps|beats|parts|syllables) in '([a-z ]+)'/i.exec(say)) ||
		(m = /^clap ([a-z ]+)\. how many claps/i.exec(say.trim())) ||
		(m = /^([a-z ,']+)[.!] how many claps\?/i.exec(say.trim()))
	)
		return { kind: "number", n: syllables(m[1]!), guess: true }
	if ((m = /\bhow many sounds in '([a-z]+)'/i.exec(say)))
		return { kind: "number", n: soundCount(m[1]!), guess: true }
	if ((m = /^([a-z]+): ([a-z]+(?:, [a-z]+)+)\. how many sounds/i.exec(say.trim())))
		return { kind: "number", n: m[2]!.split(",").length }
	if (
		(m = /'([^']+)'\s*how many words\?/i.exec(say)) ||
		(m = /how many words\?\s*'([^']+)'/i.exec(say)) ||
		(m = /listen: ((?:[a-z]+\. )+)how many words/i.exec(say))
	)
		return { kind: "number", n: m[1]!.split(/[^a-z']+/i).filter(Boolean).length }
	if (
		(m = new RegExp(`how many (?:sides|corners) does (?:a|an|each) (${SHAPES})`, "i").exec(say)) ||
		(m = new RegExp(`how many sticks do i need to build an? (${SHAPES})`, "i").exec(say)) ||
		(m = new RegExp(`for the corners of an? (${SHAPES})`, "i").exec(say))
	) {
		const sides = SHAPE_SIDES[m[1]!.toLowerCase()]
		if (sides !== undefined) return { kind: "number", n: sides }
	}
	if (
		(m = /\btap the shape with (\w+) (?:corners|sides)\.?$/i.exec(q)) ||
		(m = /\bi have (\w+) sticks\. tap the shape/i.exec(say))
	) {
		const k = m[1] === "no" ? 0 : n(m[1]!)
		if (k !== undefined) return { kind: "sides", n: k }
	}
	if ((m = /\bstart at (\w+)\b.*what comes next/i.exec(say))) {
		const k = n(m[1]!)
		if (k !== undefined) return { kind: "number", n: k + 1 }
	}
	if (
		(m =
			/\btap the (?:die|card|plate|window|group|tower) (?:that shows|with|that has) (\w+)\b/i.exec(
				q,
			)) ||
		(m = /^this is (\w+)\. tap the group/i.exec(say.trim())) ||
		(m = /\btap the (?:number|numeral) (?:that means )?(none|zero)\b/i.exec(q))
	) {
		const k = /none|zero/i.test(m[1]!) ? 0 : n(m[1]!)
		if (k !== undefined) return { kind: "number", n: k }
	}
	if ((m = /\b(?:find|tap) ([A-Z])\b(?: on the \w+)?\.?$/.exec(q)))
		return { kind: "letter", l: m[1]!.toLowerCase() }
	const changed = changedWord(say)
	if (changed) return { kind: "word", w: changed, loose: true }
	const parts = [...say.matchAll(/\/([a-z]{1,2})\//gi)].map((x) => x[1]!)
	if (parts.length >= 3 && /which one is|what word/i.test(say))
		return { kind: "word", w: soundSpelling(parts.join("")), loose: true }
	if (/\btap the (big|biggest|longer|longest|taller|tallest|bigger)\b/i.test(q))
		return { kind: "size", dir: "max" }
	if (/\btap the (little|small|smallest|shorter|shortest|smaller)\b/i.test(q))
		return { kind: "size", dir: "min" }
	const story = storyAnswer(say)
	if (story !== undefined && !Number.isNaN(story)) return { kind: "number", n: story, guess: true }
	return undefined
}

function matchesTarget(t: Target, v: Visual): boolean | undefined {
	const w = visualWord(v)
	switch (t.kind) {
		case "pair": {
			const nums = numbersIn(v.text ?? "")
			return nums.length === 2 ? nums[0]! + nums[1]! === t.n : undefined
		}
		case "claps": {
			if (!v.picture) return undefined
			const known = (WORDS as Record<string, { syllables: number } | undefined>)[v.picture]
			return (known?.syllables ?? syllables(pictureWord(v.picture))) === t.n
		}
		case "solid": {
			const shape = v.shape ?? v.token?.split("-")[0]
			const full = v.shape ?? v.token
			return shape ? (SOLIDS.has(shape) || /prism|pyramid/.test(full ?? "")) === t.solid : undefined
		}
		case "isa":
			return t.what === "letter" ? !!v.letter : visualNumber(v) !== undefined
		case "lettersound":
			if (!v.letter) return undefined
			return (
				(LETTER_SOUND[v.letter.toLowerCase()] ?? v.letter.toLowerCase()) === t.sound ||
				(t.sound === "k" && v.letter.toLowerCase() === "k")
			)
		case "ending":
			return w === undefined || v.letter ? undefined : w.endsWith(t.end)
		case "sides": {
			const shape = v.shape ?? v.token?.split("-")[0]
			return shape && SHAPE_SIDES[shape] !== undefined ? SHAPE_SIDES[shape] === t.n : undefined
		}
		case "size":
			return undefined
		case "number": {
			const n = visualNumber(v) ?? (v.picture && v.dots !== undefined ? v.dots : undefined)
			return n === undefined ? undefined : n === t.n
		}
		case "letter":
			if (!v.letter) return undefined
			if (v.letter.toLowerCase() !== t.l) return false
			return t.case === "upper"
				? v.letter === v.letter.toUpperCase()
				: t.case === "lower"
					? v.letter === v.letter.toLowerCase()
					: true
		case "word":
			return w === undefined
				? undefined
				: w === t.w || (t.loose === true && soundSpelling(w) === t.w)
		case "shape": {
			const shape = v.shape ?? v.token?.split("-")[0]
			return shape ? shape === t.shape : undefined
		}
		case "rhyme":
			return w === undefined || v.letter ? undefined : rhymes(w, t.w)
		case "first":
			if (v.letter) return undefined
			return w === undefined
				? undefined
				: firstSound(w) === t.sound || (t.sound === "k" && firstSound(w) === "k")
		case "last":
			return w === undefined || v.letter ? undefined : lastSound(w) === t.sound
		case "middle":
			return w === undefined || v.letter ? undefined : middleVowel(w) === t.vowel
		default:
			return undefined
	}
}

function checkChoose(s: Extract<Screen, { type: "choose" }>): Finding[] {
	const out: Finding[] = []
	const answers = Array.isArray(s.answer) ? s.answer : [s.answer]
	if (s.options.length < 2) out.push(err("choose-options", `only ${s.options.length} option`))
	for (const a of answers)
		if (!Number.isInteger(a) || a < 0 || a >= s.options.length)
			out.push(err("answer-range", `answer ${a} is not an option`))
	const sameOption = s.options.some((o) => /\bsame|equal\b/i.test(o.text ?? ""))
	s.options.forEach((o, i) =>
		s.options.forEach((p, j) => {
			if (j <= i || !sameVisual(o, p)) return
			const oneRight = answers.includes(i) !== answers.includes(j)
			if (answers.includes(i) && answers.includes(j)) return
			if (oneRight)
				out.push(
					err("duplicate-option", `options ${i} and ${j} are the same but only one is right`),
				)
			else if (!sameOption) out.push(err("duplicate-option", `options ${i} and ${j} are the same`))
		}),
	)
	for (const o of s.options)
		if (o.text && /\{\{/.test(o.text) && !/^\{\{\s*\w+\s*\}\}$/.test(o.text.trim()))
			out.push(
				err("placeholder-text", `option text "${o.text}" shows a placeholder glued to other text`),
			)
	if (/\banswer the question\.?$/i.test(s.say.trim()))
		out.push(err("choose-question", "say asks to answer a question but never asks it"))
	if (out.length) return out
	const t = chooseTarget(s.say)
	if (!t) return out
	if (t.kind === "most" || t.kind === "least") {
		const ns = s.options.map((o) => visualNumber(o) ?? (o.dots !== undefined ? o.dots : undefined))
		const counted = ns.filter((n): n is number => n !== undefined)
		if (counted.length < 2) return out
		const best = t.kind === "most" ? Math.max(...counted) : Math.min(...counted)
		const right = ns.map((n, i) => (n === best ? i : -1)).filter((i) => i >= 0)
		const same = s.options.findIndex((o) => /\bsame|equal\b/i.test(o.text ?? ""))
		if (right.length > 1) {
			if (same >= 0 && !answers.includes(same))
				out.push(err("choose-compare", `groups tie at ${best}, so "same" is right`))
			else if (same < 0) out.push(err("choose-compare", `two options tie at ${best}`))
		} else if (!answers.includes(right[0]!))
			out.push(
				err(
					"choose-compare",
					`option ${right[0]} has the ${t.kind} (${best}) but the answer is ${answers.join(", ")}`,
				),
			)
		return out
	}
	if (t.kind === "size") {
		const sizes = s.options.map((o) => o.size)
		if (
			sizes.some((z) => z === undefined) ||
			new Set(s.options.map((o) => o.picture ?? o.shape ?? o.token)).size !== 1
		)
			return out
		const best =
			t.dir === "max" ? Math.max(...(sizes as number[])) : Math.min(...(sizes as number[]))
		const right = sizes.map((z, i) => (z === best ? i : -1)).filter((i) => i >= 0)
		if (right.length !== 1 || !answers.includes(right[0]!))
			out.push(
				err(
					"choose-target",
					`the ${t.dir === "max" ? "biggest" : "smallest"} option is ${right.join(", ")} but the answer is ${answers.join(", ")}`,
				),
			)
		return out
	}
	const fits = s.options.map((o) => matchesTarget(t, o))
	if (fits.every((f) => f === undefined)) return out
	if (t.kind === "word" && t.loose && !fits.some(Boolean)) return out
	const right = fits.map((f, i) => (f ? i : -1)).filter((i) => i >= 0)
	const certain =
		(t.kind === "number" && !t.guess) ||
		t.kind === "letter" ||
		(t.kind === "word" && !t.loose) ||
		t.kind === "shape" ||
		t.kind === "sides" ||
		t.kind === "ending" ||
		t.kind === "pair" ||
		t.kind === "solid" ||
		t.kind === "isa"
	const what = `${t.kind} ${"n" in t ? t.n : "l" in t ? t.l : "w" in t ? t.w : "shape" in t ? t.shape : "sound" in t ? t.sound : "vowel" in t ? t.vowel : "end" in t ? t.end : ""}`
	if (!right.length) out.push((certain ? err : review)("choose-target", `no option fits ${what}`))
	else if (right.length > 1 && !Array.isArray(s.answer))
		out.push(
			(certain ? err : review)("choose-target", `options ${right.join(", ")} all fit ${what}`),
		)
	else if (!answers.every((a) => right.includes(a)))
		out.push(
			(certain ? err : review)(
				"choose-target",
				`option ${right.join(", ")} fits ${what} but the answer is ${answers.join(", ")}`,
			),
		)
	return out
}

function checkReadWord(s: Extract<Screen, { type: "read-word" }>): Finding[] {
	const out: Finding[] = []
	if (!s.options?.length) return out
	if (s.answer === undefined || s.answer < 0 || s.answer >= s.options.length)
		return [err("answer-range", `answer ${s.answer} is not an option`)]
	const word = s.word.toLowerCase().trim()
	const words = s.options.map(visualWord)
	const right = words.map((w, i) => (w === word ? i : -1)).filter((i) => i >= 0)
	if (right.length > 1) out.push(err("duplicate-option", `${right.length} options say ${word}`))
	else if (right.length === 1 && right[0] !== s.answer)
		out.push(err("read-word-answer", `option ${right[0]} is ${word} but the answer is ${s.answer}`))
	return out
}

/** "c" and "k" are the same sound; a blend's parts make a word when their sounds match its spelling. */
const soundSpelling = (w: string) =>
	w
		.toLowerCase()
		.replace(/[^a-z]/g, "")
		.replace(/ck/g, "k")
		.replace(/c(?![eiyh])/g, "k")

function checkBlend(s: Extract<Screen, { type: "blend" }>): Finding[] {
	const out: Finding[] = []
	if (s.answer < 0 || s.answer >= s.options.length)
		return [err("answer-range", `answer ${s.answer} is not an option`)]
	const blended = soundSpelling(s.parts.map((p) => p.replace(/[/\-.]/g, "")).join(""))
	const words = s.options.map((o) => visualWord(o))
	const right = words
		.map((w, i) => (w && soundSpelling(w) === blended ? i : -1))
		.filter((i) => i >= 0)
	if (right.length > 1)
		out.push(err("duplicate-option", `${right.length} options blend to ${blended}`))
	else if (right.length === 1 && right[0] !== s.answer)
		out.push(
			err(
				"blend-answer",
				`the parts make ${words[right[0]!]} but the answer is ${words[s.answer]}`,
			),
		)
	else if (!right.length)
		out.push(
			review("blend-answer", `the parts ${s.parts.join("-")} do not spell ${words[s.answer]}`),
		)
	const said = soundsIn(s.say)
	if (said.length >= 2) {
		const parts = s.parts.map((p) => normSound(p.replace(/[/]/g, "")))
		if (said.join("|") !== parts.join("|"))
			out.push(
				err("blend-say", `say voices ${said.join(" ")} but the parts are ${parts.join(" ")}`),
			)
	}
	return out
}

function checkBuildWord(s: Extract<Screen, { type: "build-word" }>): Finding[] {
	const out: Finding[] = []
	if (/\bdrag (?:a |the |each |one )?(?:letter|tile)s?\b/i.test(s.say))
		out.push(err("build-word-drag", "letter tiles are tapped in order"))
	if (/\b(?:the|this) picture\b/i.test(s.say) && !s.look?.picture)
		out.push(err("build-word-picture", "the prompt asks about a picture but no picture is shown"))
	const need = s.word.toLowerCase().replace(/[^a-z]/g, "")
	if (
		!spellable(
			need,
			s.letters.map((l) => l.toLowerCase()),
		)
	)
		out.push(err("build-word-letters", `the tiles ${s.letters.join(", ")} cannot spell ${s.word}`))
	const m = /\b(?:make|spell|build|write)(?: the word)? '?([a-z]+)'?/i.exec(s.say)
	if (
		m &&
		m[1]!.toLowerCase() !== need &&
		!["it", "a", "the", "this", "your", "that"].includes(m[1]!.toLowerCase())
	)
		out.push(err("build-word-say", `say asks for ${m[1]} but the word is ${s.word}`))
	return out
}

function checkProgram(s: Extract<Screen, { type: "program" }>): Finding[] {
	const path = shortestPath(s.grid)
	if (!path) return [err("program-path", "no way from start to goal")]
	const blocks = toBlocks(path, !!s.loops).length
	const max = s.maxSteps ?? 12
	if (blocks > max)
		return [err("program-steps", `the shortest plan needs ${blocks} steps but only ${max} fit`)]
	return []
}

/** Whether a list is a repeating pattern (its smallest unit repeats at least twice). */
const repeats = (keys: string[]) => {
	const p = patternPeriod(keys)
	return p !== undefined && p < keys.length
}

function checkDebug(s: Extract<Screen, { type: "debug" }>): Finding[] {
	const out: Finding[] = []
	if (s.grid) {
		const arrows = s.steps.map((st) => st.arrow)
		if (!arrows.every((a): a is Direction => !!a))
			return [err("debug-arrows", "steps on a grid must all be arrows")]
		if (runProgram(s.grid, toBlocks(arrows)).end === "goal")
			out.push(err("debug-wrong", "the steps already reach the goal"))
		if (
			s.fix?.arrow &&
			runProgram(s.grid, toBlocks(arrows.map((a, i) => (i === s.wrong ? s.fix!.arrow! : a))))
				.end !== "goal"
		)
			out.push(err("debug-fix", "the fix does not reach the goal"))
		for (let j = 0; j < arrows.length; j++) {
			if (j === s.wrong) continue
			for (const d of ["up", "down", "left", "right"] as Direction[]) {
				if (d === arrows[j]) continue
				const changed = arrows.map((a, i) => (i === j ? d : a))
				if (runProgram(s.grid, toBlocks(changed)).end === "goal") {
					out.push(
						err(
							"debug-unique",
							`changing step ${j} to ${d} also reaches the goal, so step ${s.wrong} is not the only wrong one`,
						),
					)
					return out
				}
			}
		}
		return out
	}
	// Picture steps that make a pattern: the fix must make it repeat, and the steps must not already.
	const key = (st: DebugStep) =>
		st.token ?? st.picture ?? st.shape ?? st.letter ?? String(st.numeral ?? st.dots ?? "")
	const keys = s.steps.map(key)
	if (s.fix && /pattern/i.test(s.say + (s.hints ?? []).join(" "))) {
		const fixed = keys.map((k, i) => (i === s.wrong ? key(s.fix!) : k))
		if (!repeats(fixed))
			out.push(
				err("debug-pattern", `with the fix the steps ${fixed.join(", ")} still do not repeat`),
			)
		if (repeats(keys)) out.push(err("debug-pattern", `the steps ${keys.join(", ")} already repeat`))
	}
	const nums = s.steps.map(visualNumber)
	if (
		s.fix &&
		nums.every((n) => n !== undefined) &&
		/\b(order|count(ing)? (up|on|down|back)|number line|comes next|in a row)\b/i.test(s.say)
	) {
		const fixed = nums.map((n, i) => (i === s.wrong ? visualNumber(s.fix!) : n))
		if (!monotonic(fixed as number[]))
			out.push(
				err("debug-numbers", `with the fix the numbers ${fixed.join(", ")} are still out of order`),
			)
	}
	return out
}

function checkRobot(s: Extract<Screen, { type: "teach-robot" }>): Finding[] {
	const out: Finding[] = []
	const turns = robotTurns(s.examples, s.tests)
	for (const t of turns)
		if (!t.right && t.after !== s.tests[t.test]!.group)
			out.push(err("robot-learns", `test ${t.test} is still wrong after one more example`))
	return out
}

function checkNextWord(s: Extract<Screen, { type: "next-word" }>): Finding[] {
	const out: Finding[] = []
	if (s.answer < 0 || s.answer >= s.options.length)
		return [err("answer-range", `answer ${s.answer} is not an option`)]
	const words = s.options.map(visualWord)
	const answer = words[s.answer]
	if (
		words.some((w, i) => i !== s.answer && w === answer) ||
		s.options.some((o, i) => i !== s.answer && sameVisual(o, s.options[s.answer]!))
	)
		out.push(err("duplicate-option", `a distractor is the same as the answer ${answer}`))
	if (
		answer &&
		new RegExp(`\\b${escape(answer)}\\b`, "i").test(s.say.replace(s.words, "")) &&
		!s.say.trim().endsWith("?")
	)
		out.push(review("say-gives-answer", `say contains the answer ${answer}`))
	return out
}

function checkShow(s: Extract<Screen, { type: "show" }>): Finding[] {
	const list = Array.isArray(s.show) ? s.show : [s.show]
	const pics = new Set(list.map((v) => v.picture))
	const nums = numbersIn(s.say, { quantitiesOnly: true })
	if (pics.size !== 1 || !list[0]!.picture || nums.length !== 1 || ARITHMETIC.test(s.say)) return []
	const word = pictureWord(list[0]!.picture)
	const shown = list.length === 1 && list[0]!.dots ? list[0]!.dots : list.length
	const named = new RegExp(
		`\\b(\\d+|${NUMBER_WORDS.join("|")})[ -](${plural(word).map(escape).join("|")})\\b`,
		"i",
	).test(s.say)
	if (named && nums[0] !== shown)
		return [err("show-say", `say names ${nums[0]} ${word} but ${shown} are shown`)]
	return []
}

// ---------------------------------------------------------------- hints

/** The answer of a scored screen, as numbers and words a hint could give away. */
function answerOf(s: Screen): { numbers: number[]; words: string[]; givens: number[] } {
	const givens = numbersIn(s.say)
	switch (s.type) {
		case "count":
		case "flash":
			return { numbers: [s.answer], words: [], givens }
		case "equation": {
			const result = equationResult(s)
			const known =
				s.unknown === "a" ? [s.b, result] : s.unknown === "b" ? [s.a, result] : [s.a, s.b]
			return { numbers: [s.answer], words: [], givens: [...givens, ...known] }
		}
		case "number-line": {
			const step = s.step ?? 1
			const shown: number[] = []
			for (
				let n = s.from;
				s.from <= s.to ? n <= s.to : n >= s.to;
				n += s.from <= s.to ? step : -step
			)
				if (!s.missing.includes(n)) shown.push(n)
			return { numbers: s.missing, words: [], givens: [...givens, ...shown] }
		}
		case "choose": {
			const answers = Array.isArray(s.answer) ? s.answer : [s.answer]
			const opts = answers.map((a) => s.options[a]).filter((o): o is Visual => !!o)
			const numbers = opts.map(visualNumber).filter((n): n is number => n !== undefined)
			const others = s.options.filter((_, i) => !answers.includes(i)).map(visualWord)
			const words = opts
				.map((o) => (o.picture ? pictureWord(o.picture) : o.text?.toLowerCase()))
				.filter((w): w is string => !!w && w.length > 2 && !others.includes(w))
			return { numbers, words, givens }
		}
		case "read-word":
		case "blend":
		case "next-word": {
			const o = s.options?.[s.answer ?? -1]
			return {
				numbers: [],
				words: o?.picture ? [pictureWord(o.picture)] : o?.text ? [o.text.toLowerCase()] : [],
				givens,
			}
		}
		default:
			return { numbers: [], words: [], givens }
	}
}

/** The first two hints are narrower questions; only the third (the app shows the answer with it) may say the answer. */
function checkHints(s: Screen): Finding[] {
	const out: Finding[] = []
	const hints = (s.hints ?? []).slice(0, 2)
	const { numbers, words, givens } = answerOf(s)
	const sayLower = s.say.toLowerCase()
	const wrongNumbers =
		s.type === "choose"
			? s.options
					.filter((_, i) => !(Array.isArray(s.answer) ? s.answer : [s.answer]).includes(i))
					.map(visualNumber)
			: []
	hints.forEach((h, i) => {
		const said = numbersIn(
			h.replace(/\b(one)\b/gi, (w) => (numbers.includes(1) ? "un" : w)),
			{ quantitiesOnly: true },
		)
		// Naming a wrong option too ("3 or 8?") compares; it does not give the answer.
		if (wrongNumbers.some((n) => n !== undefined && said.includes(n))) return
		for (const n of numbers)
			if (said.includes(n) && !givens.includes(n))
				out.push(err("hint-gives-answer", `hint ${i + 1} says the answer ${n}: "${h}"`))
		const hl = h.toLowerCase()
		for (const w of words) {
			if (sayLower.includes(w)) continue
			if (
				new RegExp(
					`\\b(tap|it'?s|it is|the answer is|pick|choose)\\s+(the\\s+)?${escape(w)}\\b|^${escape(w)}!`,
					"i",
				).test(hl)
			)
				out.push(err("hint-gives-answer", `hint ${i + 1} says the answer ${w}: "${h}"`))
		}
	})
	return out
}
