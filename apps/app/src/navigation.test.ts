/**
 * The parent's navigation in a simulated browser: first-run setup, the Today card, the review game,
 * search from the top bar, the placement check, the standards page, Hand to child, help, and the
 * old links that must keep working.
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let audit: typeof import("./a11y-audit").audit
let root: import("./shell/testing").Mounted | null = null
let mod: {
	planOrder: typeof import("./parent/plan").planOrder
	fillText: typeof import("./course/personalize").fillText
	parentAttempt: typeof import("./engine/mastery").parentAttempt
	COURSE: typeof import("./course/data").COURSE
	searchLessons: typeof import("./parent/search").searchLessons
	isExtra: typeof import("./parent/extras").isExtra
}

const SETTINGS = "playhouse-settings-v1"
const PLAYED = "playhouse-course-played-v1"
const ATTEMPTS = "playhouse-attempts-v1"

/** A fresh app (and so a fresh read of localStorage) at a path. */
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

async function goTo(path: string) {
	await act(async () => {
		window.location.hash = `#/${path}`
		window.dispatchEvent(new HashChangeEvent("hashchange"))
		await sleep(10)
	})
}

/** A menu link's words, without the arrow that shows it opens. */
const navLabel = (a: Element | null | undefined): string | undefined =>
	a?.textContent?.replace(/^›/u, "").trim()

