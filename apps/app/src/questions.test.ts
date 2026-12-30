/**
 * The Socratic routine in the app and the optional computing extras:
 *
 * - every lesson's "Questions to ask" is read into its five parts;
 * - the lesson page shows them near the top, before the full teacher's edition;
 * - "Questions for you" opens them during a lesson from the keyboard, closes with Escape or Close,
 *   gives focus back, and never leaves the lesson; in Hand to child it needs a press and hold;
 * - Today lists "Ask again today" from lessons finished one to three days ago on this device;
 * - the computing lessons are "Extra: any time": never today's lesson, findable from search and
 *   the standards page.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"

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
let P: typeof import("./shell/pages")
let Q: typeof import("./parent/questions")
let X: typeof import("./parent/extras")
let plan: typeof import("./parent/plan")
let search: typeof import("./parent/search")
let mastery: typeof import("./engine/mastery")
let audit: typeof import("./a11y-audit").audit
let fixture: typeof import("./course/fixture")
let COURSE: typeof import("./course/data").COURSE
let root: import("./shell/testing").Mounted | null = null
let host: HTMLDivElement

const SETTINGS = "playhouse-settings-v1"
const PLAYED = "playhouse-course-played-v1"

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	P = await import("./shell/pages")
	Q = await import("./parent/questions")
	X = await import("./parent/extras")
	plan = await import("./parent/plan")
	search = await import("./parent/search")
	mastery = await import("./engine/mastery")
	audit = (await import("./a11y-audit")).audit
	fixture = await import("./course/fixture")
	COURSE = (await import("./course/data")).COURSE
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

beforeEach(() => {
	localStorage.clear()
	sessionStorage.clear()
})

async function fresh() {
	if (root) {
		const r = root
		root = null
		await r.unmount()
	}
	host = document.createElement("div")
	document.body.replaceChildren(host)
}

/** The whole app at a path, reading localStorage afresh. */
async function mountApp(path = "") {
	window.location.hash = `#/${path}`
	await fresh()
	root = await T.mountApp(host)
	await act(async () => sleep(10))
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

const dayAgo = (n: number) => mastery.dayOf(new Date(Date.now() - n * 86_400_000).toISOString())

// ---------------------------------------------------------------- keyboard helpers (as keyboard.test.ts)

const nameOf = (el: Element) => el.getAttribute("aria-label") ?? el.textContent?.trim() ?? ""

function tabbables(): HTMLElement[] {
	return [
		...host.querySelectorAll<HTMLElement>(
			'button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
		),
	].filter((el) => !el.closest("[aria-hidden=true], [inert]"))
}

function key(el: Element, type: "keydown" | "keyup", k: string, repeat = false): boolean {
	return el.dispatchEvent(
		new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true, repeat }),
	)
}

async function tabTo(name: string): Promise<HTMLElement> {
	const order = tabbables()
	const start = order.indexOf(document.activeElement as HTMLElement)
	for (let step = 1; step <= order.length; step++) {
		const el = order[(start + step) % order.length]!
		await act(async () => {
			key(document.activeElement ?? host, "keydown", "Tab")
			el.focus()
		})
		if (nameOf(el) === name) return el
	}
	throw new Error(`Tab never reaches "${name}". Order: ${order.map(nameOf).join(" | ")}`)
}

async function press(k: "Enter" | " " | "Escape" = "Enter") {
	const el = document.activeElement as HTMLElement
	await act(async () => {
		const go = key(el, "keydown", k)
		if (go && el.tagName === "BUTTON" && k !== "Escape") el.click()
		key(el, "keyup", k)
		await sleep(5)
	})
}

// ---------------------------------------------------------------- a lesson with questions

const QUESTIONS_MD = [
	"- **Warm-up:** Put out three spoons and say nothing. If your child counts them, start with five.",
	'- **Ask, don\'t tell:** "How do you know there are three?" Spot the mistake: Teddy counts a spoon twice. "Is Teddy right?"',
	'- **If your child is stuck:** "Let\'s touch each one as we count." Show them, then let them do the next one.',
	'- **When they get it right:** "Show me another way." Then try it somewhere new, with socks.',
	"- **Come back to it:** A day or two later, at snack time, ask *how many crackers* with no warning. See [the guide](https://example.com).",
].join("\n")

