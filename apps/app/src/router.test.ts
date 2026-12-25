/** The Effect UI hash router: go(), old #/ links, legacy practice paths and unknown pages. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
Object.assign(globalThis, {
	SpeechSynthesisUtterance: class {
		constructor(public text: string) {}
	},
})
Object.defineProperty(window, "speechSynthesis", {
	configurable: true,
	value: { getVoices: () => [], cancel: () => {}, speak: () => {} },
})

let T: typeof import("./shell/testing")
let act: typeof import("./shell/testing").act
let sleep: typeof import("./shell/testing").sleep
let app: import("./shell/testing").Mounted
let go: typeof import("./router").go

const h1 = () => document.querySelector("h1")?.textContent ?? ""
const text = () => document.body.textContent ?? ""

beforeAll(async () => {
	localStorage.clear()
	T = await import("./shell/testing")
	act = T.act
	sleep = T.sleep
	go = (await import("./router")).go
	const el = document.createElement("div")
	document.body.appendChild(el)
	app = await T.mountApp(el)
	await act(async () => sleep(10))
})

afterAll(async () => {
	await app.unmount()
	await GlobalRegistrator.unregister()
})

describe("router", () => {
	test("go() moves the hash and renders the page", async () => {
		await act(async () => {
			go("practice")
			await sleep(10)
		})
		expect(window.location.hash).toBe("#/practice")
		expect(text()).toContain("Practice games")
	})

	test("an old hash link still navigates", async () => {
		await act(async () => {
			window.location.hash = "#/settings"
			window.dispatchEvent(new HashChangeEvent("hashchange"))
			await sleep(10)
		})
		// Settings sit behind the grown-up gate.
		expect(document.querySelector("[data-adult]")).not.toBeNull()
	})

	test("legacy practice paths with several parts resolve", async () => {
		await act(async () => {
			go("practice/level/k1")
			await sleep(10)
		})
		expect(h1()).toContain("Pre-K 3")
	})

	test("Word work opens at another grade, and not at one the course doesn't have", async () => {
		const { weeks } = await Bun.file(
			new URL("../../../content/words/g2.json", import.meta.url),
		).json()
		const { setTogetherLoader } = await import("./course/together")
		setTogetherLoader(async (level) => ({ words: level === "g2" ? weeks : [] }) as never)
		await act(async () => {
			go("words/g2")
			await sleep(50)
		})
		expect(h1()).toBe("Word work")
		expect(text()).toContain("Grade 2. About ten minutes a day.")
		expect(text()).toContain("Week 1: Short vowels, blends and double letters")
		await act(async () => {
			go("words/g12")
			await sleep(10)
		})
		expect(text()).toContain("That page isn't here.")
	})

	test("an unknown page says so, with a way back", async () => {
		await act(async () => {
			go("no/such/page")
			await sleep(10)
		})
		expect(text()).toContain("That page isn't here.")
	})

	test("child play routes switch the frame to child mode", async () => {
		await act(async () => {
			go("child/k1/1/1")
			await sleep(10)
		})
		expect(document.querySelector("main.app-child")).not.toBeNull()
	})
})
