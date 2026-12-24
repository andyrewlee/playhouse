/**
 * The child's drag and tap screens with a keyboard or a switch only (Tab to move, Enter or Space
 * to press): place, sort and build can be finished without a pointer, focus is never dropped on
 * the page when a button goes away, each new screen starts at its prompt, and the way out needs a
 * press and hold, so one stray press can't leave the lesson.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"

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

async function mount(level: "k1" | "k2" | "k3", screens: Screen[]) {
	if (root) {
		const r = root
		await r.unmount()
	}
	host = document.createElement("div")
	document.body.replaceChildren(host)
	const base = fixture.sampleLevel(level).units[0]!.lessons[0]!
	const lesson: CourseLesson = { ...base, interactive: { screens } }
	const result = { exited: 0 }
	root = await T.mountPage(
		P.playerPage({
			lesson,
			level,
			settings: { rate: 1, sound: false, name: "", reduceMotion: false },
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

const nameOf = (el: Element) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""

/** What Tab visits, in order: enabled buttons, links, fields and anything with tabindex 0. */
function tabbables(): HTMLElement[] {
	return [
		...host.querySelectorAll<HTMLElement>(
			'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
		),
	].filter((el) => !el.closest("[aria-hidden=true], [inert]"))
}

function key(el: Element, type: "keydown" | "keyup", k: string): boolean {
	return el.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }))
}

/** Press Tab until focus is on the control with this name (as a keyboard or switch would). */
async function tabTo(name: string): Promise<HTMLElement> {
	const order = tabbables()
	const start = order.indexOf(document.activeElement as HTMLElement)
	for (let step = 1; step <= order.length; step++) {
		const el = order[(start + step) % order.length]!
		await act(async () => {
			key(document.activeElement ?? host, "keydown", "Tab")
			el.focus()
		})
		if (nameOf(el) === name) return el
	}
	throw new Error(`Tab never reaches "${name}". Order: ${order.map(nameOf).join(" | ")}`)
}

/** Enter or Space on the focused control, as a browser does: a button is clicked unless the key was cancelled. */
async function press(k: "Enter" | " " = "Enter") {
	const el = document.activeElement as HTMLElement
	await act(async () => {
		const go = key(el, "keydown", k)
		if (go && el.tagName === "BUTTON") el.click()
		key(el, "keyup", k)
		await sleep(5)
	})
}

/** Focus is on a real control or the prompt, never dropped on the page. */
function expectFocusKept() {
	const a = document.activeElement
	expect(a && a !== document.body && host.contains(a)).toBe(true)
}

const bee: Screen = {
	type: "place",
	say: "Put the bee next to the flower.",
	items: [{ picture: "bee", name: "the bee" }],
	spots: [
		{ picture: "flower", name: "the flower" },
		{ empty: true, name: "next to the flower" },
	],
	answer: [1],
}
const sort: Screen = {
	type: "sort",
	say: "Put the animals in the barn and the food on the plate.",
	bins: [
		{ picture: "house", text: "Animals" },
		{ picture: "cake", text: "Food" },
	],
	items: [
		{ picture: "pig", bin: 0 },
		{ picture: "apple", bin: 1 },
	],
}
const build: Screen = {
	type: "build",
	say: "Put 3 bugs in the frame.",
	target: 3,
	container: "five-frame",
	item: "ladybug",
}