function byName(name: string): HTMLButtonElement | undefined {
	return [...document.querySelectorAll<HTMLButtonElement>("button")].find(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
}

async function click(el: HTMLElement | undefined | null) {
	if (!el) throw new Error(`Nothing to click. Page: ${document.body.textContent?.slice(0, 400)}`)
	await act(async () => {
		el.click()
		await sleep(10)
	})
}

function saveSettings(level: "k1" | "k2" | "k3", extra: Record<string, unknown> = {}) {
	localStorage.setItem(
		SETTINGS,
		JSON.stringify({
			current: { level, unit: 1, week: 1 },
			setup: { done: true, starts: {} },
			...extra,
		}),
	)
}

const title = (id: string) => mod.fillText(mod.COURSE.lessons.get(id)!.title, "")

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	audit = (await import("./a11y-audit")).audit
	mod = {
		planOrder: (await import("./parent/plan")).planOrder,
		fillText: (await import("./course/personalize")).fillText,
		parentAttempt: (await import("./engine/mastery")).parentAttempt,
		COURSE: (await import("./course/data")).COURSE,
		searchLessons: (await import("./parent/search")).searchLessons,
		isExtra: (await import("./parent/extras")).isExtra,
	}
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

describe("first run", () => {
	test("a first visit lands on the welcome, which says what this is and picks a level by age", async () => {
		localStorage.clear()
		sessionStorage.clear()
		await mount()
		// Four places, and nothing that competes with the one question on the page.
		const nav = document.querySelector('nav[aria-label="Main"]')!
		expect([...nav.querySelectorAll("a")].map(navLabel)).toEqual([
			"Today",
			"Lessons",
			"How to teach",
			"Progress",
			"Settings",
		])
		expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Today")
		expect(byName("Hand to child")).toBeUndefined()
		expect(document.querySelector("#library-search")).toBeNull()
		expect(document.querySelector('select[aria-labelledby="teaching-label"]')).toBeNull()
		expect(document.querySelector("h1")?.textContent).toStartWith("Teach your child at home")
		expect(document.body.textContent).toContain("how old is your child?")
		expect(document.body.textContent).not.toContain("can't teach without you")

		await click(byName("4"))
		const saved = JSON.parse(localStorage.getItem(SETTINGS)!)
		expect(saved.current.level).toBe("k2")
		expect(saved.setup).toMatchObject({ done: true, age: 4 })
		expect(document.body.textContent).not.toContain("how old is your child?")
		expect(now()).toBe(title(mod.planOrder("k2")[0]!.id))
		// Once there is a child to teach, the menu says who, and the device can be handed over.
		expect(
			document.querySelector<HTMLSelectElement>('select[aria-labelledby="teaching-label"]')?.value,
		).toBe("k2")
		expect(byName("Hand to child")).toBeTruthy()
	})

	test("the placement check goes one item at a time and saves a start per strand", async () => {
		localStorage.clear()
		await mount("setup")
		expect(document.body.textContent).toContain("Where should we start?")
		await click(byName("4"))
		await click(byName("Try the quick check"))
		// One item at a time, focused for keyboard and screen reader users, strands taking turns.
		const strands: string[] = []
		for (let k = 0; k < 30 && document.querySelector("#item-q"); k++) {
			expect(document.activeElement?.id).toBe("item-q")
			if (k === 0) expect(audit(document.body)).toEqual([])
			const eyebrow = document.querySelector("#item-q")!.previousElementSibling!.textContent!
			strands.push(eyebrow.split(" · ")[0]!)
			// Easily in math, Not yet in the rest.
			await click(byName(eyebrow.startsWith("Math") ? "Easily" : "Not yet"))
		}
		expect(strands.slice(0, 3)).toEqual(["Math", "Phonics and reading", "Language"])
		expect(strands.length).toBeLessThanOrEqual(15)
		expect(document.querySelector("#result-q")?.textContent).toContain("Start in")
		expect(document.querySelectorAll(".placement-results li").length).toBe(3)
		expect(audit(document.body)).toEqual([])
		expect(document.body.textContent).not.toMatch(/\u2014/)
		await click(byName("Use this and go to Today"))
		expect(window.location.hash).toBe("#/")
		const saved = JSON.parse(localStorage.getItem(SETTINGS)!)
		expect(Object.keys(saved.setup.strands).sort()).toEqual(["language", "math", "phonics"])
		expect(saved.setup.placedLevel).toBe(saved.current.level)
		// Every math item went easily, through all of Grade 1, so math starts at Grade 2.
		expect(mod.COURSE.lessons.get(saved.setup.strands.math)!.level).toBe("g2")
		expect(mod.COURSE.lessons.get(saved.setup.strands.phonics)!.level).toBe("k1")
	})

	test("the grown-up can stop the check early and still gets a suggestion", async () => {
		localStorage.clear()
		await mount("setup")
		await click(byName("Try the quick check"))
		await click(byName("Easily"))
		await click(byName("Can't try this one now"))
		await click(byName("Stop here, my child has had enough"))
		expect(document.body.textContent).toContain("Good call to stop")
		expect(document.body.textContent).toContain("Not tried today")
		await click(byName("Use this and go to Today"))
		const saved = JSON.parse(localStorage.getItem(SETTINGS)!)
		expect(Object.keys(saved.setup.strands)).toEqual(["math"])
		localStorage.clear()
	})
})

/** The name of the open line of the day's list: the thing to do now. */
const now = () =>
	document
		.querySelector('.day-list [aria-current="step"] h3')
		?.textContent?.replace(/ · day \d of \d$/, "")

describe("Today", () => {
	test("the card picks the lesson after the ones played, and ticking it opens the next thing", async () => {
		// Pre-K 4 has a new lesson every day of the week.
		const plan = mod.planOrder("k2").filter((l) => !mod.isExtra(l))
		saveSettings("k2")
		localStorage.setItem(
			PLAYED,
			JSON.stringify({
				[plan[0]!.id]: { times: 1, last: "2026-01-05" },
				[plan[1]!.id]: { times: 1, last: "2026-01-06" },
			}),
		)
		localStorage.removeItem(ATTEMPTS)
		await mount()
		expect(now()).toBe(title(plan[2]!.id))
		const t = document.body.textContent!
		expect(t).toMatch(/Have ready:|Nothing special to get ready/)
		expect(t).toContain("Read aloud together")
		const weekday = new Date().getDay()
		expect(t).toContain(weekday === 0 || weekday === 6 ? "Next week" : "This week")
		expect(t).toContain("Progress at a glance")
		expect(document.querySelectorAll(".week-strip > li").length).toBe(5)
		// Progress counts the scheduled lessons; the optional computing extras sit apart.
		expect(t).toContain(`2 of ${plan.length} Pre-K 4 lessons done`)
		const boxes = () => [...document.querySelectorAll<HTMLElement>('.day-list [role="checkbox"]')]
		await click(boxes()[0])
		expect(boxes()[0]!.getAttribute("aria-checked")).toBe("true")
		const lines = [...document.querySelectorAll(".day-list > li")]
		expect(lines.findIndex((li) => li.getAttribute("aria-current") === "step")).toBe(1)
		await click(boxes()[0])
		expect(now()).toBe(title(plan[2]!.id))
		await click(byName("Start the screen part"))
		expect(window.location.hash).toBe(`#/lesson/${encodeURIComponent(plan[2]!.id)}/play`)
		expect(document.querySelector(".pnav")).toBeNull()
	})

	test("a starting unit from setup is where Today begins", async () => {
		saveSettings("k1", { setup: { done: true, starts: { k1: "k1-u04" } } })
		localStorage.removeItem(PLAYED)
		localStorage.removeItem(ATTEMPTS)
		await mount()
		const first = mod.planOrder("k1").find((l) => l.unitId === "k1-u04")!
		expect(now()).toBe(title(first.id))
	})

	test("lessons due for review get a 1-tap Review game", async () => {
		const plan = mod.planOrder("k2")
		saveSettings("k2")
		const when = new Date(Date.now() - 3 * 86_400_000)
		const due = plan
			.slice(0, 2)
			.map((l) => mod.parentAttempt({ skill: l.id, standard: null, mark: "own", now: when }))
		localStorage.setItem(ATTEMPTS, JSON.stringify(due))
		localStorage.removeItem(PLAYED)
		await mount()
		expect(document.body.textContent).toContain("2 lessons are due")
		const game = [...document.querySelectorAll("button")].find((b) =>
			b.textContent?.includes("Review game"),
		)
		await click(game)
		expect(window.location.hash).toBe("#/review")
		expect(byName("Back to Today (press and hold)")).toBeTruthy()
		expect(document.querySelector(".sp")).not.toBeNull()
		expect(document.querySelector("main.app-child")).not.toBeNull()
	})
})

describe("search and lessons", () => {
	test("search keeps selected library filters and opens the chosen activity", async () => {
		saveSettings("k1")
		await mount("library?grade=g7&subject=math&kind=activities")
		const input = document.querySelector<HTMLInputElement>("#library-search")!
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
				input,
				"Receipt Detective",
			)
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		await act(async () => {
			input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
			await sleep(60)
		})
		const query = new URLSearchParams(window.location.hash.split("?")[1])
		expect(Object.fromEntries(query)).toEqual({
			grade: "g7",
			subject: "math",
			kind: "activities",
			q: "Receipt Detective",
		})
		expect(document.querySelector("#main")?.textContent).toContain("1 activity")
		expect(document.querySelector(".library-list a")?.getAttribute("href")).toBe(
			"#/unit/g7-m02?at=activity-2",
		)
	})
	test("the sidebar search finds lessons by standard code", async () => {
		saveSettings("k1")
		await mount("library")
		expect(document.querySelector("h1")?.textContent).toBe("All lessons")
		const input = document.querySelector<HTMLInputElement>("#library-search")!
		expect(document.querySelector('label[for="library-search"]')?.textContent).toBe(
			"Search the library",
		)
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
				input,
				"K.CC.4",
			)
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		await act(async () => {
			input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
			await sleep(50)
		})
		expect(window.location.hash).toBe("#/library?q=K.CC.4")
		expect(document.querySelector("h1")?.textContent).toBe("Results for “K.CC.4”")
		const links = [
			...document.querySelectorAll<HTMLAnchorElement>('.library-list a[href^="#/lesson/"]'),
		]
		const found = mod.searchLessons("K.CC.4", undefined, 10_000).length
		expect(document.querySelector("#main")?.textContent).toContain(`${found} lessons`)
		expect(links.length).toBeGreaterThan(0)
		expect(links[0]!.getAttribute("href")).toMatch(/^#\/lesson\//)
	})

	test("a pre-K code and a keyword search work from a link", async () => {
		await goTo("lessons?q=PK.MATH.3")
		await sleep(50)
		expect(document.querySelectorAll(".library-list li").length).toBeGreaterThan(0)
		expect(document.body.textContent).toContain("PK.MATH.3")
		await goTo("lessons?q=rhyme")
		await sleep(50)
		expect(document.querySelectorAll(".library-list li").length).toBeGreaterThan(3)
		await goTo("lessons?q=nothingmatcheszz")
		await sleep(50)
		expect(document.body.textContent).toContain("Nothing here matches")
	})

	test("level, unit and lesson pages have breadcrumbs back to the library", async () => {
		const lesson = mod.planOrder("k1")[0]!
		await goTo(`lesson/${encodeURIComponent(lesson.id)}`)
		const crumbs = [
			...document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Breadcrumb"] a'),
		]
		expect(crumbs[0]!.textContent).toBe("All lessons")
		expect(crumbs[0]!.getAttribute("href")).toBe("#/library")
		expect(crumbs.length).toBe(4)
		expect(crumbs.at(-1)!.getAttribute("aria-current")).toBe("page")
		expect(navLabel(document.querySelector('nav[aria-label="Main"] [aria-current="page"]'))).toBe(
			"Lessons",
		)
		await goTo(`unit/${lesson.unitId}`)
		expect(
			[...document.querySelectorAll('nav[aria-label="Breadcrumb"] a')].map((a) => a.textContent),
		).toEqual(["All lessons", "Pre-K 3", "Unit 1"])
	})
})

