/**
 * The grown-up's recorded letter sounds, in a simulated browser: the recorder page (record, play,
 * re-record, delete, and calm messages when there is no microphone), sound tiles that play the
 * recordings on blend and build-word screens (and stay silent without them), letter-sound prompts
 * that play a clip in place of the keyword, and the 0 to 20 number line on a phone.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"

GlobalRegistrator.register({ url: "http://localhost/" })

/** What was heard, in order: speech as text, clips as "clip:<id>". */
const heard: string[] = []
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
		speak: (u: FakeUtterance) => {
			heard.push(u.text)
			setTimeout(() => u.onend?.(), 0)
		},
		onvoiceschanged: null,
	},
})

// ---------------------------------------------------------------- a fake microphone

let micAsked = 0
let micError: { name: string } | null = null
let tracksStopped = 0
class FakeRecorder {
	state: "inactive" | "recording" = "inactive"
	mimeType = "audio/webm"
	ondataavailable: ((e: { data: Blob }) => void) | null = null
	onstop: (() => void) | null = null
	onerror: (() => void) | null = null
	constructor(readonly stream: unknown) {}
	start() {
		this.state = "recording"
	}
	stop() {
		if (this.state === "inactive") return
		this.state = "inactive"
		this.ondataavailable?.({ data: new Blob(["sound"], { type: "audio/webm" }) })
		this.onstop?.()
	}
}
function installMic(on: boolean) {
	Object.defineProperty(navigator, "mediaDevices", {
		configurable: true,
		value: on
			? {
					getUserMedia: async () => {
						micAsked++
						if (micError) throw micError
						return { getTracks: () => [{ stop: () => tracksStopped++ }] }
					},
				}
			: undefined,
	})
	if (on) Object.assign(globalThis, { MediaRecorder: FakeRecorder })
	else delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let clips: typeof import("./engine/clips")
let P: typeof import("./shell/pages")
let fixture: typeof import("./course/fixture")
let speech: typeof import("./engine/speech")
let root: import("./shell/testing").Mounted | null = null
let host: HTMLDivElement
let store: import("./engine/clips").ClipStore

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	clips = await import("./engine/clips")
	P = await import("./shell/pages")
	fixture = await import("./course/fixture")
	speech = await import("./engine/speech")
})

afterAll(async () => {
	if (root) await root.unmount()
	await GlobalRegistrator.unregister()
})

beforeEach(async () => {
	if (root) {
		const old = root
		root = null
		await old.unmount()
	}
	localStorage.clear()
	heard.length = 0
	micAsked = 0
	micError = null
	tracksStopped = 0
	installMic(true)
	store = clips.memoryClipStore()
	clips.setClipStore(store)
	clips.setClipPlayer((clip, onEnd) => {
		void clip.text().then((t) => heard.push(`clip:${t}`))
		setTimeout(onEnd, 0)
		return () => {}
	})
})

/** Saves clips whose content is their own id, so a played clip shows which one it was. */
async function recordAll(ids: string[]) {
	await act(async () => {
		for (const id of ids) await clips.saveClip(id, new Blob([id], { type: "audio/wav" }))
	})
}

async function render(page: import("./shell/pages").Page) {
	if (root) await root.unmount()
	host?.remove()
	host = document.createElement("div")
	document.body.appendChild(host)
	root = await T.mountPage(page, host, { onEmit: () => {} })
	await act(async () => sleep(5))
}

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
async function tap(name: string, wait = 10) {
	await act(async () => {
		btn(name).click()
		await sleep(wait)
	})
}
const text = () => host.textContent ?? ""

const SETTINGS = { rate: 1, sound: false, name: "", reduceMotion: false }
const player = (screens: Screen[]): CourseLesson => ({
	...fixture.sampleLevel("k3").units[0]!.lessons[0]!,
	interactive: { screens },
})
const playScreens = (screens: Screen[]) =>
	render(
		P.playerPage({
			lesson: player(screens),
			level: "k3",
			settings: SETTINGS,
		}),
	)

// ---------------------------------------------------------------- the recorder page

