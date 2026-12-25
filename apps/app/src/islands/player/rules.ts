/**
 * The lesson player's rules, as plain functions (docs/research/screen-and-lesson-design.md): how
 * many choices a level shows, which screens are scored, the hint ladder's words, the praise, the
 * calm "All done" screen every lesson ends on, and what is said aloud on each screen. The player
 * (ScreenPlayerPage.ts) and its screens (one file per kind) use these; tests use them too.
 */
import {
	EQUATION_WORDS,
	equationResult,
	type CourseLesson,
	type LevelId,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { isSpoken, SPOKEN_HINTS } from "../../engine/saymark"
import { captionOf, visualLabel } from "../shared/Pic"
import { spellWithTiles } from "../../engine/phonics"
import { soundsParentCard, soundTokens } from "../../engine/sounds"

/** Research sizes live in @playhouse/ui so every child-facing surface shares them. */
export { CHILD_FONT_PX, TAP_PX } from "@playhouse/ui/sizes"
/** Most answer choices at once. The grade levels may show one more from Grade 3. */
export const MAX_CHOICES: Record<LevelId, number> = {
	k1: 2,
	k2: 4,
	k3: 5,
	g1: 5,
	g2: 5,
	g3: 6,
	g4: 6,
	g5: 6,
	g6: 6,
	g7: 6,
	g8: 6,
}

/** Screens the app scores (the rest are shown, heard or made, and not marked right or wrong). */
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
	"equation",
	"number-line",
	"model",
	"place",
	"program",
	"debug",
	"teach-robot",
	"next-word",
])

export function isScored(s: Screen): boolean {
	if (s.type === "read-word")
		return Array.isArray(s.options) && s.options.length > 0 && s.answer !== undefined
	return SCORED.has(s.type)
}

export const DEFAULT_PRAISE: Partial<Record<Screen["type"], string>> = {
	choose: "You looked carefully and found it!",
	count: "You touched each one and counted!",
	flash: "You saw how many at a glance!",
	sort: "You looked at each one and sorted it!",
	build: "You put in just the right number!",
	order: "You put them in order, one at a time!",
	pattern: "You found the part that repeats!",
	blend: "You put the sounds together into a word!",
	"build-word": "You listened for each sound and built the word!",
	"read-word": "You sounded out the word!",
	equation: "You worked out the number that fits!",
	"number-line": "You counted along the line!",
	model: "You showed it with a model!",
	place: "You moved it to just the right spot!",
	program: "Your plan worked, one step at a time!",
	debug: "You found the bug!",
	"teach-robot": "You taught the robot with examples!",
	"next-word": "You guessed the next word from the words before it!",
}

/** The same for Grade 4 and up, in words that don't sound like a younger child's. */
const OLDER_PRAISE: Partial<Record<Screen["type"], string>> = {
	choose: "Yes, that's the one.",
	count: "Yes, you counted them all.",
	flash: "Yes, you saw how many without counting.",
	sort: "Yes, every one is in the right group.",
	build: "Yes, that's the right amount.",
	order: "Yes, that's the right order.",
	pattern: "Yes, you found the rule.",
	equation: "Yes, that's the number that fits.",
	"number-line": "Yes, that's the right spot on the line.",
	model: "Yes, your model shows it.",
	place: "Yes, that's where it goes.",
	program: "Your program worked.",
	debug: "You found the bug.",
	"teach-robot": "The robot learned from your examples.",
	"next-word": "Yes, that word fits.",
}

/** Grade 1 is 1, Grade 8 is 8; Kindergarten and younger are 0. */
export const gradeOf = (level: LevelId): number =>
	level.startsWith("g") ? Number(level.slice(1)) : 0

/** What a right answer hears when the screen has no line of its own. */
export const praiseFor = (level: LevelId, type: Screen["type"]): string =>
	(gradeOf(level) >= 4 ? OLDER_PRAISE[type] : undefined) ?? DEFAULT_PRAISE[type] ?? "You did it!"

/** What the robot says after a next-word screen, unless the screen gives its own line. */
export const NEXT_WORD_ROBOT =
	"Computers that talk guess the next word like you just did, and they can be wrong, so we check."

