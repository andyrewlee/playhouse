/**
 * Spelling-based helpers for reading what a screen says: numbers written in words, the word a picture or visual
 * stands for, rough first and last sounds, rimes and rhymes, beats and sound counts. They are heuristics from
 * spelling with known exceptions, good enough to flag a screen for review (see ../audit.ts), not a phonics engine.
 */
import { WORDS } from "@playhouse/art"
import type { Visual } from "@playhouse/curriculum"

// ---------------------------------------------------------------- numbers in words

export const NUMBER_WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
	"twenty",
]
const TENS: Record<string, number> = {
	thirty: 30,
	forty: 40,
	fifty: 50,
	sixty: 60,
	seventy: 70,
	eighty: 80,
	ninety: 90,
	hundred: 100,
}

/** "one" used as a pronoun ("this one", "one at a time"), not a number. */
const PRONOUN_ONE =
	/\b(each|this|that|which|first|last|next|the|right|other|every|any|no|same|big|little|new|another|wrong|silly|red|blue|odd|one|a|middle|missing|shorter|longer|taller|bigger|smaller)\s+one\b|\bone\s+(at a time|by one|is|of|that|with|without|has|you|we|they|to|more time|goes|does|did|can|in)\b|\bone\?|\bones\b/gi

/** Phrases whose number is not a quantity on the screen: "ten frame", "two groups", "one more". */
const NOT_A_QUANTITY =
	/\b(ten[- ]frames?|five[- ]frames?|hundred chart|(bundles?|groups?|bunch(es)?) of tens?|two (groups|logs|parts|teams|ways|hands|rows|lines|kinds|bins|boxes|frames|stories|books|sides of|numbers|colou?rs|pictures|cards|pieces)|(one|ten|1|10) (more|less|fewer) than|one \w+ for each|each \w+ one)\b/gi

/** Whole numbers said in a line, as digits or words (zero to twenty, and the tens). */
export function numbersIn(text: string, opts: { quantitiesOnly?: boolean } = {}): number[] {
	// "1,000" is one number
	text = text.replace(/(?<=\d),(?=\d{3}(?!\d))/g, "")
	let t = ` ${text.toLowerCase()} `.replace(/\{\{[^}]*\}\}/g, " ")
	t = t.replace(PRONOUN_ONE, (m) => m.replace(/\bone\b/i, "un"))
	if (opts.quantitiesOnly) t = t.replace(NOT_A_QUANTITY, " ")
	const out: number[] = []
	const re =
		/\b(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\b/g
	for (const m of t.matchAll(re)) {
		const head = m[1]!
		let n = /^\d+$/.test(head) ? Number(head) : (TENS[head] ?? NUMBER_WORDS.indexOf(head))
		if (m[2] && n >= 20 && n % 10 === 0 && n < 100) n += NUMBER_WORDS.indexOf(m[2])
		else if (m[2]) out.push(NUMBER_WORDS.indexOf(m[2]))
		out.push(n)
	}
	return out
}

// ---------------------------------------------------------------- words and sounds

/** The spoken word for a picture key: WORDS when the art has it, else the key ("baseball-bat" -> "baseball bat"). */
export function pictureWord(key: string): string {
	const w = (WORDS as Record<string, { word: string } | undefined>)[key]
	return (w?.word ?? key).toLowerCase().replace(/[-_]+/g, " ").trim()
}

/** The word a visual stands for: its picture's word, its text or its letter. */
export function visualWord(v: Visual): string | undefined {
	if (v.picture) return pictureWord(v.picture)
	if (v.text) return v.text.toLowerCase().trim()
	if (v.letter) return v.letter.toLowerCase()
	return undefined
}

/** The number a visual shows: a numeral or a dot card. */
export function visualNumber(v: Visual): number | undefined {
	if (v.numeral !== undefined && v.numeral !== "" && !Number.isNaN(Number(v.numeral)))
		return Number(v.numeral)
	if (v.dots !== undefined && !v.picture) return v.dots
	if (v.text && /^\d+$/.test(v.text.trim())) return Number(v.text.trim())
	return undefined
}

