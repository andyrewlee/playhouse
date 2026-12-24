/**
 * "Thinking like a computer": a practice set of the computing screens (docs/socratic-teaching.md
 * section 9), made fresh for each play by level. Program a path with arrows, find the wrong step,
 * teach a robot from examples, and guess the next word the way a talking computer does. Tagged
 * PK.CS (CSTA K-2 computer science and the AI4K12 big ideas).
 *
 * computingPractice is a pure function of the level and a seed.
 */
import {
	gridProblems,
	runProgram,
	shortestPath,
	stepCell,
	toBlocks,
	isPrekLevel,
	type CourseLesson,
	type DebugStep,
	type Direction,
	type GridCell,
	type LevelId,
	type ProgramGrid,
	type RobotItem,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { makeRng, pick, randInt, shuffle, type Rng } from "./rng"

/** The practice set as Free play lists it. */
export const COMPUTING_PRACTICE = {
	name: "Thinking like a computer",
	standards: ["PK.CS"],
	icon: "🤖",
	tip: "Play robot away from the screen too: your child gives you exact steps to get to the door, and you follow them just as said.",
}

// ---------------------------------------------------------------- program: arrows to the goal

const LEVEL_GRID: Record<LevelId, { size: number; rocks: number; min: number; max: number }> = {
	k1: { size: 3, rocks: 0, min: 1, max: 2 },
	k2: { size: 4, rocks: 1, min: 3, max: 4 },
	k3: { size: 5, rocks: 3, min: 4, max: 6 },
	g1: { size: 5, rocks: 3, min: 4, max: 6 },
	// Grids stop at 5 by 5 (gridProblems); older children get more rocks and longer ways.
	g2: { size: 5, rocks: 4, min: 4, max: 7 },
	g3: { size: 5, rocks: 4, min: 5, max: 7 },
	g4: { size: 5, rocks: 4, min: 5, max: 7 },
	g5: { size: 5, rocks: 4, min: 5, max: 7 },
	g6: { size: 5, rocks: 4, min: 5, max: 7 },
	g7: { size: 5, rocks: 4, min: 5, max: 7 },
	g8: { size: 5, rocks: 4, min: 5, max: 7 },
}

const dist = (a: GridCell, b: GridCell) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col)

function randomCell(rng: Rng, size: number): GridCell {
	return { row: randInt(rng, 0, size - 1), col: randInt(rng, 0, size - 1) }
}

/** A grid for the level: start and goal the right distance apart, rocks on the straight way so she goes around. */
export function practiceGrid(level: LevelId, rng: Rng): ProgramGrid {
	const spec = LEVEL_GRID[level]
	for (let tries = 0; tries < 200; tries++) {
		const start = randomCell(rng, spec.size)
		const goal = randomCell(rng, spec.size)
		const d = dist(start, goal)
		if (d < spec.min || d > spec.max) continue
		const grid: ProgramGrid = {
			size: spec.size,
			start,
			goal,
			character: "rabbit",
			goalPicture: "carrot",
		}
		const rocks: GridCell[] = []
		for (let r = 0; r < spec.rocks; r++) {
			const way = shortestPath({ ...grid, rocks })
			if (!way || way.length < 2) break
			// A rock on a square along the way (not the goal), so the plan must go around it.
			let at = start
			const cells = way.slice(0, -1).map((dir) => (at = stepCell(at, dir)))
			rocks.push(pick(rng, cells))
		}
		const withRocks = rocks.length ? { ...grid, rocks } : grid
		const way = shortestPath(withRocks)
		if (gridProblems(withRocks).length || !way || way.length > spec.max + 2) continue
		return withRocks
	}
	return {
		size: spec.size,
		start: { row: 0, col: 0 },
		goal: { row: 0, col: spec.min },
		character: "rabbit",
		goalPicture: "carrot",
	}
}

function programScreen(level: LevelId, rng: Rng): Screen {
	const grid = practiceGrid(level, rng)
	// Repeat blocks from Kindergarten (K3) on.
	const loops = !isPrekLevel(level)
	return {
		type: "program",
		say: `Help the rabbit get to the carrot. Tap the arrows to make a plan, then press Go.${loops ? " A repeat block does an arrow 2 or 3 times." : ""}`,
		grid,
		...(loops ? { loops } : {}),
		hints: [
			"Put your finger on the rabbit. Which way is the carrot?",
			"Look at the squares with yellow dashes. Follow them.",
		],
		praise: "Your plan worked, one step at a time!",
	}
}

// ---------------------------------------------------------------- debug: find the wrong step

interface PictureSteps {
	say: string
	steps: string[]
	wrong: number
	silly: string
}