describe("keyboard and switch play", () => {
	test("place: Tab to the thing, Enter, Tab to its spot, Enter; then Next and the next prompt", async () => {
		await mount("k1", [bee, build])
		const order = tabbables().map(nameOf)
		expect(order).toContain("the bee")
		expect(order).toContain("Put it next to the flower")
		await tabTo("the bee")
		await press()
		expect(spoken.at(-1)).toBe("the bee")
		await tabTo("Put it on the flower")
		await press(" ")
		// A wrong spot is said back and shown as a caption for screen readers and grown-ups.
		expect(host.querySelector(".sp-feedback[role=status]")?.textContent).toContain(
			"That's the flower.",
		)
		expectFocusKept()
		await tabTo("Put it next to the flower")
		await press()
		expect(host.querySelector(".sp-spot-placed")).not.toBeNull()
		expectFocusKept()
		await tabTo("Next")
		await press()
		expect(host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")).toBe("build")
		// The new screen starts at its prompt.
		expect(document.activeElement?.className).toBe("sp-say")
		expect(document.activeElement?.textContent).toBe("Put 3 bugs in the frame.")
	})

	test("sort: each thing can be chosen and put in its bin from the keyboard", async () => {
		await mount("k2", [sort])
		await tabTo("pig")
		await press()
		await tabTo("Put in Animals")
		await press()
		expectFocusKept()
		await tabTo("apple")
		await press()
		expect(document.activeElement?.getAttribute("aria-pressed")).toBe("true")
		await tabTo("Put in Food")
		await press()
		expectFocusKept()
		await tabTo("Next")
	})

	test("build: fill cells with Space, take one out, then I'm done; focus moves on to Next", async () => {
		await mount("k3", [build])
		for (let i = 0; i < 4; i++) {
			await tabTo("Put in ladybug")
			await press(" ")
		}
		expect(host.querySelector(".sp-tally")?.textContent).toBe("4")
		await tabTo("Take out ladybug")
		await press()
		await tabTo("I'm done")
		await press()
		// "I'm done" goes away once it's right; focus lands on Next, not on the page.
		expect(nameOf(document.activeElement!)).toBe("Next")
	})

	test("a two-colour build picks its colour from the keyboard too", async () => {
		await mount("k3", [
			{
				type: "build",
				say: "Make 2 with red and yellow.",
				target: 2,
				container: "five-frame",
				item: "counter",
				twoColor: true,
			},
		])
		await tabTo("Put in red counter")
		await press()
		await tabTo("Use yellow")
		await press()
		await tabTo("Put in yellow counter")
		await press()
		await tabTo("I'm done")
		await press()
		expect(spoken.at(-1)).toMatch(/^1 red and 1 yellow make 2\./)
	})

	test("when Help narrows the choices, focus on a removed choice moves to one that's left", async () => {
		await mount("k3", [
			{
				type: "choose",
				say: "Tap the cat.",
				options: [{ picture: "dog" }, { picture: "pig" }, { picture: "cat" }],
				answer: 2,
			},
		])
		await tabTo("dog")
		await press()
		await tabTo("pig")
		await press()
		// Two misses: the hint ladder hides the wrong ones, the focused one included.
		expect([...host.querySelectorAll(".sp-choice")].map(nameOf)).not.toContain("pig")
		expectFocusKept()
		expect(host.querySelector(".sp-choice.right")).toBeNull()
	})

	test("a right answer shows a tick as well as the colour", async () => {
		await mount("k3", [
			{
				type: "choose",
				say: "Tap the cat.",
				options: [{ picture: "dog" }, { picture: "cat" }],
				answer: 1,
			},
		])
		await tabTo("cat")
		await press()
		expect(host.querySelector(".sp-choice.right .sp-mark")?.textContent).toBe("✓")
	})

	test("the way out needs a press and hold: one Enter or a tap doesn't leave", async () => {
		const r = await mount("k1", [bee])
		const back = await tabTo("Back to the lesson page (press and hold)")
		await press()
		await press(" ")
		await act(async () => {
			back.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
			back.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))
			await sleep(5)
		})
		expect(r.exited).toBe(0)
		expect(host.querySelector(".hold-hint")?.textContent).toBe("Press and hold")
		// Holding Enter (auto-repeat included) for the full time does leave.
		await act(async () => {
			key(back, "keydown", "Enter")
			back.dispatchEvent(
				new KeyboardEvent("keydown", { key: "Enter", repeat: true, bubbles: true }),
			)
			await sleep(1300)
		})
		expect(r.exited).toBe(1)
	})
})
