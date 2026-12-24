/**
 * First-run setup: a level from the child's age, and an optional placement check ("Where should
 * we start?") built on the course's own checks for understanding.
 *
 * The check is adaptive and runs each strand (math, phonics and reading, language) on its own, as
 * Once's Reading Check and Math Academy's diagnostic do. Each
 * strand's items run easy to hard, each one from a lesson's check, in plain words. A strand starts
 * one item below the level for the child's age, so the first try usually goes well; it moves up
 * after "Easily" and down two after a miss before anything has gone well; and it stops at the
 * child's limit: two misses in a row, a miss just above an item done easily, the top or bottom of
 * the list, or a few items. The strands take turns, so a child who tires early still has a little
 * of each. The grown-up can stop at any time, and the check stops itself at about 10 minutes.
 *
 * The result is a starting lesson per strand: the lesson after the hardest item done easily. That
 * is a little easy on purpose. Lessons below it are not skipped for good: in the level the family
 * places into they start at "developing" and the spaced review checks them (strands.ts).
 */
import {
	gradeOfLevel,
	isElementary,
	LEVEL_IDS,
	type CourseLesson,
	type LevelId,
} from "@playhouse/curriculum"
import { COURSE, courseLevelIds, type CourseIndex } from "../course/data"
import { corePlan } from "./extras"
import { planOrder } from "./plan"
import {
	behindStrands,
	compareLevels,
	STRANDS,
	strandOf,
	type PlacementStrand,
	type StrandStarts,
} from "./strands"

export type Answer = "not-yet" | "sometimes" | "easily"

export const ANSWERS: { id: Answer; label: string }[] = [
	{ id: "not-yet", label: "Not yet" },
	{ id: "sometimes", label: "Sometimes" },
	{ id: "easily", label: "Easily" },
]

export interface PlacementItem {
	id: string
	strand: PlacementStrand
	/** The course lesson whose check this comes from. Items run in course order within a strand. */
	lessonId: string
	ask: string
	lookFor: string
	/** What doing it easily shows, for the result ("counts 20 things"). */
	can: string
}

const MATH: PlacementItem[] = [
	{
		id: "count-3",
		strand: "math",
		lessonId: "k1-u02-m4",
		ask: "Put 3 small things in a row. Ask: How many are there?",
		lookFor: "Touches each one once and says 3.",
		can: "counts 3 things",
	},
	{
		id: "give-3",
		strand: "math",
		lessonId: "k1-u04-m4",
		ask: "Put about 8 small things in a pile. Ask: Can you give me 3?",
		lookFor: "Hands you 3 and stops.",
		can: "gives you 3 from a pile",
	},
	{
		id: "count-10",
		strand: "math",
		lessonId: "k1-u07-m4",
		ask: "Ask your child to count out loud to 10, then count 5 toys.",
		lookFor: "Says 1 to 10 in order and touches each toy once.",
		can: "counts to 10 and counts 5 toys",
	},
	{
		id: "numerals-5",
		strand: "math",
		lessonId: "k2-u02-l06",
		ask: "Write 0 to 5 on paper, mixed up. Point to each one and ask: What number is this?",
		lookFor: "Names each number.",
		can: "names the numbers 0 to 5",
	},
	{
		id: "count-20",
		strand: "math",
		lessonId: "k2-u06-l05",
		ask: "Put 20 small things in a line. Ask: How many?",
		lookFor: "Touches each one once and says 20.",
		can: "counts 20 things",
	},
	{
		id: "story-5",
		strand: "math",
		lessonId: "k2-u08-l06",
		ask: "Tell a little story: 2 ducks are in the pond. 1 more comes. How many ducks now?",
		lookFor: "Says 3. Fingers or toys are fine.",
		can: "solves a small adding story",
	},
	{
		id: "compare-numerals",
		strand: "math",
		lessonId: "k3-m03-l04",
		ask: "Write 4 and 6. Ask: Which number is greater?",
		lookFor: "Points to 6 and can say why, like 6 comes later when we count.",
		can: "compares two written numbers",
	},
	{
		id: "make-10",
		strand: "math",
		lessonId: "k3-m05-l06",
		ask: "Put 7 things in a row. Ask: How many more do we need to make 10?",
		lookFor: "Says 3, by counting on or just knowing.",
		can: "finds how many more make 10",
	},
	{
		id: "take-away",
		strand: "math",
		lessonId: "k3-m07-l02",
		ask: "Tell a story: 5 birds sit on a fence. 2 fly away. How many are left?",
		lookFor: "Says 3.",
		can: "solves a small take-away story",
	},
	{
		id: "tens",
		strand: "math",
		lessonId: "k3-m08-l02",
		ask: "Ask: Can you count by tens to 100?",
		lookFor: "Says 10, 20, 30 and on to 100 in order.",
		can: "counts by tens to 100",
	},
	{
		id: "teen",
		strand: "math",
		lessonId: "k3-m09-l01",
		ask: "Make a group of 10 things and put 4 more beside it. Ask: How many in all?",
		lookFor: "Says 14, counting on from 10 or just knowing.",
		can: "sees 10 and 4 more as 14",
	},
]

