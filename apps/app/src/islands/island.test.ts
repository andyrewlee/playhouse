/**
 * Effect UI pages inside the Effect UI app shell, in a simulated browser:
 * - the shell and its pages share one AtomRegistry, so a change on either side shows on the other;
 * - a click on a page is handled once, and a page request becomes one navigation;
 * - leaving the page removes every listener it added, unmounting the app removes all of its own,
 *   and a page mounted, unmounted and mounted again is one working page;
 * - the mounted page passes the accessibility audit and is usable by keyboard.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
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
	value: { getVoices: () => [], cancel: () => {}, speak: () => {} },
})

const SETTINGS = "playhouse-settings-v1"
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("../shell/testing").act
let T: typeof import("../shell/testing")
let P: typeof import("../shell/pages")
let root: import("../shell/testing").Mounted | null = null

beforeAll(async () => {
	T = await import("../shell/testing")
	act = T.act
	P = await import("../shell/pages")
})

afterAll(async () => {
	await unmount()
	await GlobalRegistrator.unregister()
})

function saveLevel(level: "k1" | "k2" | "k3") {
	localStorage.clear()
	localStorage.setItem(
		SETTINGS,
		JSON.stringify({ current: { level, unit: 1, week: 1 }, setup: { done: true, starts: {} } }),
	)
}

async function unmount() {
	if (!root) return
	const r = root
	root = null
	await r.unmount()
}

/** A fresh element in the page to mount into. */
async function freshHost(hash = "") {
	await unmount()
	window.location.hash = hash
	const host = document.createElement("div")
	document.body.replaceChildren(host)
	return host
}

/** The Progress page alone, as the app opens it. */
async function renderProgress() {
	const host = await freshHost()
	root = await T.mountPage(P.progressPage("2026-12-16"), host)
	await act(async () => sleep(10))
	return host
}

/** The whole app at `hash`. */
async function renderApp(hash: string) {
	const host = await freshHost(hash)
	root = await T.mountApp(host)
	await act(async () => sleep(10))
	return host
}

function button(name: string, inside: ParentNode = document): HTMLButtonElement {
	const b = [...inside.querySelectorAll<HTMLButtonElement>("button")].find(
		(x) => (x.getAttribute("aria-label") ?? x.textContent?.trim()) === name,
	)
	if (!b) throw new Error(`No button "${name}" in: ${document.body.textContent?.slice(0, 300)}`)
	return b
}

async function click(el: HTMLElement) {
	await act(async () => {
		el.click()
		await sleep(10)
	})
}