/**
 * The hint ladder's first two steps when the lesson gives none (docs/socratic-teaching.md section 3):
 * each one a smaller question that points at the step that went wrong, never the answer. The third
 * step shows the answer and she taps it herself. No step voices a letter sound (speech can't).
 */
export const NARROW_HINTS: Partial<Record<Screen["type"], [string, string]>> = {
	choose: ["Look at each one again. Which one fits?", "Let's make it easier. Which of these two?"],
	count: [
		"Let's touch each one as we count. Ready?",
		"Count again, one touch for each. The last number you say is how many.",
	],
	flash: [
		"Tap Show me again. Look for a group you know.",
		"Let's make it easier. Which of these two?",
	],
	sort: ["Look at this one. What is it like?", "Look at the boxes. Which one is the same kind?"],
	build: ["Count what you put in, one at a time.", "Fill each square with the yellow dashes."],
	order: ["Which one comes first?", "Let's make it easier. Look at just these."],
	pattern: ["Say the pattern out loud. What repeats?", "Let's make it easier. Which of these two?"],
	blend: [
		"Listen to the grown-up say the sounds, then say them fast.",
		"Let's make it easier. Which of these two?",
	],
	"build-word": [
		"Say the word slowly. What do you hear first?",
		"Let's make it easier. Look at just these letters.",
	],
	"read-word": [
		"Point under each letter and say it slowly.",
		"Let's make it easier. Which of these two?",
	],
	equation: ["Count the pictures together.", "Let's make it easier. Which of these two?"],
	"number-line": [
		"Count along the line from the start.",
		"Let's make it easier. Which of these two?",
	],
	model: [
		"Say what the question asks for, then look at what you made.",
		"Count the parts out loud.",
	],
	place: ["Listen again. Where does it go?", "Look for the spot with the yellow dashes."],
	program: [
		"Put your finger on the start. Which way is the goal?",
		"Look at the squares with yellow dashes. Follow them.",
	],
	debug: [
		"Say each step out loud, one at a time. Which one is wrong?",
		"Let's make it easier. Is it one of these two?",
	],
	"teach-robot": [
		"Look again. Is it the same kind of thing?",
		"Look at the box with yellow dashes.",
	],
	"next-word": [
		"Say the line with me. What word comes at the end?",
		"Let's make it easier. Which of these two?",
	],
	"say-aloud": [SPOKEN_HINTS[0], SPOKEN_HINTS[1]],
}

/** Speakable sounds for letters, so "c" is said as a sound and not a letter name. */
const SOUNDS: Record<string, string> = {
	a: "ah",
	b: "buh",
	c: "kuh",
	d: "duh",
	e: "eh",
	f: "fff",
	g: "guh",
	h: "hhh",
	i: "ih",
	j: "juh",
	k: "kuh",
	l: "lll",
	m: "mmm",
	n: "nnn",
	o: "aw",
	p: "puh",
	q: "kwuh",
	r: "rrr",
	s: "sss",
	t: "tuh",
	u: "uh",
	v: "vvv",
	w: "wuh",
	x: "ks",
	y: "yuh",
	z: "zzz",
	sh: "shhh",
	ch: "chuh",
	th: "thh",
	ck: "kuh",
}
export function soundOf(part: string): string {
	return SOUNDS[part.toLowerCase()] ?? part
}

/** Every lesson ends on a calm "All done" screen with an off-screen activity. */
export function withDone(screens: Screen[], lesson: Pick<CourseLesson, "checks">): Screen[] {
	if (screens.at(-1)?.type === "done") return screens
	const off = lesson.checks[0]?.prompt
	return [
		...screens,
		{
			type: "done",
			say: "All done!",
			offscreen: off ?? "Tell a grown-up one thing you did today.",
		},
	]
}

/** Keep the right answers and the first wrong ones, up to the level's limit, in their order. */
export function capChoices(n: number, correct: number[], max: number): number[] {
	const keep = new Set(correct)
	for (let i = 0; i < n && keep.size < Math.max(max, correct.length); i++) keep.add(i)
	return [...keep].filter((i) => i >= 0 && i < n).sort((a, b) => a - b)
}