const PHONICS: PlacementItem[] = [
	{
		id: "clap",
		strand: "phonics",
		lessonId: "k1-u03-l1",
		ask: 'Say "monkey" and "cat". Ask your child to clap each word\'s beats.',
		lookFor: "Two claps for monkey, one for cat.",
		can: "claps the beats in words",
	},
	{
		id: "rhyme",
		strand: "phonics",
		lessonId: "k1-u04-l1",
		ask: 'Say "cat, hat". Ask: Do they rhyme? Then say "sun, cup".',
		lookFor: "Yes for cat and hat, no for sun and cup.",
		can: "hears when words rhyme",
	},
	{
		id: "letters-msat",
		strand: "phonics",
		lessonId: "k1-u05-l2",
		ask: "Write M, S, A and T on paper. Point to each one and ask: What letter is this?",
		lookFor: "Names all 4.",
		can: "names the letters M, S, A and T",
	},
	{
		id: "first-sound",
		strand: "phonics",
		lessonId: "k2-u03-l01",
		ask: 'Say "monkey", "seal" and "pig". Ask: What sound does it start with?',
		lookFor: "Says the first sound on its own for each word.",
		can: "hears the first sound in a word",
	},
	{
		id: "letter-sounds",
		strand: "phonics",
		lessonId: "k2-u04-l02",
		ask: "Write f, l, o and t. Point to each one and ask: What sound does it make?",
		lookFor: "Gives the sound, not only the name, for each.",
		can: "says the sounds of letters",
	},
	{
		id: "blend-3",
		strand: "phonics",
		lessonId: "k2-u07-l01",
		ask: "Say the sounds slowly yourself, m... a... p, and ask: What word is that? Then n... u... t.",
		lookFor: "Says map, then nut, with no pictures to help.",
		can: "blends 3 sounds into a word",
	},
	{
		id: "read-cvc",
		strand: "phonics",
		lessonId: "k3-f03-l01",
		ask: 'Write "man" and "sat" in big letters. Ask your child to read them.',
		lookFor: "Says the sounds and blends them into the words.",
		can: "reads short a words",
	},
	{
		id: "read-vowels",
		strand: "phonics",
		lessonId: "k3-f05-l02",
		ask: 'Write "tip", "hot" and "bag". Ask your child to read them.',
		lookFor: "Reads each word, with the right middle sound.",
		can: "reads words with short a, i and o",
	},
	{
		id: "read-mixed",
		strand: "phonics",
		lessonId: "k3-f08-l01",
		ask: 'Write "hug", "bed" and "fox". Ask your child to read them.',
		lookFor: "Reads all 3 without help.",
		can: "reads words with every short vowel",
	},
	{
		id: "silent-e",
		strand: "phonics",
		lessonId: "k3-f09-l02",
		ask: 'Write "cap" and "cape". Ask your child to read both.',
		lookFor: "Says cap, then cape with a long a.",
		can: "reads silent e words",
	},
	{
		id: "digraphs",
		strand: "phonics",
		lessonId: "k3-f10-l02",
		ask: 'Write "shop", "chin" and "this". Ask your child to read them.',
		lookFor: "Reads sh, ch and th as one sound each.",
		can: "reads sh, ch and th",
	},
]

