/**
 * First-run setup: a level from the child's age, and an optional placement check ("Where should
 * we start?") built on the course's own checks for understanding.
 *
 * The check is adaptive and runs each strand (math, phonics and reading, language) on its own, as
 * Once's Reading Check and Math Academy's diagnostic do. Each
 * strand's items run easy to hard, each one from a lesson's check, in plain words. A strand starts
 * one item below the level for the child's age, so the first try usually goes well; it moves up
 * after "Easily" (two at a time once two in a row went well, but never past the end of a level) and
 * down two after a miss before anything has gone well; and it stops at the child's limit: two misses
 * in a row, a grade missed just above one done easily, the top or bottom of the list, or a few
 * items. The strands take turns, so a child who tires early still has a little
 * of each. The grown-up can stop at any time, and the check stops itself after a while (checkMinutes).
 *
 * Up to Kindergarten there is an item every few lessons, and the last one of a level starts the strand
 * at the next level. In the grades there is one per grade up to Grade 7, a few tasks from across that
 * grade: doing them easily starts the strand at the next grade, and Grade 8 is the last place to start.
 *
 * The result is a starting lesson per strand: the lesson after the hardest item done easily. That
 * is a little easy on purpose. Lessons below it are not skipped for good: in the level the family
 * places into they start at "developing" and the spaced review checks them (strands.ts).
 */
