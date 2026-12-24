/**
 * Every ready style, played to the end on the real page, with a keyboard's presses: the app, the
 * route, the page and the engine together. The frames are turned by hand, so a game takes no time.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test"
import type { Pose } from "./bodies"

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

/** Who the camera sees, in place of the camera and its tracker. */
let seeing: Pose[] = []
let left = false
void mock.module("./camera", () => ({
	openCamera: async (_: HTMLVideoElement, leave: AbortSignal) => {
		left = false
		leave.addEventListener("abort", () => (left = true))
		return {
			aspect: () => 4 / 3,
			next: () => new Promise<Pose[]>((resolve) => setTimeout(() => resolve(seeing), 15)),
		}
	},
}))
/** Somebody standing (or, near the bottom, sitting) with their right hand somewhere. */
const somebody = (hand: readonly [number, number] = [0.42, 1.1]): Pose =>
	Array.from({ length: 17 }, (_, i) => {
		const places: Record<number, readonly [number, number]> = {
			0: [0, -0.5],
			5: [-0.35, 0],
			6: [0.35, 0],
			9: [-0.42, 1.1],
			10: hand,
			11: [-0.22, 1],
			12: [0.22, 1],
			15: [-0.22, 2.4],
			16: [0.22, 2.4],
		}
		const [x, y] = places[i] ?? [0, 0]
		return { x: 0.5 - (x * 0.18) / (4 / 3), y: 0.4 + y * 0.18, score: places[i] ? 0.9 : 0 }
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

	/** Real time, for the camera. */
	const wait = (ms: number) =>
		T.act(async () => {
			await new Promise((resolve) => setTimeout(resolve, ms))
		})
	const check = () => host().querySelector(".play-check")

	test("with the camera, everybody is helped to a good spot, and a raised hand starts the game", async () => {
		seeing = []
		await open(`game/pop/${lesson}`)
		said.length = 0
		await T.act(async () => named("Play with the camera")!.click())
		await wait(1100)
		expect(said).toEqual(["Come where the camera can see you."])
		expect(named("Start now")).toBeDefined()
		seeing = [somebody()]
		await wait(1100)
		expect(said.at(-1)).toBe("Good spot! Put a hand up high to start.")
		expect(host().querySelector(".play-thing")).toBeNull()
		seeing = [somebody([0.4, -0.95])]
		await wait(1100)
		expect(check()).toBeNull()
		expect(host().querySelector(".play-thing")).not.toBeNull()
		expect(left).toBe(false)
		await open("games")
		expect(left).toBe(true)
	}, 20_000)

	test("the check can be skipped, and a game played sitting down says so", async () => {
		seeing = []
		await open(`game/moves/${lesson}`)
		const sitting = () => all("[role=switch]")[0]!
		expect(sitting().getAttribute("aria-checked")).toBe("false")
		await T.act(async () => sitting().click())
		expect(sitting().getAttribute("aria-checked")).toBe("true")
		await T.act(async () => named("Play with the camera")!.click())
		await wait(200)
		await T.act(async () => named("Start now")!.click())
		expect(check()).toBeNull()
		seeing = [somebody()]
		await wait(500)
		const moves = all("[data-move]").map((option) => option.textContent ?? "")
		expect(moves.length).toBeGreaterThan(1)
		expect(moves.join()).toContain("Lean left")
		expect(moves.join()).not.toMatch(/Step|Jump/)
	}, 20_000)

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
