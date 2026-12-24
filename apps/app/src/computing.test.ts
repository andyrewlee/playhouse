/**
 * The computing screens in a simulated browser (program, debug, teach-robot, next-word), by tap and
 * by keyboard, plus the Socratic parts of the player: narrower default hints, the "How do you know?"
 * card for the grown-up, and the warm-up mode that doesn't teach.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import { isElementary, type CourseLesson, type LevelId, type Screen } from "@playhouse/curriculum"

GlobalRegistrator.register({ url: "http://localhost/" })

const spoken: string[] = []
Object.assign(globalThis, {
	SpeechSynthesisUtterance: class {
		text: string
		constructor(t: string) {
			this.text = t
		}
	},
})
Object.defineProperty(window, "speechSynthesis", {
	configurable: true,
	value: {
		getVoices: () => [],
		cancel: () => {},
		speak: (u: { text: string }) => spoken.push(u.text),
	},
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let P: typeof import("./shell/pages")
let fixture: typeof import("./course/fixture")
let root: import("./shell/testing").Mounted | null = null
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	P = await import("./shell/pages")
	fixture = await import("./course/fixture")
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

beforeEach(() => {
	localStorage.clear()
	spoken.length = 0
})

const STEP_MS = 5

interface MountOpts {
	mode?: "lesson" | "warmup"
	random?: () => number
	askWhy?: boolean
}

async function mount(level: LevelId, screens: Screen[], opts: MountOpts = {}) {
	if (root) {
		const r = root
		await r.unmount()
	}
	host = document.createElement("div")
	document.body.replaceChildren(host)
	// A grade level has no sample of its own; it borrows K3's lesson.
	const base = fixture.sampleLevel(isElementary(level) ? "k3" : level).units[0]!.lessons[0]!
	const lesson: CourseLesson = { ...base, interactive: { screens } }
	const result = { rows: [] as import("./engine/mastery").Attempt[], how: "" }
	root = await T.mountPage(
		P.playerPage({
			lesson,
			level,
			settings: {
				rate: 1,
				sound: false,
				name: "",
				reduceMotion: false,
				askWhy: opts.askWhy ?? false,
			},
			onFinish: (rows, how) => {
				result.rows = rows
				result.how = how
			},
			stepMs: STEP_MS,
			mode: opts.mode,
			random: opts.random,
		}),
		host,
		{ onEmit: () => {} },
	)
	return result
}

const nameOf = (el: Element) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""
function buttons(name: string): HTMLButtonElement[] {
	return [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => nameOf(b) === name)
}
function btn(name: string): HTMLButtonElement {
	const b = buttons(name)[0]
	if (!b)
		throw new Error(
			`No button "${name}". Buttons: ${[...host.querySelectorAll("button")].map(nameOf).join(" | ")}`,
		)
	return b
}
async function tap(name: string, wait = 5) {
	await act(async () => {
		btn(name).click()
		await sleep(wait)
	})
}
/** Let a program run to its end. Each act lets one timer step render, so step one square per act. */
async function settle(squares = 12) {
	for (let i = 0; i < squares; i++) await act(async () => sleep(STEP_MS + 3))
}
function key(el: Element, k: string): boolean {
	return el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }))
}
/** Enter on a focused button, as a browser does. */
async function press(el: HTMLElement) {
	await act(async () => {
		el.focus()
		if (key(el, "Enter")) el.click()
		await sleep(5)
	})
}
const text = () => host.textContent ?? ""
const caption = () => host.querySelector(".sp-feedback")?.textContent ?? ""
const characterCell = () =>
	[...host.querySelectorAll(".sp-grid-cell")].findIndex((c) =>
		c.querySelector(".sp-grid-character"),
	)

const PROGRAM: Screen = {
	type: "program",
	say: "Help the rabbit get to the carrot.",
	grid: {
		size: 3,
		start: { row: 0, col: 0 },
		goal: { row: 0, col: 2 },
		rocks: [{ row: 0, col: 1 }],
	},
}