const CHOOSE: Screen = {
	type: "choose",
	say: "Tap the cat.",
	options: [{ picture: "dog" }, { picture: "cat" }],
	answer: 1,
}

function lessonWithQuestions(): CourseLesson {
	const base = fixture.sampleLevel("k2").units[0]!.lessons[0]!
	return {
		...base,
		teacherEdition: [
			{ heading: "Lesson plan", markdown: "Do the thing." },
			{ heading: "Questions to ask", markdown: QUESTIONS_MD },
		],
		interactive: { screens: [CHOOSE] },
	}
}

async function mountPlayer(
	opts: { handedToChild?: boolean; questions?: boolean; mode?: "lesson" | "warmup" } = {},
) {
	await fresh()
	const result = { exited: 0 }
	root = await T.mountPage(
		P.playerPage({
			lesson: lessonWithQuestions(),
			level: "k2",
			settings: {
				rate: 1,
				sound: false,
				name: "",
				reduceMotion: false,
				askWhy: false,
				questions: opts.questions,
			},
			handedToChild: opts.handedToChild,
			mode: opts.mode,
		}),
		host,
		{
			onEmit: (event) => {
				if (event._tag === "RequestedPage") result.exited++
			},
		},
	)
	return result
}

const toggle = () => host.querySelector<HTMLButtonElement>(".sp-questions-toggle")
const panel = () => host.querySelector<HTMLElement>(".sp-questions-panel")

// ---------------------------------------------------------------- reading the questions

describe("Questions to ask", () => {
	test("the five parts are read in order, links become text, the name is filled for the parent", () => {
		const qs = Q.questionsToAsk({
			teacherEdition: [{ heading: "Questions to ask", markdown: QUESTIONS_MD }],
		})
		expect(qs.map((q) => q.key)).toEqual(["warmup", "ask", "stuck", "right", "comeBack"])
		expect(qs.map((q) => q.label)).toEqual([
			"Warm-up",
			"Ask, don't tell",
			"If your child is stuck",
			"When they get it right",
			"Come back to it",
		])
		expect(qs[4]!.text).toContain("See the guide.")
		expect(qs[4]!.text).not.toContain("https://")
		expect(
			Q.comeBackLine({ teacherEdition: [{ heading: "Questions to ask", markdown: QUESTIONS_MD }] }),
		).toBe(
			"A day or two later, at snack time, ask how many crackers with no warning. See the guide.",
		)
		const named = Q.questionsToAsk({
			teacherEdition: [
				{ heading: "Questions to ask", markdown: "- **Warm-up:** Ask {{child_name}} to wave." },
			],
		})
		expect(named[0]!.text).toBe("Ask your child to wave.")
		expect(Q.questionsToAsk({ teacherEdition: [] })).toEqual([])
	})

	test("every lesson in the course has all five, with a Come back to it line", () => {
		const missing: string[] = []
		for (const l of COURSE.lessons.values()) {
			if (COURSE.samples.has(l.level)) continue
			const keys = Q.questionsToAsk(l).map((q) => q.key)
			if (keys.join() !== "warmup,ask,stuck,right,comeBack" || !Q.comeBackLine(l))
				missing.push(l.id)
		}
		expect(missing).toEqual([])
	})

	test("Ask again today: lessons finished one to three days ago, newest first, at most two", async () => {
		const { lessonProgress } = await import("./parent/year")
		const { DEFAULT_SETTINGS: settings } = await import("./engine/settings")
		const ids = [...COURSE.lessons.keys()].slice(0, 6)
		const played = {
			[ids[0]!]: { times: 1, last: dayAgo(0) },
			[ids[1]!]: { times: 1, last: dayAgo(3) },
			[ids[2]!]: { times: 1, last: dayAgo(4) },
			[ids[3]!]: { times: 2, last: dayAgo(2) },
		}
		const today = dayAgo(0)
		const picks = Q.askAgainToday(
			lessonProgress({ settings, played, attempts: [], log: [] }).finished,
			today,
		)
		expect(picks.map((p) => [p.lesson.id, p.daysAgo])).toEqual([
			[ids[3]!, 2],
			[ids[1]!, 3],
		])
		expect(picks[0]!.text).toBe(Q.comeBackLine(COURSE.lessons.get(ids[3]!)!)!)
		// The parent's own log counts; half-played app rows and Review game rows don't.
		const own = mastery.parentAttempt({
			skill: ids[4]!,
			standard: null,
			mark: "own",
			now: new Date(Date.now() - 86_400_000),
		})
		const app = { ...own, attempt_id: "x", skill_id: ids[5]!, source: "app" as const }
		const review = { ...own, attempt_id: "y", skill_id: ids[2]!, note: `${plan.REVIEW_NOTE}: due` }
		const withLogs = Q.askAgainToday(
			lessonProgress({ settings, played, attempts: [own, app, review], log: [] }).finished,
			today,
			{ max: 5 },
		)
		expect(withLogs.map((p) => p.lesson.id)).toEqual([ids[4]!, ids[3]!, ids[1]!])
		expect(Q.daysBetween("2026-02-28", "2026-03-01")).toBe(1)
	})
})