export interface PlayerSettings {
	rate: number
	sound: boolean
	name: string
	reduceMotion?: boolean
	/** "How do you know?" cards for the grown-up after some right answers (on unless false). */
	askWhy?: boolean
	/** The "Questions for you" button in the top bar (on unless false). */
	questions?: boolean | undefined
	/** Training-wheel colours for new letter groups on reading screens (on unless false). */
	letterCues?: boolean | undefined
	/** The "keep your voice on" line on blending screens, started by the grown-up's tap (off unless true). */
	voiceMeter?: boolean | undefined
}

/** One screen of a kind: `Of<"count">`. */
export type Of<T extends Screen["type"]> = Extract<Screen, { type: T }>

/** Cells of a 3 x 3 grid that a die's dots sit in, for 1 to 6. */
export const DICE_CELLS: Record<number, number[]> = {
	1: [4],
	2: [0, 8],
	3: [0, 4, 8],
	4: [0, 2, 6, 8],
	5: [0, 2, 4, 6, 8],
	6: [0, 2, 3, 5, 6, 8],
}

/** Columns for an array of n when the screen doesn't say: the smallest factor at or above the square root (12 is 3 rows of 4). */
export function arrayColumns(n: number): number {
	for (let c = Math.ceil(Math.sqrt(n)); c < n; c++) if (n % c === 0) return c
	return Math.max(1, n)
}

/** Dice for a count: one die up to 6, then two (8 is 6 and 2), so each group is a pattern she can see at a glance. */
export function diceGroups(n: number): number[] {
	const out: number[] = []
	for (let left = n; left > 0; left -= Math.min(6, left)) out.push(Math.min(6, left))
	return out
}

/** Number options, with the answer added if the source left it out. */
export const withAnswer = (ns: ReadonlyArray<number>, answer: number): number[] =>
	ns.includes(answer) ? [...ns] : [...ns, answer].sort((a, b) => a - b)

/** The most ticks in one row of a number line on a narrow phone: fewer when the numbers are long. */
export const lineRowMax = (nums: ReadonlyArray<number>): number => {
	const widest = Math.max(...nums.map((n) => String(n).length * 10 + (n >= 1000 ? 5 : 0)))
	return Math.min(11, Math.floor(290 / (widest + 6)))
}

/** A question that is answered by ear: rhymes, first and last sounds, claps in a word. */
const BY_EAR =
	/rhym|(start|begin|end)s? (with|like)|\bhas \/[a-z]+\/|\b(has|with) (one|two|three|\d) (claps?|beats?|syllables?)\b/i

/**
 * The names of the pictures in a question answered by ear. A child who takes the mop for a broom would
 * miss a sound they hear perfectly, so the names are said after the question. None when the question
 * says them itself, or when an option isn't a picture.
 */
export function namesToSay(screen: Screen): string[] {
	if (screen.type !== "choose" || !BY_EAR.test(screen.say)) return []
	if (!screen.options.every((o) => o.picture && !o.text)) return []
	const names = screen.options.map((o) => visualLabel(o))
	const said = screen.say.toLowerCase()
	return names.every((n) => said.includes(n.toLowerCase())) ? [] : names
}

/** Names as sentences of their own, so speech leaves a gap between them. */
const sentences = (names: ReadonlyArray<string>) =>
	names
		.map((n) => `${n[0]!.toUpperCase()}${n.slice(1)}${/[.!?]["”']?$/.test(n) ? "" : "."}`)
		.join(" ")

/** Levels whose children can't be expected to read a choice yet. */
const READ_TO: ReadonlySet<string> = new Set(["k1", "k2", "k3", "g1"])
/** Questions that are themselves about reading or writing the choices: hearing them would answer them. */
const READING_TASK =
	/\b(reads?|reading|sentences?|capital|period|question mark|spell(s|ed|ing)?|written)\b/i

/**
 * Choices in words, read to a child who can't read them yet: "Help pick them up. Eat one. Walk away."
 * None when a choice is only a picture, a number or a single word to read, or when the question says
 * them itself. A screen's own `aloud` decides otherwise. An order screen gives its items in the order they are shown, never the right one.
 */
