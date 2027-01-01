/**
 * The simulated browser that the accessibility and navigation tests share. Importing it registers
 * Happy DOM's globals; a test file calls `useBrowser()` once to load the app and clean up after it.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, expect, test } from "bun:test"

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

/** Happy DOM has no print dialog: the routes that asked for one. */
export const printRequests = new Set<string>()
window.print = () => {
	printRequests.add(hash())
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let T: typeof import("./shell/testing")
let root: import("./shell/testing").Mounted | null = null

export const act = (step?: () => unknown) => T.act(step)

/** Loads the app before the file's tests and unmounts it and Happy DOM after them. */
export function useBrowser(): void {
	beforeAll(async () => {
		T = await import("./shell/testing")
	})
	afterAll(async () => {
		if (root) {
			const r = root
			await r.unmount()
		}
		await GlobalRegistrator.unregister()
	})
}

const SETTINGS = "playhouse-settings-v1"

export function baseline(level: "k1" | "k2" | "k3" = "k1", setupDone = true): void {
	localStorage.clear()
	localStorage.setItem(
		SETTINGS,
		JSON.stringify({
			current: { level, unit: 1, week: 1 },
			setup: { done: setupDone, starts: {} },
		}),
	)
	// The grown-up check in front of Settings has been passed this visit.
	sessionStorage.setItem("playhouse-parent-gate", "1")
}

async function freshHost(): Promise<HTMLDivElement> {
	if (root) {
		const old = root
		await old.unmount()
	}
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	return el
}

/** Mounts the whole app at `#/path`, in place of what was mounted before. */
export async function mount(path = ""): Promise<void> {
	if (root) {
		const old = root
		await old.unmount()
		root = null
	}
	window.location.hash = `#/${path}`
	root = await T.mountApp(await freshHost())
	await act(async () => sleep(10))
}

/** Mounts one page on its own, in place of what was mounted before. */
export async function mountPage(
	page: Parameters<typeof T.mountPage>[0],
	options: Parameters<typeof T.mountPage>[2],
): Promise<HTMLDivElement> {
	const el = await freshHost()
	root = null
	localStorage.clear()
	root = await T.mountPage(page, el, options)
	return el
}

export const hash = (): string => window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? ""

/** The buttons the walk presses on a page. */
export const PRESSED = "#main button, [data-place=child]"

/** What a button says: its accessible label, or its text. */
export const labelOf = (b: Element): string =>
	b.getAttribute("aria-label") ?? b.textContent?.trim() ?? ""

/** A button that took the walk to another page. */
export interface Press {
	readonly button: string
	readonly to: string
}

/**
 * Presses each of the page's first `count` buttons, every one on a fresh copy of the page, and
 * returns those that went to another page. `part` of `parts` presses every `parts`-th button only.
 */
export async function pressEach(
	path: string,
	count: number,
	part = 1,
	parts = 1,
): Promise<Array<Press>> {
	const went: Array<Press> = []
	for (let i = part - 1; i < count; i += parts) {
		baseline("k1")
		await mount(path)
		const b = document.querySelectorAll<HTMLButtonElement>(PRESSED)[i]
		// A download would send the simulated window to the file's address.
		if (!b || b.disabled || /export/i.test(b.textContent ?? "")) continue
		const button = labelOf(b)
		await act(async () => {
			b.click()
			await sleep(5)
		})
		if (hash() !== path) went.push({ button, to: hash() })
	}
	return went
}

/**
 * The page with by far the most buttons: a year-end check, one button per score. Pressing them all
 * on fresh copies of the page is most of the navigation walk in a11y.test.ts, so three files of
 * their own (test/big-page/) press them, side by side with the walk and each other, and check they
 * go to exactly these pages. The walk takes these pages from here instead of pressing them again.
 */
export const BIG_PAGE = "check/g8"
export const BIG_PAGE_GOES_TO: ReadonlyArray<Press> = [
	{ button: "Hand to child", to: "child" },
	{ button: "Back", to: "practice/level/g8" },
	{ button: "See progress", to: "progress/g8" },
]

/**
 * Presses every `parts`-th button of `BIG_PAGE`, starting at button `part`, and checks that the
 * ones that leave it are exactly those of `BIG_PAGE_GOES_TO` that fall to this part. Every button
 * falls to one part, so the parts together check each of them once.
 */
export function bigPageTest(part: number, parts: number): void {
	useBrowser()
	test.skipIf(process.env.QUICK === "1")(
		`buttons ${part} of every ${parts} on #/${BIG_PAGE} go where the walk expects`,
		async () => {
			baseline("k1")
			await mount(BIG_PAGE)
			const labels = [...document.querySelectorAll(PRESSED)].map(labelOf)
			expect(labels.length).toBeGreaterThan(0)
			const mine = BIG_PAGE_GOES_TO.filter((g) => {
				const at = labels.indexOf(g.button)
				expect(at, `no "${g.button}" button on #/${BIG_PAGE}`).toBeGreaterThanOrEqual(0)
				return at % parts === part - 1
			})
			const went = await pressEach(BIG_PAGE, labels.length, part, parts)
			const show = (p: Press) => `${p.button} -> ${p.to}`
			expect(went.map(show).sort()).toEqual(mine.map(show).sort())
		},
		300_000,
	)
}