describe("program", () => {
	test("tap arrows, Go, the run stops at the rock and marks the step; fix it and it reaches the goal", async () => {
		const r = await mount("k2", [PROGRAM])
		expect(host.querySelector(".sp-grid")?.getAttribute("aria-label")).toContain(
			"rabbit is at row 1, column 1",
		)
		expect(host.querySelectorAll(".sp-grid-cell")).toHaveLength(9)
		expect(text()).toContain("Tap the arrows to make a plan.")
		await tap("Go")
		expect(spoken.at(-1)).toBe("Tap an arrow first.")
		await tap("Add right")
		await tap("Add right")
		await tap("Go")
		await settle()
		// Bump: it stays on the start and the first step is marked.
		expect(characterCell()).toBe(0)
		expect(caption()).toContain("Bump! A rock is in the way.")
		expect(btn("Step 1: right. Take it out").className).toContain("bug")
		expect(buttons("Next")).toHaveLength(0)
		// Debug: take the plan back and go around the rock.
		await tap("Take back")
		await tap("Step 1: right. Take it out")
		expect(text()).toContain("Tap the arrows to make a plan.")
		for (const d of ["down", "right", "right", "up"]) await tap(`Add ${d}`)
		await tap("Go")
		await settle()
		expect(characterCell()).toBe(2)
		expect(caption()).toContain("The rabbit got to the carrot!")
		expect(btn("Next")).toBeTruthy()
		expect(r.rows).toHaveLength(0)
		await tap("Next")
		expect(r.rows.map((x) => [x.note, x.hint_level, x.result, x.prompt_type])).toEqual([
			["screen 1 (program)", 1, "correct", "produce_write"],
		])
	})

	test("the hint ladder lights the way, then shows every arrow; she still makes the plan", async () => {
		await mount("k1", [PROGRAM])
		await tap("Help")
		expect(spoken.at(-1)).toContain("Which way is the goal?")
		await tap("Help")
		expect(host.querySelectorAll(".sp-grid-cell.guide").length).toBeGreaterThan(0)
		await tap("Help")
		expect(host.querySelectorAll(".sp-grid-cell .sp-arrow-art").length).toBe(3)
		expect(buttons("Next")).toHaveLength(0)
	})

	test("Help's last step lights the next control: Take back off the way, the repeat, the arrow, then Go", async () => {
		const wide: Screen = {
			type: "program",
			say: "Go!",
			loops: true,
			maxSteps: 2,
			grid: { size: 5, start: { row: 2, col: 0 }, goal: { row: 2, col: 4 } },
		}
		await mount("k3", [wide])
		const lit = () => [...host.querySelectorAll(".sp-program-task .show-answer")].map(nameOf)
		await tap("Add up")
		for (let i = 0; i < 3; i++) await tap("Help")
		expect(lit()).toEqual(["Take back"])
		await tap("Take back")
		// The way is right 4 times: a repeat of 3, then one more.
		expect(lit()).toEqual(["Repeat ×3"])
		await tap("Repeat ×3")
		expect(lit()).toEqual(["Add right, 3 times"])
		await tap("Add right, 3 times")
		expect(lit()).toEqual(["Add right"])
		await tap("Add right")
		expect(lit()).toEqual(["Go"])
		await tap("Go")
		expect(lit()).toEqual([])
		await settle()
		expect(caption()).toContain("got to the carrot")
		expect(lit()).toEqual([])
	})

	test("running off the edge or stopping short says so", async () => {
		await mount("k2", [PROGRAM])
		await tap("Add up")
		await tap("Go")
		await settle()
		expect(caption()).toContain("off the grid")
		await tap("Take back")
		await tap("Add down")
		await tap("Go")
		await settle()
		expect(caption()).toContain("stopped before the carrot")
	})

	test("by keyboard: arrow keys add arrows, Backspace takes one back, Tab and Enter press Go", async () => {
		await mount("k3", [PROGRAM])
		const add = btn("Add up")
		add.focus()
		for (const k of ["ArrowDown", "ArrowRight", "ArrowRight", "ArrowLeft"])
			await act(async () => void key(add, k))
		expect(host.querySelectorAll(".sp-program .sp-step")).toHaveLength(4)
		await act(async () => void key(add, "Backspace"))
		expect(host.querySelectorAll(".sp-program .sp-step")).toHaveLength(3)
		await act(async () => void key(add, "ArrowUp"))
		await press(btn("Go"))
		await settle()
		expect(caption()).toContain("got to the carrot")
		expect(btn("Next")).toBeTruthy()
	})

	test("K3 repeat blocks: Repeat ×2 then an arrow is one block done twice", async () => {
		const wide: Screen = {
			type: "program",
			say: "Go!",
			loops: true,
			grid: { size: 5, start: { row: 2, col: 0 }, goal: { row: 2, col: 4 } },
		}
		await mount("k3", [wide])
		await tap("Repeat ×2")
		expect(btn("Repeat ×2").getAttribute("aria-pressed")).toBe("true")
		await tap("Add right, 2 times")
		await tap("Repeat ×2")
		await tap("Add right, 2 times")
		expect(host.querySelectorAll(".sp-program .sp-step")).toHaveLength(2)
		expect(btn("Step 1: right, 2 times. Take it out")).toBeTruthy()
		await tap("Go")
		await settle()
		expect(caption()).toContain("got to the carrot")
	})
})