// ---------------------------------------------------------------- the panel during a lesson

describe("Questions for you, during a lesson", () => {
	test("opens and closes from the keyboard without leaving the lesson; focus goes in and back", async () => {
		const r = await mountPlayer()
		const button = await tabTo("💬 Questions for you")
		expect(button.getAttribute("aria-expanded")).toBe("false")
		expect(button.closest("[data-adult]")).not.toBeNull()
		expect(panel()).toBeNull()

		await press("Enter")
		expect(button.getAttribute("aria-expanded")).toBe("true")
		const p = panel()!
		expect(button.getAttribute("aria-controls")).toBe(p.id)
		expect(p.getAttribute("aria-labelledby")).toBe(p.querySelector("h2")!.id)
		// Focus moves to the panel's title, so a screen reader says where it is.
		expect(document.activeElement).toBe(p.querySelector("h2"))
		expect([...p.querySelectorAll("dt")].map((d) => d.textContent)).toEqual([
			"Warm-up",
			"Ask, don't tell",
			"If your child is stuck",
			"When they get it right",
			"Come back to it",
		])
		// Nothing in it can leave the lesson: no links, and Close is its only button.
		expect(p.querySelectorAll("a").length).toBe(0)
		expect([...p.querySelectorAll("button")].map(nameOf)).toEqual(["Close"])
		// The child's screen is still there to play, and its answer is not given away.
		expect(host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")).toBe(
			"choose",
		)
		expect(p.textContent).not.toMatch(/\bcat\b/i)

		// Escape from inside the panel closes it and gives focus back to the button.
		await tabTo("Close")
		await press("Escape")
		expect(panel()).toBeNull()
		expect(document.activeElement).toBe(button)
		expect(button.getAttribute("aria-expanded")).toBe("false")

		// Open again with Space, close with the Close button.
		await press(" ")
		expect(panel()).not.toBeNull()
		await tabTo("Close")
		await press("Enter")
		expect(panel()).toBeNull()
		expect(document.activeElement).toBe(button)
		expect(r.exited).toBe(0)

		// The child can still play: the screen answers from the keyboard.
		await tabTo("cat")
		await press()
		expect(host.querySelector(".sp-choice.right")).not.toBeNull()
	})

	test("Hand to child: one press doesn't open it, a hold does, and the way out still needs a hold", async () => {
		const r = await mountPlayer({ handedToChild: true })
		const button = await tabTo("Questions for you (press and hold)")
		await press("Enter")
		await act(async () => {
			button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
			button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))
			await sleep(5)
		})
		expect(panel()).toBeNull()
		expect(button.getAttribute("aria-expanded")).toBe("false")
		// Holding Enter for the full time opens it.
		await act(async () => {
			key(button, "keydown", "Enter")
			key(button, "keydown", "Enter", true)
			await sleep(1300)
		})
		expect(panel()).not.toBeNull()
		expect(button.getAttribute("aria-expanded")).toBe("true")
		// Escape only closes the panel; it never leaves the lesson.
		await act(async () => {
			key(panel()!, "keydown", "Escape")
			await sleep(5)
		})
		expect(panel()).toBeNull()
		expect(document.activeElement).toBe(button)
		expect(r.exited).toBe(0)
		// The way out is unchanged: one press doesn't leave.
		const back = await tabTo("Back to Today (press and hold)")
		await press()
		expect(r.exited).toBe(0)
		expect(back).toBeTruthy()
	})

	test("no button in the warm-up, or when Settings turns it off", async () => {
		await mountPlayer({ mode: "warmup" })
		expect(toggle()).toBeNull()
		await mountPlayer({ questions: false })
		expect(toggle()).toBeNull()
		await mountPlayer()
		expect(toggle()).not.toBeNull()
	})

	test("the panel's text is readable: contrast at least 4.5 to 1", () => {
		const lum = (hex: string) => {
			const c = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
			const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
			return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
		}
		const ratio = (a: string, b: string) => {
			const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
			return (x! + 0.05) / (y! + 0.05)
		}
		// Text, note and button colours in styles.css on the panel's background (and the open button's).
		for (const [fg, bg] of [
			["#3b332c", "#fffaf0"],
			["#5c5047", "#fffaf0"],
			["#3b332c", "#fff1cc"],
		] as const)
			expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5)
	})
})