/** Words whose first sound spelling misleads: the sound key for each. */
const FIRST_SOUND_EXCEPTIONS: Record<string, string> = {
	giraffe: "j",
	gem: "j",
	giant: "j",
	ginger: "j",
	city: "s",
	circle: "s",
	cereal: "s",
	celery: "s",
	cent: "s",
	knee: "n",
	knife: "n",
	knot: "n",
	knight: "n",
	wrist: "r",
	write: "r",
	wren: "r",
	phone: "f",
	photo: "f",
	ice: "I",
	"ice cream": "I",
	ivy: "I",
	eagle: "E",
	ear: "E",
	eat: "E",
	"e mail": "E",
	acorn: "A",
	apron: "A",
	ape: "A",
	oval: "O",
	ocean: "O",
	open: "O",
	unicorn: "y",
	uniform: "y",
	ukulele: "y",
	owl: "ow",
	out: "ow",
	one: "w",
	hour: "ow",
	eight: "A",
	oil: "oy",
	oar: "or",
	"x ray": "e",
	xylophone: "z",
}

/**
 * A rough first sound for a word, from its spelling: a consonant letter or digraph ("sh", "ch", "th",
 * "kw" for qu), "k" for hard c, or a short vowel letter. Long vowels are capitals ("A" in acorn).
 */
export function firstSound(word: string): string {
	const w = word.toLowerCase().trim()
	if (FIRST_SOUND_EXCEPTIONS[w]) return FIRST_SOUND_EXCEPTIONS[w]!
	const two = w.slice(0, 2)
	if (["sh", "ch", "th"].includes(two)) return two
	if (two === "wh") return "w"
	if (two === "ph") return "f"
	if (two === "kn") return "n"
	if (two === "wr") return "r"
	if (two === "qu") return "kw"
	if (w[0] === "c") return /^c[eiy]/.test(w) ? "s" : "k"
	if (w[0] === "x") return "z"
	return w[0] ?? ""
}

/** A rough last sound for a word, from its spelling. */
export function lastSound(word: string): string {
	let w = word.toLowerCase().trim().split(/\s+/).at(-1) ?? ""
	if (/(ck|ke|que)$/.test(w)) return "k"
	if (w.endsWith("x")) return "ks"
	if (/(sh|ch|th|ng)$/.test(w)) return w.slice(-2)
	if (w.endsWith("tch")) return "ch"
	if (w.endsWith("dge")) return "j"
	if (w.endsWith("ce")) return "s"
	if (/[^aeiou]e$/.test(w) && w.length > 3) w = w.slice(0, -1)
	if (/(ll|ss|ff|zz|tt|dd|gg|pp|bb|nn|mm|rr)$/.test(w)) return w.at(-1)!
	if (w.endsWith("y") && w.length > 2) return "E"
	if (w.endsWith("ow")) return "ow"
	if (w.endsWith("c")) return "k"
	return w.at(-1) ?? ""
}

/** The vowel letter in the middle of a CVC-like word ("bug" -> "u", "ship" -> "i"), or undefined. */
export function middleVowel(word: string): string | undefined {
	const w = word.toLowerCase().trim()
	const m =
		/^(?:sh|ch|th|wh|[bcdfghjklmnpqrstvwxyz]{1,2})([aeiou])(?:sh|ch|th|ck|ng|[bcdfghjklmnpqrstvwxyz]{1,2})$/.exec(
			w,
		)
	return m?.[1]
}

/** The rime of a one-syllable word: its last vowel group and what follows ("cat" -> "at", "chair" -> "air"). */
export function rime(word: string): string {
	const w = (word.toLowerCase().trim().split(/\s+/).at(-1) ?? "").replace(/[^a-z]/g, "")
	const m = /[aeiouy]+[^aeiouy]*e?$/.exec(w.replace(/^y/, "#"))
	return (m?.[0] ?? w).replace(/e$/, (e, i, s: string) => (/[aeiou][^aeiou]e$/.test(s) ? "e" : e))
}

