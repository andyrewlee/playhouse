/**
 * Plays the sample course lessons (every Screen type) in a simulated browser: the hint ladder,
 * finishing correctly, the calm done screen, level sizes, choice limits and screen-time stops.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"

GlobalRegistrator.register({ url: "http://localhost/" })

const spoken: string[] = []
class FakeUtterance {
	text: string
	voice: unknown = null
	lang = ""
	rate = 1
	pitch = 1
	onend: (() => void) | null = null
	onerror: (() => void) | null = null
	constructor(text: string) {
		this.text = text
	}
}
Object.assign(globalThis, { SpeechSynthesisUtterance: FakeUtterance })
Object.defineProperty(window, "speechSynthesis", {
	configurable: true,
	value: {
		getVoices: () => [],
		cancel: () => {},
		speak: (u: FakeUtterance) => spoken.push(u.text),
		onvoiceschanged: null,
	},
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let P: typeof import("./shell/pages")
let fixture: typeof import("./course/fixture")
let root: import("./shell/testing").Mounted
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	P = await import("./shell/pages")
	fixture = await import("./course/fixture")
})

afterAll(async () => {
	await GlobalRegistrator.unregister()
})

beforeEach(() => {
	localStorage.clear()
	spoken.length = 0
})

const SETTINGS = { rate: 1, sound: false, name: "", reduceMotion: false }

async function mount(lesson: CourseLesson, opts: { clock?: () => number; stepMs?: number } = {}) {
	if (root) await root.unmount()
	host?.remove()
	host = document.createElement("div")
	document.body.appendChild(host)
	const result = { exited: 0, rows: [] as import("./engine/mastery").Attempt[], how: "" }
	root = await T.mountPage(
		P.playerPage({
			lesson,
			level: lesson.level,
			settings: SETTINGS,
			onFinish: (rows, how) => {
				result.rows = rows
				result.how = how
			},
			clock: opts.clock,
			stepMs: opts.stepMs,
		}),
		host,
		{
			onEmit: (e) => {
				if (e._tag === "RequestedPage") result.exited++
			},
		},
	)
	return result
}

/** Buttons by accessible name: aria-label, else text. */
function buttons(name: string): HTMLButtonElement[] {
	return [...host.querySelectorAll<HTMLButtonElement>("button")].filter(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
}
function btn(name: string): HTMLButtonElement {
	const b = buttons(name)[0]
	if (!b)
		throw new Error(
			`No button "${name}". Buttons: ${[...host.querySelectorAll("button")].map((x) => x.getAttribute("aria-label") ?? x.textContent).join(" | ")}`,
		)
	return b
}
async function tap(name: string, wait = 5) {
	await act(async () => {
		btn(name).click()
		await sleep(wait)
	})
}
const type = () => host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")
const text = () => host.textContent ?? ""

function lessonOf(level: "k1" | "k2" | "k3"): CourseLesson {
	return fixture.sampleLevel(level).units[0]!.lessons[0]!
}

describe("the sample course covers every screen type", () => {
	test("all 19 types appear", () => {
		const types = new Set(
			["k1", "k2", "k3"].flatMap((l) =>
				lessonOf(l as "k1").interactive!.screens.map((s) => s.type),
			),
		)
		const all: Screen["type"][] = [
			"show",
			"listen",
			"say-aloud",
			"choose",
			"count",
			"flash",
			"sort",
			"build",
			"trace",
			"order",
			"pattern",
			"blend",
			"build-word",
			"read-word",
			"equation",
			"number-line",
			"story",
			"draw",
			"done",
		]
		for (const t of all) expect(types.has(t)).toBe(true)
	})
})

describe("ScreenPlayer", () => {
	test("K1: show, count, choose with the full hint ladder, listen, say-aloud, then a calm done screen", async () => {
		const r = await mount(lessonOf("k1"))
		const sp = host.querySelector<HTMLElement>(".sp")!
		expect(sp.style.getPropertyValue("--tap")).toBe("96px")
		expect(sp.style.getPropertyValue("--child-font")).toBe("24px")
		expect(btn("Say it again")).toBeTruthy()
		expect(host.querySelector(".adult-strip[data-adult]")?.textContent).toContain("For grown-ups")
		expect(spoken.at(-1)).toContain("Let's count them together")

		expect(type()).toBe("show")
		await tap("Next")

		// count: tap each duck, a wrong answer is dimmed (never red) and the first hint is spoken
		expect(type()).toBe("count")
		for (let i = 0; i < 3; i++) await tap("count duck")
		expect(spoken.at(-1)).toBe("three")
		expect(buttons("Next")).toHaveLength(0)
		await tap("5")
		expect(btn("5").className).toContain("dim")
		expect(spoken.at(-1)).toContain("Touch each duck one time")
		await tap("3")
		expect(spoken.at(-1)).toBe("You touched each duck once and counted!")
		await tap("Next")

		// choose: Help climbs the ladder: hint, narrow, then show the answer for her to tap
		expect(type()).toBe("choose")
		expect(host.querySelectorAll(".sp-choice")).toHaveLength(2)
		await tap("Help")
		expect(spoken.at(-1)).toContain("round and it bounces")
		await tap("Help")
		await tap("Help")
		expect(host.querySelectorAll(".sp-choice")).toHaveLength(1)
		expect(btn("ball").className).toContain("show-answer")
		await tap("ball")
		expect(spoken.at(-1)).toBe("That's it! You kept trying.")
		await tap("Next")

		expect(type()).toBe("listen")
		await tap("Next")
		expect(type()).toBe("say-aloud")
		await tap("Next")

		// done: calm, no next lesson, no stars, the off-screen activity
		expect(host.querySelector("h1")?.textContent).toBe("All done")
		expect(text()).toContain("Count 3 spoons at the table")
		expect(buttons("Next")).toHaveLength(0)
		expect(text()).not.toMatch(/★|⭐|🌟|stars?\b|coins?\b|streak/iu)
		expect(r.how).toBe("done")
		expect(r.rows.map((x) => [x.note, x.hint_level, x.result])).toEqual([
			["screen 2 (count)", 1, "correct"],
			["screen 3 (choose)", 3, "incorrect"], // the answer was shown: she tapped it, but it counts as not yet
		])
		expect(r.rows[0]).toMatchObject({
			skill_id: "sample-k1-count-3",
			source: "app",
			scored_by: "app_auto",
			num_choices: 2,
			standard: "K.CC.B.4.a",
		})
		await tap("All done")
		expect(r.exited).toBe(1)
	})

	test("K1 shows at most 2 choices, K2 4, K3 5", async () => {
		const many: Screen = {
			type: "choose",
			say: "Find the cat",
			options: ["dog", "cat", "sun", "cup", "pig", "hat"].map((p) => ({ picture: p })),
			answer: 1,
		}
		for (const [level, n] of [
			["k1", 2],
			["k2", 4],
			["k3", 5],
		] as const) {
			const l = { ...lessonOf(level), interactive: { screens: [many] } }
			await mount(l)
			expect(host.querySelectorAll(".sp-choice")).toHaveLength(n)
			expect(buttons("cat")).toHaveLength(1)
		}
		expect((await import("./islands/player/rules")).capChoices(6, [5], 2)).toEqual([0, 5])
	})

	test("K2: flash, sort, build, trace, order, pattern, blend, story and draw", async () => {
		const r = await mount(lessonOf("k2"))
		expect(host.querySelector<HTMLElement>(".sp")!.style.getPropertyValue("--tap")).toBe("80px")

		// flash: the dots hide, "Show me again" re-flashes, the answer finishes it
		expect(type()).toBe("flash")
		expect(host.querySelector(".sp-flash svg")).not.toBeNull()
		await act(async () => sleep(1600))
		expect(host.querySelector(".sp-hidden-card")).not.toBeNull()
		expect(btn("Show me again")).toBeTruthy()
		await tap("4")
		await tap("Next")

		// sort: a wrong bin drifts back; tap an item then its bin
		expect(type()).toBe("sort")
		await tap("Put in Food")
		expect(spoken.at(-1)).toContain("Is it something we eat?")
		await tap("Put in Animals")
		await tap("apple")
		await tap("Put in Food")
		await tap("cow")
		await tap("Put in Animals")
		expect(spoken.at(-1)).toContain("sorted it")
		await tap("Next")

		// build: 4 is not 5, then 5
		expect(type()).toBe("build")
		for (let i = 0; i < 4; i++) await tap("Put in ladybug")
		await tap("I'm done")
		expect(spoken.at(-1)).toContain("That's 4. We need 5")
		await tap("Put in ladybug")
		await tap("I'm done")
		expect(spoken.at(-1)).toBe("You filled the five frame. Five!")
		await tap("Next")

		expect(type()).toBe("trace")
		expect(host.querySelector("svg[aria-label='Trace M']")).not.toBeNull()
		await tap("Next")

		// order: small to big
		expect(type()).toBe("order")
		await tap("big ball")
		expect(spoken.at(-1)).toContain("Find the smallest one first")
		await tap("small ball")
		await tap("middle ball")
		await tap("big ball")
		expect(spoken.at(-1)).toContain("smallest first")
		await tap("Next")

		expect(type()).toBe("pattern")
		await tap("circle red")
		await tap("Next")

		// blend: the sounds are shown, not voiced (speech would add "uh"); the grown-up says them
		expect(type()).toBe("blend")
		expect(buttons("Sound c")).toEqual([])
		expect(host.querySelector('[data-testid="sounds-card"]')?.textContent).toContain(
			"You say the sounds:",
		)
		expect(spoken.at(-1)).not.toMatch(/kuh|\/c\//)
		await tap("cat")
		await tap("Next")

		expect(type()).toBe("story")
		expect(text()).toContain("The frog sat on a log.")
		await tap("Next page")
		expect(text()).toContain("Splash!")
		await tap("Next")

		expect(type()).toBe("draw")
		await tap("Next")
		expect(host.querySelector("h1")?.textContent).toBe("All done")
		expect(r.rows.map((x) => x.note.replace(/screen \d+ /, ""))).toEqual([
			"(flash)",
			"(sort)",
			"(build)",
			"(trace): practice only",
			"(order)",
			"(pattern)",
			"(blend)",
		])
		// Tracing on screen is logged as practice only, never as a scored response.
		expect(r.rows.find((x) => x.note.includes("trace"))).toMatchObject({
			practice: true,
			result: "no_response",
		})
		expect(r.rows.find((x) => x.note.includes("build"))!.hint_level).toBe(1)
	})

	test("K3: build-word, read-word, equation, number-line, choose-all and the 64px size", async () => {
		const r = await mount(lessonOf("k3"))
		expect(host.querySelector<HTMLElement>(".sp")!.style.getPropertyValue("--tap")).toBe("64px")
		expect(host.querySelector<HTMLElement>(".sp")!.style.getPropertyValue("--child-font")).toBe(
			"20px",
		)

		expect(type()).toBe("build-word")
		await tap("m")
		await tap("s")
		await tap("u")
		await tap("n")
		expect(spoken.at(-1)).toContain("spelled sun")
		await tap("Next")

		expect(type()).toBe("read-word")
		expect(host.querySelector(".sp-word")?.textContent).toBe("cat")
		await tap("cat")
		await tap("Next")
		expect(type()).toBe("read-word")
		expect(buttons("Help")).toHaveLength(0) // read aloud to the grown-up: not scored
		await tap("Next")

		expect(type()).toBe("equation")
		expect(host.querySelector(".sp-equation")?.textContent).toContain("2 + 1 = ?")
		await tap("3")
		expect(host.querySelector(".sp-equation")?.textContent).toContain("= 3")
		await tap("Next")

		// number line: one left-to-right row, the blanks filled in order
		expect(type()).toBe("number-line")
		const line = host.querySelector<HTMLElement>(".sp-line")!
		expect(line.style.gridTemplateColumns).toBe("repeat(6, minmax(0, 1fr))")
		expect([...line.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
			"0",
			"1",
			"?",
			"3",
			"?",
			"5",
		])
		await tap("2")
		await tap("4")
		expect([...line.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
			"0",
			"1",
			"2",
			"3",
			"4",
			"5",
		])
		await tap("Next")

		// choose with two answers: both circles
		expect(type()).toBe("choose")
		const circles = buttons("circle")
		expect(circles).toHaveLength(2)
		await act(async () => circles[0]!.click())
		expect(buttons("Next")).toHaveLength(0)
		await act(async () => circles[1]!.click())
		await tap("Next")

		expect(host.querySelector("h1")?.textContent).toBe("All done")
		expect(r.rows.find((x) => x.note.includes("build-word"))).toMatchObject({
			prompt_type: "produce_write",
			hint_level: 1,
		})
		expect(r.rows).toHaveLength(5)
	})

	test("every lesson ends on a done screen, even when the source left it out", async () => {
		const l = {
			...lessonOf("k2"),
			interactive: {
				screens: [{ type: "show", say: "Look!", show: { picture: "sun" } } as Screen],
			},
		}
		await mount(l)
		await tap("Next")
		expect(host.querySelector("h1")?.textContent).toBe("All done")
	})

	test("over today's limit, the player stops gently before starting", async () => {
		localStorage.setItem(
			"playhouse-screen-time-v1",
			JSON.stringify({ day: new Date().toLocaleDateString("sv"), ms: 15 * 60_000 }),
		)
		const r = await mount(lessonOf("k1"))
		expect(text()).toContain("Time for a break")
		expect(text()).toContain("all the screen time for today")
		expect(btn("All done")).toBeTruthy()
		expect(r.how).toBe("stopped")
	})

	test("past the per-lesson limit, the next tap of Next stops gently", async () => {
		let now = 1_000_000
		const r = await mount(lessonOf("k1"), { clock: () => now })
		now += 8 * 60_000
		await tap("Next")
		expect(text()).toContain("Time for a break")
		expect(text()).toContain("Count 3 spoons")
		expect(r.how).toBe("stopped")
		expect(Number(JSON.parse(localStorage.getItem("playhouse-screen-time-v1")!).ms)).toBe(
			8 * 60_000,
		)
	})

	test("picture keys draw as scenes, else fall back to emoji or the word", async () => {
		const l = {
			...lessonOf("k3"),
			interactive: {
				screens: [
					{
						type: "show",
						say: "Look",
						show: [
							{ picture: "plate-3-apples" },
							{ picture: "giraffe" },
							{ picture: "zorblax" },
							{ picture: "cat" },
						],
					} as Screen,
				],
			},
		}
		await mount(l)
		const imgs = [...host.querySelectorAll("[role=img]")].map((e) => e.getAttribute("aria-label"))
		expect(imgs).toContain("3 apples on a plate")
		expect(host.querySelector('[aria-label="3 apples on a plate"]')?.tagName.toLowerCase()).toBe(
			"svg",
		)
		expect(imgs).toContain("giraffe")
		expect(imgs).toContain("cat")
		expect(host.querySelector(".pic-word")?.textContent).toBe("zorblax")
	})

	test("the child's name fills the name placeholders", async () => {
		const l = {
			...lessonOf("k1"),
			interactive: {
				screens: [
					{
						type: "choose",
						say: "Tap {{child_name}}.",
						options: [{ text: "{{child_name}}" }, { picture: "decoy-letter" }],
						answer: 0,
					} as Screen,
				],
			},
		}
		await root.unmount()
		root = await T.mountPage(
			P.playerPage({
				lesson: l,
				level: "k1",
				settings: { ...SETTINGS, name: "Mia" },
			}),
			host,
			{ onEmit: () => {} },
		)
		expect(spoken.some((s) => s.includes("Tap Mia."))).toBe(true)
		expect(btn("Mia")).toBeTruthy()
		expect(btn("T")).toBeTruthy()
	})
})

describe("screens the lesson writers asked for", () => {
	const one = (level: "k1" | "k3", screens: Screen[]): CourseLesson => ({
		...lessonOf(level),
		interactive: { screens },
	})

	test("a turned shape is drawn turned and still named by its shape", async () => {
		await mount(
			one("k3", [
				{
					type: "choose",
					say: "Tap the triangle",
					options: [{ shape: "square" }, { shape: "triangle", rotate: 180 }],
					answer: 1,
				},
			]),
		)
		const tri = btn("triangle")
		expect(tri.querySelector<HTMLElement>(".pic")!.style.transform).toBe("rotate(180deg)")
		expect(btn("square").querySelector<HTMLElement>(".pic")!.style.transform).toBe("")
		await tap("triangle")
		expect(buttons("Next")).toHaveLength(1)
	})

	test("count: an array has rows and columns, dice show dice patterns", async () => {
		await mount(
			one("k3", [
				{
					type: "count",
					say: "How many?",
					picture: "egg",
					count: 12,
					arrangement: "array",
					columns: 4,
					options: [11, 12, 13],
					answer: 12,
				},
				{
					type: "count",
					say: "How many?",
					picture: "star",
					count: 8,
					arrangement: "dice",
					options: [7, 8, 9],
					answer: 8,
				},
			]),
		)
		const grid = host.querySelector<HTMLElement>(".sp-count-array")!
		expect(grid.style.gridTemplateColumns).toBe("repeat(4, auto)")
		expect(grid.querySelectorAll(".sp-count-item")).toHaveLength(12)
		await tap("12")
		await tap("Next")
		// 8 is a die of 6 and a die of 2, each a 3 x 3 grid with the dots in their dice places.
		const dice = [...host.querySelectorAll(".sp-die")]
		expect(dice).toHaveLength(2)
		expect(dice.map((d) => d.querySelectorAll(".sp-count-item").length)).toEqual([6, 2])
		expect(
			[...dice[1]!.children].map((c) => (c.classList.contains("sp-count-item") ? "o" : ".")),
		).toEqual(["o", ".", ".", ".", ".", ".", ".", ".", "o"])
		for (let i = 0; i < 8; i++) await tap("count star")
		expect(spoken.at(-1)).toBe("eight")
		expect((await import("./islands/player/rules")).arrayColumns(15)).toBe(5)
	})

	test("build: a double ten frame always shows two frames", async () => {
		await mount(
			one("k3", [
				{
					type: "build",
					say: "Make 12.",
					target: 12,
					container: "double-ten-frame",
					item: "counter",
				},
			]),
		)
		expect(host.querySelectorAll(".sp-build")).toHaveLength(2)
		expect(host.querySelectorAll(".sp-build-cell")).toHaveLength(20)
		for (let i = 0; i < 12; i++) await act(async () => buttons("Put in counter")[0]!.click())
		await tap("I'm done")
		expect(buttons("Next")).toHaveLength(1)
	})

	test("build with two-colour counters: both parts, and the parts are said back", async () => {
		await mount(
			one("k3", [
				{
					type: "build",
					say: "Make 5 with red and yellow.",
					target: 5,
					container: "five-frame",
					item: "counter",
					twoColor: true,
				},
			]),
		)
		expect(btn("Use red").getAttribute("aria-pressed")).toBe("true")
		for (let i = 0; i < 5; i++) await act(async () => buttons("Put in red counter")[0]!.click())
		await tap("I'm done")
		expect(spoken.at(-1)).toContain("That's all red. Make some red and some yellow")
		expect(buttons("Next")).toHaveLength(0)
		// Take two out and put them back in yellow.
		for (let i = 0; i < 2; i++) await act(async () => buttons("Take out red counter")[0]!.click())
		await tap("Use yellow")
		expect(btn("Use yellow").getAttribute("aria-pressed")).toBe("true")
		for (let i = 0; i < 2; i++) await act(async () => buttons("Put in yellow counter")[0]!.click())
		expect(host.querySelector(".sp-tally")?.textContent).toBe("3 + 2 = 5")
		await tap("I'm done")
		expect(spoken.at(-1)).toMatch(/^3 red and 2 yellow make 5\. /)
		expect(buttons("Next")).toHaveLength(1)
	})

	test("build with a fixed split: 5 red, the rest yellow", async () => {
		await mount(
			one("k3", [
				{
					type: "build",
					say: "Fill the top row with 5 red. The rest are yellow.",
					target: 7,
					container: "ten-frame",
					item: "counter",
					twoColor: true,
					firstPart: 5,
				},
			]),
		)
		for (let i = 0; i < 4; i++) await act(async () => buttons("Put in red counter")[0]!.click())
		await tap("Use yellow")
		for (let i = 0; i < 3; i++) await act(async () => buttons("Put in yellow counter")[0]!.click())
		await tap("I'm done")
		expect(spoken.at(-1)).toContain("We need 5 red")
		// The last hint shows the answer: 5 red, then 2 yellow.
		await tap("Help")
		await tap("Help")
		const filled = [...host.querySelectorAll(".sp-build-cell")].map((c) =>
			c.getAttribute("aria-label"),
		)
		expect(filled.slice(0, 7)).toEqual([
			...Array(5).fill("Take out red counter"),
			...Array(2).fill("Take out yellow counter"),
		])
		await tap("I'm done")
		expect(spoken.at(-1)).toBe("5 red and 2 yellow make 7. That's it! You kept trying.")
	})

	test("build on a double ten frame in two colours: the top ten is red, the extras yellow, the top first", async () => {
		await mount(
			one("k3", [
				{
					type: "build",
					say: "Make 12. Fill the top ten frame first.",
					target: 12,
					container: "double-ten-frame",
					item: "counter",
					twoColor: true,
				},
			]),
		)
		expect(buttons("Use red")).toHaveLength(0)
		const cells = () => [...host.querySelectorAll<HTMLButtonElement>(".sp-build-cell")]
		// 9 on top and 3 below is 12, but the top ten isn't full.
		for (let i = 0; i < 9; i++) await act(async () => cells()[i]!.click())
		for (let i = 10; i < 13; i++) await act(async () => cells()[i]!.click())
		expect(cells()[10]!.getAttribute("aria-label")).toBe("Take out yellow counter")
		await tap("I'm done")
		expect(spoken.at(-1)).toContain("Fill the top ten frame first")
		await act(async () => cells()[12]!.click())
		await act(async () => cells()[9]!.click())
		await tap("I'm done")
		expect(spoken.at(-1)).toMatch(/^10 red and 2 yellow make 12\./)
	})

	test("count on a ten frame: two rows of five with the empty boxes drawn, and a second frame past ten", async () => {
		const frame = (count: number) => ({
			type: "count" as const,
			say: "Count the ten frame.",
			picture: "apple",
			count,
			arrangement: "ten-frame" as const,
			options: [count - 1, count, count + 1],
			answer: count,
		})
		await mount(one("k3", [frame(8), frame(13)]))
		const frames = () => [...host.querySelectorAll(".sp-count-frame")]
		const filled = () =>
			frames().map((f) => [...f.children].map((box) => (box.querySelector("button") ? 1 : 0)))
		expect(filled()).toEqual([[1, 1, 1, 1, 1, 1, 1, 1, 0, 0]])
		await tap("8")
		await tap("Next")
		expect(filled().map((f) => f.length)).toEqual([10, 10])
		expect(filled()[1]).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 0])
	})

	test("equation: the unknown can be any number and the total can come first", async () => {
		await mount(
			one("k3", [
				{
					type: "equation",
					say: "What goes with 3 to make 5?",
					a: 3,
					b: 2,
					op: "+",
					unknown: "b",
					resultFirst: true,
					options: [1, 2, 3],
					answer: 2,
					picture: "apple",
				},
				{
					type: "equation",
					say: "Find the missing part.",
					a: 4,
					b: 5,
					op: "+",
					unknown: "a",
					options: [3, 4, 5],
					answer: 4,
				},
			]),
		)
		const eq = () => host.querySelector(".sp-equation")!
		expect(eq().textContent).toBe("5 = 3 + ?")
		expect(eq().getAttribute("aria-label")).toBe("5 equals 3 plus what")
		// 3 apples, then 2 empty boxes to count.
		const groups = host.querySelector(".sp-groups")!
		expect(groups.querySelectorAll(".sp-cell:not(.sp-blank)")).toHaveLength(3)
		expect(groups.querySelectorAll(".sp-blank")).toHaveLength(2)
		await tap("3")
		expect(btn("3").className).toContain("dim")
		await tap("2")
		expect(eq().textContent).toBe("5 = 3 + 2")
		expect(host.querySelectorAll(".sp-groups .sp-blank")).toHaveLength(0)
		await tap("Next")
		expect(eq().textContent).toBe("? + 5 = 9")
		await tap("4")
		expect(eq().textContent).toBe("4 + 5 = 9")
	})

	test("equation: times and divided by are shown, spoken and drawn as equal rows", async () => {
		await mount(
			one("k3", [
				{
					type: "equation",
					say: "How many apples in 3 rows of 4?",
					a: 3,
					b: 4,
					op: "×",
					options: [7, 12, 34],
					answer: 12,
					picture: "apple",
				},
				{
					type: "equation",
					say: "Share 12 into 3 rows.",
					a: 12,
					b: 3,
					op: "÷",
					options: [3, 4, 9],
					answer: 4,
					picture: "apple",
				},
				{
					type: "equation",
					say: "What times 2 makes 8?",
					a: 4,
					b: 2,
					op: "×",
					unknown: "a",
					options: [3, 4, 6],
					answer: 4,
				},
			]),
		)
		const eq = () => host.querySelector(".sp-equation")!
		const rows = () =>
			[...host.querySelectorAll(".sp-array .sp-row")].map(
				(r) => r.querySelectorAll(".sp-cell").length,
			)
		expect(eq().textContent).toBe("3 \u00d7 4 = ?")
		expect(eq().getAttribute("aria-label")).toBe("3 times 4 equals what")
		expect(rows()).toEqual([4, 4, 4])
		await tap("7")
		expect(btn("7").className).toContain("dim")
		await tap("12")
		expect(eq().textContent).toBe("3 \u00d7 4 = 12")
		await tap("Next")
		expect(eq().textContent).toBe("12 \u00f7 3 = ?")
		expect(eq().getAttribute("aria-label")).toBe("12 divided by 3 equals what")
		expect(rows()).toEqual([4, 4, 4])
		await tap("4")
		expect(eq().textContent).toBe("12 \u00f7 3 = 4")
		await tap("Next")
		expect(eq().textContent).toBe("? \u00d7 2 = 8")
		expect(eq().getAttribute("aria-label")).toBe("what times 2 equals 8")
		expect(rows()).toEqual([]) // no picture named: no rows drawn
		await tap("4")
		expect(eq().textContent).toBe("4 \u00d7 2 = 8")
	})

	test("array controls reflect touch and change the shaded rows and columns", async () => {
		const lesson = structuredClone(lessonOf("k3"))
		lesson.interactive!.screens = [
			{ type: "model", say: "Shade 3 rows of 4.", model: { kind: "array", rows: 3, columns: 4 } },
			lesson.interactive!.screens.at(-1)!,
		]
		await mount(lesson, { stepMs: 0 })
		await tap("2 by 5")
		for (const [name, before, after] of [
			["Rows", "2", "3"],
			["Columns", "5", "4"],
		] as const) {
			const field = host.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`)!
			expect(field.value).toBe(before)
			await act(async () => {
				field.value = after
				field.dispatchEvent(new Event("change", { bubbles: true }))
				await sleep(5)
			})
		}
		expect(host.querySelectorAll(".sp-model-spot[aria-pressed=true]").length).toBe(12)
		await tap("I'm done")
		expect(buttons("Next").length).toBe(1)
	})
	test("coordinate controls plot and remove points on the same grid as touch", async () => {
		const lesson = structuredClone(lessonOf("k3"))
		lesson.interactive!.screens = [
			{
				type: "model",
				say: "Plot the two points.",
				model: {
					kind: "coordinate-plane",
					min: -8,
					max: 8,
					points: [
						{ x: -2, y: 3 },
						{ x: 0, y: 0 },
					],
				},
			},
			lesson.interactive!.screens.at(-1)!,
		]
		await mount(lesson, { stepMs: 0 })
		const dots = host.querySelectorAll<HTMLButtonElement>(".sp-model-spot")
		expect(dots.length).toBe(289)
		expect([...dots].every((dot) => dot.tabIndex === -1)).toBe(true)
		await tap("Plot point")
		expect(text()).toContain("Plotted: (0, 0)")
		await tap("Remove point")
		expect(text()).toContain("No points yet")
		await tap("(0, 0)")
		expect(buttons("Remove point").length).toBe(1)
		for (const [axis, choice] of [
			["x", "-2"],
			["y", "3"],
		] as const)
			await act(async () => {
				const select = host.querySelector<HTMLSelectElement>(
					`select[aria-label="${axis} coordinate"]`,
				)!
				select.value = choice
				select.dispatchEvent(new Event("change", { bubbles: true }))
				await sleep(5)
			})
		await tap("Plot point")
		expect(text()).toContain("Plotted: (0, 0), (-2, 3)")
		await tap("I'm done")
		expect(host.querySelector(".sp-axes")).toBeNull()
		expect(buttons("Next").length).toBe(1)
	})
	test("math tools: set by touch or by buttons, a wrong one is named, and the last hint sets it", async () => {
		const lesson = structuredClone(lessonOf("k3"))
		const end = lesson.interactive!.screens.at(-1)!
		const fraction = { kind: "fraction" as const, parts: 4, shaded: 3 }
		lesson.interactive!.screens = [
			{ type: "model", say: "Shade three fourths.", model: fraction },
			{ type: "model", say: "Show 3:30.", model: { kind: "clock", hour: 3, minute: 30 } },
			end,
		]
		const result = await mount(lesson, { stepMs: 0 })
		expect(type()).toBe("model")
		const spots = () => [...host.querySelectorAll<HTMLButtonElement>(".sp-model-spot")]
		expect(spots().length).toBe(4)
		const touch = (i: number) => act(async () => spots()[i]!.click())
		await touch(0)
		await tap("I'm done")
		expect(text()).toContain("4 equal parts, 1 shaded")
		await touch(2)
		await tap("I'm done")
		await tap("Next")
		// the clock: help until it is set for her, then she says so herself
		expect(text()).toContain("Show 3:30.")
		expect(spots().length + host.querySelectorAll(".sp-model-steps button").length).toBeGreaterThan(
			0,
		)
		for (let i = 0; i < 3; i++) await tap("Help")
		// nothing left that would take the shown answer apart
		expect(text()).toContain('Look at it, then tap "I\'m done".')
		expect(spots().length + host.querySelectorAll(".sp-model-steps button").length).toBe(0)
		await tap("I'm done")
		await tap("Next")
		await act(async () => sleep(20))
		const { rows } = result
		expect(rows.map((row) => row.result)).toEqual(["correct", "incorrect"])
		expect(rows[0]).toMatchObject({ asked: "Shade three fourths." })
		expect(rows[0]!.chose).toHaveLength(1)
		expect(rows[1]!.chose).toBeUndefined()
	})

	test("letters and things in order: a short pause after each tile, as the rest slide over", async () => {
		const say = "Put them in order."
		const items = ["1", "2", "3"].map((text) => ({ text }))
		await mount(one("k3", [{ type: "order", say, items } as never]))
		const tray = () => host.querySelector(".sp-choices")!.className
		expect(tray()).not.toContain("sp-slid")
		await tap("1")
		expect(tray()).toContain("sp-slid-1")
		await tap("2")
		// another name, or the pause would not start again
		expect(tray()).toContain("sp-slid-0")
		const css = await Bun.file(new URL("./styles.css", import.meta.url)).text()
		expect(css).toMatch(/\.sp-slid-1 \{\s*animation: sp-next-pause 0\.35s !important;/)
		expect(css).toMatch(/\.sp-slid-0 \{\s*animation: sp-moved-pause 0\.35s !important;/)
	})

	test("number line: counting down and skip counting by tens", async () => {
		await mount(
			one("k3", [
				{
					type: "number-line",
					say: "Count down for the rocket!",
					from: 5,
					to: 0,
					missing: [3],
					options: [2, 3, 4],
				},
				{
					type: "number-line",
					say: "Count by tens.",
					from: 10,
					to: 40,
					step: 10,
					missing: [30],
					options: [29, 30, 31],
				},
			]),
		)
		const ticks = () => [...host.querySelectorAll(".sp-line li")].map((li) => li.textContent)
		expect(ticks()).toEqual(["5", "4", "?", "2", "1", "0"])
		expect(host.querySelector(".sp-line")?.getAttribute("aria-label")).toBe(
			"Number line from 5 to 0, counting down",
		)
		await tap("3")
		expect(ticks()).toEqual(["5", "4", "3", "2", "1", "0"])
		await tap("Next")
		expect(ticks()).toEqual(["10", "20", "?", "40"])
		expect(host.querySelector<HTMLElement>(".sp-line")!.style.gridTemplateColumns).toBe(
			"repeat(4, minmax(0, 1fr))",
		)
		await tap("31")
		expect(btn("31").className).toContain("dim")
		await tap("30")
		expect(ticks()).toEqual(["10", "20", "30", "40"])
	})

	const bee: Screen = {
		type: "place",
		say: "Put the bee next to the flower.",
		hints: ["Next to means beside it."],
		items: [{ picture: "bee", name: "the bee" }],
		spots: [
			{ picture: "flower", name: "the flower" },
			{ empty: true, name: "next to the flower" },
		],
		answer: [1],
	}

	test("place: tap the thing, then tap its spot; a wrong spot climbs the hint ladder gently", async () => {
		const r = await mount(one("k1", [bee]))
		expect(type()).toBe("place")
		expect(spoken.at(-1)).toContain("Put the bee next to the flower.")
		expect(btn("the bee").getAttribute("aria-pressed")).toBe("true")
		await tap("the bee")
		expect(spoken.at(-1)).toBe("the bee")
		await tap("Put it on the flower")
		expect(spoken.at(-1)).toBe("That's the flower. Next to means beside it.")
		expect(buttons("Next")).toHaveLength(0)
		// The bee is still in the tray; the spot it belongs in is marked once she asks for more help.
		expect(btn("the bee")).toBeTruthy()
		await tap("Help")
		await tap("Help")
		expect(btn("Put it next to the flower").className).toContain("show-answer")
		await tap("Put it next to the flower")
		expect(buttons("the bee")).toHaveLength(0)
		expect(btn("Put it next to the flower").querySelector(".sp-spot-placed")).not.toBeNull()
		expect(spoken.at(-1)).toBe("That's it! You kept trying.")
		await tap("Next")
		expect(r.rows[0]).toMatchObject({
			note: "screen 1 (place)",
			hint_level: 3,
			num_choices: 2,
			prompt_type: "recognize_choice",
		})
	})

	test("place: dragging with a finger or the mouse drops the thing where it is let go", async () => {
		await mount(one("k1", [bee]))
		const target = btn("Put it next to the flower")
		const wrong = btn("Put it on the flower")
		const under = { el: wrong as Element }
		// happy-dom has no layout, so say what is under the pointer; the own property hides the prototype's.
		Object.defineProperty(document, "elementsFromPoint", {
			configurable: true,
			value: () => [under.el],
		})
		try {
			const drag = async (toX: number) => {
				const item = btn("the bee")
				await act(async () => {
					item.dispatchEvent(
						new PointerEvent("pointerdown", {
							bubbles: true,
							clientX: 10,
							clientY: 10,
							pointerId: 1,
						}),
					)
					item.dispatchEvent(
						new PointerEvent("pointermove", {
							bubbles: true,
							clientX: toX / 2,
							clientY: 60,
							pointerId: 1,
						}),
					)
				})
				expect(item.className).toContain("dragging")
				expect(item.style.transform).toContain("translate(")
				await act(async () => {
					item.dispatchEvent(
						new PointerEvent("pointermove", {
							bubbles: true,
							clientX: toX,
							clientY: 120,
							pointerId: 1,
						}),
					)
					item.dispatchEvent(
						new PointerEvent("pointerup", {
							bubbles: true,
							clientX: toX,
							clientY: 120,
							pointerId: 1,
						}),
					)
					await sleep(5)
				})
			}
			await drag(200)
			expect(spoken.at(-1)).toContain("That's the flower.")
			expect(btn("the bee").className).not.toContain("dragging")
			under.el = target.querySelector(".sp-spot-guide") ?? target
			await drag(300)
			expect(buttons("the bee")).toHaveLength(0)
			expect(buttons("Next")).toHaveLength(1)
		} finally {
			Reflect.deleteProperty(document, "elementsFromPoint")
		}
	})

	test("place: a column scene, an empty spot with a faint guide, and copies of a picture", async () => {
		await mount(
			one("k1", [
				{
					type: "place",
					say: "Put the last piece in.",
					items: [{ picture: "turtle", name: "the turtle piece" }],
					spots: [{ picture: "turtle", empty: true, name: "the empty spot" }],
					answer: [0],
				},
				{
					type: "place",
					say: "Drag the 2 to the two clouds.",
					items: [{ numeral: 2, name: "the 2" }],
					spots: [{ picture: "cloud", dots: 2, name: "the two clouds" }],
					answer: [0],
					layout: "column",
				},
			]),
		)
		expect(host.querySelector(".sp-spot-empty .sp-spot-guide")).not.toBeNull()
		await tap("Put it in the empty spot")
		expect(host.querySelector(".sp-spot-guide")).toBeNull()
		await tap("Next")
		expect(host.querySelector(".sp-spots-column")).not.toBeNull()
		expect(host.querySelectorAll(".sp-spot-group [role=img]")).toHaveLength(2)
		await tap("Put it on the two clouds")
		expect(buttons("Next")).toHaveLength(1)
	})
})