// ---------------------------------------------------------------- the parent pages

describe("in the app", () => {
	test("the lesson page shows Questions to ask near the top, before the teacher's edition, once", async () => {
		saveSettings("k1")
		const lesson = COURSE.ordered.get("k1")![0]!
		await mountApp(`lesson/${encodeURIComponent(lesson.id)}`)
		const headings = [...document.querySelectorAll("h2")].map((h) => h.textContent)
		const qs = headings.indexOf("Questions to ask")
		expect(qs).toBeGreaterThanOrEqual(0)
		expect(qs).toBeLessThan(headings.indexOf("Teacher's edition"))
		const card = document.querySelector("section.qs-card")!
		expect(card.getAttribute("aria-labelledby")).toBe("qs-card-title")
		expect(card.querySelectorAll("dt").length).toBe(5)
		// Not repeated in the full teacher's edition below.
		const summaries = [...document.querySelectorAll(".te-sections summary")].map(
			(s) => s.textContent,
		)
		expect(summaries).not.toContain("Questions to ask")
		expect(audit(document.body)).toEqual([])
	})

	test("in a lesson started from the page, the panel opens and the page stays accessible", async () => {
		saveSettings("k1")
		const lesson = COURSE.ordered.get("k1")!.find((l) => l.interactive?.screens.length)!
		await mountApp(`lesson/${encodeURIComponent(lesson.id)}/play`)
		const button = document.querySelector<HTMLButtonElement>(".sp-questions-toggle")!
		await act(async () => {
			button.click()
			await sleep(5)
		})
		expect(document.querySelector(".sp-questions-panel dt")?.textContent).toBe("Warm-up")
		expect(audit(document.body)).toEqual([])
		expect(window.location.hash).toBe(`#/lesson/${encodeURIComponent(lesson.id)}/play`)
	})

	test("Hand to child: the panel is there behind a hold, and the lesson stays in child mode", async () => {
		saveSettings("k1")
		const lesson = COURSE.ordered.get("k1")!.find((l) => l.interactive?.screens.length)!
		await mountApp(`child-lesson/${encodeURIComponent(lesson.id)}`)
		const button = document.querySelector<HTMLButtonElement>(".sp-questions-toggle")!
		expect(button.getAttribute("aria-label")).toBe("Questions for you (press and hold)")
		await act(async () => {
			button.click()
			await sleep(5)
		})
		expect(document.querySelector(".sp-questions-panel")).toBeNull()
		expect(document.querySelector(".pnav")).toBeNull()
		expect(window.location.hash).toBe(`#/child-lesson/${encodeURIComponent(lesson.id)}`)
	})

	test("Ask again waits for every teaching day and respects a request to start over", async () => {
		saveSettings("k1")
		const lesson = plan.planOrder("k1").find((l) => l.sessions === 2)!
		const id = lesson.id
		const first = { key: id + ":1", day: dayAgo(2), minutes: 10 }
		const second = { key: id + ":2", day: dayAgo(1), minutes: 10 }
		const setDays = async (entries: (typeof first)[]) => {
			localStorage.setItem("playhouse-log-v1", JSON.stringify(entries))
			await mountApp()
			return document.querySelector(".ask-again-list")?.textContent
		}
		expect(await setDays([first, second])).toContain(Q.comeBackLine(lesson)!)
		localStorage.setItem(PLAYED, JSON.stringify({ [id]: { times: 1, last: dayAgo(2) } }))
		expect(await setDays([first])).toBeUndefined()
		expect(await setDays([first, second])).toContain("(yesterday)")
		expect(await setDays([first, { ...second, day: dayAgo(0) }])).toBeUndefined()
		expect(
			await setDays([first, second, { key: "again:" + id, day: dayAgo(0), minutes: 0 }]),
		).toBeUndefined()
	})

	test("Today lists Ask again today from yesterday's lesson, with its Come back to it line", async () => {
		saveSettings("k1")
		const [a, b] = plan.planOrder("k1")
		localStorage.setItem(
			PLAYED,
			JSON.stringify({
				[a!.id]: { times: 1, last: dayAgo(1) },
				[b!.id]: { times: 1, last: dayAgo(0) },
			}),
		)
		await mountApp()
		const list = document.querySelector(".ask-again-list")!
		expect(list.getAttribute("aria-labelledby")).toBe("ask-again-title")
		expect(document.getElementById("ask-again-title")?.textContent).toBe("Ask again today")
		const items = [...list.querySelectorAll("li")]
		expect(items.length).toBe(1)
		expect(items[0]!.querySelector("a")?.getAttribute("href")).toBe(
			`#/lesson/${encodeURIComponent(a!.id)}`,
		)
		expect(items[0]!.textContent).toContain("(yesterday)")
		expect(items[0]!.textContent).toContain(Q.comeBackLine(a!)!)

		// Nothing finished in the last three days: no list.
		localStorage.removeItem(PLAYED)
		await mountApp()
		expect(document.querySelector(".ask-again-list")).toBeNull()
	})
})

