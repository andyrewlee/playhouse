import type { CourseLesson, PlayRound } from "@playhouse/curriculum"

/**
 * Rounds for lessons with only a few questions a game can ask, most of them the very first: more of what
 * the lesson teaches, where no practice game asks it. A child of three who has only just begun a game
 * shouldn't be at its end.
 */

type Pick = Extract<PlayRound, { aim: "pick" }>
/** The first picture is the right one; the game puts them where it likes. */
const pick = (say: string, right: string, ...others: readonly string[]): Pick => ({
	aim: "pick",
	say,
	choices: [right, ...others].map((picture) => ({ picture })),
	answer: 0,
})

const twin = (picture: string, other: string): Pick => ({
	...pick("Find its twin.", picture, other),
	show: { picture },
})
const TWINS = [
	twin("cat", "fish"),
	twin("ball", "hat"),
	twin("car", "tree"),
	twin("duck", "pig"),
	twin("cup", "shoe"),
	twin("banana", "strawberry"),
]

const SOUNDS = [
	pick("Woof, woof! Who says that?", "dog", "cat"),
	pick("Moo, moo! Who says that?", "cow", "duck"),
	pick("Quack, quack! Who says that?", "duck", "pig"),
	pick("Meow, meow! Who says that?", "cat", "cow"),
	pick("Oink, oink! Who says that?", "pig", "dog"),
	pick("Buzz, buzz! Who says that?", "bee", "frog"),
	pick("Baa, baa! Who says that?", "sheep", "owl"),
]

const WHO_AND_WHERE = [
	pick("Where does a bird sleep?", "nest", "car"),
	pick("Where does a fish swim?", "lake", "tree"),
	pick("Where do you sleep?", "bed", "pot"),
	pick("Where does a cow live?", "farm", "nest"),
	pick("Who lives in a hive?", "bee", "cow"),
	pick("Who lives in a web?", "spider", "duck"),
	pick("Who swims in the sea?", "whale", "hen"),
]

const BOOKS = [
	pick("Which one has pages?", "book", "cup"),
	pick("Which one tells a story?", "book", "shoe"),
	pick("Story time! What do we need?", "book", "umbrella"),
	pick("Who can read to you?", "grandma", "banana"),
]

const asks = (say: string, right: string, ...others: readonly string[]): Pick => ({
	aim: "pick",
	say,
	choices: [right, ...others].map((text) => ({ text })),
	answer: 0,
})
const QUESTION_WORDS = [
	asks("You want to know the place. Which word starts your question?", "Where", "Who", "When"),
	asks("You want to know the person. Which word starts your question?", "Who", "Where", "Why"),
	asks("You want to know the time. Which word starts your question?", "When", "Who", "Where"),
	asks("You want to know the reason. Which word starts your question?", "Why", "When", "Who"),
	asks("The answer is: in the barn. Which word asked for it?", "Where", "Who", "Why"),
	asks("The answer is: Grandpa. Which word asked for it?", "Who", "When", "Where"),
]

const RIGHT_THERE = "Right there"
const CLUES = "Put clues together"
const where = (story: string, ask: string, right: string): Pick =>
	asks(
		`"${story}" ${ask} Is the answer right there, or do you put clues together?`,
		right,
		right === CLUES ? RIGHT_THERE : CLUES,
	)
const PROOF = [
	where("Mia took her umbrella and her boots.", "What is the weather?", CLUES),
	where("Mia took her red umbrella.", "What color is it?", RIGHT_THERE),
	where("Sam yawned and rubbed his eyes.", "How does Sam feel?", CLUES),
	where("The dog hid under the bed.", "Where did the dog hide?", RIGHT_THERE),
]

const STEPS = [
	pick("Get dressed. What goes on first?", "sock", "shoe"),
	pick("Grow a flower. What comes first?", "seed", "flower"),
	pick("Build a snowman. What comes first?", "snowball", "snowman"),
	pick("Make orange juice. What do you need first?", "orange", "juice"),
	pick("Bake an apple pie. What do you need first?", "apple", "pie"),
	pick("Time for bed. Which one is silly?", "volcano", "bed", "toothbrush"),
	pick("Get dressed. Which one is silly?", "pizza", "shirt", "sock"),
	pick("Take a bath. Which one is silly?", "cake", "soap", "tub"),
	pick("Eat some soup. Which one is silly?", "shoe", "bowl", "spoon"),
]

/** Which lessons each is for: by its codes, and by what it says a child does. */
const FOR: readonly {
	readonly code: string
	readonly says: RegExp
	readonly rounds: readonly PlayRound[]
}[] = [
	{ code: "K.MD.B.3", says: /\bthe same\b/i, rounds: TWINS },
	{ code: "RF.K.2", says: /\bsounds are the same\b/i, rounds: SOUNDS },
	{ code: "RF.K.1", says: /\bholds a book\b/i, rounds: BOOKS },
	{ code: "RL.K.1", says: /\bwho(, what)? and where\b/i, rounds: WHO_AND_WHERE },
	{ code: "RL.1.1", says: /\bwho, what, where\b/i, rounds: QUESTION_WORDS },
	{ code: "RL.3.1", says: /\bproof\b|\bprove\b/i, rounds: PROOF },
	{ code: "PK.CS", says: /\bsteps?\b/i, rounds: STEPS },
]

export const smallRounds = (lesson: CourseLesson): readonly PlayRound[] =>
	FOR.filter(
		({ code, says }) =>
			says.test(lesson.objective) &&
			lesson.standards.some((each) => each === code || each.startsWith(`${code}.`)),
	).flatMap(({ rounds }) => rounds)
