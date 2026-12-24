/**
 * A small sample course. The app shows it for K1, K2 or K3 when their real lessons are not in
 * packages/content/generated/course.json yet (a grade level never shows a sample), and the tests use it because
 * it holds every Screen type.
 */
import type {
	Course,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	LevelId,
	Screen,
} from "@playhouse/curriculum"

const TE = (purpose: string, how: string) => [
	{ heading: "Why this matters", markdown: purpose },
	{ heading: "How to teach it", markdown: how },
]

function lesson(
	level: LevelId,
	unitId: string,
	order: number,
	over: Partial<CourseLesson> & Pick<CourseLesson, "id" | "title">,
): CourseLesson {
	return {
		level,
		unitId,
		week: 1,
		order,
		strand: "math",
		standards: [],
		foundations: [],
		objective: "",
		durationMin: 15,
		materials: [],
		manipulatives: [],
		vocabulary: [],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		printablePdfs: [],
		checks: [],
		source: "apps/app/src/course/fixture.ts",
		...over,
	}
}

/** K1: counting and first sounds, errorless and short. */
const k1Screens: Screen[] = [
	{
		type: "show",
		say: "Here are some apples. Let's count them together!",
		show: [{ picture: "apple" }, { picture: "apple" }, { picture: "apple" }],
	},
	{
		type: "count",
		say: "Touch each duck and count. How many ducks?",
		picture: "duck",
		count: 3,
		arrangement: "line",
		options: [3, 5],
		answer: 3,
		hints: ["Touch each duck one time as you count."],
		praise: "You touched each duck once and counted!",
	},
	{
		type: "choose",
		say: "Which one is the ball?",
		options: [{ picture: "ball" }, { picture: "cup" }],
		answer: 0,
		hints: ["A ball is round and it bounces."],
		praise: "You looked carefully and found the ball!",
		parentCard: "Ask: what else is round like a ball?",
	},
	{ type: "listen", say: "Listen: mmm, moon. Moon starts with mmm.", word: "moon", phoneme: "m" },
	{ type: "say-aloud", say: "Your turn. Say mmm, like when food is yummy!" },
	{
		type: "done",
		say: "All done! You counted and you listened.",
		offscreen: "Count 3 spoons at the table with a grown-up.",
	},
]

const k1Lesson = lesson("k1", "sample-k1-u1", 1, {
	id: "sample-k1-count-3",
	title: "Count to 3 (sample)",
	strand: "math",
	domain: "Counting and cardinality",
	standards: ["K.CC.B.4.a"],
	foundations: ["ELOF P-MATH 1"],
	objective: "Count up to 3 objects, touching each one once.",
	objectiveChild: "I can count 3 things.",
	durationMin: 10,
	materials: ["3 spoons", "3 small toys"],
	manipulatives: ["Counting mat"],
	vocabulary: ["count", "how many", "three"],
	teacherEdition: TE(
		"Touching each thing **once** while saying one number is the heart of counting. Children learn this *one-to-one* idea before they can count far.",
		"1. Line up 3 toys.\n2. Touch and say: one, two, three.\n3. Sweep your hand: **three** toys!\n\n- Go slowly.\n- Let her touch too.\n\n<script>alert('x')</script> stays plain text.",
	),
	interactive: {
		screenMin: 4,
		parentIntro: "She will count ducks and find a ball. Sit with her the first time.",
		screens: k1Screens,
	},
	printablePdfs: ["content/k1/printables/sample-count-3.pdf"],
	checks: [
		{
			id: "c1",
			prompt: "Put out 3 spoons. Ask: how many?",
			lookFor: "Touches each spoon once and says three.",
			ifNotYet: "Count 2 together, then 3.",
			standards: ["K.CC.B.4.a"],
		},
	],
})