const LANGUAGE: PlacementItem[] = [
	{
		id: "book-ready",
		strand: "language",
		lessonId: "k1-u01-l1",
		ask: "Hand your child a book upside down, back cover up. Ask: Can you get this book ready to read?",
		lookFor: "Turns it the right way and opens it at the front.",
		can: "gets a book ready to read",
	},
	{
		id: "who-where",
		strand: "language",
		lessonId: "k1-u03-l3",
		ask: "In a book your child knows, ask about one picture: Who is this? Where are they?",
		lookFor: "Answers both, with words or by pointing.",
		can: "answers who and where about a story",
	},
	{
		id: "first-last",
		strand: "language",
		lessonId: "k1-u07-l3",
		ask: "After a story your child knows well, ask: What happened first? What happened at the end?",
		lookFor: "Tells a first part and an end part, in order.",
		can: "tells the beginning and end of a story",
	},
	{
		id: "words-spaces",
		strand: "language",
		lessonId: "k2-u02-l04",
		ask: 'Write "I see a cat." Ask: Can you point to each word? How many words?',
		lookFor: "Points to 4 words, using the spaces.",
		can: "finds the words in a written sentence",
	},
	{
		id: "retell",
		strand: "language",
		lessonId: "k2-u04-l04",
		ask: "After a story your child has heard twice, ask them to tell it back to you.",
		lookFor: "Tells the beginning, middle and end in order.",
		can: "retells a story in order",
	},
	{
		id: "author",
		strand: "language",
		lessonId: "k2-u06-l04",
		ask: "Hold up a book. Ask: Who writes the words? Who draws the pictures?",
		lookFor: "Says the author and the illustrator, or explains it in their own words.",
		can: "knows what authors and illustrators do",
	},
	{
		id: "main-topic",
		strand: "language",
		lessonId: "k3-r03-l01",
		ask: "Say: They have long ears. They hop. They like to eat carrots. Ask: What is this mostly about?",
		lookFor: "Says rabbits, the whole topic, not one detail.",
		can: "names the main topic",
	},
	{
		id: "opinion",
		strand: "language",
		lessonId: "k3-r04-l02",
		ask: "Ask: What is your favorite book? Why do you like it?",
		lookFor: "Names a book and gives a reason, often with because.",
		can: "gives an opinion with a reason",
	},
	{
		id: "sentence-marks",
		strand: "language",
		lessonId: "k3-r06-l03",
		ask: 'Write "the cat is fat" with no capital and no period. Ask: What does this sentence need?',
		lookFor: "A capital at the start and a period at the end.",
		can: "knows a sentence needs a capital and a period",
	},
	{
		id: "opposites",
		strand: "language",
		lessonId: "k3-r08-l02",
		ask: "Ask: What is the opposite of up? Of hot? Of full?",
		lookFor: "Down, cold and empty.",
		can: "knows opposites",
	},
]

/** Every item, by strand, easy to hard. */
export const PLACEMENT: PlacementItem[] = [...MATH, ...PHONICS, ...LANGUAGE]

/** The most items one strand asks, so the whole check stays short. */
export const MAX_PER_STRAND = 5
/** The check stops itself after this long. */
export const TIME_LIMIT_MS = 10 * 60_000

/** One answer in the check. "skip" (can't try it now) ends that strand where it is. */
export interface Given {
	itemId: string
	answer: Answer | "skip"
}