describe("the Progress page in the Effect UI shell", () => {
	test("a report follows the teaching level until the parent browses another level", async () => {
		const { settingsAtom, setLevelAtom } = await import("../state/atoms")
		const { courseLevel } = await import("../course/data")
		const name = (id: "k1" | "k2" | "k3") => courseLevel(id)?.name ?? id

		saveLevel("k1")
		const host = await renderApp("#/progress")
		const registry = root!.registry
		const pressed = () =>
			[...host.querySelectorAll('.progress-levels [aria-pressed="true"]')].map((b) => b.textContent)
		expect(pressed()).toEqual([name("k1")])

		// The shell's registry writes, the page follows.
		await act(async () => {
			registry.set(setLevelAtom, "k2")
			await sleep(10)
		})
		expect(pressed()).toEqual([name("k2")])

		// Browsing another report leaves the child’s teaching level untouched.
		await click(button(name("k3")))
		expect(registry.get(settingsAtom).current.level).toBe("k2")
		expect(pressed()).toEqual([name("k3")])
		expect(JSON.parse(localStorage.getItem(SETTINGS) ?? "{}").current.level).toBe("k2")
		await unmount()
	})

	test("in the app: a page button is one navigation, and leaving removes the page's listeners", async () => {
		// Net listeners added, per target and event (capture or not).
		const net = new Map<EventTarget, Map<string, number>>()
		const key = (type: string, options: unknown) =>
			`${type}:${typeof options === "boolean" ? options : Boolean((options as { capture?: boolean } | undefined)?.capture)}`
		const bump = (target: EventTarget, k: string, by: number) => {
			const m = net.get(target) ?? new Map<string, number>()
			m.set(k, (m.get(k) ?? 0) + by)
			net.set(target, m)
		}
		// happy-dom's own EventTarget, which the global one isn't.
		let proto: EventTarget = document
		while (!Object.prototype.hasOwnProperty.call(proto, "addEventListener"))
			proto = Object.getPrototypeOf(proto) as EventTarget
		const add = proto.addEventListener
		const remove = proto.removeEventListener
		proto.addEventListener = function (
			this: EventTarget,
			type: string,
			listener: never,
			options?: never,
		) {
			bump(this, key(type, options), 1)
			return add.call(this, type, listener, options)
		}
		proto.removeEventListener = function (
			this: EventTarget,
			type: string,
			listener: never,
			options?: never,
		) {
			bump(this, key(type, options), -1)
			return remove.call(this, type, listener, options)
		}
		const live = (target: EventTarget | null | undefined, since?: Map<string, number>) =>
			[...(target ? (net.get(target) ?? []) : [])]
				.filter(([k, n]) => n > (since?.get(k) ?? 0))
				.map(([k]) => k)
		try {
			const { go } = await import("../router")
			saveLevel("k1")
			const beforeDocument = new Map(net.get(document))
			const beforeWindow = new Map(net.get(window))
			const host = await renderApp("#/progress")
			expect(document.querySelector("h1")?.textContent).toBe("Progress")
			// Once there and back first: the app's first Command sets up what the app keeps for its
			// whole life (its query cache follows the tab's visibility), which isn't the page's.
			await click(button("Check notes"))
			await act(async () => {
				go("progress")
				await sleep(10)
			})
			expect(document.querySelector("h1")?.textContent).toBe("Progress")
			// Effect UI delegates events from the app's own element, in the capture phase, so one
			// listener handles a click once, wherever on the page it lands.
			expect(live(host)).toContain("click:true")
			const onHost = new Map(net.get(host))
			const onDocument = new Map(net.get(document))
			const onWindow = new Map(net.get(window))

			const pushes: string[] = []
			const push = history.pushState.bind(history)
			history.pushState = (data: unknown, unused: string, url?: string | URL | null) => {
				pushes.push(String(url))
				push(data, unused, url)
			}
			try {
				await click(button("Check notes"))
			} finally {
				history.pushState = push
			}
			expect(pushes.length).toBe(1)
			expect(window.location.hash).toBe("#/progress/k1")
			// The page is gone. The check notes page in its place may listen for what it needs (the
			// tab's visibility, say); back on Progress, every listener either page had is gone.
			expect(document.querySelector(".progress-page")).toBeNull()
			expect(document.querySelector("h1")?.textContent).not.toBe("Progress")
			await act(async () => {
				go("progress")
				await sleep(10)
			})
			expect(document.querySelector("h1")?.textContent).toBe("Progress")
			expect(live(host, onHost)).toEqual([])
			expect(live(document, onDocument)).toEqual([])
			expect(live(window, onWindow)).toEqual([])
			// Unmounting the app removes every listener the app added.
			await unmount()
			await act(async () => sleep(10))
			expect(live(host)).toEqual([])
			expect(live(document, beforeDocument)).toEqual([])
			expect(live(window, beforeWindow)).toEqual([])
		} finally {
			proto.addEventListener = add
			proto.removeEventListener = remove
			await unmount()
		}
	})

	test("mounted, unmounted and mounted again: one page, still working", async () => {
		const { courseLevel } = await import("../course/data")
		saveLevel("k1")
		const host = await freshHost()
		const first = await T.mountPage(P.progressPage("2026-12-16"), host)
		await first.unmount()
		root = await T.mountPage(P.progressPage("2026-12-16"), host)
		await act(async () => sleep(20))
		expect(host.querySelectorAll(".progress-page").length).toBe(1)
		expect(host.querySelectorAll("h1").length).toBe(1)
		await click(button(courseLevel("k2")?.name ?? "k2"))
		expect(host.textContent).toContain("Viewing Pre-K 4")
		expect(JSON.parse(localStorage.getItem(SETTINGS) ?? "{}").current.level).toBe("k1")
		await unmount()
	})

	test("the mounted page passes the audit and works from the keyboard", async () => {
		const { audit } = await import("../a11y-audit")
		saveLevel("k3")
		const host = await renderProgress()
		expect(audit(host)).toEqual([])
		// Every control is a real button or link, so Tab reaches it and Enter or Space presses it.
		// The level buttons are one stop (uicontext's ToggleGroup): Tab lands on one of them and the
		// arrow keys move along the row.
		const controls = [...host.querySelectorAll("button, a[href], summary")]
		expect(controls.length).toBeGreaterThan(5)
		const levels = [...host.querySelectorAll(".progress-levels button")]
		for (const c of controls)
			if (!levels.includes(c)) expect(c.getAttribute("tabindex")).not.toBe("-1")
		expect(levels.filter((b) => b.getAttribute("tabindex") !== "-1").length).toBe(1)
		// Each unit's bar is uicontext's Progress: a named progress bar with its value.
		const bar = host.querySelector(".progress-unit [role='progressbar']")
		expect(bar?.getAttribute("aria-valuenow")).toBe("0")
		expect(bar?.getAttribute("aria-labelledby") ?? bar?.getAttribute("aria-label")).toBeTruthy()
		// The level buttons say which one is on.
		const { courseLevelIds } = await import("../course/data")
		expect(host.querySelectorAll(".progress-levels [aria-pressed]").length).toBe(
			courseLevelIds().length,
		)
		await unmount()
		localStorage.clear()
	})
})