const PICTURE_STEPS: PictureSteps[] = [
	{
		say: "The robot's steps to grow a plant. One step is silly. Which one?",
		steps: ["seed", "water", "sprout"],
		wrong: 1,
		silly: "fire",
	},
	{
		say: "The robot's steps to wash hands. One step is silly. Which one?",
		steps: ["water", "soap", "hand"],
		wrong: 1,
		silly: "cake",
	},
	{
		say: "The robot's steps to brush teeth. One step is silly. Which one?",
		steps: ["toothbrush", "water", "teeth"],
		wrong: 1,
		silly: "juice",
	},
	{
		say: "The robot's steps to get dressed for snow. One step is silly. Which one?",
		steps: ["sock", "boot", "mitten"],
		wrong: 2,
		silly: "fish",
	},
]

function pictureDebug(rng: Rng): Screen {
	const p = pick(rng, PICTURE_STEPS)
	const steps: DebugStep[] = p.steps.map((s, i) => ({ picture: i === p.wrong ? p.silly : s }))
	return {
		type: "debug",
		say: p.say,
		steps,
		wrong: p.wrong,
		fix: { picture: p.steps[p.wrong]! },
		hints: ["Say each step out loud. Which one doesn't belong?"],
		praise: "You found the bug and fixed it!",
	}
}

const TURN: Record<Direction, Direction[]> = {
	up: ["left", "right", "down"],
	down: ["left", "right", "up"],
	left: ["up", "down", "right"],
	right: ["up", "down", "left"],
}

function arrowDebug(level: LevelId, rng: Rng): Screen {
	const size = isPrekLevel(level) ? 3 : 4
	const n = isPrekLevel(level) ? 3 : 4
	for (let tries = 0; tries < 200; tries++) {
		const start = randomCell(rng, size)
		const goal = randomCell(rng, size)
		if (dist(start, goal) !== n) continue
		const grid: ProgramGrid = { size, start, goal, character: "rabbit", goalPicture: "carrot" }
		const way = shortestPath(grid)!
		const wrong = randInt(rng, 0, way.length - 1)
		const bad = pick(rng, TURN[way[wrong]!])
		const steps = way.map((d, i) => (i === wrong ? bad : d))
		if (runProgram(grid, toBlocks(steps)).end === "goal") continue
		return {
			type: "debug",
			say: "The rabbit's plan has a bug. It doesn't get to the carrot. Which arrow is wrong?",
			grid,
			steps: steps.map((arrow) => ({ arrow })),
			wrong,
			fix: { arrow: way[wrong]! },
			hints: [
				"Follow the arrows with your finger, one at a time.",
				"Where does the rabbit go the wrong way?",
			],
			praise: "You found the bug and fixed it!",
		}
	}
	return pictureDebug(rng)
}

// ---------------------------------------------------------------- teach the robot

interface RobotSet {
	say: string
	groups: [Visual, Visual]
	/** Up to 6, alternating groups, so the first 4 or 5 cover both. */
	examples: RobotItem[]
	/** In order; the robot gets the second one wrong from any 4, 5 or 6 of the examples. */
	tests: RobotItem[]
}

export const ROBOT_SETS: RobotSet[] = [
	{
		say: "Teach the robot! Put the fruit in the basket and the toys in the box.",
		groups: [
			{ picture: "basket", text: "Fruit" },
			{ picture: "box", text: "Toys" },
		],
		examples: [
			{ picture: "apple", group: 0, looks: ["red", "round"] },
			{ picture: "car", group: 1, looks: ["blue", "wheels"] },
			{ picture: "banana", group: 0, looks: ["yellow", "long"] },
			{ picture: "teddy", group: 1, looks: ["brown", "soft"] },
			{ picture: "grapes", group: 0, looks: ["purple", "small"] },
			{ picture: "kite", group: 1, looks: ["green", "string"] },
		],
		tests: [
			{ picture: "strawberry", group: 0, looks: ["red", "small"] },
			{ picture: "ball", group: 1, looks: ["red", "round"] },
			{ picture: "yoyo", group: 1, looks: ["blue", "round"] },
		],
	},
	{
		say: "Teach the robot! Put the things that go with the train and the animals with the cow.",
		groups: [
			{ picture: "train", text: "Things that go" },
			{ picture: "cow", text: "Animals" },
		],
		examples: [
			{ picture: "car", group: 0, looks: ["red", "wheels"] },
			{ picture: "dog", group: 1, looks: ["brown", "legs", "fur"] },
			{ picture: "bus", group: 0, looks: ["yellow", "wheels"] },
			{ picture: "duck", group: 1, looks: ["yellow", "legs", "wings"] },
			{ picture: "boat", group: 0, looks: ["blue", "sail"] },
			{ picture: "cat", group: 1, looks: ["orange", "legs", "fur"] },
		],
		tests: [
			{ picture: "firetruck", group: 0, looks: ["red", "wheels"] },
			{ picture: "airplane", group: 0, looks: ["white", "wings"] },
			{ picture: "chick", group: 1, looks: ["yellow", "legs", "wings"] },
		],
	},
	{
		say: "Teach the robot! Put the things from the sky with the cloud and the things from the sea with the wave.",
		groups: [
			{ picture: "cloud", text: "Sky" },
			{ picture: "wave", text: "Sea" },
		],
		examples: [
			{ picture: "bird", group: 0, looks: ["red", "wings", "small"] },
			{ picture: "fish", group: 1, looks: ["fins", "small"] },
			{ picture: "airplane", group: 0, looks: ["wings", "white"] },
			{ picture: "whale", group: 1, looks: ["fins", "big", "blue"] },
			{ picture: "balloon", group: 0, looks: ["red", "round"] },
			{ picture: "octopus", group: 1, looks: ["purple", "arms"] },
		],
		tests: [
			{ picture: "butterfly", group: 0, looks: ["wings", "colourful"] },
			{ picture: "crab", group: 1, looks: ["red", "claws"] },
			{ picture: "shark", group: 1, looks: ["fins", "big", "grey"] },
		],
	},
]

