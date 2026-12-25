/** A lesson opened again the same day goes on where the child was, and starts over when it should. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeEach, expect, setSystemTime, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { sampleLevel } = await import("../../course/fixture")
const { act, mountPage } = await import("../../shell/testing")
const { playerPage } = await import("../../shell/pages")
const { forgetKid, keepDevice, newDevice } = await import("../../account/Device")
const { toggleLog } = await import("../../engine/log")
const { dayOf, sittings } = await import("../../engine/mastery")
const { loadWarmups } = await import("../../engine/warmup")
const { usedToday } = await import("../../engine/screentime")
type Mounted = import("../../shell/testing").Mounted
type Attempt = import("../../engine/mastery").Attempt

const pick = (say: string): Screen => ({
	type: "choose",
	say,
	options: [{ picture: "cat" }, { picture: "dog" }, { picture: "sun" }],
	answer: 0,
})
const SCREENS = [pick("One?"), pick("Two?"), pick("Three?"), pick("Four?")]
const LESSON = sampleLevel("k3").units[0]!.lessons[0]!
const lessonWith = (screens: Screen[]) => ({
	...LESSON,
	interactive: { ...LESSON.interactive!, screens },
})
const SETTINGS = { rate: 1, sound: false, name: "", reduceMotion: false, askWhy: false }

let root: Mounted | undefined
let host: HTMLElement
let skipped = 0

/** Opens the lesson as a page that has just loaded does. */
const open = async (screens: Screen[] = SCREENS, warmup = false) => {
	host = document.createElement("div")
	document.body.append(host)
	root = await mountPage(
		playerPage({
			lesson: lessonWith(screens),
			level: "k3",
			settings: SETTINGS,
			mode: warmup ? "warmup" : "lesson",
			record: warmup
				? { _tag: "Warmup", unitId: "u", lessons: ["a", "b", "c", "d"] }
				: { _tag: "Lesson", id: LESSON.id },
			clock: () => Date.now() + skipped,
		}),
		host,
	)
}
const close = async () => {
	await root?.unmount()
	root = undefined
	host?.remove()
}
/** The browser shuts the page: it hears so, and nothing after that is saved. */
const reload = async (screens?: Screen[], warmup?: boolean) => {
	window.dispatchEvent(new Event("pagehide"))
	const kept = Object.entries(localStorage)
	await close()
	localStorage.clear()
	for (const [key, value] of kept) localStorage.setItem(key, value)
	await open(screens, warmup)
}
const button = (name: string) =>
	[...host.querySelectorAll("button")].find(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
const tap = (name: string) =>
	act(async () => {
		const found = button(name)
		if (!found) throw new Error(`No button "${name}" in ${host.textContent}`)
		found.click()
		await new Promise((r) => setTimeout(r, 5))
	})
const says = () => host.querySelector(".sp-say")?.textContent
const right = async () => {
	await tap("cat")
	await tap("Next")
}
const rows = () => JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]") as Attempt[]

beforeEach(() => {
	localStorage.clear()
	skipped = 0
})
afterEach(async () => {
	await close()
	setSystemTime()
})

test("a reload goes on at the same screen, as one sitting, with nothing counted twice", async () => {
	await open()
	expect(button("Start over")).toBeUndefined()
	await right()
	await right()
	skipped = 60_000
	await reload()
	expect(says()).toBe("Three?")
	expect(button("Start over")).toBeDefined()
	expect(Math.round(usedToday() / 60_000)).toBe(1)
	await right()
	expect(button("Start over")).toBeUndefined()
	await right()
	expect(host.textContent).toContain("All done")
	expect(rows().map((r) => r.note.slice(0, 8))).toEqual([
		"screen 1",
		"screen 2",
		"screen 3",
		"screen 4",
	])
	expect(sittings(rows())).toHaveLength(1)
	// finished: opened again, it starts at its first screen
	await reload()
	expect(says()).toBe("One?")
})

test("an answered screen isn't asked again, and a missed one stays missed", async () => {
	await open()
	await right()
	await tap("cat")
	await reload()
	expect(says()).toBe("Three?")
	await tap("dog")
	await reload()
	expect(says()).toBe("Three?")
	await tap("cat")
	await close()
	expect(rows()).toHaveLength(3)
	expect(rows()[2]).toMatchObject({ hint_level: 1, chose: ["dog"] })
})

test("leaving by the way out keeps the place too, and Start over drops it", async () => {
	await open()
	await right()
	await close()
	await open()
	expect(says()).toBe("Two?")
	await tap("Start over")
	expect(says()).toBe("One?")
	expect(button("Start over")).toBeUndefined()
	await reload()
	expect(says()).toBe("One?")
})

test("starts over when the screens changed, on another day, and once the lesson is settled", async () => {
	const partway = async () => {
		await close()
		localStorage.clear()
		await open()
		await right()
		await close()
	}
	await partway()
	await open([SCREENS[0]!, pick("New?"), ...SCREENS.slice(2)])
	expect(says()).toBe("One?")

	await partway()
	setSystemTime(new Date(Date.now() + 24 * 3_600_000))
	await open()
	expect(says()).toBe("One?")
	setSystemTime()

	for (const key of [`${LESSON.id}:1`, `again:${LESSON.id}`]) {
		await partway()
		toggleLog(
			{ day: dayOf(new Date().toISOString()), key, minutes: 0 },
			new Date(Date.now() + 1000).toISOString(),
		)
		await open()
		expect(says()).toBe("One?")
	}
})

test("two kids on one tablet never share a place", async () => {
	const as = (kid: string) =>
		keepDevice({
			...newDevice("p", "", { person: "p", kids: [], agents: [], pictures: [] }),
			kid,
		})
	as("a")
	await open()
	await right()
	await close()
	as("b")
	await open()
	expect(says()).toBe("One?")
	await close()
	as("a")
	await open()
	expect(says()).toBe("Two?")
	await close()
	// b plays the same lesson in between, and a's place is still a's
	forgetKid(["a", "b"])
	as("b")
	await open()
	await right()
	await right()
	await close()
	forgetKid(["a", "b"])
	as("a")
	await open()
	expect(says()).toBe("Two?")
	await close()
	// a kid the family took away leaves nothing, and neither does a family that signs out
	forgetKid(["b"])
	expect(Object.keys(JSON.parse(localStorage.getItem("playhouse-places-v1")!))).toEqual([
		`b/${LESSON.id}`,
	])
	forgetKid()
	expect(localStorage.getItem("playhouse-places-v1")).toBeNull()
	await open()
	expect(says()).toBe("One?")
})

test("something else under the key is no place", async () => {
	for (const bad of ["{", "[]", "null", `{"/${LESSON.id}":{"index":2}}`]) {
		localStorage.setItem("playhouse-places-v1", bad)
		await open()
		expect(says()).toBe("One?")
		await close()
	}
})

test("a warm-up goes on too and is marked from all its answers; started over, only from the new ones", async () => {
	await open(SCREENS, true)
	await tap("dog")
	await tap("Next")
	await reload(SCREENS, true)
	expect(says()).toBe("Two?")
	await right()
	await right()
	await right()
	expect(loadWarmups().u?.marks).toEqual({ a: "care", b: "skim", c: "skim", d: "skim" })
	await close()

	await open(SCREENS, true)
	await tap("dog")
	await tap("Next")
	await reload(SCREENS, true)
	await tap("Start over")
	for (let i = 0; i < 4; i++) await right()
	expect(loadWarmups().u?.marks).toEqual({ a: "skim", b: "skim", c: "skim", d: "skim" })
	expect(rows()).toHaveLength(0)
})