/** Rhymes that spelling alone misses or gets wrong. */
const RHYME_SAME: string[][] = [
	["air", "are", "ear:bear", "ear:pear", "ere:where", "eir"],
	["oo", "ue", "ew", "o:two", "o:do", "oe:shoe", "ough:through"],
	["ee", "ea", "e:me", "e:he", "e:we", "e:she", "ey:key", "y:tree"],
	["ar", "ar:star"],
	["ock", "ocks:socks", "ox"],
	["ake", "ake"],
	["oat", "ote"],
	["ore", "oor", "our:four", "oar", "or"],
	["ill"],
	["ight", "ite"],
	["ail", "ale"],
	["ain", "ane"],
	["ice", "ise:rise"],
	["ouse", "ous"],
	["ing"],
	["ouse"],
	["own", "oun"],
	["ie:pie", "y:fly", "y:my", "igh", "uy"],
]

function rhymeKey(word: string): string {
	const w = (word.toLowerCase().trim().split(/\s+/).at(-1) ?? "").replace(/[^a-z]/g, "")
	const r = rime(w)
	for (const group of RHYME_SAME)
		for (const g of group) {
			const [end, only] = g.split(":")
			if (only ? w === only : w.endsWith(end!)) return group[0]!
		}
	return r
}

/** Whether two words rhyme, judged from spelling with a few known exceptions. */
export function rhymes(a: string, b: string): boolean {
	const x = a.toLowerCase().trim(),
		y = b.toLowerCase().trim()
	if (x === y) return false
	return rhymeKey(x) === rhymeKey(y)
}

/** Sounds written in a line: "/m/", "/sh/", or a stretched sound like "mmm" or "sss". */
export function soundsIn(text: string): string[] {
	const out: string[] = []
	for (const m of text.matchAll(/\/([a-z]{1,3})\//gi)) out.push(normSound(m[1]!))
	return out
}

/** "mmm" -> "m", "aaa" -> "a", "k" -> "k", "c" -> "k". */
export function normSound(s: string): string {
	const t = s.toLowerCase().trim()
	if (/^([a-z])\1+$/.test(t)) return t[0] === "c" ? "k" : t[0]!
	if (t === "c") return "k"
	return t
}

/** A rough count of spoken beats (syllables) in a word or phrase, from its spelling. */
export function syllables(text: string): number {
	return text
		.toLowerCase()
		.split(/[^a-z]+/)
		.filter(Boolean)
		.reduce((sum, w) => {
			const known = Object.values(
				WORDS as Record<string, { word: string; syllables: number }>,
			).find((x) => x.word === w)
			if (known) return sum + known.syllables
			let n = (w.replace(/^y/, "").match(/[aeiouy]+/g) ?? []).length
			if (/[^aeiouy]e$/.test(w) && !/[^aeiouy]le$/.test(w) && n > 1) n--
			if (/[^aeiouy]ed$/.test(w) && !/[td]ed$/.test(w) && n > 1) n--
			return sum + Math.max(1, n)
		}, 0)
}

/** A rough count of sounds (phonemes) in a short word: digraphs and double letters count once. */
export function soundCount(word: string): number {
	const w = word.toLowerCase().replace(/[^a-z]/g, "")
	return w
		.replace(/(sh|ch|th|ck|ng|wh|ph|ee|oo|ai|ay|oa)/g, "#")
		.replace(/([a-z])\1/g, "$1")
		.replace(/x/g, "ks").length
}

/** Whether some of the tiles, each used once, spell the word in order (a tile may be two letters, like "sh"). */
export function spellable(word: string, tiles: string[]): boolean {
	if (!word) return true
	return tiles.some(
		(t, i) =>
			t.length > 0 &&
			word.startsWith(t) &&
			spellable(
				word.slice(t.length),
				tiles.filter((_, j) => j !== i),
			),
	)
}