/** K2: every remaining matching and building screen. */
const k2Screens: Screen[] = [
	{
		type: "flash",
		say: "Look quickly! How many dots?",
		dots: 4,
		layout: "dice",
		flashMs: 1500,
		options: [3, 4, 5, 6],
		answer: 4,
		hints: ["Did you see a square of dots?"],
		praise: "You saw the dots in a square without counting each one!",
	},
	{
		type: "sort",
		say: "Put the animals in the barn and the food on the plate.",
		bins: [
			{ picture: "house", text: "Animals" },
			{ picture: "cake", text: "Food" },
		],
		items: [
			{ picture: "pig", bin: 0 },
			{ picture: "apple", bin: 1 },
			{ picture: "cow", bin: 0 },
		],
		hints: ["Is it something we eat?"],
		praise: "You thought about what each one is and sorted it!",
	},
	{
		type: "build",
		say: "Put 5 bugs in the frame.",
		target: 5,
		container: "five-frame",
		item: "ladybug",
		hints: ["Fill every box in the row."],
		praise: "You filled the five frame. Five!",
	},
	{
		type: "trace",
		say: "Trace the letter M with your finger. Start at the top.",
		glyph: "M",
		case: "upper",
	},
	{
		type: "order",
		say: "Put them from small to big.",
		items: [
			{ picture: "ball", size: 0.4 },
			{ picture: "ball", size: 0.7 },
			{ picture: "ball", size: 1 },
		],
		hints: ["Find the smallest one first."],
		praise: "You compared sizes, smallest first!",
	},
	{
		type: "pattern",
		say: "Red, blue, red, blue. What comes next?",
		sequence: ["circle-red", "circle-blue", "circle-red", "circle-blue"],
		options: ["circle-red", "square-yellow", "circle-blue"],
		answer: 0,
		hints: ["Say the pattern out loud: red, blue, red, blue..."],
		praise: "You said the pattern and found what repeats!",
	},
	{
		type: "blend",
		say: "Put the sounds together. Which picture is it?",
		parts: ["c", "a", "t"],
		options: [{ picture: "cat" }, { picture: "dog" }, { picture: "sun" }],
		answer: 0,
		hints: ["Say the sounds faster: c-a-t."],
		praise: "You blended the sounds into a word!",
	},
	{
		type: "story",
		say: "Let's read a little story.",
		pages: [
			{ say: "The frog sat on a log.", picture: "frog" },
			{ say: "The frog jumped in the pond. Splash!", picture: "water" },
		],
	},
	{ type: "draw", say: "Draw a frog. Any way you like!" },
	{
		type: "done",
		say: "All done for today.",
		offscreen: "Hop like a frog 5 times and count the hops.",
	},
]

const k2Lesson = lesson("k2", "sample-k2-u1", 1, {
	id: "sample-k2-mixed",
	title: "Dots, sorting and sounds (sample)",
	strand: "math",
	standards: ["K.CC.B.5", "RF.K.2.d"],
	objective: "See small amounts without counting, sort by kind, and blend three sounds.",
	durationMin: 20,
	materials: ["Dot cards", "Toy animals"],
	vocabulary: ["sort", "pattern", "blend"],
	teacherEdition: TE(
		"Seeing 4 dots at once (*subitizing*) builds number sense.",
		"| Step | Say |\n|---|---|\n| Flash | How many? |\n| Check | Count to check |",
	),
	interactive: { screens: k2Screens },
	review: ["sample-k1-count-3"],
})