import {
	gradeOfLevel,
	isElementary,
	LEVEL_IDS,
	SUBJECT_LEVELS,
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
	/** Doing it easily shows the lesson's whole level is in hand, so the strand starts at the next one. */
	wholeLevel?: true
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
		wholeLevel: true,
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
		wholeLevel: true,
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
		wholeLevel: true,
		ask: "Make a group of 10 things and put 4 more beside it. Ask: How many in all?",
		lookFor: "Says 14, counting on from 10 or just knowing.",
		can: "sees 10 and 4 more as 14",
	},
	{
		id: "grade-1-math",
		strand: "math",
		lessonId: "g1-m04-l06",
		wholeLevel: true,
		ask: "Write 8 + 7, 14 − 6 and 35 + 20. Ask your child to work out each one. Fingers and drawings are fine.",
		lookFor: "15, 8 and 55.",
		can: "adds and takes away within 20, and adds tens",
	},
	{
		id: "grade-2-math",
		strand: "math",
		lessonId: "g2-m05-l06",
		wholeLevel: true,
		ask: "Write 47 + 38, 82 − 45 and 326 + 258. Ask your child to work them out on paper.",
		lookFor: "85, 37 and 584.",
		can: "adds and subtracts bigger numbers",
	},
	{
		id: "grade-3-math",
		strand: "math",
		lessonId: "g3-m06-l06",
		wholeLevel: true,
		ask: "Write 7 × 8 and 54 ÷ 6 for your child to work out. Then ask: Which is more, 3/4 of a pizza or 3/8 of the same pizza? How do you know?",
		lookFor: "56 and 9. Then 3/4, because fourths are bigger pieces than eighths.",
		can: "multiplies and divides whole numbers and compares fractions with the same numerator",
	},
	{
		id: "grade-4-math",
		strand: "math",
		lessonId: "g4-m08-l06",
		wholeLevel: true,
		ask: "Write 36 × 24, 745 ÷ 5 and 3/8 + 2/8. Ask your child to work them out on paper.",
		lookFor: "864, 149 and 5/8.",
		can: "multiplies and divides whole numbers and adds fractions with the same denominator",
	},
	{
		id: "grade-5-math",
		strand: "math",
		lessonId: "g5-m07-l06",
		wholeLevel: true,
		ask: "Write 2/3 + 1/4, 3.6 × 0.5 and 1/2 ÷ 4. Ask your child to work them out on paper.",
		lookFor: "11/12, 1.8 and 1/8.",
		can: "works with fractions and decimals",
	},
	{
		id: "grade-6-math",
		strand: "math",
		lessonId: "g6-m09-l06",
		wholeLevel: true,
		ask: "Ask: 3 notebooks cost $12, so what do 7 cost? What is 25% of 80? Which is greater, −3 or −7? If 5x = 45, what is x?",
		lookFor: "$28, 20, −3 and 9.",
		can: "works with ratios, percents and negative numbers",
	},
	{
		id: "grade-7-math",
		strand: "math",
		lessonId: "g7-m06-l06",
		wholeLevel: true,
		ask: "Write −8 + 3 and −6 × −4 for your child to work out. Then: Solve 2x + 5 = 17. A $40 jacket is 15% off, so what does it cost now?",
		lookFor: "−5, 24, x = 6 and $34.",
		can: "solves equations and works with negative numbers and percents",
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
		wholeLevel: true,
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
		wholeLevel: true,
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
		can: "reads words with short u, e and o",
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
		wholeLevel: true,
		ask: 'Write "shop", "chin" and "this". Ask your child to read them.',
		lookFor: "Reads sh, ch and th as one sound each.",
		can: "reads sh, ch and th",
	},
	{
		id: "grade-1-reading",
		strand: "phonics",
		lessonId: "g1-f02-l06",
		wholeLevel: true,
		ask: 'Write "rain", "stone", "basket" and "jumped". Ask your child to read them.',
		lookFor: "Reads all 4 without help.",
		can: "reads long vowel words and two-part words",
	},
	{
		id: "grade-2-reading",
		strand: "phonics",
		lessonId: "g2-f02-l06",
		wholeLevel: true,
		ask: 'Write "cloudy", "unhappy", "careless" and "because". Ask your child to read them.',
		lookFor: "Reads all 4 without help.",
		can: "reads words with beginnings and endings added",
	},
	{
		id: "grade-3-reading",
		strand: "phonics",
		lessonId: "g3-f01-l07",
		wholeLevel: true,
		ask: 'Write "comfortable", "misunderstand" and "neighborhood". Ask your child to read them.',
		lookFor: "Reads all 3, working through the parts if they need to.",
		can: "reads long words part by part",
	},
	{
		id: "grade-4-reading",
		strand: "phonics",
		lessonId: "g4-f01-l06",
		wholeLevel: true,
		ask: 'Write "transportation", "misinterpret" and "autograph". Ask your child to read them.',
		lookFor: "Reads all 3 without much help.",
		can: "reads long words with ease",
	},
	{
		id: "grade-5-reading",
		strand: "phonics",
		lessonId: "g5-f01-l06",
		wholeLevel: true,
		ask: 'Write "photosynthesis", "circumference" and "unpredictable". Ask your child to read them.',
		lookFor: "Reads all 3 without much help.",
		can: "reads the long words in science and math books",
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
		wholeLevel: true,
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
		wholeLevel: true,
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
		can: "spots the missing capital and period in a statement",
	},
	{
		id: "opposites",
		strand: "language",
		lessonId: "k3-r08-l02",
		wholeLevel: true,
		ask: "Ask: What is the opposite of up? Of hot? Of full?",
		lookFor: "Down, cold and empty.",
		can: "knows opposites",
	},
	{
		id: "grade-1-language",
		strand: "language",
		lessonId: "g1-w01-l06",
		wholeLevel: true,
		ask: "Ask your child to write 2 or 3 sentences about a pet or a toy, and why they like it.",
		lookFor:
			"Real sentences on one topic, with a capital to start, a mark at the end and a reason. Spelling by sound is fine.",
		can: "writes a few sentences on one topic",
	},
	{
		id: "grade-2-language",
		strand: "language",
		lessonId: "g2-r01-l07",
		wholeLevel: true,
		ask: `Write this for your child to read: "Mia's kite was stuck in a tree. She shook the branch, but it did not move. So she went to get her tall brother." Ask: What was the problem? What did Mia do about it?`,
		lookFor: "The kite was stuck. She shook the branch, then went for her brother.",
		can: "reads a short story and explains it",
	},
	{
		id: "grade-3-language",
		strand: "language",
		lessonId: "g3-r01-l07",
		wholeLevel: true,
		ask: 'Write this for your child to read: "Rosa looked at the dry dirt around the plant, and then at the empty watering can. We had better hurry, she thought." Ask: What does Rosa need to do? Which words tell you?',
		lookFor: "Get water for the plant. The clues are the dry dirt and the empty can.",
		can: "works out what a story doesn't say, and points to the clues",
	},
	{
		id: "grade-4-language",
		strand: "language",
		lessonId: "g4-r01-l07",
		wholeLevel: true,
		ask: 'Write this for your child to read: "Sam practiced the song every night for a month. On stage, his heart was a drum. Then his fingers found every note." Ask: What does "his heart was a drum" mean? What does this story teach?',
		lookFor: "His heart was beating hard because he was nervous or excited. Practice pays off.",
		can: "explains a comparison and a story's message",
	},
	{
		id: "grade-5-language",
		strand: "language",
		lessonId: "g5-w01-l06",
		wholeLevel: true,
		ask: "Ask your child to write one paragraph: Should kids have homework?",
		lookFor:
			"Says what they think, gives at least 2 reasons with an example or fact, and ends with a closing sentence.",
		can: "writes an opinion with good reasons",
	},
	{
		id: "grade-6-language",
		strand: "language",
		lessonId: "g6-r02-l08",
		wholeLevel: true,
		ask: "Find a short news story for your child to read. Ask: What is the main point? Which details back it up? What does the writer seem to think?",
		lookFor:
			"Says the main point in their own words, finds 2 details, and backs up what they say about the writer with words from the story.",
		can: "finds a writer's main point and how they back it up",
	},
	{
		id: "grade-7-language",
		strand: "language",
		lessonId: "g7-w01-l07",
		wholeLevel: true,
		ask: "Ask your child to write one paragraph asking for a later bedtime. Then ask them to add the best reason against it, and answer it.",
		lookFor: "A clear claim, reasons with facts or examples, and a fair answer to the other side.",
		can: "argues a point and answers the other side",
	},
]

