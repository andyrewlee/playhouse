/**
 * "Keep your voice on" meter: off unless the grown-up turns it on,
 * the microphone only on their tap, loudness only, a gentle "Voice on" or "Little gap" in words,
 * the microphone off the moment the screen ends, and the lesson never waits on it.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"
import { openMicLevel, type AudioEnv, type LevelSource } from "./engine/voicelevel"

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
let VM: typeof import("./islands/player/VoiceMeter")
let Component: typeof import("effect/ui").Component
let P: typeof import("./shell/pages")
let root: import("./shell/testing").Mounted | undefined
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	VM = await import("./islands/player/VoiceMeter")
	Component = (await import("effect/ui")).Component
	P = await import("./shell/pages")
})
afterAll(async () => {
	await GlobalRegistrator.unregister()
})
beforeEach(() => {
	localStorage.clear()
	spoken.length = 0
})
afterEach(async () => {
	if (root) {
		const old = root
		root = undefined
		await old.unmount()
	}
	host?.remove()
})

async function render(page: import("./shell/pages").Page) {
	if (root) {
		const old = root
		await old.unmount()
	}
	host?.remove()
	host = document.createElement("div")
	document.body.appendChild(host)
	root = await T.mountPage(page, host, { onEmit: () => {} })
}

/** Unmounts what is mounted now, as leaving the page does. */
async function unmountNow() {
	const old = root
	root = undefined
	await old?.unmount()
}