const ROBOT_SIZE: Record<LevelId, { examples: number; tests: number }> = {
	k1: { examples: 4, tests: 2 },
	k2: { examples: 5, tests: 3 },
	k3: { examples: 6, tests: 3 },
	g1: { examples: 6, tests: 3 },
	g2: { examples: 6, tests: 3 },
	g3: { examples: 8, tests: 4 },
	g4: { examples: 8, tests: 4 },
	g5: { examples: 8, tests: 4 },
	g6: { examples: 8, tests: 4 },
	g7: { examples: 8, tests: 4 },
	g8: { examples: 8, tests: 4 },
}

export function robotScreen(level: LevelId, set: RobotSet): Screen {
	const n = ROBOT_SIZE[level]
	return {
		type: "teach-robot",
		say: set.say,
		groups: set.groups,
		examples: set.examples.slice(0, n.examples),
		tests: set.tests.slice(0, n.tests),
		praise: "You taught the robot with examples, and it got better!",
	}
}

// ---------------------------------------------------------------- guess the next word

export const NEXT_WORDS: { words: string; answer: string; others: [string, string] }[] = [
	{ words: "Twinkle, twinkle, little", answer: "star", others: ["car", "cake"] },
	{ words: "Jack and Jill went up the", answer: "hill", others: ["fish", "sock"] },
	{ words: "Hey diddle diddle, the cow jumped over the", answer: "moon", others: ["bus", "shoe"] },
	{ words: "Old MacDonald had a", answer: "farm", others: ["kite", "cup"] },
	{ words: "Baa, baa, black", answer: "sheep", others: ["pizza", "boat"] },
	{ words: "Row, row, row your", answer: "boat", others: ["sheep", "hat"] },
	{
		words: "Hickory, dickory, dock. The mouse ran up the",
		answer: "clock",
		others: ["duck", "cake"],
	},
]

function nextWordScreen(level: LevelId, rng: Rng): Screen {
	const w = pick(rng, NEXT_WORDS)
	const pics = shuffle(rng, [w.answer, ...w.others.slice(0, level === "k1" ? 1 : 2)])
	return {
		type: "next-word",
		say: `Listen: ${w.words}... What comes next?`,
		words: w.words,
		options: pics.map((picture) => ({ picture })),
		answer: pics.indexOf(w.answer),
		hints: ["Say the line with me. What word comes at the end?"],
		praise: "You guessed the next word from the words before it!",
	}
}

// ---------------------------------------------------------------- the practice lesson

/** A fresh "Thinking like a computer" set for the level: 5 screens and the calm done screen. */
export function computingPractice(level: LevelId, seed: number): CourseLesson {
	const rng = makeRng(seed)
	// Picture steps at K1, arrows on a grid at K3, either at K2.
	const debug =
		level === "k1" || (level === "k2" && rng() < 0.5) ? pictureDebug(rng) : arrowDebug(level, rng)
	const screens: Screen[] = [
		programScreen(level, rng),
		debug,
		robotScreen(level, pick(rng, ROBOT_SETS)),
		programScreen(level, rng),
		nextWordScreen(level, rng),
		{
			type: "done",
			say: "All done! You thought like a computer.",
			offscreen:
				"Play robot: give a grown-up exact steps to walk to the door, and watch them follow each one.",
		},
	]
	return {
		id: `practice-cs-${level}`,
		level,
		unitId: "",
		order: 0,
		title: COMPUTING_PRACTICE.name,
		strand: "world",
		standards: [...COMPUTING_PRACTICE.standards],
		foundations: [],
		objective:
			"Plan steps, find and fix a mistake, and see how computers learn from examples and guess the next word.",
		objectiveChild: "I can make a plan, fix a bug and teach a robot.",
		durationMin: 8,
		materials: [],
		manipulatives: [],
		vocabulary: ["plan", "step", "bug", "robot", "example"],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		interactive: {
			screens,
			parentIntro:
				"Thinking like a computer: plan a path with arrows, find the step that's wrong, teach a robot with examples, and guess the next word the way talking computers do.",
		},
		printablePdfs: [],
		checks: [],
		source: "",
	}
}