/**
 * The level usually right for an age, among the levels this build has: 3 is K1, 4 is K2, 5 is K3, 6 is
 * Grade 1 and so on to 10 for Grade 5. When that grade level has no lessons yet, the highest level below it
 * that the build has (so 6 is K3 until G1 is written).
 */
export function levelForAge(age: number, index: CourseIndex = COURSE): LevelId {
	const ideal: LevelId =
		age <= 3
			? "k1"
			: age === 4
				? "k2"
				: age === 5
					? "k3"
					: LEVEL_IDS[Math.min(age - 3, LEVEL_IDS.length - 1)]!
	const have = courseLevelIds(index)
	const below = LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(ideal) + 1).filter((l) => have.includes(l))
	return below.at(-1) ?? "k1"
}

/**
 * The ages the setup screen offers, youngest first; the last one means "or older". Up to 6 while the build
 * has no grade level, then one more year for each grade level it has (7 with G1, up to 11 with G5).
 */
export function setupAges(index: CourseIndex = COURSE): number[] {
	const top = Math.max(0, ...courseLevelIds(index).map((l) => gradeOfLevel(l) ?? 0))
	return Array.from({ length: 4 + top }, (_, i) => i + 3)
}

/** The first unit of a level: K3's first math unit, `<level>-u01` for K1 and K2, a grade level's lowest-numbered unit. */
export function firstUnit(level: LevelId, index: CourseIndex = COURSE): string {
	if (isElementary(level)) {
		const units = [...(index.levels.get(level)?.units ?? [])].sort((a, b) => a.number - b.number)
		return units[0]?.id ?? `${level}-m01`
	}
	return level === "k3" ? "k3-m01" : `${level}-u01`
}

/** A strand's items that are in the course, easy to hard. */
export function strandItems(
	strand: PlacementStrand,
	items: PlacementItem[] = PLACEMENT,
	index: CourseIndex = COURSE,
): PlacementItem[] {
	return items.filter((i) => i.strand === strand && index.lessons.has(i.lessonId))
}

/** Where a strand starts: one item below the first one from `level`, so the first try usually goes well. */
export function entryIndex(
	list: PlacementItem[],
	level: LevelId,
	index: CourseIndex = COURSE,
): number {
	const first = list.findIndex((i) => {
		const lv = index.lessons.get(i.lessonId)?.level
		return lv !== undefined && compareLevels(lv, level) >= 0
	})
	return first < 0 ? Math.max(0, list.length - 1) : Math.max(0, first - 1)
}

export interface Step {
	/** Index of the item in its strand's list. */
	at: number
	pass: boolean
}

/**
 * The next item of one strand, as an index into `list`, or null when the strand is done. `steps`
 * are this strand's answers so far, in order.
 */
export function nextIndex(list: PlacementItem[], steps: Step[], entry: number): number | null {
	if (list.length === 0) return null
	if (steps.length === 0) return Math.min(entry, list.length - 1)
	if (steps.length >= MAX_PER_STRAND) return null
	const asked = new Set(steps.map((s) => s.at))
	const last = steps.at(-1)!
	const anyPass = steps.some((s) => s.pass)
	let next: number
	if (last.pass) next = last.at + 1
	else if (!anyPass) {
		// Nothing has gone well yet: step down two, to find firm ground quickly.
		if (last.at === 0) return null
		next = Math.max(0, last.at - 2)
	} else {
		// One miss above firm ground may be a slip: try one higher. Two in a row is the limit.
		if (steps.length >= 2 && !steps.at(-2)!.pass) return null
		next = last.at + 1
	}
	if (next >= list.length || asked.has(next)) return null
	return next
}

function stepsFor(list: PlacementItem[], given: Given[]): { steps: Step[]; skipped: boolean } {
	const steps: Step[] = []
	let skipped = false
	for (const g of given) {
		const at = list.findIndex((i) => i.id === g.itemId)
		if (at < 0) continue
		if (g.answer === "skip") skipped = true
		else steps.push({ at, pass: g.answer === "easily" })
	}
	return { steps, skipped }
}