describe("debug", () => {
	const PICTURES: Screen = {
		type: "debug",
		say: "One step is silly. Which one?",
		steps: [{ picture: "seed" }, { picture: "fire" }, { picture: "sprout" }],
		wrong: 1,
		fix: { picture: "water" },
	}

	test("tap the wrong step; a wrong tap dims and hints; the fix shows in its place", async () => {
		const r = await mount("k2", [PICTURES])
		await tap("Step 1: seed")
		expect(btn("Step 1: seed").className).toContain("dim")
		expect(spoken.at(-1)).toContain("That's seed.")
		await tap("Step 2: fire")
		expect(caption()).toContain("Now it's fixed: water.")
		expect(btn("Step 2: water").className).toContain("right")
		await tap("Next")
		expect(r.rows[0]).toMatchObject({ hint_level: 1, result: "correct" })
	})

	test("the ladder narrows to two steps, then shows the bug", async () => {
		const four: Screen = {
			...PICTURES,
			steps: [
				{ picture: "seed" },
				{ picture: "fire" },
				{ picture: "sprout" },
				{ picture: "flower" },
			],
		} as Screen
		await mount("k3", [four])
		await tap("Help")
		await tap("Help")
		const away = [...host.querySelectorAll(".sp-steps .sp-step")].filter(
			(b) => b.getAttribute("aria-disabled") === "true",
		)
		expect(away).toHaveLength(2)
		await tap("Help")
		expect(btn("Step 2: fire").className).toContain("show-answer")
	})

	test("arrows on a grid: the path is drawn, and Enter on the wrong arrow finds it", async () => {
		const arrows: Screen = {
			type: "debug",
			say: "Which arrow is wrong?",
			grid: { size: 3, start: { row: 0, col: 0 }, goal: { row: 0, col: 2 } },
			steps: [{ arrow: "right" }, { arrow: "down" }],
			wrong: 1,
			fix: { arrow: "right" },
		}
		await mount("k2", [arrows])
		expect(host.querySelectorAll(".sp-grid-cell.trail")).toHaveLength(2)
		await press(btn("Step 2: down"))
		expect(caption()).toContain("Now it's fixed: right.")
		expect(characterCell()).toBe(2)
	})
})

describe("teach-robot", () => {
	const ROBOT: Screen = {
		type: "teach-robot",
		say: "Teach the robot!",
		groups: [
			{ picture: "basket", text: "Fruit" },
			{ picture: "box", text: "Toys" },
		],
		examples: [
			{ picture: "apple", group: 0, looks: ["red", "round"] },
			{ picture: "car", group: 1, looks: ["blue", "wheels"] },
			{ picture: "banana", group: 0, looks: ["yellow", "long"] },
			{ picture: "teddy", group: 1, looks: ["brown", "soft"] },
		],
		tests: [
			{ picture: "strawberry", group: 0, looks: ["red", "small"] },
			{ picture: "ball", group: 1, looks: ["red", "round"] },
		],
	}

	test("sort the examples, judge the robot's guesses, and show it one more example when it is wrong", async () => {
		const r = await mount("k2", [ROBOT])
		// Teach: the first example is picked; a wrong box is a miss, the right one teaches it.
		await tap("Put in Toys")
		expect(spoken.at(-1)).toContain("That's apple.")
		await tap("Put in Fruit")
		await tap("car")
		await tap("Put in Toys")
		await tap("banana")
		await tap("Put in Fruit")
		await tap("teddy bear")
		await tap("Put in Toys")
		expect(text()).toContain("I think the strawberry goes with Fruit. Am I right?")
		// The robot is right about the strawberry.
		await tap("Yes, the robot is right")
		expect(text()).toContain("I think the ball goes with Fruit")
		// It is wrong about the ball: saying "right" is a miss.
		await tap("Yes, the robot is right")
		expect(caption()).toContain("Look again at the ball.")
		await tap("No, the robot is wrong")
		expect(text()).toContain("Show me where the ball goes.")
		await tap("Put in Toys")
		expect(caption()).toContain("One more example helps! Now I know the ball goes with Toys.")
		expect(text()).toContain("I learn from examples.")
		await tap("Next")
		expect(r.rows[0]).toMatchObject({ prompt_type: "apply_new_example", result: "correct" })
	})

	test("by keyboard alone", async () => {
		await mount("k1", [ROBOT])
		for (const [item, bin] of [
			["apple", "Fruit"],
			["car", "Toys"],
			["banana", "Fruit"],
			["teddy bear", "Toys"],
		] as const) {
			await press(btn(item))
			await press(btn(`Put in ${bin}`))
		}
		await press(btn("Yes, the robot is right"))
		await press(btn("No, the robot is wrong"))
		await press(btn("Put in Toys"))
		expect(btn("Next")).toBeTruthy()
	})
})

