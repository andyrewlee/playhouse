/**
 * Every ready style, played to the end on the real page, with a keyboard's presses: the app, the
 * route, the page and the engine together. The frames are turned by hand, so a game takes no time.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test"
import type { CourseLesson } from "@playhouse/curriculum"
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
/** The camera is unplugged. */
let broken = false
void mock.module("./camera", () => ({
	openCamera: async (_: HTMLVideoElement, leave: AbortSignal) => {
		left = false
		leave.addEventListener("abort", () => (left = true))
		return {
			aspect: () => 4 / 3,
			next: () =>
				new Promise<Pose[]>((resolve, reject) =>
					setTimeout(() => (broken ? reject(new Error("none")) : resolve(seeing)), 15),
				),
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
/** The games that sort and put in order, each with a lesson that has it. */
let puts: readonly { id: string; name: string; lesson: string }[] = []

/** The frames waiting to be drawn, and the time they are drawn at. */
let frames: FrameRequestCallback[] = []
let clock = 0

beforeAll(async () => {
	T = await import("../shell/testing")
	styles = (await import("@playhouse/curriculum")).PLAY_STYLES
	const { COURSE } = await import("../course/data")
	const { askFrom, canMove, movingGame } = await import("../course/movinggames")
	const { questionsFor } = await import("./questions")
	/** Every question of these games is one to choose from: numbers are weighed and walked to further down. */
	const picks = (each: CourseLesson) =>
		["pop", "march"].every((id) => {
			const game = movingGame(id, each)
			const all = game ? questionsFor(game, askFrom(SEED, "steady")) : []
			return all.length > 0 && all.every(({ aim }) => aim === "pick")
		})
	lesson = [...COURSE.lessons.values()].find(
		(each) => each.level === "k3" && canMove(each) && picks(each),
	)!.id
	const { PUT_GAMES } = await import("@playhouse/curriculum")
	puts = PUT_GAMES.map(({ id, name }) => {
		const has = [...COURSE.ordered.get("g3")!, ...COURSE.ordered.get("k3")!].find(
			(each) => movingGame(id, each) !== undefined,
		)!
		return { id, name, lesson: has.id }
	})
	// the whole app and course: far more than the usual five seconds when the computer is busy
}, 60_000)
afterAll(async () => {
	await root?.unmount()
	await GlobalRegistrator.unregister()
}, 60_000)

const host = () => document.body
const all = (selector: string) => [...host().querySelectorAll<HTMLElement>(selector)]
const named = (text: string) => all("button").find((b) => b.textContent?.trim() === text)

/** A game's seed comes from the clock when it opens; here it is always this one, so every run is the same. */
const SEED = 12_345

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
	const realNow = Date.now
	Date.now = () => realNow() - (realNow() % 100_000) + SEED
	try {
		root = await T.mountApp(el)
		await T.act(async () => {})
	} finally {
		Date.now = realNow
	}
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

/** Waits for something the page is still getting ready, however busy the computer is. */
async function until(ready: () => unknown) {
	for (let i = 0; i < 200 && !ready(); i++)
		await T.act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20))
		})
	expect(Boolean(ready())).toBe(true)
}

/** On a number line: says "here" where the marker is, then goes the way each hint says, as a child would. */
async function goAsTold(): Promise<boolean> {
	const step = (key: string) =>
		T.act(async () => host().querySelector<HTMLElement>(`[data-step=${key}]`)?.click())
	if (!host().querySelector("[data-step=here]")) return false
	for (let i = 0; i < 40 && host().querySelector("[data-step=here]"); i++) {
		const hint = host().querySelector(".play-caption")?.textContent ?? ""
		if (hint.includes("more than")) await step("more")
		if (hint.includes("less than")) await step("less")
		await step("here")
		await turn(0.2)
	}
	return true
}

describe("the moving games", () => {
	test("each style, and each game that sorts or orders, can be started, answered from the keyboard and finished", async () => {
		const real = window.requestAnimationFrame
		const games = [...styles.map((style) => ({ ...style, lesson })), ...puts]
		for (const { id, name, lesson: from } of games) {
			await open(`game/${id}/${from}`)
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
				if (bins.length > 0) {
					// another box each time round, so that every one of them is tried for each thing
					const box = Math.floor(i / Math.max(1, things.length)) % bins.length
					await T.act(async () => bins[box]!.click())
				}
			}
			window.requestAnimationFrame = globalThis.requestAnimationFrame = real
			expect([id, named("Play again") !== undefined]).toEqual([id, true])
			expect(said.at(-1)).toContain(`You played ${name}`)
			expect(document.activeElement?.textContent).toBe("Play again")
		}
	}, 60_000)

	test("a miss by touch is kept as practice; with the camera only one missed again is", async () => {
		const { COURSE } = await import("../course/data")
		const { fromScreens, ROUNDS_PER_GAME } = await import("./questions")
		const picks = (id: string) =>
			new Map(
				fromScreens(COURSE.lessons.get(id)!).flatMap((q) =>
					q.aim === "pick" ? [[q.say, q.choices[q.answer]!.label] as const] : [],
				),
			)
		const found = [...COURSE.lessons.values()].find((each) => {
			const own = fromScreens(each)
			return (
				each.level === "k3" && own.length >= ROUNDS_PER_GAME && picks(each.id).size === own.length
			)
		})!
		const rights = picks(found.id)
		const real = { frame: window.requestAnimationFrame, now: performance.now }
		seeing = []
		/** Misses the first question once, and again when it comes back if `twice`. */
		const game = async (button: string, twice: boolean) => {
			await open(`game/pop/${found.id}`)
			frames = []
			const hold = (frame: FrameRequestCallback) => frames.push(frame)
			window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
			performance.now = () => clock
			await T.act(async () => named(button)!.click())
			await T.act(async () => named("Start now")?.click())
			said.length = 0
			const missed = new Set<string>()
			let first = ""
			for (let i = 0; i < 150 && !named("Play again"); i++) {
				// long enough for the cheer and the next question
				await turn(3)
				const say = host().querySelector(".prompt-text")?.textContent ?? ""
				const again = all("[role=img]").some((el) => el.textContent === "🔁")
				if (rights.has(say)) first ||= say
				const time = `${say} ${again}`
				const miss = say === first && !missed.has(time) && (!again || twice)
				const get = all("[data-act]").find(
					(el) => (el.getAttribute("aria-label") === rights.get(say)) !== miss,
				)
				if (miss && get) missed.add(time)
				await T.act(async () => get?.click())
			}
			window.requestAnimationFrame = globalThis.requestAnimationFrame = real.frame
			performance.now = real.now
			expect(said.filter((line) => line.startsWith("Here's this one again."))).toHaveLength(1)
			expect(named("Play again")).toBeDefined()
			const rows = JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]") as object[]
			return { rows, first }
		}
		const touch = await game("Play", false)
		expect(touch.rows).toHaveLength(1)
		expect(touch.rows[0]).toMatchObject({
			skill_id: found.id,
			practice: true,
			asked: touch.first,
			note: "review: missed in the game Bubble pop",
		})
		expect((await game("Play with the camera", false)).rows).toEqual([])
		const twice = await game("Play with the camera", true)
		expect(twice.rows).toHaveLength(1)
		expect(twice.rows[0]).toMatchObject({ practice: true, asked: twice.first })
	}, 60_000)

	describe("with a second player", () => {
		const ADA = { id: "kid2", name: "Ada", level: "k2", interests: [], notes: "", changes: 0 }
		const MIA = { ...ADA, id: "kid1", name: "Mia", level: "k3" }
		/** What was asked of the server, and whether it can be reached. */
		let calls: { method: string; url: string; body: string }[] = []
		let reachable = true
		const realFetch = globalThis.fetch
		const real = { frame: window.requestAnimationFrame, now: performance.now }
		const signIn = async () => {
			const { pretendAccount } = await import("../account/Account")
			const { newDevice } = await import("../account/Device")
			const family = { person: "p@example.com", kids: [MIA, ADA], agents: [], pictures: [] }
			const device = { ...newDevice("p@example.com", "", family as never), kid: "kid1" }
			pretendAccount({ _tag: "SignedIn", device })
			calls = []
			globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
				const request = new Request(
					new URL(String((input as Request).url ?? input), "http://localhost/"),
					init,
				)
				const url = new URL(request.url).pathname
				calls.push({ method: request.method, url, body: await request.text() })
				if (!reachable) return new Response("", { status: 503 })
				// as the server says it: anything else counts as failed, and is sent again
				if (request.method === "PUT") return new Response(null, { status: 204 })
				const answer = url.endsWith("/version")
					? { mark: "", edits: { version: 1, lessons: {}, units: {} }, pictures: [] }
					: { settings: { pace: "gentle" } }
				return Response.json(answer)
			}) as typeof fetch
		}
		const reset = async () => {
			const { pretendAccount } = await import("../account/Account")
			pretendAccount({ _tag: "SignedOut", reachable: false, was: null })
			globalThis.fetch = realFetch
			reachable = true
		}
		/** Plays to the end, getting every question wrong first. */
		const playBadly = async (button = "Play") => {
			frames = []
			clock = performance.now()
			const hold = (frame: FrameRequestCallback) => frames.push(frame)
			window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
			performance.now = () => clock
			said.length = 0
			await T.act(async () => named(button)!.click())
			await T.act(async () => named("Start now")?.click())
			const turns = new Set<string>()
			for (let i = 0; i < 400 && !named("Play again"); i++) {
				await turn(1)
				const whose = host().querySelector(".play-turn")?.textContent
				if (whose) turns.add(whose)
				const things = all("[data-act]:not([aria-pressed]), [data-move]")
				await T.act(async () => things[i % Math.max(1, things.length)]?.click())
				const bins = all(".play-bin")
				if (bins.length > 0) await T.act(async () => bins[i % bins.length]!.click())
			}
			window.requestAnimationFrame = globalThis.requestAnimationFrame = real.frame
			performance.now = real.now
			expect(named("Play again")).toBeDefined()
			return [...turns].toSorted((a, b) => a.localeCompare(b))
		}
		const rows = () =>
			JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]") as {
				skill_id: string
				asked: string
				practice?: boolean
			}[]
		const puts = () => calls.filter((call) => call.method === "PUT")
		/** What came back in somebody's turns, which is what they missed. */
		const missedBy = (name: string): string[] => {
			const start = `${name}'s turn. Here's this one again. `
			return said.flatMap((line) => (line.startsWith(start) ? [line.slice(start.length)] : []))
		}
		/** Every miss is kept once, and nothing else is. */
		const expectKept = (kept: readonly { asked: string }[], missed: readonly string[]) => {
			expect(missed.length).toBeGreaterThan(0)
			expect(kept).toHaveLength(missed.length)
			const left = kept.map((row) => row.asked)
			for (const line of missed) {
				const at = left.findIndex((asked) => line.startsWith(asked))
				expect(at).toBeGreaterThanOrEqual(0)
				left.splice(at, 1)
			}
		}

		test("a grown-up takes turns, the end is shared, and nothing of theirs is kept", async () => {
			await open(`game/pop/${lesson}`)
			expect(all("[aria-label='Who is playing?'] button").map((b) => b.textContent)).toEqual([
				"One player",
				"With a grown-up",
			])
			await T.act(async () => named("With a grown-up")!.click())
			expect(await playBadly()).toEqual(["Player 1's turn", "The grown-up's turn"])
			expect(host().querySelector("h1")?.textContent).toBe("You did it together!")
			expect(said.at(-1)).toMatch(/^You did it together! You got all \d+ stars\.$/)
			// a lesson with few questions asks both the same words, so rows are told apart by whose came back
			expect(missedBy("The grown-up").length).toBeGreaterThan(0)
			expectKept(rows(), missedBy("Player 1"))
		}, 60_000)

		test("another kid is asked from their own lesson, and only they get what they missed", async () => {
			await signIn()
			await open(`game/pop/${lesson}`)
			await T.act(async () => named("With Ada")!.click())
			await until(() => document.body.textContent?.includes("questions come from their own lesson"))
			expect(await playBadly()).toEqual(["Ada's turn", "Player 1's turn"])
			expectKept(rows(), missedBy("Player 1"))
			for (const row of rows()) expect(row.skill_id).toBe(lesson)
			const theirs = missedBy("Ada")
			await until(() => puts().length >= theirs.length)
			expectKept(
				puts().flatMap(
					(call) => (JSON.parse(call.body) as { value: ReturnType<typeof rows> }).value,
				),
				theirs,
			)
			const { courseLesson } = await import("../course/data")
			for (const { url, body } of puts()) {
				expect(url).toBe("/api/kids/kid2/state/attempts")
				const [row, ...more] = (JSON.parse(body) as { value: ReturnType<typeof rows> }).value
				expect(more).toEqual([])
				expect(row!.practice).toBe(true)
				expect(courseLesson(row!.skill_id)?.level).toBe("k2")
			}
			await reset()
		}, 60_000)

		test("out of reach, they share the questions, and with the camera nothing is kept for either", async () => {
			await signIn()
			reachable = false
			await open(`game/pop/${lesson}`)
			await T.act(async () => named("With Ada")!.click())
			await until(() => document.body.textContent?.includes("can't be reached"))
			await playBadly()
			expect(puts()).toEqual([])
			reachable = true
			await open(`game/pop/${lesson}`)
			await T.act(async () => named("With Ada")!.click())
			await until(() => document.body.textContent?.includes("questions come from their own lesson"))
			seeing = []
			await playBadly("Play with the camera")
			expect(rows()).toEqual([])
			expect(puts()).toEqual([])
			await reset()
		}, 60_000)
	})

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

	test("marching on clears what was said about the last one, and the keyboard is never left on nothing", async () => {
		await open(`game/march/${lesson}`)
		const { askFrom, movingGame } = await import("../course/movinggames")
		const { courseLesson } = await import("../course/data")
		const { questionsFor } = await import("./questions")
		const questions = questionsFor(
			movingGame("march", courseLesson(lesson)!)!,
			askFrom(SEED, "steady"),
		)
		/** Whether the card that is here now is a wrong answer. */
		const isWrong = () => {
			const say = host().querySelector(".prompt-text")?.textContent
			const q = questions.find((each) => each.say === say)
			const card = host().querySelector("[data-move=freeze]")?.getAttribute("aria-label")
			if (q?.aim !== "pick" || !card) return false
			return card !== `${q.choices[q.answer]!.label}: Freeze`
		}
		const real = { frame: window.requestAnimationFrame, now: performance.now }
		frames = []
		clock = performance.now()
		const hold = (frame: FrameRequestCallback) => frames.push(frame)
		window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
		performance.now = () => clock
		const caption = () => host().querySelector(".play-caption")?.textContent
		const key = (name: string) =>
			T.act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: name })))
		named("Play")!.focus()
		await T.act(async () => named("Play")!.click())
		await turn(2)
		expect(document.activeElement === host().querySelector(".play-stage")).toBe(true)
		let seen = 0
		for (let i = 0; i < 40 && seen < 2; i++) {
			const wrong = isWrong()
			await key(wrong ? "ArrowDown" : "ArrowUp")
			await turn(0.2)
			if (wrong && caption()?.startsWith("That's")) {
				seen++
				// so soon after an answer, another move doesn't count
				await turn(0.5)
				await key("ArrowUp")
				await turn(0.2)
				expect(caption()).toBe("")
			} else await turn(1)
		}
		expect(seen).toBe(2)
		// an answer that has gone by gives the keyboard back; a button outside the game keeps it
		const freeze = host().querySelector<HTMLElement>("[data-move=freeze]")!
		freeze.focus()
		await turn(0.5)
		await key("ArrowUp")
		await turn(0.2)
		expect(freeze.isConnected).toBe(false)
		await turn(0.1)
		expect(document.activeElement === host().querySelector(".play-stage")).toBe(true)
		const again = host().querySelector<HTMLElement>("[aria-label='Say it again']")!
		again.focus()
		await turn(0.2)
		expect(document.activeElement === again).toBe(true)
		window.requestAnimationFrame = globalThis.requestAnimationFrame = real.frame
		performance.now = real.now
	}, 30_000)

	test("a game can stand still, be quiet, and say how each sort of question is answered", async () => {
		await open(`game/pop/${lesson}`)
		const real = { frame: window.requestAnimationFrame, now: performance.now }
		frames = []
		clock = performance.now()
		const hold = (frame: FrameRequestCallback) => frames.push(frame)
		window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
		performance.now = () => clock
		const key = (name: string) =>
			T.act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: name })))
		said.length = 0
		await T.act(async () => named("Play")!.click())
		await turn(2)
		expect(said[0]).toStartWith("Tap the right one. ")
		await key("ArrowRight")
		expect(document.activeElement?.classList.contains("play-thing")).toBe(true)
		await T.act(async () => host().querySelector<HTMLElement>("[aria-label=Pause]")!.click())
		expect(host().querySelector(".play-paused")?.textContent).toContain("Tap the right one.")
		expect(all(".play-thing")).toEqual([])
		const before = said.length
		await T.act(async () => named("☑ Voice and sounds")!.click())
		// longer than it takes for the question to be said again
		await turn(20)
		expect(said).toHaveLength(before)
		await T.act(async () => named("Go on")!.click())
		await turn(20)
		expect(all(".play-thing").length).toBeGreaterThan(1)
		expect(said).toHaveLength(before)
		await key("p")
		expect(host().querySelector(".play-paused")).not.toBeNull()
		await key("p")
		expect(host().querySelector(".play-paused")).toBeNull()
		window.requestAnimationFrame = globalThis.requestAnimationFrame = real.frame
		performance.now = real.now
	}, 30_000)

	/** Presses through a game by hand, choosing with `next`, until it is over. */
	async function through(next: () => HTMLElement | undefined) {
		const real = window.requestAnimationFrame
		frames = []
		clock = performance.now()
		window.requestAnimationFrame = globalThis.requestAnimationFrame = (frame) => frames.push(frame)
		await T.act(async () => named("Play")!.click())
		for (let i = 0; i < 150 && !named("Play again"); i++) {
			await turn(1)
			await T.act(async () => next()?.click())
		}
		window.requestAnimationFrame = globalThis.requestAnimationFrame = real
	}

	test("a race is played by turns with the game, or with a grown-up, and says who got there", async () => {
		await open("game/race-21/g2-m01-l01")
		const note = () => host().querySelector("[role=status]")?.textContent
		expect(note()).toContain("You take turns with the game")
		said.length = 0
		await through(() => all(".play-thing")[0])
		expect(said.join(" ")).toMatch(/I add [123]\. That's \d+\. Your turn!/)
		expect(said[0]).toContain("Whoever lands on the number exactly gets there first.")
		expect(host().querySelector(".play-races")?.textContent).toMatch(/got there first/)
		expect(host().textContent).not.toContain("with no misses")

		await open("game/race-21/g2-m01-l01")
		await T.act(async () => named("With a grown-up")!.click())
		expect(note()).toContain("play to get there first")
		said.length = 0
		await through(() => all(".play-thing")[0])
		expect(said.join(" ")).toContain("The grown-up's turn. That's ")
		expect(said.join(" ")).not.toContain("I add")
		expect(host().querySelector("h1")?.textContent).toBe("Good game!")
	}, 60_000)

	test("a run of right answers is a child's own to beat, from Grade 2 on and alone", async () => {
		await open("game/fact-slice/g2-m01-l01")
		const run = () => all(".play-run").map((each) => each.textContent)
		const right = () => {
			const [a, , b] = (host().querySelector(".play-show")?.textContent ?? "")
				.split(/\s/)
				.map(Number)
			return all(".play-thing").find((each) => each.getAttribute("aria-label") === String(a! + b!))
		}
		expect(run()).toEqual([])
		await through(() => (host().querySelector(".play-show") ? right() : undefined))
		expect(run()).toEqual(["8 right in a row: your longest run yet! Next, 10?"])
		await T.act(async () => named("All done")!.click())
		window.location.hash = "#/game/fact-slice/g2-m01-l01"
		await until(() => named("Play"))
		expect(run()).toEqual(["You have 8 right in a row. Your longest run is 8. Can you get to 10?"])
		await T.act(async () => named("With a grown-up")!.click())
		expect(run()).toEqual([])
	}, 60_000)

	test("a number is walked to on a line, by the hints, and built on a scale", async () => {
		const { askFrom, movingGame } = await import("../course/movinggames")
		const { courseLesson } = await import("../course/data")
		const { questionsFor } = await import("./questions")
		const real = window.requestAnimationFrame
		const start = async (id: string, at: string) => {
			await open(`game/${id}/${at}`)
			frames = []
			clock = performance.now()
			const hold = (frame: FrameRequestCallback) => frames.push(frame)
			window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
			await T.act(async () => named("Play")!.click())
			await turn(2)
		}
		await start("line-run", "k3-m01-l01")
		expect(host().querySelector(".play-board svg")).not.toBeNull()
		for (let i = 0; i < 40 && !named("Play again"); i++) {
			await goAsTold()
			await turn(1)
		}
		expect(named("Play again")).toBeDefined()

		await start("weigh", "k3-m01-l01")
		const questions = questionsFor(
			movingGame("weigh", courseLesson("k3-m01-l01")!)!,
			askFrom(SEED, "steady"),
		)
		expect(questions.every(({ aim }) => aim === "weigh")).toBe(true)
		let asked = ""
		let left = 0
		for (let i = 0; i < 200 && !named("Play again"); i++) {
			const say = host().querySelector(".prompt-text")?.textContent ?? ""
			const q = questions.find((each) => each.say === say)
			if (q?.aim === "weigh" && say !== asked) {
				;[asked, left] = [say, q.target]
				// a question that has only just come doesn't take an answer yet
				await turn(2)
			}
			const next = all(".play-thing")
				.map((el) => ({ el, value: Number(el.getAttribute("aria-label")) }))
				.filter(({ value }) => (left === 0 ? Number.isNaN(value) : value <= left))
				.toSorted((a, b) => b.value - a.value)[0]
			if (next && left > 0) left -= next.value
			await T.act(async () => next?.el.click())
			await turn(1)
		}
		expect(named("Play again")).toBeDefined()
		window.requestAnimationFrame = globalThis.requestAnimationFrame = real
	}, 60_000)

	test("every kind of place is drawn, with buttons to get there", async () => {
		const { SKILL_GAMES } = await import("@playhouse/curriculum")
		const { COURSE } = await import("../course/data")
		const { movingGame } = await import("../course/movinggames")
		const real = window.requestAnimationFrame
		/** One for each way a place is drawn. */
		const one = (from: string, rule: string) =>
			SKILL_GAMES.find(
				({ spec: { ask } }) => ask.from === from && "rules" in ask && String(ask.rules[0]) === rule,
			)!.id
		const drawn = [
			one("turns", "minutes"),
			one("turns", "angle"),
			one("builds", "area"),
			one("points", "plot"),
		]
		for (const id of drawn) {
			const at = [...COURSE.lessons.values()].find((each) => movingGame(id, each))
			if (!at) throw new Error(`${id} is in no lesson`)
			await open(`game/${id}/${at.id}`)
			frames = []
			clock = performance.now()
			const hold = (frame: FrameRequestCallback) => frames.push(frame)
			window.requestAnimationFrame = globalThis.requestAnimationFrame = hold
			await T.act(async () => named("Play")!.click())
			await turn(2)
			expect([id, all(".play-board svg").length]).toEqual([id, 1])
			expect(all(".play-step").length).toBeGreaterThan(1)
			await T.act(async () => all(".play-step")[0]!.click())
			await turn(0.2)
			expect(host().querySelector(".play-spot")?.textContent).not.toBe("")
			window.requestAnimationFrame = globalThis.requestAnimationFrame = real
		}
	}, 60_000)

	test("a camera that stops in the middle leaves the game going, by touch", async () => {
		seeing = [somebody()]
		await open(`game/pop/${lesson}`)
		await T.act(async () => named("Play with the camera")!.click())
		await wait(200)
		await T.act(async () => named("Start now")!.click())
		await wait(300)
		expect(host().querySelector("video")).not.toBeNull()
		broken = true
		await wait(300)
		broken = false
		expect(host().querySelector("video")).toBeNull()
		expect(all(".play-thing").length).toBeGreaterThan(1)
		expect(host().querySelector(".play-caption")?.textContent).toContain("Keep playing by touch")
	}, 20_000)

	test("the Games page offers every style for the lesson, and so does the child's", async () => {
		await open(`games/${lesson}`)
		await until(() => all(".games-list a").length > 0)
		const links = all(".games-list a").map((a) => a.getAttribute("href"))
		const { movingGames } = await import("../course/movinggames")
		const { courseLesson } = await import("../course/data")
		const ids = movingGames(courseLesson(lesson)!).map(({ id }) => id)
		expect(ids).toEqual(expect.arrayContaining(styles.map(({ id }) => id)))
		expect(links).toEqual(ids.map((id) => `#/game/${id}/${lesson}`))
		await open("child-games")
		await until(() => all(".tile").length > 0)
		expect(all(".tile").length).toBeGreaterThanOrEqual(styles.length)
		await T.act(async () => all(".tile")[0]!.click())
		await until(() => window.location.hash.startsWith("#/child-game/"))
		// a busy computer can take longer over two whole apps than the five seconds a test usually gets
	}, 30_000)
})
