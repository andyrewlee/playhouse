/**
 * The grown-up's pages for the learning-loop features, in a simulated
 * browser over the real course: step back when stuck (Today and the lesson page), hidden review
 * on Today, the weekly practice goal (Today and Settings), the grown-up's look back after a lesson.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"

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
let mastery: typeof import("./engine/mastery")
let root: import("./shell/testing").Mounted | null = null

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	mastery = await import("./engine/mastery")
})
afterAll(async () => {
	if (root) {
		const old = root
		await old.unmount()
	}
	await GlobalRegistrator.unregister()
})
beforeEach(() => {
	localStorage.clear()
	localStorage.setItem(
		"playhouse-settings-v1",
		JSON.stringify({
			current: { level: "k1", unit: 1, week: 1 },
			setup: { done: true, starts: {} },
		}),
	)
	sessionStorage.setItem("playhouse-parent-gate", "1")
})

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
const text = () => document.body.textContent ?? ""

/** A sitting of `skill` `daysAgo` days ago with every screen missed (answer shown). */
function hardSitting(skill: string, daysAgo: number): import("./engine/mastery").Attempt[] {
	const when = new Date()
	when.setDate(when.getDate() - daysAgo)
	when.setHours(10, 0, 0, 0)
	return [0, 1, 2].map(() => ({
		...mastery.parentAttempt({ skill, standard: null, mark: "not-yet", now: when }),
		source: "app" as const,
		session_id: `s-${skill}-${daysAgo}`,
		note: "screen 2 (choose)",
	}))
}

describe("step back when stuck", () => {
	test("Today and the lesson page suggest the lesson it builds on", async () => {
		localStorage.setItem(
			"playhouse-attempts-v1",
			JSON.stringify([...hardSitting("k1-u01-l3", 2), ...hardSitting("k1-u01-l3", 1)]),
		)
		await mount()
		expect(text()).toContain("A step back")
		expect(text()).toContain("was hard twice, and that's normal")
		const open = [...document.querySelectorAll("a")].find((a) =>
			a.textContent?.startsWith('Open "'),
		)
		expect(open?.getAttribute("href")).toBe("#/lesson/k1-u01-l1")

		await mount("lesson/k1-u01-l3")
		const note = document.querySelector("[data-testid=step-back]")
		expect(note?.textContent).toContain("the lesson it builds on")
		expect(note?.getAttribute("role")).toBe("note")

		// Another lesson's page shows nothing.
		await mount("lesson/k1-u01-l1")
		expect(document.querySelector("[data-testid=step-back]")).toBeNull()
	})
})

/** One clean sitting of `skill` `daysAgo` days ago. */
function cleanSitting(skill: string, daysAgo: number): import("./engine/mastery").Attempt {
	const when = new Date()
	when.setDate(when.getDate() - daysAgo)
	when.setHours(10, 0, 0, 0)
	return {
		...mastery.parentAttempt({ skill, standard: null, mark: "own", now: when }),
		source: "app",
	}
}

describe("hidden review", () => {
	test("a review a harder lesson covered can wait, so Today doesn't ask for it", async () => {
		localStorage.setItem(
			"playhouse-attempts-v1",
			JSON.stringify([cleanSitting("k1-u01-l1", 3), cleanSitting("k1-u01-l1", 2)]),
		)
		await mount()
		expect(text()).toContain("When you have ten minutes: 1 review")
		expect(text()).toContain("1 lesson is due")

		localStorage.setItem(
			"playhouse-attempts-v1",
			JSON.stringify([
				cleanSitting("k1-u01-l1", 3),
				cleanSitting("k1-u01-l1", 2),
				cleanSitting("k1-u01-l3", 0),
			]),
		)
		await mount()
		expect(text()).not.toContain("1 lesson is due")
	})
})

async function click(el: Element | null | undefined) {
	if (!el) throw new Error("nothing to click")
	await act(async () => {
		;(el as HTMLElement).click()
		await sleep(10)
	})
}
const button = (name: string) =>
	[...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)
const savedSettings = () => JSON.parse(localStorage.getItem("playhouse-settings-v1") ?? "{}")
/** A setting's tick box (uicontext's Checkbox, role checkbox), by the words of the label that names it. */
const checkbox = (name: string) => {
	const label = [...document.querySelectorAll("label[for]")].find((l) =>
		l.textContent?.includes(name),
	)
	const box = label && document.getElementById(label.getAttribute("for") ?? "")
	return box?.getAttribute("role") === "checkbox" ? box : undefined
}

