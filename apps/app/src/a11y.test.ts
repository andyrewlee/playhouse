/**
 * Accessibility smoke test and navigation reachability, in a simulated browser:
 * - every key page (parent and child) renders with named controls, labelled pictures, sound
 *   references, unique ids and headings that don't skip a level (see a11y-audit.ts);
 * - every grown-up page is reachable from Today by links and buttons alone, each shows the top
 *   nav with its place marked, and the browser's Back button walks back through the pages.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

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

// Happy DOM has no print dialog. Record the route that requests it during the walk.
const printRequests = new Set<string>()
window.print = () => {
	printRequests.add(hash())
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let audit: typeof import("./a11y-audit").audit
let COURSE: typeof import("./course/data").COURSE
let levels: ReturnType<typeof import("./data").practiceLevels>
let root: import("./shell/testing").Mounted | null = null

const SETTINGS = "playhouse-settings-v1"

function baseline(level: "k1" | "k2" | "k3" = "k1", setupDone = true) {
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

async function mount(path = "") {
	if (root) {
		const old = root
		await old.unmount()
	}
	window.location.hash = `#/${path}`
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	root = await T.mountApp(el)
	await act(async () => sleep(10))
}

const hash = () => window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? ""

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	audit = (await import("./a11y-audit")).audit
	COURSE = (await import("./course/data")).COURSE
	levels = (await import("./data")).practiceLevels()
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

function samplePaths(): string[] {
	const enc = encodeURIComponent
	const k1 = COURSE.course.levels[0]!
	const unit = k1.units[0]!
	const playable = [...COURSE.lessons.values()].find((l) => l.interactive?.screens.length)!
	const plain = [...COURSE.lessons.values()].find((l) => l.teacherEdition.length > 0) ?? playable
	// The first practice week with games (some real weeks are hands-on only).
	const pl = levels[0]!
	const pu = pl.units.find((u) => u.weeks.some((w) => w.games.length > 0))!
	const week = pu.weeks.find((w) => w.games.length > 0)!
	return [
		"",
		"setup",
		"library",
		"library?grade=g3&kind=games",
		"kids",
		"changes",
		"connect",
		"lessons",
		"lessons?q=count",
		"lessons?q=K.CC.4",
		`level/${k1.id}`,
		`unit/${enc(unit.id)}`,
		`lesson/${enc(plain.id)}`,
		`lesson/${enc(playable.id)}`,
		"progress",
		"standards",
		"skill-map",
		"skill-map/k3/math",
		"help",
		"settings",
		"sounds",
		"games",
		`games/${enc(playable.id)}`,
		`game/pop/${enc(playable.id)}`,
		"child-games",
		"practice",
		`practice/level/${pl.id}`,
		`practice/level/${pl.id}/unit/${pu.number}/week/${week.inUnit}`,
		`check/${pl.id}/${pu.number}/${week.inUnit}`,
		`progress/${pl.id}`,
		"free",
		"child",
		`child/${pl.id}/${pu.number}/${week.inUnit}`,
		`lesson/${enc(playable.id)}/play`,
		`play/${pl.id}/${pu.number}/${week.inUnit}/0`,
		"no-such-page",
	]
}

describe("accessibility smoke test", () => {
	test("the checker itself flags the usual mistakes", () => {
		const box = document.createElement("div")
		box.innerHTML = `
			<h1>Page</h1><h3>Skipped a level</h3>
			<button></button><button aria-label="Named"></button><button><span aria-hidden="true">🔊</span></button>
			<img src="x.png"><span role="img"></span><div aria-label="Lost label"></div>
			<label for="nope">Name</label><input id="dup"><input id="dup" aria-label="Second">
			<button>Outer <a href="#/">inner</a></button><div tabindex="2">x</div>`
		const found = audit(box).join("\n")
		for (const bit of [
			"heading skips from h1 to h3",
			"no name: <button>",
			"img with no alt",
			"picture with no label",
			'aria-label on <div> with no role ("Lost label")',
			"label for missing #nope",
			'id "dup" used 2 times',
			"control inside a control",
			"positive tabindex",
		])
			expect(found).toContain(bit)
		// The named button and the labelled field pass.
		expect(found.match(/no name/g)?.length).toBe(3)
	})

	test("a <label> names a switch or radio drawn as a button, as HTML says", () => {
		const box = document.createElement("div")
		box.innerHTML = `
			<label for="sw">Happy sounds</label><button id="sw" role="checkbox" aria-checked="false"></button>
			<label><button role="radio" aria-checked="true"></button> Gentle</label>
			<label for="empty"></label><button id="empty" role="checkbox" aria-checked="false"></button>`
		// A label points at its control by id, so the box is in the document while it is checked.
		document.body.append(box)
		const found = audit(box).filter((p) => p.startsWith("no name"))
		box.remove()
		expect(found).toHaveLength(1)
		expect(found[0]).toContain('id="empty"')
	})

	test.skipIf(QUICK)(
		"key pages have named controls, labelled pictures and tidy headings",
		async () => {
			const report: string[] = []
			for (const level of ["k1", "k3"] as const) {
				for (const path of samplePaths()) {
					baseline(level)
					await mount(path)
					for (const p of audit(document.body)) report.push(`[${level}] #/${path}: ${p}`)
					const isChild = !!document.querySelector("main.app-child")
					if (!isChild && document.querySelectorAll("h1").length !== 1)
						report.push(
							`[${level}] #/${path}: ${document.querySelectorAll("h1").length} h1 headings`,
						)
				}
			}
			// The first-run welcome on Today.
			baseline("k1", false)
			await mount("")
			for (const p of audit(document.body)) report.push(`[first run] ${p}`)
			expect(report).toEqual([])
		},
		60_000,
	)

	test("every screen of the sample lessons passes the same check", async () => {
		const { sampleLevel } = await import("./course/fixture")
		const { playerPage } = await import("./shell/pages")
		const report: string[] = []
		for (const level of ["k1", "k2", "k3"] as const) {
			const lesson = sampleLevel(level).units[0]!.lessons[0]!
			if (root) {
				const old = root
				await old.unmount()
			}
			const el = document.createElement("div")
			document.body.replaceChildren(el)
			localStorage.clear()
			root = await T.mountPage(
				playerPage({
					lesson,
					level,
					settings: { rate: 1, sound: false, name: "", reduceMotion: false },
				}),
				el,
				{ onEmit: () => {} },
			)
			for (let guard = 0; guard < 40; guard++) {
				const type =
					el.querySelector("[data-screen-type]")?.getAttribute("data-screen-type") ?? "done"
				for (const p of audit(el)) report.push(`${level} ${type}: ${p}`)
				if (!el.querySelector("[data-screen-type]")) break
				const pick = () =>
					[...el.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
						["Next", "Next page"].includes(b.textContent?.trim() ?? ""),
					) ??
					el.querySelector<HTMLButtonElement>("button.show-answer") ??
					[...el.querySelectorAll<HTMLButtonElement>("button")].find(
						(b) => b.textContent === "I'm done",
					)
				let b = pick()
				for (let h = 0; h < 3 && !b; h++) {
					const help = [...el.querySelectorAll<HTMLButtonElement>("button")].find(
						(x) => x.textContent === "Help",
					)
					if (!help) break
					await act(async () => help.click())
					b = pick()
				}
				if (!b) break
				await act(async () => b!.click())
			}
		}
		expect(report).toEqual([])
	}, 60_000)
})

/** Pages by kind: an id or number after the first part counts as the same kind of page. */
const kindOf = (path: string) => {
	const p = path.split("/").filter(Boolean)
	if (p[0] === "practice" && p.length > 1) return `practice/${p.length > 3 ? "unit" : "level"}`
	return p.length > 1 ? `${p[0]}/*` : (p[0] ?? "")
}

