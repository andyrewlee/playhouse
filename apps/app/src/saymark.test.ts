/**
 * The grown-up marks each read-aloud: say-aloud and read-aloud
 * screens show "Got it" and "Not yet" in the grown-up strip; the marks are logged like scored
 * answers; Hand to child shows neither.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"

GlobalRegistrator.register({ url: "http://localhost/" })

const spoken: string[] = []
Object.assign(globalThis, {
	SpeechSynthesisUtterance: class {
		text: string
		onend: (() => void) | null = null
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
		onvoiceschanged: null,
	},
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let P: typeof import("./shell/pages")
let root: import("./shell/testing").Mounted | undefined
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	P = await import("./shell/pages")
})
afterAll(async () => {
	await GlobalRegistrator.unregister()
})
beforeEach(() => {
	localStorage.clear()
	spoken.length = 0
})

const SCREENS: Screen[] = [
	{
		type: "say-aloud",
		say: "Say a word that rhymes with bed.",
		hints: ["Bed, red... what else?", "Listen: bed, fed. Now you.", "Say it with me: red."],
		praise: "You found a rhyme!",
	},
	{ type: "read-word", say: "Read this word to your grown-up.", word: "dog" },
	{ type: "say-aloud", allowPointing: true, say: "Show or tell me something heavy." },
	{ type: "done", say: "All done!" },
]

const LESSON: CourseLesson = {
	id: "say-lesson",
	title: "Say it",
	level: "k3",
	unitId: "u",
	order: 1,
	strand: "literacy",
	standards: ["RF.K.2.a"],
	foundations: [],
	objective: "",
	durationMin: 10,
	materials: [],
	manipulatives: [],
	vocabulary: [],
	review: [],
	prerequisites: [],
	teacherEdition: [],
	printablePdfs: [],
	checks: [],
	source: "test",
	interactive: { screens: SCREENS },
}

async function mount(handedToChild = false) {
	if (root) {
		const old = root
		await old.unmount()
	}
	host?.remove()
	host = document.createElement("div")
	document.body.appendChild(host)
	const result = { rows: [] as import("./engine/mastery").Attempt[] }
	root = await T.mountPage(
		P.playerPage({
			lesson: LESSON,
			level: "k3",
			settings: { rate: 1, sound: false, name: "", askWhy: false },
			handedToChild,
			onFinish: (rows) => {
				result.rows = rows
			},
		}),
		host,
		{ onEmit: () => {} },
	)
	return result
}

const named = (name: string) =>
	[...host.querySelectorAll<HTMLButtonElement>("button")].filter(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
async function tap(name: string) {
	const b = named(name)[0]
	if (!b) throw new Error(`No button "${name}"`)
	await act(async () => {
		b.click()
		await sleep(5)
	})
}
const type = () => host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")

describe("grown-up marks on speaking screens", () => {
	test("Got it and Not yet sit in the grown-up strip and feed the attempt log", async () => {
		const r = await mount()
		expect(type()).toBe("say-aloud")
		const strip = host.querySelector(".sp-mark-say[data-adult]")
		expect(strip?.getAttribute("aria-label")).toBe("For grown-ups: did your child say it?")
		expect(named("Got it")).toHaveLength(1)
		expect(named("Not yet")).toHaveLength(1)
		// Not yet climbs the lesson's own hint ladder, like a wrong tap.
		await tap("Not yet")
		expect(spoken.at(-1)).toContain("Bed, red")
		await tap("Got it")
		expect(spoken.at(-1)).toBe("You found a rhyme!")
		// Marked: the strip goes, the child just carries on.
		expect(host.querySelector(".sp-mark-say")).toBeNull()
		expect(host.textContent).not.toMatch(/score|✓|★/)
		await tap("Next")

		// read-word with nothing to tap: Not yet at every step, then it is logged as not yet.
		expect(type()).toBe("read-word")
		for (let i = 0; i < 3; i++) await tap("Not yet")
		expect(spoken.at(-1)).toBe("Let's say it together.")
		await tap("Not yet")
		expect(spoken.at(-1)).toContain("come back to it another day")
		await tap("Next")

		expect(host.querySelector(".sp-mark-say")?.textContent).toContain("pointing or saying")
		expect(host.querySelector('[aria-label="Point or say it"]')).not.toBeNull()
		// Skipping the marks (just Next) logs nothing.
		expect(type()).toBe("say-aloud")
		await tap("Next")
		expect(host.querySelector("h1")?.textContent).toBe("All done")
		expect(r.rows.map((x) => [x.note, x.result, x.hint_level, x.scored_by, x.prompt_type])).toEqual(
			[
				["screen 1 (say-aloud): grown-up marked", "correct", 1, "parent", "recall_say"],
				["screen 2 (read-word): grown-up marked", "incorrect", 3, "parent", "recall_say"],
			],
		)
	})

	test("Hand to child shows no marks and logs nothing for speaking screens", async () => {
		const r = await mount(true)
		expect(type()).toBe("say-aloud")
		expect(named("Got it")).toHaveLength(0)
		expect(named("Not yet")).toHaveLength(0)
		await tap("Next")
		await tap("Next")
		await tap("Next")
		expect(host.querySelector("h1")?.textContent).toBe("All done")
		expect(r.rows).toEqual([])
	})
})