describe("Record the letter sounds", () => {
	// The page is an Effect UI page (islands/sounds).
	const page = async () => {
		await render(P.soundsPage({ trim: async (b: Blob) => b }))
		await act(async () => sleep(10))
	}

	test("lists every sound with a keyword and a tip, and nothing is asked of the microphone until Record", async () => {
		const { LETTER_SOUNDS } = await import("./engine/sounds")
		await page()
		expect(host.querySelector("h1")?.textContent).toBe("Record the letter sounds")
		expect(host.querySelectorAll("li[data-sound]")).toHaveLength(LETTER_SOUNDS.length)
		expect(LETTER_SOUNDS.length).toBe(34)
		for (const id of ["a", "m", "k", "kw", "ks", "ā", "ū", "sh", "ch", "th", "oo"])
			expect(host.querySelector(`li[data-sound="${id}"]`)).not.toBeNull()
		expect(host.querySelector('li[data-sound="m"]')?.textContent).toContain("/m/ as in moon")
		expect(host.querySelector('li[data-sound="p"]')?.textContent).toContain('Not "puh"')
		expect(text()).toContain("0 of 34 recorded")
		expect(text()).toContain("never uploaded")
		expect(micAsked).toBe(0)
		// Every user-facing line avoids em dashes.
		expect(text()).not.toContain("—")
	})

	test("records, plays, re-records and deletes, all on the device", async () => {
		await page()
		await tap("Record /m/")
		expect(micAsked).toBe(1)
		expect(text()).toContain("Recording. Say /m/ now.")
		expect(buttons("Record /a/")[0]!.disabled).toBe(true)
		await tap("Stop recording /m/")
		expect(tracksStopped).toBe(1)
		expect(await store.list()).toEqual(["m"])
		expect(text()).toContain("1 of 34 recorded")
		// It plays back once straight after recording.
		expect(heard).toContain("clip:sound")

		heard.length = 0
		await tap("Play /m/")
		expect(heard).toEqual(["clip:sound"])

		await tap("Record /m/ again")
		await tap("Stop recording /m/")
		expect(await store.list()).toEqual(["m"])

		await tap("Delete /m/")
		expect(await store.list()).toEqual([])
		expect(text()).toContain("0 of 34 recorded")
		expect(buttons("Play /m/")).toEqual([])
		expect(buttons("Record /m/")).toHaveLength(1)
	})

	test("a recording stops by itself after 2 seconds", async () => {
		const { startRecording } = await import("./engine/recorder")
		const rec = await startRecording(20)
		const clip = await rec.done
		expect(await clip.text()).toBe("sound")
		expect(tracksStopped).toBe(1)
	})

	test("no microphone: a calm message, and nothing breaks", async () => {
		micError = { name: "NotFoundError" }
		await page()
		await tap("Record /s/")
		expect(host.querySelector('[data-testid="sounds-problem"]')?.textContent).toContain(
			"No microphone was found",
		)
		expect(host.querySelector('[data-testid="sounds-problem"]')?.getAttribute("role")).toBe(
			"status",
		)
		expect(await store.list()).toEqual([])
		expect(buttons("Record /s/")[0]!.disabled).toBe(false)
	})

	test("permission denied: says how to allow it", async () => {
		micError = { name: "NotAllowedError" }
		await page()
		await tap("Record /s/")
		expect(host.querySelector('[data-testid="sounds-problem"]')?.textContent).toContain(
			"The microphone is switched off for this app",
		)
	})

	test("a browser that can't record says so up front and never asks for the microphone", async () => {
		installMic(false)
		await page()
		expect(host.querySelector('[data-testid="sounds-problem"]')?.textContent).toContain(
			"This browser can't record sound",
		)
		expect(buttons("Record /m/")[0]!.disabled).toBe(true)
		expect(micAsked).toBe(0)
	})

	test("a browser that can't keep data says so", async () => {
		clips.setClipStore(null)
		await page()
		expect(host.querySelector('[data-testid="sounds-problem"]')?.textContent).toContain(
			"can't keep recordings",
		)
	})
})

// ---------------------------------------------------------------- playing the recordings in lessons

const blend: Screen = {
	type: "blend",
	say: "Put the sounds together. Which picture is it?",
	parts: ["c", "a", "t"],
	options: [{ picture: "cat" }, { picture: "dog" }],
	answer: 0,
}