describe("the weekly practice goal", () => {
	test("Today shows the grown-up's count and a holiday switch; the child home shows none of it", async () => {
		localStorage.setItem("playhouse-attempts-v1", JSON.stringify([cleanSitting("k1-u01-l1", 0)]))
		await mount()
		const card = document.querySelector("section.grown-up-week")
		expect(card?.querySelector("h2")?.textContent).toBe("Your week")
		expect(document.querySelector("[data-testid=week-goal]")?.textContent).toMatch(
			/^1 of 4 practice days this week\./,
		)
		// The count's bar is a progress bar named for what it counts (uicontext's Progress).
		const bar = card?.querySelector("[role=progressbar]")
		const barName = document.getElementById(bar?.getAttribute("aria-labelledby") ?? "")?.textContent
		expect(barName).toBe("1 of 4 practice days this week")
		expect([bar?.getAttribute("aria-valuenow"), bar?.getAttribute("aria-valuemax")]).toEqual([
			"1",
			"4",
		])

		await click(button("Mark this week as a holiday"))
		expect(savedSettings().holidayWeeks).toHaveLength(1)
		expect(document.querySelector("[data-testid=week-goal]")?.textContent).toContain("holiday")
		await click(button("Count this week again"))
		expect(savedSettings().holidayWeeks).toEqual([])

		await mount("child")
		expect(text()).not.toMatch(/practice days|Your week|streak/i)
	})

	test("Settings sets the goal or turns it off, and marks a holiday week", async () => {
		await mount("settings")
		// The goal is uicontext's RadioGroup: a named group of radios, each in its label.
		const group = document.querySelector('[role=radiogroup][aria-labelledby="weekly-goal-legend"]')
		expect(document.getElementById("weekly-goal-legend")?.textContent).toBe(
			"Weekly practice goal (for you, never shown to your child)",
		)
		const radios = [...(group?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])]
		expect(radios.map((r) => r.closest("label")?.textContent?.trim())).toEqual([
			"Off",
			"3 days a week",
			"4 days a week",
			"5 days a week",
		])
		expect(radios[2]!.getAttribute("aria-checked")).toBe("true")
		await click(radios[3])
		expect(savedSettings().weeklyGoal).toBe(5)
		await click(radios[0])
		expect(savedSettings().weeklyGoal).toBe(0)
		const holiday = checkbox("This week is a holiday")
		await click(holiday)
		expect(savedSettings().holidayWeeks).toHaveLength(1)

		await mount()
		expect(document.querySelector("section.grown-up-week")).toBeNull()
	})
})