describe("standards", () => {
	test("the standards page shows pre-K and Common Core, with status, lessons and a practise link", async () => {
		const plan = mod.planOrder("k1")
		const counting = plan.find((l) => l.prek?.includes("PK.MATH.3"))!
		saveSettings("k1")
		localStorage.setItem(
			ATTEMPTS,
			JSON.stringify([
				mod.parentAttempt({
					skill: counting.id,
					standard: null,
					mark: "own",
					now: new Date(Date.now() - 86_400_000),
				}),
			]),
		)
		await mount("standards")
		expect(document.querySelector("h1")?.textContent).toBe("Standards")
		const sections = [...document.querySelectorAll("section.std-section")].map((s) =>
			s.getAttribute("aria-label"),
		)
		expect(sections).toEqual([
			"New York pre-K standards",
			"Common Core Kindergarten",
			"Thinking like a computer",
		])
		const row = document.querySelector<HTMLElement>('[data-code="PK.MATH.3"]')!
		expect(row.textContent).toContain("Emerging")
		expect(row.textContent).toContain("Taught in:")
		expect(
			row.querySelector(`a[href="#/lesson/${encodeURIComponent(counting.id)}"]`) ??
				row.textContent?.includes("more"),
		).toBeTruthy()
		expect(document.querySelector('[data-code="RF.K.2.a"]')).not.toBeNull()
		await click([...row.querySelectorAll("button")].find((b) => b.textContent === "Practise this"))
		expect(window.location.hash).toMatch(/^#\/lesson\//)

		await goTo("standards")
		await click(byName("Kindergarten"))
		expect(
			[...document.querySelectorAll("section.std-section")].map((s) =>
				s.getAttribute("aria-label"),
			),
		).toEqual(
			expect.arrayContaining(["Common Core Kindergarten", "Science", "Thinking like a computer"]),
		)
		expect(document.querySelector('[data-code="K.CC.A.1"]')?.textContent).toContain("Not started")
	})

	test("progress page links to the standards", async () => {
		await goTo("progress")
		expect(document.querySelector("h1")?.textContent).toBe("Progress")
		expect(byName("Standards progress")).toBeTruthy()
		expect(navLabel(document.querySelector('nav[aria-label="Main"] [aria-current="page"]'))).toBe(
			"Progress",
		)
	})
})

describe("hand to child, help and old links", () => {
	test("Hand to child shows big tiles with no grown-up bar, and a hold button back", async () => {
		saveSettings("k1")
		localStorage.removeItem(ATTEMPTS)
		localStorage.removeItem(PLAYED)
		await mount()
		await click(
			[...document.querySelectorAll("button")].find((b) =>
				b.textContent?.includes("Hand to child"),
			),
		)
		expect(window.location.hash).toBe("#/child")
		expect(document.querySelector(".pnav")).toBeNull()
		expect(document.querySelector("main.app-child")).not.toBeNull()
		const first = mod.planOrder("k1")[0]!
		await click(byName(title(first.id)))
		expect(window.location.hash).toBe(`#/child-lesson/${encodeURIComponent(first.id)}`)
		expect(byName("Back to my activities (press and hold)")).toBeTruthy()
		expect(document.querySelector(".sp")).not.toBeNull()
	})

	test("How to teach starts with what a new parent needs, and ends with the app, the printables and the family's data", async () => {
		await goTo("help")
		expect(document.querySelector("h1")?.textContent).toBe("How to teach")
		const heads = [...document.querySelectorAll("#main h2")].map((h) => h.textContent)
		expect(heads.slice(0, 3)).toEqual([
			"You can do this",
			"What a school day looks like",
			"When your child is stuck, or upset",
		])
		expect(heads.slice(-4)).toEqual([
			"Screen time",
			"Checks, reviews and progress",
			"Printables",
			"Your family's data",
		])
		// the Kids page links straight to it
		expect(document.getElementById("help-data")).not.toBeNull()
		expect(document.querySelectorAll(".printable-units a").length).toBeGreaterThan(0)
	})

	test("old links still resolve", async () => {
		await goTo("today")
		expect(document.querySelector("h1")?.textContent).toBe("Today")
		await goTo("practice")
		expect(document.querySelector("h1")?.textContent).toBe("Practice games")
		await goTo("progress/k1")
		expect(document.querySelector("h1")?.textContent).toContain("progress")
		await goTo("child/k1/1/1")
		expect(document.querySelector(".tiles")).not.toBeNull()
		const lesson = mod.planOrder("k2")[0]!
		await goTo(`lessons/${encodeURIComponent(lesson.id)}`)
		expect(byName("Start the screen part")).toBeTruthy()
	})
})