describe("blend and build-word screens", () => {
	test("without recordings the sound tiles stay silent and the grown-up says the sounds", async () => {
		await playScreens([blend])
		expect(buttons("Play sound c")).toEqual([])
		expect(host.querySelectorAll('.sp-sound[role="img"]')).toHaveLength(3)
		expect(host.querySelector('[data-testid="sounds-card"]')?.textContent).toBe(
			'For grown-ups: You say the sounds: /c/ /a/ /t/. Short and crisp, no "uh".',
		)
	})

	test("with recordings each sound tile plays the grown-up's clip", async () => {
		await recordAll(["k", "a", "t"])
		await playScreens([blend])
		expect(host.querySelector('[data-testid="sounds-card"]')?.textContent).toContain(
			"The sounds play from your recordings: /c/ /a/ /t/.",
		)
		heard.length = 0
		await tap("Play sound c")
		await tap("Play sound a")
		await tap("Play sound t")
		// c plays the /k/ recording.
		expect(heard).toEqual(["clip:k", "clip:a", "clip:t"])
	})

	test("some recordings: those tiles play, the rest stay silent, and the grown-up still says the sounds", async () => {
		await recordAll(["a"])
		await playScreens([blend])
		expect(buttons("Play sound a")).toHaveLength(1)
		expect(buttons("Play sound c")).toEqual([])
		expect(host.querySelector('[data-testid="sounds-card"]')?.textContent).toContain(
			"You say the sounds",
		)
	})

	test("a prompt that names the sounds plays them once they are all recorded, and never voices them otherwise", async () => {
		const listen: Screen = { ...blend, say: "Listen: /k/ /a/ /t/. Which one?" }
		await playScreens([listen])
		await act(async () => sleep(20))
		expect(heard).toEqual(["Listen: the sounds. Which one?"])

		heard.length = 0
		await recordAll(["k", "a", "t"])
		await playScreens([listen])
		await act(async () => sleep(40))
		expect(heard).toEqual(["Listen:", "clip:k", "clip:a", "clip:t", ". Which one?"])
	})

	test("build-word: each place plays its sound, and a placed letter plays its own", async () => {
		const word: Screen = {
			type: "build-word",
			say: "Spell the word sun.",
			word: "sun",
			letters: ["s", "u", "n"],
		}
		await playScreens([word])
		expect(buttons("Play sound 1")).toEqual([])

		await recordAll(["s", "u", "n"])
		await playScreens([word])
		expect(host.querySelector('[data-testid="sounds-card"]')?.textContent).toContain(
			"play from your recordings",
		)
		heard.length = 0
		await tap("Play sound 2")
		expect(heard).toEqual(["clip:u"])
		heard.length = 0
		await tap("s")
		expect(heard).toEqual(["clip:s"])
		await tap("u")
		await tap("n")
		expect(host.querySelector(".sp-slots")?.textContent).toBe("sun")
	})
})

describe("letter-sound prompts", () => {
	test("play the recording in place of the keyword, and keep the keyword without one", async () => {
		speech.speak("Pig starts with /p/!")
		await sleep(20)
		expect(heard).toEqual(["Pig starts with p, as in pig!"])

		heard.length = 0
		await recordAll(["p"])
		speech.speak("Pig starts with /p/!")
		await sleep(20)
		// A bit of punctuation left on its own isn't spoken.
		expect(heard).toEqual(["Pig starts with", "clip:p"])
	})

	test("stopping speech stops the rest of the line", async () => {
		await recordAll(["m"])
		speech.speak("Moon starts with /m/. Say /m/ with me.")
		speech.stopSpeaking()
		await sleep(30)
		expect(heard).toEqual(["Moon starts with"])
	})
})

// ---------------------------------------------------------------- the number line on a phone

describe("number line", () => {
	test("0 to 20 can wrap into two rows of 11 on a narrow phone; short lines stay one row", async () => {
		await playScreens([
			{
				type: "number-line",
				say: "Which number is missing?",
				from: 0,
				to: 20,
				missing: [13],
				options: [12, 13, 14],
			},
		])
		const line = host.querySelector<HTMLElement>(".sp-line")!
		expect(line.classList.contains("sp-line-long")).toBe(true)
		expect(line.style.getPropertyValue("--narrow-cols")).toBe("11")
		expect(line.querySelectorAll("li")).toHaveLength(21)
		expect(line.querySelector("li .sp-blank")?.textContent).toBe("?")

		await playScreens([
			{
				type: "number-line",
				say: "Which number is missing?",
				from: 0,
				to: 5,
				missing: [2],
				options: [1, 2, 3],
			},
		])
		expect(host.querySelector(".sp-line")!.classList.contains("sp-line-long")).toBe(false)
	})

	test("the phone styles wrap a long line and keep a line on every row", async () => {
		const css = await Bun.file(new URL("./styles.css", import.meta.url)).text()
		expect(css).toMatch(
			/@media \(max-width: 640px\) \{\s*\.sp-line-long \{\s*grid-template-columns: repeat\(var\(--narrow-cols\)/,
		)
		expect(css).toMatch(/\.sp-tick \{[^}]*border-top: 6px solid/)
	})
})