const buttons = (name: string) =>
	[...host.querySelectorAll<HTMLButtonElement>("button")].filter(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
async function tap(name: string) {
	const b = buttons(name)[0]
	if (!b)
		throw new Error(
			`No button "${name}". Buttons: ${[...host.querySelectorAll("button")].map((x) => x.getAttribute("aria-label") ?? x.textContent).join(" | ")}`,
		)
	await act(async () => {
		b.click()
		await sleep(5)
	})
}
/**
 * The meter on its own: an Effect UI component (islands/player/VoiceMeter.ts) with its microphone
 * from the options, mounted as a page.
 */
function meterIsland(options: {
	open?: () => Promise<LevelSource>
	schedule?: (fn: () => void) => () => void
	clock?: () => number
	reduceMotion?: boolean
}) {
	return P.page(VM.VoiceMeter.pipe(Component.provide(VM.micLevelLayer(options))), {
		reduceMotion: options.reduceMotion ?? false,
	})
}

const meterState = () => host.querySelector('[data-testid="voice-state"]')?.textContent

/** A fake analyser: the test sets the level, and a hand-cranked scheduler and clock run the frames. */
function fakeMic() {
	const f = {
		level: 0,
		opened: 0,
		stopped: 0,
		cancelled: 0,
		now: 0,
		tick: null as null | (() => void),
		source: null as LevelSource | null,
	}
	const open = async (): Promise<LevelSource> => {
		f.opened++
		f.source = { read: () => f.level, stop: () => void f.stopped++ }
		return f.source
	}
	const schedule = (fn: () => void) => {
		f.tick = fn
		return () => {
			f.cancelled++
			f.tick = null
		}
	}
	const clock = () => f.now
	/** `ms` of frames at `level`. */
	const run = async (level: number, ms: number) => {
		await act(async () => {
			for (let t = 0; t < ms; t += 50) {
				f.level = level
				f.now += 50
				f.tick?.()
			}
			// The readings reach the meter as messages, a moment later.
			await sleep(5)
		})
	}
	return { f, open, schedule, clock, run }
}

describe("the voice meter on its own", () => {
	test("asks for nothing until the grown-up taps, and explains first", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		expect(mic.f.opened).toBe(0)
		const strip = host.querySelector("aside[data-adult]")
		expect(strip?.textContent).toContain("Nothing is recorded, kept or sent")
		expect(strip?.getAttribute("aria-label")).toBe("For grown-ups: show your child's voice")
		await tap("Show my voice")
		expect(mic.f.opened).toBe(1)
		expect(meterState()).toBe("Listening")
	})

	test('"Voice on", then "Little gap" when the voice stops between sounds, then a gentle line', async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		await tap("Show my voice")
		const meter = host.querySelector<HTMLElement>('[data-testid="voice-meter"]')!
		await mic.run(0.003, 300)
		await mic.run(0.15, 500)
		expect(meterState()).toBe("Voice on")
		expect(meter.dataset.state).toBe("on")
		expect(host.querySelector("polyline")).not.toBeNull()
		await mic.run(0.003, 250)
		expect(meterState()).toBe("Little gap")
		await mic.run(0.15, 400)
		expect(meterState()).toBe("Voice on")
		await mic.run(0.003, 1000)
		expect(meterState()).toBe("Listening")
		expect(host.querySelector('[data-testid="voice-try"]')?.textContent).toContain(
			"keep it humming",
		)
		// A smooth try next time says so.
		await mic.run(0.15, 800)
		await mic.run(0.003, 1000)
		expect(host.querySelector('[data-testid="voice-try"]')?.textContent).toBe(
			"Your voice stayed on the whole way.",
		)
	})

	test("accessible: the picture is hidden from screen readers, the words are a polite status, no score", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		await tap("Show my voice")
		await mic.run(0.15, 300)
		const status = host.querySelector('[data-testid="voice-state"]')!
		expect(status.getAttribute("role")).toBe("status")
		expect(status.getAttribute("aria-live")).toBe("polite")
		expect(
			host.querySelector('[data-testid="voice-meter"] > div')?.getAttribute("aria-hidden"),
		).toBe("true")
		expect(host.textContent).not.toMatch(/score|wrong|★|✓|—/i)
	})

	test("reduce motion: the chick stays on the ground", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
				reduceMotion: true,
			}),
		)
		await tap("Show my voice")
		await mic.run(0.2, 300)
		const chick = host.querySelector<HTMLElement>('[data-testid="voice-meter"] span')!
		expect(chick.style.bottom).toBe("4%")
		expect(chick.style.transition).toBe("none")
	})

	test("Stop lets the microphone go and goes back to the button", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		await tap("Show my voice")
		await tap("Stop the voice line")
		expect(mic.f.stopped).toBe(1)
		expect(mic.f.cancelled).toBe(1)
		expect(buttons("Show my voice")).toHaveLength(1)
	})

	test("ending the screen stops the microphone, even while the browser is still asking", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		await tap("Show my voice")
		await unmountNow()
		expect(mic.f.stopped).toBe(1)
		expect(mic.f.tick).toBeNull()

		let resolve: (s: LevelSource) => void = () => {}
		let stops = 0
		const slow = () => new Promise<LevelSource>((r) => (resolve = r))
		await render(meterIsland({ open: slow, schedule: mic.schedule, clock: mic.clock }))
		await tap("Show my voice")
		expect(buttons("Starting…")).toHaveLength(1)
		await unmountNow()
		await act(async () => {
			resolve({ read: () => 0, stop: () => void stops++ })
			await sleep(5)
		})
		expect(stops).toBe(1)
	})

	test("hiding the page stops the microphone", async () => {
		const mic = fakeMic()
		await render(
			meterIsland({
				open: mic.open,
				schedule: mic.schedule,
				clock: mic.clock,
			}),
		)
		await tap("Show my voice")
		Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" })
		await act(async () => {
			document.dispatchEvent(new Event("visibilitychange"))
		})
		Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" })
		expect(mic.f.stopped).toBe(1)
		expect(buttons("Show my voice")).toHaveLength(1)
	})

	test("no permission or no microphone: a plain note, and the lesson carries on", async () => {
		const deny = async (): Promise<LevelSource> => {
			throw Object.assign(new Error("no"), { name: "NotAllowedError" })
		}
		await render(meterIsland({ open: deny }))
		await tap("Show my voice")
		expect(host.textContent).toContain("The microphone is off for this app")
		expect(buttons("Try again")).toHaveLength(1)

		const none = async (): Promise<LevelSource> => {
			throw Object.assign(new Error("no"), { name: "NotFoundError" })
		}
		await render(meterIsland({ open: none }))
		await tap("Show my voice")
		expect(host.textContent).toContain("No microphone was found")
		expect(host.querySelectorAll("button")).toHaveLength(0)
	})
})

// ---------------------------------------------------------------- in the lesson player