// ---------------------------------------------------------------- the computing extras

describe("Thinking like a computer: optional extras", () => {
	test("K1's c lessons, K2 unit 9 and K3 unit C01 are extras; core lessons that borrow an idea are not", () => {
		const extras = [...COURSE.lessons.values()].filter((l) => X.isExtra(l))
		const k1 = extras.filter((l) => l.level === "k1")
		expect(k1.length).toBeGreaterThan(0)
		for (const l of k1) expect(l.id).toMatch(/-c\d+$/)
		for (const id of ["k2-u09", "k3-c01"]) {
			const unit = COURSE.units.get(id)!
			expect(X.isExtraUnit(unit)).toBe(true)
			for (const l of unit.lessons) expect(X.isExtra(l)).toBe(true)
		}
		expect(X.isExtraUnit(COURSE.units.get("k1-u04")!)).toBe(false)
		// Every extra is tagged PK.CS; a PK.CS sprinkle in a core lesson stays in the plan.
		for (const l of extras) expect(l.standards).toContain("PK.CS")
		const sprinkle = [...COURSE.lessons.values()].find((l) => X.isComputing(l) && !X.isExtra(l))!
		expect(X.corePlan(sprinkle.level).map((l) => l.id)).toContain(sprinkle.id)
		for (const level of ["k1", "k2", "k3"] as const) {
			const core = X.corePlan(level)
			expect(core.some((l) => X.isExtra(l))).toBe(false)
			expect(core.length + X.extrasFor(level).length).toBe(plan.planOrder(level).length)
		}
	})

	test("Today never makes an extra today's lesson or plans it on a day; it offers it as Extra: any time", async () => {
		saveSettings("k3")
		const full = plan.planOrder("k3")
		const at = full.findIndex((l) => X.isExtra(l))
		expect(at).toBeGreaterThan(0)
		const played: Record<string, { times: number; last: string }> = {}
		for (const l of full.slice(0, at)) played[l.id] = { times: 1, last: "2026-01-05" }
		localStorage.setItem(PLAYED, JSON.stringify(played))
		await mountApp()
		const list = document.querySelector(".day-list")!.textContent!
		const nextMath = full.slice(at).find((l) => !X.isExtra(l) && l.strand === "math")
		if (nextMath) expect(list).toContain(nextMath.title)
		for (const l of X.extrasFor("k3")) expect(list).not.toContain(l.title)
		const planned = [...document.querySelectorAll(".week-day-plan")].map((a) =>
			a.getAttribute("href"),
		)
		expect(planned.length).toBeGreaterThan(0)
		for (const href of planned) {
			const id = /^#\/lesson\/([^?]+)/.exec(href!)?.[1]
			if (id) expect(X.isExtra(COURSE.lessons.get(decodeURIComponent(id))!)).toBe(false)
		}
		const card = document.querySelector("section.extras-card")!
		expect(card.querySelector("h2")?.textContent).toContain("Thinking like a computer")
		expect(card.textContent).toContain("Extra: any time")
		expect(card.textContent).not.toMatch(/behind schedule|overdue|late/i)
		expect(card.textContent).toContain(`0 of ${X.extrasFor("k3").length} tried`)
	})

	test("course pages mark the computing unit and K1's extra lessons as optional", async () => {
		saveSettings("k3")
		await mountApp("level/k3")
		const card = [...document.querySelectorAll("#main button")].find((c) =>
			c.textContent?.includes("Thinking Like a Computer"),
		)!
		expect(card.textContent).toContain("Extra: any time")
		await mountApp("unit/k3-c01")
		expect(document.querySelector(".extra-note")?.textContent).toContain(
			"Skipping them never puts you behind",
		)
		await mountApp("unit/k1-u04")
		const extra = COURSE.units.get("k1-u04")!.lessons.find((l) => X.isExtra(l))!
		const row = [...document.querySelectorAll(".lesson-link")].find((li) =>
			li.textContent?.includes(extra.title),
		)!
		expect(row.textContent).toContain("Extra: any time")
		await mountApp(`lesson/${encodeURIComponent(extra.id)}`)
		expect(document.querySelector(".course-head .extra-note")?.textContent).toContain(
			"Extra: any time",
		)
		await mountApp("library?grade=k1")
		await sleep(50)
		expect(document.body.textContent).toContain("Extra: any time")
	})

	test("search finds them by name, extras first, and by PK.CS", async () => {
		const hits = search.searchLessons("thinking like a computer", undefined, 500)
		const extras = [...COURSE.lessons.values()].filter((l) => X.isExtra(l))
		const ids = hits.map((h) => h.lesson.id)
		for (const l of extras) expect(ids).toContain(l.id)
		expect(hits.slice(0, extras.length).every((h) => X.isExtra(h.lesson))).toBe(true)
		expect(search.searchLessons("PK.CS", undefined, 500).length).toBeGreaterThanOrEqual(
			extras.length,
		)

		saveSettings("k2")
		await mountApp(`search?q=${encodeURIComponent("thinking like a computer")}`)
		expect(document.querySelector("h1")?.textContent).toBe("Results for “thinking like a computer”")
		await sleep(50)
		const first = document.querySelector(".library-list li")!
		expect(first.textContent).toContain("Extra: any time")
	})

	test("the standards page has a Thinking like a computer section with this level's extras", async () => {
		saveSettings("k2")
		await mountApp("standards")
		const section = document.querySelector<HTMLElement>("section#thinking-like-a-computer")!
		expect(section.getAttribute("aria-label")).toBe("Thinking like a computer")
		expect(section.querySelector("h2")?.textContent).toBe("Thinking like a computer")
		for (const l of COURSE.units.get("k2-u09")!.lessons)
			expect(section.querySelector(`a[href="#/lesson/${encodeURIComponent(l.id)}"]`)).not.toBeNull()
		expect(section.textContent).toContain("Extra: any time")
		const all = section.querySelector<HTMLAnchorElement>('a[href^="#/search"]')!
		expect(all.textContent).toContain('Find every "Thinking like a computer" lesson')
		expect(audit(document.body)).toEqual([])
	})
})