export function choicesToRead(
	screen: Screen,
	level: string,
	shown?: ReadonlyArray<number>,
): string[] {
	if (screen.aloud === false) return []
	if (!screen.aloud && (!READ_TO.has(level) || READING_TASK.test(screen.say))) return []
	const all: ReadonlyArray<Visual> =
		screen.type === "choose" || screen.type === "next-word"
			? screen.options
			: screen.type === "order" && shown
				? screen.items
				: []
	const visuals = shown ? shown.flatMap((i) => all[i] ?? []) : all
	const words = visuals.map((v) => v.text?.trim() ?? "")
	if (!words.length || !words.every((w) => /[a-z]{2}/i.test(w) && !w.includes("|"))) return []
	// "Dads hat" and "Dad's hat" sound the same
	const heard = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, "")))
	if (heard.size < words.length) return []
	const needed =
		screen.aloud || visuals.some((v, i) => captionOf(v) !== undefined || /\s/.test(words[i]!))
	const said = screen.say.toLowerCase()
	return needed && !words.every((w) => said.includes(w.toLowerCase())) ? words : []
}

/**
 * The names on the boxes of a sort, or on a robot's two groups, for a child who can't read them:
 * "Characters", "Setting". The things to sort say their own names when they are touched.
 */
export function boxesToRead(screen: Screen, level: string): string[] {
	if (!READ_TO.has(level)) return []
	const boxes: ReadonlyArray<Visual> =
		screen.type === "sort" ? screen.bins : screen.type === "teach-robot" ? screen.groups : []
	const names = boxes.map((v) => v.text?.trim() ?? "")
	if (!names.length || !names.every((name) => /[a-z]{2}/i.test(name))) return []
	const said = screen.say.toLowerCase()
	return names.every((name) => said.includes(name.toLowerCase())) ? [] : names
}

/** A line with the choices read out after it. */
export const withChoices = (line: string, choices: ReadonlyArray<string>) =>
	choices.length ? `${line} ${sentences(choices)}` : line

/** An equation in words: "6 equals 4 plus what", and with the number in it once it is found. */
export function equationWords(screen: Of<"equation">, solved: boolean): string {
	const said = (slot: "a" | "b" | "result") =>
		slot === (screen.unknown ?? "result") && !solved
			? "what"
			: String(slot === "result" ? equationResult(screen) : screen[slot])
	// "plus", "take away", "times", "divided by"
	const sum = [said("a"), EQUATION_WORDS[screen.op], said("b")].join(" ")
	return screen.resultFirst ? `${said("result")} equals ${sum}` : `${sum} equals ${said("result")}`
}

const NUMBER_WORDS =
	"zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
		" ",
	)

/** Whether an equation screen's own line already says every number the child is given. */
function saysItsNumbers(screen: Of<"equation">): boolean {
	const line = screen.say.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1")
	const heard = new Set<string>(line.match(/[a-z]+|\d+/g) ?? [])
	return (["a", "b", "result"] as const)
		.filter((slot) => slot !== (screen.unknown ?? "result"))
		.map((slot) => (slot === "result" ? equationResult(screen) : screen[slot]))
		.every((n) => heard.has(String(n)) || heard.has(NUMBER_WORDS[n] ?? ""))
}

/**
 * A screen's line as it is written. "Listen: Where is the cat?" with the end marks to choose from
 * leaves its own mark out, or a child could match it instead of hearing it.
 */
export function writtenLine(screen: Screen): string {
	const marks =
		screen.type === "choose" && screen.options.every((v) => /^[.?!]$/.test(v.text?.trim() ?? ""))
	return marks && /\bListen: /.test(screen.say) ? screen.say.replace(/[.?!]$/, " __") : screen.say
}

/** What a screen says aloud: a story page's line, the done screen's goodbye, a build-word's word. */
export function spokenLine(screen: Screen, page: number): string {
	if (screen.type === "story") return screen.pages[page]?.say ?? screen.say
	if (screen.type === "done")
		return `${screen.say} ${screen.offscreen ? `Now, away from the screen: ${screen.offscreen}` : ""}`
	if (screen.type === "build-word" && !new RegExp(`\\b${screen.word}\\b`, "i").test(screen.say))
		return `${screen.say} The word is ${screen.word}.`
	if (screen.type === "equation" && !saysItsNumbers(screen)) {
		const words = equationWords(screen, false)
		return `${screen.say} ${words[0]!.toUpperCase()}${words.slice(1)}?`
	}
	const names = namesToSay(screen)
	if (names.length > 0) return `${screen.say} ${sentences(names)}`
	return screen.say
}