const SCREENS: Screen[] = [
	{
		type: "blend",
		say: "Put the sounds together. Which picture is it?",
		parts: ["m", "a", "n"],
		options: [{ picture: "man" }, { picture: "dog" }],
		answer: 0,
	},
	{ type: "say-aloud", say: "Say a word that rhymes with bed." },
	{ type: "done", say: "All done!" },
]
const LESSON: CourseLesson = {
	id: "voice-lesson",
	title: "Blend",
	level: "k2",
	unitId: "u",
	order: 1,
	strand: "literacy",
	standards: ["RF.K.2.b"],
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

/**
 * The browser's microphone and Web Audio, faked, through the real openMicLevel, with a log of what
 * was turned on and off. Passed in, not put on window, so other test files never see a fake.
 */
let openMic: (() => Promise<LevelSource>) | undefined
function fakeBrowser() {
	const log: string[] = []
	const env: AudioEnv = {
		getUserMedia: async () => {
			log.push("getUserMedia")
			return { getTracks: () => [{ stop: () => log.push("track.stop") }] } as unknown as MediaStream
		},
		createContext: () => ({
			state: "running",
			createAnalyser: () => ({
				fftSize: 0,
				getFloatTimeDomainData: (out: Float32Array) => void out.fill(0.1),
			}),
			createMediaStreamSource: () => ({ connect: () => {}, disconnect: () => {} }),
			close: async () => void log.push("ctx.close"),
		}),
	}
	openMic = () => openMicLevel(env)
	return log
}

async function mountPlayer(settings: Record<string, unknown>, handedToChild = false) {
	await render(
		P.playerPage({
			lesson: LESSON,
			level: "k2",
			settings: { rate: 1, sound: false, name: "", askWhy: false, ...settings },
			handedToChild,
			openMic,
		}),
	)
}

describe("in the lesson player", () => {
	test("off by default: no button, no microphone", async () => {
		const log = fakeBrowser()
		await mountPlayer({})
		expect(buttons("Show my voice")).toHaveLength(0)
		expect(log).toEqual([])
	})

	test("turned on: the button on blend screens only, the microphone only on the tap, and off when the screen ends", async () => {
		const log = fakeBrowser()
		await mountPlayer({ voiceMeter: true })
		expect(host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")).toBe("blend")
		expect(buttons("Show my voice")).toHaveLength(1)
		expect(log).toEqual([])
		await tap("Show my voice")
		expect(log).toEqual(["getUserMedia"])
		expect(host.querySelector('[data-testid="voice-meter"]')).not.toBeNull()
		// The meter never blocks: the answer and Next work as always.
		await tap("man")
		await tap("Next")
		expect(log).toEqual(["getUserMedia", "track.stop", "ctx.close"])
		expect(host.querySelector('[data-testid="voice-meter"]')).toBeNull()
		// Not a blending screen.
		expect(buttons("Show my voice")).toHaveLength(0)
	})

	test("leaving the lesson mid-blend lets the microphone go", async () => {
		const log = fakeBrowser()
		await mountPlayer({ voiceMeter: true })
		await tap("Show my voice")
		await unmountNow()
		expect(log).toContain("track.stop")
	})

	test("not in Hand to child, where no grown-up is there to start it", async () => {
		fakeBrowser()
		await mountPlayer({ voiceMeter: true }, true)
		expect(buttons("Show my voice")).toHaveLength(0)
	})

	test("Settings has the switch, off by default, with a plain explanation", async () => {
		const { DEFAULT_SETTINGS, loadSettings } = await import("./engine/settings")
		expect(DEFAULT_SETTINGS.voiceMeter).toBe(false)
		// Settings is an Effect UI page (islands/settings).
		await render(P.settingsPage())
		await act(async () => sleep(10))
		// The box is uicontext's Checkbox: its label names it and the line under it describes it.
		const label = [...host.querySelectorAll("label")].find((l) =>
			l.textContent?.includes("Keep your voice on"),
		)!
		const box = host.querySelector<HTMLElement>(`#${label.getAttribute("for")}`)!
		expect(box.getAttribute("role")).toBe("checkbox")
		const described = host.querySelector(`#${box.getAttribute("aria-describedby")}`)!
		expect(described.textContent).toContain("Nothing is recorded, kept or sent")
		expect(`${label.textContent} ${described.textContent}`).not.toContain("—")
		expect(box.getAttribute("aria-checked")).toBe("false")
		await act(async () => box.click())
		expect(loadSettings().voiceMeter).toBe(true)
		expect(box.getAttribute("aria-checked")).toBe("true")
	})
})
