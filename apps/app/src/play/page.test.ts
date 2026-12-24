/**
 * Every ready style, played to the end on the real page, with a keyboard's presses: the app, the
 * route, the page and the engine together. The frames are turned by hand, so a game takes no time.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
const said: string[] = []
Object.assign(globalThis, {
	SpeechSynthesisUtterance: class {
		constructor(readonly text: string) {}
	},
})
Object.defineProperty(window, "speechSynthesis", {
	configurable: true,
	value: {
		getVoices: () => [],
		cancel: () => {},
		speak: (line: { text: string }) => void said.push(line.text),
	},
})

let T: typeof import("../shell/testing")
let root: import("../shell/testing").Mounted | null = null
let styles: readonly { id: string; name: string }[] = []
let lesson = ""

/** The frames waiting to be drawn, and the time they are drawn at. */
let frames: FrameRequestCallback[] = []
let clock = 0

beforeAll(async () => {
	T = await import("../shell/testing")
	styles = (await import("@playhouse/curriculum")).PLAY_STYLES
	const { COURSE } = await import("../course/data")
	const { canMove } = await import("../course/movinggames")
	lesson = [...COURSE.lessons.values()].find((each) => each.level === "k3" && canMove(each))!.id
})
afterAll(async () => {
	await root?.unmount()
	await GlobalRegistrator.unregister()
})

const host = () => document.body
const all = (selector: string) => [...host().querySelectorAll<HTMLElement>(selector)]
const named = (text: string) => all("button").find((b) => b.textContent?.trim() === text)

async function open(path: string) {
	await root?.unmount()
	localStorage.clear()
	localStorage.setItem(
		"playhouse-settings-v1",
		JSON.stringify({
			current: { level: "k3", unit: 1, week: 1 },
			setup: { done: true, starts: {} },
		}),
	)
	window.location.hash = `#/${path}`
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	root = await T.mountApp(el)
	await T.act(async () => {})
}

/** Turns the frames for this many seconds of the game. */
async function turn(seconds: number) {
	await T.act(async () => {
		for (let i = 0; i < seconds * 20; i++) {
			clock += 50
			for (const frame of frames.splice(0)) frame(clock)
		}
	})
}

describe("the moving games", () => {
	test("each style can be started, answered from the keyboard and finished", async () => {
		const real = window.requestAnimationFrame
		for (const { id, name } of styles) {
			await open(`game/${id}/${lesson}`)
			expect(host().querySelector("h1")?.textContent).toBe(name)
			frames = []
			clock = performance.now()
			const hold = (frame: FrameRequestCallback) => frames.push(frame)
			window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
			await T.act(async () => named("Play")!.click())
			said.length = 0
			for (let i = 0; i < 150 && !named("Play again"); i++) {
				await turn(1)
				// each thing in turn, right or wrong: the hints and the wrong answers get used too
				const things = all("[data-act]:not([aria-pressed]), [data-move]")
				const next = things[i % Math.max(1, things.length)]
				await T.act(async () => next?.click())
				const bins = all(".play-bin")
				if (bins.length > 0) await T.act(async () => bins[i % bins.length]!.click())
			}
			window.requestAnimationFrame = globalThis.requestAnimationFrame = real
			expect([id, named("Play again") !== undefined]).toEqual([id, true])
			expect(said.at(-1)).toContain(`You played ${name}`)
		}
	}, 60_000)

	test("the Games page offers every style for the lesson, and so does the child's", async () => {
		await open(`games/${lesson}`)
		const links = all(".games-list a").map((a) => a.getAttribute("href"))
		expect(links).toEqual(styles.map(({ id }) => `#/game/${id}/${lesson}`))
		await open("child-games")
		expect(all(".tile")).toHaveLength(styles.length)
		await T.act(async () => all(".tile")[0]!.click())
		expect(window.location.hash).toStartWith("#/child-game/pop/")
	})
})
