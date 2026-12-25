/**
 * Speech synthesis can't make pure letter sounds: it reads "/a/" as "slash ay slash" or "ay",
 * and adds "uh" to stop sounds. Until the app has recorded clips, this rewrites sound notation
 * into something speech says well: stretched sounds stay stretched ("mmm"), and every other
 * sound is said with a keyword ("a, as in apple"), which is how a parent would model it.
 */

/** Sounds that can be held without adding "uh": stretch them. */
const CONTINUANTS: Record<string, string> = {
	m: "mmm",
	s: "sss",
	f: "fff",
	n: "nnn",
	l: "lll",
	r: "rrr",
	v: "vvv",
	z: "zzz",
	sh: "shhh",
	th: "thhh",
}

/** A keyword for each sound, used where stretching would distort it. */
const KEYWORDS: Record<string, string> = {
	a: "apple",
	b: "ball",
	c: "cat",
	d: "dog",
	e: "egg",
	f: "fish",
	g: "goat",
	h: "hat",
	i: "igloo",
	j: "jar",
	k: "kite",
	l: "leaf",
	m: "moon",
	n: "nest",
	o: "octopus",
	p: "pig",
	q: "queen",
	kw: "queen",
	r: "rug",
	s: "sun",
	t: "tree",
	u: "umbrella",
	v: "van",
	w: "web",
	x: "box",
	ks: "box",
	y: "yoyo",
	z: "zigzag",
	ch: "chin",
	sh: "ship",
	th: "thumb",
	ng: "ring",
	// Long vowels (K3), written /ā/ or /a_e/
	ā: "cake",
	ē: "bee",
	ī: "kite",
	ō: "boat",
	ū: "cube",
	a_e: "cake",
	i_e: "kite",
	o_e: "bone",
	u_e: "cube",
	ee: "bee",
	ai: "rain",
	oa: "boat",
}

/** How to say one sound, or undefined if it isn't a sound we know. */
export function sayableSound(sound: string): string | undefined {
	const s = sound.toLowerCase()
	if (CONTINUANTS[s]) return CONTINUANTS[s]
	const word = KEYWORDS[s]
	if (!word) return undefined
	const letter = s.length === 1 ? s : s.replace("_", " ")
	return `${letter}, as in ${word}`
}

/**
 * Rewrites /x/ sound notation in a spoken line, and says "blank" where a word or letter is left out.
 * Unknown sounds and plain text are left alone.
 */
export function speakableSounds(text: string): string {
	return (
		text
			.replace(
				/\/([a-zāēīōū_]{1,3})\//gi,
				(whole, sound: string) =>
					sayableSound(sound) ?? whole.replace(/\//g, "").replace(/_/g, " "),
			)
			.replace(/ ?_+ ?/g, " blank ")
			.replace(/blank (?=[.,?!;:])/g, "blank")
			// The small figures in H₂O are read as the plain ones, which every voice knows.
			.replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080))
			.trim()
	)
}