describe("next-word", () => {
	const NEXT: Screen = {
		type: "next-word",
		say: "Twinkle, twinkle, little... what comes next?",
		words: "Twinkle, twinkle, little",
		options: [{ picture: "car" }, { picture: "star" }, { picture: "cake" }],
		answer: 1,
	}

	test("pick the word; the robot says talking computers guess too and can be wrong", async () => {
		await mount("k2", [NEXT])
		expect(host.querySelector(".sp-blank-word")?.textContent).toBe("?")
		await tap("car")
		expect(btn("car").className).toContain("dim")
		await tap("star")
		expect(host.querySelector(".sp-blank-word")?.textContent).toBe("star")
		expect(text()).toContain((await import("./islands/player/rules")).NEXT_WORD_ROBOT)
		expect(spoken.at(-1)).toContain("they can be wrong, so we check")
	})

	test("by keyboard", async () => {
		await mount("k3", [NEXT])
		await press(btn("star"))
		expect(btn("Next")).toBeTruthy()
	})
})

describe("the Socratic player", () => {
	const COUNT: Screen = {
		type: "count",
		say: "How many ducks?",
		picture: "duck",
		count: 3,
		options: [2, 3, 4],
		answer: 3,
	}

	test("a wrong answer with no hints written gets a narrower question first, not the answer", async () => {
		await mount("k2", [COUNT])
		await tap("4")
		expect(spoken.at(-1)).toBe("That's 4. Let's touch each one as we count. Ready?")
	})

	test(`a "How do you know?" card for the grown-up, after a right answer, that doesn't block the child`, async () => {
		await mount("k2", [COUNT, COUNT], { askWhy: true, random: () => 0 })
		await tap("3")
		const card = host.querySelector(".sp-why")!
		expect(card.textContent).toContain('Ask: "How do you know there are 3?"')
		// Next is still there: the child can go on.
		expect(btn("Next")).toBeTruthy()
		await tap("Done")
		expect(host.querySelector(".sp-why")).toBeNull()
		await tap("Next")
		// Never twice in a row.
		await tap("3")
		expect(host.querySelector(".sp-why")).toBeNull()
	})

	test("no card when the setting is off, after a helped answer, or when the roll says no", async () => {
		await mount("k2", [COUNT], { askWhy: false, random: () => 0 })
		await tap("3")
		expect(host.querySelector(".sp-why")).toBeNull()
		await mount("k2", [COUNT], { askWhy: true, random: () => 0 })
		await tap("4")
		await tap("3")
		expect(host.querySelector(".sp-why")).toBeNull()
		await mount("k2", [COUNT], { askWhy: true, random: () => 0.9 })
		await tap("3")
		expect(host.querySelector(".sp-why")).toBeNull()
	})

	test("warm-up mode doesn't teach: a wrong answer moves on as not yet, and Not sure does too", async () => {
		const r = await mount("k2", [COUNT, COUNT, COUNT], {
			mode: "warmup",
			askWhy: true,
			random: () => 0,
		})
		expect(buttons("Help")).toHaveLength(0)
		await tap("4")
		expect(caption()).toBe("Thank you! Let's look at the next one.")
		expect(host.querySelector(".sp-mark-hint")).toBeNull()
		await tap("Next")
		await tap("3")
		expect(caption()).toBe("Thank you! Let's look at the next one.")
		expect(host.querySelector(".sp-why")).toBeNull()
		await tap("Next")
		await tap("Not sure")
		await tap("Next")
		expect(r.rows.map((x) => [x.note, x.result, x.hint_level])).toEqual([
			["screen 1 (count): warm-up", "incorrect", 0],
			["screen 2 (count): warm-up", "correct", 0],
			["screen 3 (count): warm-up", "incorrect", 0],
		])
	})
})