/**
 * The next item to try, or null when the check is over. The strands take turns: the one with the
 * fewest answers goes next (math, then phonics, then language on a tie).
 */
export function nextItem(
	given: Given[],
	level: LevelId,
	items: PlacementItem[] = PLACEMENT,
	index: CourseIndex = COURSE,
): PlacementItem | null {
	let best: { item: PlacementItem; n: number } | null = null
	for (const { id } of STRANDS) {
		const list = strandItems(id, items, index)
		const { steps, skipped } = stepsFor(list, given)
		if (skipped) continue
		const at = nextIndex(list, steps, entryIndex(list, level, index))
		if (at === null) continue
		if (!best || steps.length < best.n) best = { item: list[at]!, n: steps.length }
	}
	return best?.item ?? null
}

/** A strand's lessons across the levels, in the order a family meets them. */
export function strandLessons(
	strand: PlacementStrand,
	index: CourseIndex = COURSE,
): CourseLesson[] {
	return LEVEL_IDS.flatMap((lv) => planOrder(lv, index).filter((l) => strandOf(l) === strand))
}

export interface StrandResult {
	strand: PlacementStrand
	/** False when nothing was tried for this strand: it starts at the beginning of each level. */
	checked: boolean
	/** The lesson this strand starts at. */
	start?: CourseLesson | undefined
	/** The hardest item done easily. */
	best?: PlacementItem
	/** How many items were tried. */
	tried: number
}

/**
 * Where one strand starts: the lesson after the hardest item done easily, or the very first lesson
 * when nothing went well. With nothing tried, the strand is not placed.
 */
export function strandResult(
	strand: PlacementStrand,
	given: Given[],
	items: PlacementItem[] = PLACEMENT,
	index: CourseIndex = COURSE,
): StrandResult {
	const list = strandItems(strand, items, index)
	const { steps } = stepsFor(list, given)
	if (steps.length === 0) return { strand, checked: false, tried: 0 }
	const lessons = strandLessons(strand, index)
	const top = Math.max(-1, ...steps.filter((s) => s.pass).map((s) => s.at))
	if (top < 0) return { strand, checked: true, start: lessons[0], tried: steps.length }
	const best = list[top]!
	const at = lessons.findIndex((l) => l.id === best.lessonId)
	const start = lessons[Math.min(at + 1, lessons.length - 1)]
	return { strand, checked: true, start, best, tried: steps.length }
}

export interface Placement {
	level: LevelId
	/** The course unit Today begins with (the first lesson still ahead in that level). */
	unitId: string
	/** A starting lesson per strand that was checked. */
	strands: StrandStarts
	results: StrandResult[]
}

/**
 * The suggestion: a start per strand, and the level in the middle of them (the lower one when two
 * strands were checked, so nobody starts too high), or `fallback` when nothing was tried.
 */
export function suggestPlacement(
	given: Given[],
	fallback: LevelId,
	items: PlacementItem[] = PLACEMENT,
	index: CourseIndex = COURSE,
): Placement {
	const results = STRANDS.map((s) => strandResult(s.id, given, items, index))
	const strands: StrandStarts = {}
	for (const r of results) if (r.start) strands[r.strand] = r.start.id
	const levels = results.flatMap((r) => (r.start ? [r.start.level] : [])).sort(compareLevels)
	const level = levels.length ? levels[Math.floor((levels.length - 1) / 2)]! : fallback
	return { level, unitId: placedUnit(level, strands, index), strands, results }
}

/** The unit of the first lesson still ahead in a level, once each strand starts where it was placed. */
export function placedUnit(
	level: LevelId,
	strands: StrandStarts,
	index: CourseIndex = COURSE,
): string {
	const plan = corePlan(level, index)
	const behind = behindStrands(plan, strands)
	return plan.find((l) => !behind.has(l.id))?.unitId ?? firstUnit(level, index)
}