describe("Next in the player", () => {
	test("is a new button on each screen, so its pause keeps a second quick tap from skipping one", async () => {
		await mount("lesson/k2-u01-l02/play")
		const nextOne = () => document.querySelector<HTMLButtonElement>(".sp-next")
		const at = () => document.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")
		const first = nextOne()
		expect(first).not.toBeNull()
		await click(first)
		// a screen to listen to, with nothing to answer: Next is there at once
		expect(at()).toBe("1")
		expect(nextOne()).not.toBeNull()
		expect(nextOne()).not.toBe(first)
		expect(nextOne()?.classList.contains("sp-next-first")).toBe(true)

		const css = await Bun.file(new URL("./styles.css", import.meta.url)).text()
		expect(css).toMatch(
			/\.sp-actions \.sp-next-first,[^{]*\{\s*animation: sp-next-pause 0\.5s !important;/,
		)
		expect(css).toMatch(/@keyframes sp-next-pause \{\s*from,\s*to \{\s*pointer-events: none;/)
	})
})

describe("Next after an answer", () => {
	test("works at once: there is no pause on it", async () => {
		await mount("lesson/g3-m01-l01/play")
		for (let i = 0; i < 6 && !document.querySelector(".sp-help"); i++)
			await click(document.querySelector(".sp-next"))
		for (let h = 0; h < 3; h++) await click(document.querySelector(".sp-help"))
		await click(document.querySelector(".sp-body button.show-answer"))
		const next = document.querySelector(".sp-next")
		expect(next).not.toBeNull()
		expect(next?.classList.contains("sp-next-first")).toBe(false)
	})
})

describe("a phone held sideways", () => {
	test("keeps Help, Next, I'm done and the grown-up's marks in sight, and no target gets smaller", async () => {
		const css = await Bun.file(new URL("./styles.css", import.meta.url)).text()
		const from = css.indexOf("@media (max-height: 500px) and (min-width: 600px)")
		expect(from).toBeGreaterThan(0)
		const rules = css.slice(from, css.indexOf("/* On paper", from))
		expect(rules).toMatch(/\.sp-actions:has\(\.sp-next\) \{[^}]*position: fixed;/)
		for (const kept of ["mark-say", "check"])
			expect(rules).toMatch(new RegExp(`\\.sp-${kept} \\{[^}]*position: sticky;`))
		expect(rules).not.toContain("--tap:")
		// what is tapped is a whole --tap or more; only pictures are less
		for (const [, name, body] of rules.matchAll(
			/\.(sp-(?:spot|bin|choice|replay|check)[^{]*)\{([^}]*)\}/g,
		))
			if (!name!.includes(".pic:") && !name!.includes("-group"))
				expect({ name, small: /var\(--tap\) \* 0/.test(body!) }).toEqual({ name, small: false })
	})
})

describe("choices taken away after a second miss", () => {
	test("pause as they move, so a second quick tap on a wrong one doesn't land on the right one", async () => {
		await mount("lesson/g3-m01-l01/play")
		for (let i = 0; i < 6 && !document.querySelector(".sp-help"); i++)
			await click(document.querySelector(".sp-next"))
		const grid = () => document.querySelector(".sp-choices")?.className ?? ""
		await click(document.querySelector(".sp-help"))
		expect(grid()).not.toContain("sp-moved")
		await click(document.querySelector(".sp-help"))
		expect(grid()).toContain("sp-moved-2")
		await click(document.querySelector(".sp-help"))
		expect(grid()).toContain("sp-moved-3")
		await click(document.querySelector(".sp-body button.show-answer"))
		expect(grid()).not.toContain("sp-moved")
		const css = await Bun.file(new URL("./styles.css", import.meta.url)).text()
		// two names: with one, the pause would not start again for the last choice
		expect(css).toMatch(/\.sp-choices\.sp-moved-2 \{\s*animation: sp-next-pause 0\.5s !important;/)
		expect(css).toMatch(/\.sp-choices\.sp-moved-3 \{\s*animation: sp-moved-pause 0\.5s !important;/)
	})
})

describe("the grown-up's look back after a lesson", () => {
	/** Plays a lesson's screens to the end, pressing Next and the first choice of scored screens. */
	async function playToEnd() {
		for (let i = 0; i < 40 && !document.querySelector(".sp-done"); i++) {
			const next = document.querySelector<HTMLButtonElement>(".sp-next")
			if (next) {
				await click(next)
				continue
			}
			// A scored screen: Help three times shows the answer, then tap it.
			for (let h = 0; h < 3; h++) await click(document.querySelector(".sp-help"))
			const shown = document.querySelector<HTMLButtonElement>(
				".sp-body button.show-answer, .sp-body button",
			)
			await click(shown)
		}
	}

	test("the All done screen offers three questions once a day; Today sums up the week", async () => {
		await mount("lesson/k1-u01-l1/play")
		await playToEnd()
		const card = document.querySelector("section.self-check")
		expect(card?.querySelector("h2")?.textContent).toBe("For grown-ups: a quick look back")
		const legends = [...(card?.querySelectorAll("legend") ?? [])].map((l) => l.textContent)
		expect(legends).toEqual([
			"Did I ask a question before telling?",
			"Did I wait a slow count of five before helping?",
			"Did my child explain their thinking?",
		])
		const radios = [...card!.querySelectorAll<HTMLInputElement>("input[type=radio]")]
		await click(radios[0]) // asked: yes
		await click(radios[3]) // waited: not this time
		await click(button("Save"))
		expect(document.querySelector(".self-check-done")?.textContent).toContain(
			"Saved. Silence is thinking time",
		)
		expect(document.activeElement?.className).toContain("self-check-done")
		const saved = JSON.parse(localStorage.getItem("playhouse-selfcheck-v1") ?? "[]")
		expect(saved).toHaveLength(1)
		expect(saved[0]).toMatchObject({
			lesson: "k1-u01-l1",
			answers: { asked: "yes", waited: "not-yet" },
		})

		// Once a day: the next lesson today doesn't ask again.
		await mount("lesson/k1-u01-l2/play")
		await playToEnd()
		expect(document.querySelector(".sp-done")).not.toBeNull()
		expect(document.querySelector("section.self-check")).toBeNull()

		await mount()
		expect(document.querySelector("[data-testid=week-look-back]")?.textContent).toContain(
			"You looked back on 1 lesson this week.",
		)
	})

	test("switched off in Settings, and never in Hand to child", async () => {
		await mount("settings")
		const box = checkbox("A quick look back after a lesson")
		expect(box?.getAttribute("aria-checked")).toBe("true")
		await click(box)
		expect(savedSettings().selfCheck).toBe(false)
		await mount("lesson/k1-u01-l1/play")
		await playToEnd()
		expect(document.querySelector(".sp-done")).not.toBeNull()
		expect(document.querySelector("section.self-check")).toBeNull()

		localStorage.setItem(
			"playhouse-settings-v1",
			JSON.stringify({ ...savedSettings(), selfCheck: true }),
		)
		await mount("child-lesson/k1-u01-l1")
		await playToEnd()
		expect(document.querySelector(".sp-done")).not.toBeNull()
		expect(document.querySelector("section.self-check")).toBeNull()
	})
})