/** What was tapped, said back: "That's 7." for a number or a thing, "You picked: went to the park." for a phrase. */
const heardBack = (label: string) =>
	/[.!?]["”']?$/.test(label)
		? `You picked: ${label} `
		: /[a-z]{2}\S* +\S*[a-z]{2}/i.test(label) && !/^(an?|the|all) |\. /.test(label)
			? `You picked: ${label}. `
			: `That's ${label}. `

/** A step of the hint ladder, said after a wrong try: "That's <label>." then a smaller question. */
export function ladderLine(screen: Screen, step: number, label?: string, lead?: string): string {
	const h = screen.hints ?? []
	// "It is a part of your neck" is about the right one, not about what was just tapped.
	const clue = !lead && label && /^(It|They|This|These|That|He|She)\b/.test(h[step - 1] ?? "")
	const heard = `${lead ? `${lead} ` : label ? heardBack(label) : ""}${clue ? "Here's a clue for the right one. " : ""}`
	const names = namesToSay(screen)
	// By ear, the narrower question is to listen again, not to look again.
	const narrow =
		names.length > 0
			? [`Say each name out loud and listen. ${sentences(names)}`]
			: NARROW_HINTS[screen.type]
	if (step === 1) return `${heard}${h[0] ?? narrow?.[0] ?? `Let's try again. ${screen.say}`}`
	if (step === 2) return `${heard}${h[1] ?? narrow?.[1] ?? "Let's make it easier."}`
	return h[2] ?? (isSpoken(screen) ? SPOKEN_HINTS[2] : "Here it is. You tap it.")
}

/** Blend and build-word screens: speech never voices their separate sounds (engine/sounds.ts). */
export const isSoundScreen = (screen: Screen) =>
	screen.type === "blend" || screen.type === "build-word"

/** Letters that make one sound together, so split over two tiles neither tile is a sound. */
const TEAMS = new Set(["sh", "ch", "th", "wh", "ck", "ng", "ph", "qu", "kn", "wr", "mb", "gh"])
const VOWEL = /^[aeiou]$/

/**
 * Whether each tile of a word stands for its own usual sound, as in "cat" and "sh-i-p". Not in "bike",
 * "pie", "book" or "explain": reading those tile by tile would teach /e/ at the end of bike.
 */
export function tilesAreSounds(tiles: readonly string[]): boolean {
	if (tiles.filter((t) => VOWEL.test(t)).length !== 1 || VOWEL.test(tiles.at(-1) ?? ""))
		return false
	if (tiles.some((t, i) => (t.length > 1 && !TEAMS.has(t)) || (t === "y" && i > 0))) return false
	for (let i = 1; i < tiles.length; i++) {
		const [a, b] = [tiles[i - 1]!, tiles[i]!]
		if (TEAMS.has(a + b) || a === b || (VOWEL.test(a) && /^[rwy]/.test(b))) return false
	}
	return !/ild|ind|old|olt|ost|alk|all/.test(tiles.join(""))
}

/** Tiles whose sound is written another way. */
const SAID_AS: Readonly<Record<string, string>> = { x: "ks", ck: "k", ph: "f", wh: "w" }

/** The tiles that spell a build-word screen's word, when each is a sound to say; else none. */
function tileSounds(word: string, letters: readonly string[]): string[] {
	const tiles = letters.length
		? (spellWithTiles(word, letters) ?? []).map((i) => letters[i]!)
		: word.split("")
	if (!tilesAreSounds(tiles)) return []
	return tiles.map((t, i) =>
		t === "c" ? (/^[eiy]/.test(tiles[i + 1] ?? "") ? "s" : "k") : (SAID_AS[t] ?? t),
	)
}

/** The sounds a grown-up models on a blend or build-word screen, from the prompt, the parts or the tiles. */
export function soundCardFor(
	screen: Screen,
	clipFor: (sound: string) => string | undefined,
): string | undefined {
	const fromSay = soundTokens(screen.say)
	const sounds = fromSay.length
		? fromSay
		: screen.type === "blend"
			? screen.parts
			: screen.type === "build-word"
				? tileSounds(screen.word, screen.letters)
				: []
	return sounds.length
		? soundsParentCard(
				sounds,
				sounds.map((s) => clipFor(s) !== undefined),
			)
		: undefined
}