/** K3: reading and number work. */
const k3Screens: Screen[] = [
	{
		type: "build-word",
		say: "Spell the word sun.",
		word: "sun",
		letters: ["s", "u", "n", "m"],
		hints: ["What sound does sun start with?"],
		praise: "You listened for each sound and spelled sun!",
	},
	{
		type: "read-word",
		say: "Read the word. Then find its picture.",
		word: "cat",
		options: [{ picture: "cat" }, { picture: "car" }, { picture: "cake" }],
		answer: 0,
		hints: ["Sound it out: c-a-t."],
		praise: "You sounded it out and read cat!",
	},
	{ type: "read-word", say: "Read this word to your grown-up.", word: "dog" },
	{
		type: "equation",
		say: "Two apples and one more. How many?",
		a: 2,
		b: 1,
		op: "+",
		options: [2, 3, 4],
		answer: 3,
		picture: "apple",
		hints: ["Count all the apples."],
		praise: "You put the groups together and counted!",
	},
	{
		type: "number-line",
		say: "Which numbers are missing?",
		from: 0,
		to: 5,
		missing: [2, 4],
		hints: ["Count along the line from zero."],
		praise: "You counted along the line to find the missing numbers!",
	},
	{
		type: "choose",
		say: "Tap all the circles.",
		options: [{ shape: "circle" }, { shape: "square" }, { shape: "circle" }, { shape: "triangle" }],
		answer: [0, 2],
		praise: "You checked every shape and found both circles!",
	},
	{
		type: "done",
		say: "All done!",
		offscreen: "Read the word cat on a sticky note and stick it on something that starts with c.",
	},
]

const k3Lesson = lesson("k3", "sample-k3-u1", 1, {
	id: "sample-k3-read-add",
	title: "Read, spell and add (sample)",
	strand: "literacy",
	standards: ["RF.K.3.b", "K.OA.A.1"],
	objective: "Spell and read short words, and add within 5.",
	durationMin: 20,
	materials: ["Letter tiles"],
	vocabulary: ["add", "spell"],
	teacherEdition: TE(
		"Spelling with tiles helps her hear each sound in a word.",
		"Model first, then let her try.",
	),
	interactive: { screenMin: 10, screens: k3Screens },
	printablePdfs: ["content/k3/printables/sample-read-add.pdf"],
})

function unit(level: LevelId, lessons: CourseLesson[], title: string): CourseUnit {
	return {
		id: `sample-${level}-u1`,
		level,
		number: 1,
		title,
		theme: "Sample",
		weeks: [1],
		guide: [
			{
				heading: "About this sample",
				markdown: "This sample unit shows how lessons look while the full course is being added.",
			},
		],
		activities: [
			{ heading: "Counting walk", markdown: "Go for a walk and count **3** things you see." },
		],
		checks: [
			{
				id: "u1",
				prompt: "Show 3 fingers. Ask: how many?",
				lookFor: "Says three.",
				ifNotYet: "Count fingers together.",
				standards: [],
			},
		],
		manipulativePdfs: [`content/${level}/manipulatives/sample-counting-mat.pdf`],
		lessons,
	}
}

/** The levels with a sample: K1 to K3. */
export type SampleLevelId = "k1" | "k2" | "k3"

const LEVEL_INFO: Record<SampleLevelId, { name: string; ages: string; summary: string }> = {
	k1: {
		name: "K1",
		ages: "3 to 4",
		summary: "Play-based early literacy and math for 3-year-olds.",
	},
	k2: { name: "K2", ages: "4 to 5", summary: "Pre-K: letters, sounds, counting and shapes." },
	k3: {
		name: "K3",
		ages: "5 to 6",
		summary: "Kindergarten: reading words, adding and subtracting.",
	},
}

export function sampleLevel(id: SampleLevelId): CourseLevel {
	const lessons = { k1: [k1Lesson], k2: [k2Lesson], k3: [k3Lesson] }[id]
	return {
		id,
		...LEVEL_INFO[id],
		guide: [
			{
				heading: "Sample",
				markdown: `The ${LEVEL_INFO[id].name} lessons are not in this build yet, so this is a short sample.`,
			},
		],
		units: [unit(id, lessons, "Sample unit")],
		readiness: [],
	}
}

export const FIXTURE_COURSE: Course = {
	generatedAt: "fixture",
	levels: [sampleLevel("k1"), sampleLevel("k2"), sampleLevel("k3")],
}