/** Every item, by strand, easy to hard. */
export const PLACEMENT: PlacementItem[] = [...MATH, ...PHONICS, ...LANGUAGE]

/** The most items one strand asks, so the whole check stays short. */
export const MAX_PER_STRAND = 5
/** A few more while every one goes easily, so a child two years ahead is found too. */
export const MAX_ALL_EASY = 7
/** The check stops itself after this many minutes: longer in the grades, where children write and work on paper. */
export const checkMinutes = (level: LevelId): number => (isElementary(level) ? 25 : 10)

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

/** The item stands for a whole grade, not for a few lessons. */
const isGrade = (item: PlacementItem): boolean => /^g\d/.test(item.lessonId)

/**
 * The next item of one strand, as an index into `list`, or null when the strand is done. `steps`
 * are this strand's answers so far, in order.
 */
export function nextIndex(list: PlacementItem[], steps: Step[], entry: number): number | null {
	if (list.length === 0) return null
	if (steps.length === 0) return Math.min(entry, list.length - 1)
	const allPass = steps.every((s) => s.pass)
	if (steps.length >= (allPass ? MAX_ALL_EASY : MAX_PER_STRAND)) return null
	const asked = new Set(steps.map((s) => s.at))
	const last = steps.at(-1)!
	const anyPass = steps.some((s) => s.pass)
	let next: number
	if (last.pass) {
		next = last.at + 1
		if (allPass && steps.length >= 2 && list[next + 1] && !list[next]!.wholeLevel) next++
	} else if (!anyPass) {
		// Nothing has gone well yet: step down two, to find firm ground quickly.
		if (last.at === 0) return null
		next = Math.max(0, last.at - 2)
	} else {
		// Two misses in a row is the limit.
		if (!steps.at(-2)!.pass) return null
		if (!asked.has(last.at - 1)) next = last.at - 1
		// A grade not in hand is the place to start, whatever else goes well above it.
		else if (isGrade(list[last.at]!)) return null
		// One miss above firm ground may be a slip: try one higher.
		else next = last.at + 1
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
	/** The lesson this strand starts at. None when the course has nothing left to teach in it. */
	start?: CourseLesson | undefined
	/** The hardest item done easily. */
	best?: PlacementItem
	/** How many items were tried. */
	tried: number
}

/**
 * Where one strand starts: the lesson after the hardest item done easily (the next level, for an item
 * that covers a whole one), or the very first lesson when nothing went well. With nothing tried, the strand is not placed.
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
	const from = lessons.find((l) => l.id === best.lessonId)!
	const start = best.wholeLevel
		? lessons.find((l) => compareLevels(l.level, from.level) > 0)
		: lessons[lessons.indexOf(from) + 1]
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
 * The level for a set of starts. From Kindergarten on each subject can come from a grade of its own, so
 * the level stays the usual one for the child (`usual`) while any subject is there, or some are above it
 * and some below: a child a year behind in reading only still has their own grade's math, science and
 * history. Otherwise it is the nearest level that has a start. Before Kindergarten a level is one plan,
 * so it is the one in the middle (the lower of two, so nobody starts too high).
 */
function levelFor(starts: LevelId[], usual: LevelId): LevelId {
	const levels = [...starts].sort(compareLevels)
	const [low, high] = [levels[0], levels.at(-1)]
	if (!low || !high) return usual
	if (!SUBJECT_LEVELS.includes(usual) || !SUBJECT_LEVELS.includes(high))
		return levels[Math.floor((levels.length - 1) / 2)]!
	if (compareLevels(high, usual) < 0) return high
	return compareLevels(low, usual) > 0 ? low : usual
}

/**
 * Phonics ends before the last grades. A child whose books and writing are past its last grade, and who
 * stumbled only on that grade's long words, doesn't go back years of English for them.
 */
function pastPhonics(results: StrandResult[], index: CourseIndex): StrandResult[] {
	const last = strandLessons("phonics", index).at(-1)?.level
	const language = results.find((r) => r.strand === "language")?.start?.level
	if (!last || !language || compareLevels(language, last) <= 0) return results
	return results.map((r) =>
		r.strand === "phonics" && r.start?.level === last ? { ...r, start: undefined } : r,
	)
}

/** The suggestion: a start per strand and the level for them, or `fallback` when nothing was tried. */
export function suggestPlacement(
	given: Given[],
	fallback: LevelId,
	items: PlacementItem[] = PLACEMENT,
	index: CourseIndex = COURSE,
): Placement {
	const results = pastPhonics(
		STRANDS.map((s) => strandResult(s.id, given, items, index)),
		index,
	)
	const strands: StrandStarts = {}
	for (const r of results) if (r.start) strands[r.strand] = r.start.id
	const level = levelFor(
		results.flatMap((r) => (r.start ? [r.start.level] : [])),
		fallback,
	)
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