const CHILD_HEADS = new Set([
	"child",
	"child-play",
	"play",
	"check-play",
	"free-play",
	"review",
	"child-review",
	"child-lesson",
	"game",
	"child-game",
	"child-games",
])
const isChildPath = (path: string) =>
	CHILD_HEADS.has(path.split("/")[0] ?? "") || path.endsWith("/play")

describe("navigation", () => {
	test.skipIf(QUICK)(
		"every grown-up page can be reached from Today with links and buttons",
		async () => {
			baseline("k1")
			printRequests.clear()
			const seen = new Map<string, string>([["", ""]])
			const queue = [""]
			while (queue.length) {
				const path = queue.shift()!
				await mount(path)
				const found = new Set<string>()
				for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="#/"]')) {
					found.add(a.getAttribute("href")!.replace(/^#\//, "").split("?")[0]!)
				}
				// Buttons: press each on a fresh copy of the page and see where it goes.
				const count = document.querySelectorAll("#main button, [data-place=child]").length
				for (let i = 0; i < count; i++) {
					baseline("k1")
					await mount(path)
					const b = document.querySelectorAll<HTMLButtonElement>(
						"#main button, [data-place=child]",
					)[i]
					// A download would send the simulated window to the file's address.
					if (!b || b.disabled || /export/i.test(b.textContent ?? "")) continue
					await act(async () => {
						b.click()
						await sleep(5)
					})
					if (hash() !== path) found.add(hash())
				}
				for (const next of found) {
					const kind = kindOf(next)
					if (isChildPath(next) || seen.has(kind)) {
						if (!seen.has(kind)) seen.set(kind, next)
						continue
					}
					seen.set(kind, next)
					queue.push(next)
				}
			}
			const want = [
				"",
				"setup",
				"library",
				"games",
				"games/*",
				"game/*",
				"kids",
				"changes",
				"connect",
				"level/*",
				"unit/*",
				"lesson/*",
				"progress",
				"progress/*",
				"standards",
				"skill-map/*",
				"help",
				"settings",
				"sounds",
				"practice",
				"practice/level",
				"practice/unit",
				"check/*",
				"free",
				"child",
			]
			expect(want.filter((k) => !seen.has(k))).toEqual([])
			expect(printRequests.has("records")).toBe(true)
		},
		300_000,
	)

	test("each grown-up page shows the navigation with its place marked and a breadcrumb when it is deep", async () => {
		const problems: string[] = []
		for (const path of samplePaths()) {
			baseline("k1")
			await mount(path)
			if (document.querySelector("main.app-child")) continue
			const nav = document.querySelector('nav[aria-label="Main"]')
			if (!nav) {
				problems.push(`#/${path}: no navigation`)
				continue
			}
			const current = nav.querySelectorAll('[aria-current="page"]')
			if (current.length !== 1 && path !== "no-such-page")
				problems.push(`#/${path}: ${current.length} current places`)
			const deep = path.includes("/") && !/^(?:progress|check|games)\//u.test(path)
			if (deep && !document.querySelector('nav[aria-label="Breadcrumb"] a'))
				problems.push(`#/${path}: no breadcrumb`)
			if (!document.title.includes("Playhouse"))
				problems.push(`#/${path}: tab title "${document.title}"`)
		}
		expect(problems).toEqual([])
	}, 60_000)

	test("Back walks back through the pages, and a new page starts at its heading", async () => {
		baseline("k1")
		await mount("")
		const k1 = COURSE.course.levels[0]!
		const unit = k1.units[0]!
		const lesson = unit.lessons[0]!
		const clickLink = async (href: string) => {
			const a = document.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)
			if (!a) throw new Error(`No link ${href}`)
			await act(async () => {
				window.location.hash = href
				window.dispatchEvent(new HashChangeEvent("hashchange"))
				await sleep(10)
			})
		}
		const visited = [""]
		await clickLink("#/library")
		visited.push("library")
		expect(document.activeElement?.tagName).toBe("H1")
		expect(document.title).toBe("All lessons · Playhouse")
		await act(async () => {
			window.location.hash = `#/level/${k1.id}`
			window.dispatchEvent(new HashChangeEvent("hashchange"))
			await sleep(10)
		})
		visited.push(`level/${k1.id}`)
		const unitBtn = [...document.querySelectorAll<HTMLButtonElement>("#main button")].find((b) =>
			b.textContent?.includes(unit.title),
		)!
		await act(async () => {
			unitBtn.click()
			await sleep(10)
		})
		visited.push(`unit/${encodeURIComponent(unit.id)}`)
		await clickLink(`#/lesson/${encodeURIComponent(lesson.id)}`)
		visited.push(`lesson/${encodeURIComponent(lesson.id)}`)
		expect(document.querySelector("h1")?.textContent).toBeTruthy()
		for (let i = visited.length - 2; i >= 0; i--) {
			await act(async () => {
				window.history.back()
				await sleep(20)
			})
			expect(hash()).toBe(visited[i]!)
		}
	}, 30_000)
})