/** The /x/ sound tokens in a line, in order ("Blend /p/ /a/ /t/" gives ["p", "a", "t"]). */
export function soundTokens(text: string): string[] {
	return [...text.matchAll(/\/([a-zāēīōū_]{1,3})\//gi)].map((m) => m[1]!)
}

/**
 * For blend and build-word screens. Speech can't say separate pure sounds that blend into a word
 * ("puh-a-tuh" teaches the wrong thing), so a run of sound tokens becomes "the sounds", and the
 * grown-up says them, from the parent card.
 */
export function withoutSoundTokens(text: string): string {
	return text
		.replace(/\/[a-zāēīōū_]{1,3}\/(?:[\s,–-]*\/[a-zāēīōū_]{1,3}\/)*/gi, "the sounds")
		.replace(/\s{2,}/g, " ")
		.trim()
}

/**
 * The parent card for a blend or build-word screen. With no recordings the grown-up models the
 * sounds; once every sound has a recording, they play from the grown-up's own clips.
 * `recorded` says, for each sound, whether a clip exists.
 */
export function soundsParentCard(
	sounds: readonly string[],
	recorded: readonly boolean[] = [],
): string {
	const list = sounds.map((s) => `/${s}/`).join(" ")
	const count = sounds.filter((_, i) => recorded[i]).length
	if (sounds.length && count === sounds.length)
		return `The sounds play from your recordings: ${list}. Your child can tap a sound to hear it again.`
	const card = `You say the sounds: ${list}. Short and crisp, no "uh".`
	return count ? `${card} The ones you recorded also play when tapped.` : card
}

// ---------------------------------------------------------------- the sounds a grown-up can record

export type SoundGroup = "short-vowel" | "consonant" | "long-vowel" | "digraph"

export interface LetterSound {
	/** The key a recording is saved under. */
	id: string
	/** How the sound is written for the grown-up, e.g. "/m/". */
	label: string
	/** The letters that make this sound, e.g. ["k", "c"]. */
	letters: string[]
	/** Keyword example: "/m/ as in moon". */
	keyword: string
	/** How to say it pure. */
	tip: string
	group: SoundGroup
}

const HOLD = (s: string, held: string) => `Hold it: ${held}. Stop without adding "uh".`
const CLIP = (s: string, wrong: string) => `Quick and quiet, a tiny /${s}/. Not "${wrong}".`
const SHORT_VOWEL = (word: string) =>
	`Short and clear, like the start of ${word}. You can hold it a moment.`
const LONG_VOWEL = (letter: string) => `Say the letter's name: ${letter}.`

/** Every sound the lessons use, in the order a grown-up records them. 34 sounds: c and k share /k/. */
export const LETTER_SOUNDS: readonly LetterSound[] = [
	{
		id: "a",
		label: "/a/",
		letters: ["a"],
		keyword: "apple",
		tip: SHORT_VOWEL("apple"),
		group: "short-vowel",
	},
	{
		id: "e",
		label: "/e/",
		letters: ["e"],
		keyword: "egg",
		tip: SHORT_VOWEL("egg"),
		group: "short-vowel",
	},
	{
		id: "i",
		label: "/i/",
		letters: ["i"],
		keyword: "igloo",
		tip: SHORT_VOWEL("igloo"),
		group: "short-vowel",
	},
	{
		id: "o",
		label: "/o/",
		letters: ["o"],
		keyword: "octopus",
		tip: SHORT_VOWEL("octopus"),
		group: "short-vowel",
	},
	{
		id: "u",
		label: "/u/",
		letters: ["u"],
		keyword: "umbrella",
		tip: SHORT_VOWEL("umbrella"),
		group: "short-vowel",
	},
	{
		id: "b",
		label: "/b/",
		letters: ["b"],
		keyword: "ball",
		tip: CLIP("b", "buh"),
		group: "consonant",
	},
	{
		id: "k",
		label: "/k/",
		letters: ["k", "c"],
		keyword: "kite and cat",
		tip: `${CLIP("k", "kuh")} One recording for both k and c.`,
		group: "consonant",
	},
	{
		id: "d",
		label: "/d/",
		letters: ["d"],
		keyword: "dog",
		tip: CLIP("d", "duh"),
		group: "consonant",
	},
	{
		id: "f",
		label: "/f/",
		letters: ["f"],
		keyword: "fish",
		tip: HOLD("f", "fff"),
		group: "consonant",
	},
	{
		id: "g",
		label: "/g/",
		letters: ["g"],
		keyword: "goat",
		tip: CLIP("g", "guh"),
		group: "consonant",
	},
	{
		id: "h",
		label: "/h/",
		letters: ["h"],
		keyword: "hat",
		tip: `A soft breath out, like fogging a mirror. Not "huh".`,
		group: "consonant",
	},
	{
		id: "j",
		label: "/j/",
		letters: ["j"],
		keyword: "jar",
		tip: CLIP("j", "juh"),
		group: "consonant",
	},
	{
		id: "l",
		label: "/l/",
		letters: ["l"],
		keyword: "leaf",
		tip: HOLD("l", "lll"),
		group: "consonant",
	},
	{
		id: "m",
		label: "/m/",
		letters: ["m"],
		keyword: "moon",
		tip: HOLD("m", "mmm"),
		group: "consonant",
	},
	{
		id: "n",
		label: "/n/",
		letters: ["n"],
		keyword: "nest",
		tip: HOLD("n", "nnn"),
		group: "consonant",
	},
	{
		id: "p",
		label: "/p/",
		letters: ["p"],
		keyword: "pig",
		tip: `${CLIP("p", "puh")} Just a puff of air.`,
		group: "consonant",
	},
	{
		id: "kw",
		label: "/kw/",
		letters: ["q"],
		keyword: "queen",
		tip: `Quick, the start of queen. Not "kwuh".`,
		group: "consonant",
	},
	{
		id: "r",
		label: "/r/",
		letters: ["r"],
		keyword: "rug",
		tip: HOLD("r", "rrr"),
		group: "consonant",
	},
	{
		id: "s",
		label: "/s/",
		letters: ["s"],
		keyword: "sun",
		tip: HOLD("s", "sss"),
		group: "consonant",
	},
	{
		id: "t",
		label: "/t/",
		letters: ["t"],
		keyword: "tree",
		tip: `${CLIP("t", "tuh")} Just a puff of air.`,
		group: "consonant",
	},
	{
		id: "v",
		label: "/v/",
		letters: ["v"],
		keyword: "van",
		tip: HOLD("v", "vvv"),
		group: "consonant",
	},
	{
		id: "w",
		label: "/w/",
		letters: ["w"],
		keyword: "web",
		tip: `Round your lips and start the word web, then stop. Not "wuh".`,
		group: "consonant",
	},
	{
		id: "ks",
		label: "/ks/",
		letters: ["x"],
		keyword: "box",
		tip: `The end of box, quick and quiet. Not the letter name "ex".`,
		group: "consonant",
	},
	{
		id: "y",
		label: "/y/",
		letters: ["y"],
		keyword: "yoyo",
		tip: `Start the word yoyo, then stop. Not "yuh".`,
		group: "consonant",
	},
	{
		id: "z",
		label: "/z/",
		letters: ["z"],
		keyword: "zigzag",
		tip: HOLD("z", "zzz"),
		group: "consonant",
	},
	{
		id: "ā",
		label: "/ā/",
		letters: ["a"],
		keyword: "cake",
		tip: LONG_VOWEL("a"),
		group: "long-vowel",
	},
	{
		id: "ē",
		label: "/ē/",
		letters: ["e"],
		keyword: "bee",
		tip: LONG_VOWEL("e"),
		group: "long-vowel",
	},
	{
		id: "ī",
		label: "/ī/",
		letters: ["i"],
		keyword: "kite",
		tip: LONG_VOWEL("i"),
		group: "long-vowel",
	},
	{
		id: "ō",
		label: "/ō/",
		letters: ["o"],
		keyword: "boat",
		tip: LONG_VOWEL("o"),
		group: "long-vowel",
	},
	{
		id: "ū",
		label: "/ū/",
		letters: ["u"],
		keyword: "cube",
		tip: LONG_VOWEL("u"),
		group: "long-vowel",
	},
	{
		id: "sh",
		label: "/sh/",
		letters: ["sh"],
		keyword: "ship",
		tip: HOLD("sh", "shhh"),
		group: "digraph",
	},
	{
		id: "ch",
		label: "/ch/",
		letters: ["ch"],
		keyword: "chin",
		tip: CLIP("ch", "chuh"),
		group: "digraph",
	},
	{
		id: "th",
		label: "/th/",
		letters: ["th"],
		keyword: "thumb",
		tip: `Tongue between your teeth and blow gently: thhh. No "uh".`,
		group: "digraph",
	},
	{
		id: "oo",
		label: "/oo/",
		letters: ["oo"],
		keyword: "zoo",
		tip: "Round your lips and hold it: ooo, like in zoo and moon.",
		group: "digraph",
	},
]

/** Other spellings of the same sound, as the lessons write them. */
const SAME_SOUND: Record<string, string> = {
	c: "k",
	ck: "k",
	q: "kw",
	qu: "kw",
	x: "ks",
	a_e: "ā",
	ai: "ā",
	ay: "ā",
	ee: "ē",
	ea: "ē",
	i_e: "ī",
	igh: "ī",
	o_e: "ō",
	oa: "ō",
	u_e: "ū",
	yoo: "ū",
}
const KNOWN = new Set(LETTER_SOUNDS.map((s) => s.id))

/**
 * The recording a sound token or letter tile plays, or undefined if it isn't one of the sounds
 * above. Held sounds ("mmm", "aaa") use the plain sound's recording.
 */
export function clipIdFor(sound: string): string | undefined {
	let s = sound.toLowerCase().trim()
	// "mmm" is a held /m/; "ee" and "oo" are other sounds, so a stretch is three or more.
	const stretched = /^([a-z])\1{2,}$/.exec(s)
	if (stretched) s = stretched[1]!
	s = SAME_SOUND[s] ?? s
	return KNOWN.has(s) ? s : undefined
}

export type SpokenPart = { text: string } | { clip: string }

/**
 * Splits a spoken line around the sound tokens that have a recording, so speech says the words
 * and the grown-up's clip plays each sound. Tokens without a recording stay in the text, for
 * speech to rewrite as it always has. With no recordings, the whole line is one text part.
 */
export function splitByClips(text: string, has: (id: string) => boolean): SpokenPart[] {
	const parts: SpokenPart[] = []
	let last = 0
	for (const m of text.matchAll(/\/([a-zāēīōū_]{1,3})\//gi)) {
		const id = clipIdFor(m[1]!)
		if (!id || !has(id)) continue
		const before = text.slice(last, m.index).trim()
		if (before) parts.push({ text: before })
		parts.push({ clip: id })
		last = m.index! + m[0].length
	}
	const rest = text.slice(last).trim()
	if (rest || !parts.length) parts.push({ text: last ? rest : text })
	return parts.filter((p) => !("text" in p) || /[\p{L}\p{N}]/u.test(p.text) || parts.length === 1)
}
