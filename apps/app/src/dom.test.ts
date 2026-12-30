/**
 * Plays real lessons in a simulated browser (happy-dom): taps choices, checks the gentle retry,
 * the hint after two misses, the celebration, and that progress is saved only in localStorage.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })

const spoken: string[] = []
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
			spoken.push(u.text)
			setTimeout(() => u.onend?.(), 0)
		},
		onvoiceschanged: null,
	},
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

let root: import("./shell/testing").Mounted
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let mod: {
	generateRounds: typeof import("./engine/rounds").generateRounds
	findLesson: typeof import("./data").findLesson
	seedFrom: typeof import("./engine/rng").seedFrom
	levels: ReturnType<typeof import("./data").practiceLevels>
}

async function goTo(path: string) {
	await act(async () => {
		window.location.hash = `#/${path}`
		window.dispatchEvent(new HashChangeEvent("hashchange"))
		await sleep(10)
	})
}

type PWeek = (typeof mod.levels)[number]["units"][number]["weeks"][number]

/** The first practice week, in course order, that has what a test needs (the real course has hands-on-only weeks). */
function firstWeek(has: (w: PWeek) => boolean) {
	for (const level of mod.levels)
		for (const unit of level.units)
			for (const week of unit.weeks) if (has(week)) return { level, unit, week }
	throw new Error("No practice week has that")
}

function button(label: string): HTMLButtonElement {
	const el = document.querySelector<HTMLButtonElement>(`button[aria-label="${CSS.escape(label)}"]`)
	if (!el)
		throw new Error(
			`No button labelled ${label}. Page: ${document.body.textContent?.slice(0, 300)}`,
		)
	return el
}

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	mod = {
		generateRounds: (await import("./engine/rounds")).generateRounds,
		findLesson: (await import("./data")).findLesson,
		seedFrom: (await import("./engine/rng")).seedFrom,
		levels: (await import("./data")).practiceLevels(),
	}
	const el = document.createElement("div")
	document.body.appendChild(el)
	root = await T.mountApp(el)
})

afterAll(async () => {
	await root.unmount()
	await GlobalRegistrator.unregister()
})

describe("lessons in a simulated browser", () => {
	test("Today shows the course, and practice games are one tap away", async () => {
		await goTo("today")
		expect(document.body.textContent).toContain("Playhouse")
		// A first visit opens with the welcome; the day's list is behind it.
		const five = [...document.querySelectorAll("button")].find(
			(b) => b.textContent?.trim() === "5",
		)!
		await act(async () => five.click())
		expect(document.body.textContent).toContain("Practice games")
		await goTo("practice")
		expect(document.body.textContent).toContain("Start child mode")
	})

	test("a whole lesson can be played, with a gentle retry and a hint", async () => {
		const { level, unit, week } = firstWeek((w) =>
			w.games.some((g) => g.spec.kind !== "letter-intro"),
		)
		const index = week.games.find((g) => g.spec.kind !== "letter-intro")!.index
		const key = `${level.id}/${unit.number}/${week.inUnit}/${index}`
		const spec = mod.findLesson(level.id, unit.number, week.inUnit, index)!
		const rounds = mod.generateRounds(spec, {
			pace: "steady",
			seed: mod.seedFrom(key) + Math.floor(Date.now() / 86_400_000),
		})
		await goTo(`play/${key}`)
		expect(document.querySelector(".player")).not.toBeNull()
		expect(spoken.length).toBeGreaterThan(0)

		for (let i = 0; i < rounds.length; i++) {
			const r = rounds[i]!
			expect(document.querySelector(".prompt-text")?.textContent).toBe(r.prompt)
			if (i === 0) {
				// two wrong taps: dimmed, never red, then the right answer is highlighted
				const wrongs = r.choices.filter((c) => c.id !== r.answer).slice(0, 2)
				for (const w of wrongs) await act(async () => button(w.label).click())
				expect(button(wrongs[0]!.label).className).toContain("dim")
				expect(spoken.some((s) => s.includes("Let's try again"))).toBe(true)
				if (wrongs.length >= 2)
					expect(button(r.choices.find((c) => c.id === r.answer)!.label).className).toContain(
						"hint",
					)
			}
			const right = r.choices.find((c) => c.id === r.answer)!
			await act(async () => {
				button(right.label).click()
				await sleep(650)
			})
		}
		expect(document.body.textContent).toContain("All done")
		expect(document.body.textContent).not.toMatch(/★|⭐|🌟/u)
		const done = JSON.parse(localStorage.getItem("playhouse-done-v1") ?? "{}") as Record<
			string,
			number
		>
		expect(done[key]).toBe(1)
	})

	test("child mode shows big lesson tiles and a hold-to-exit button", async () => {
		const { level, unit, week } = firstWeek((w) => w.games.length > 0)
		await goTo(`child/${level.id}/${unit.number}/${week.inUnit}`)
		expect(document.querySelectorAll(".tile").length).toBe(week.games.length)
		expect(document.querySelector(".hold-btn")).not.toBeNull()
	})

	test("counting lets the child tap each picture", async () => {
		const { level, unit, week } = firstWeek((w) => w.games.some((g) => g.spec.kind === "count"))
		await goTo(
			`play/${level.id}/${unit.number}/${week.inUnit}/${week.games.find((g) => g.spec.kind === "count")!.index}`,
		)
		const items = document.querySelectorAll<HTMLButtonElement>(".group-item.countable")
		expect(items.length).toBeGreaterThan(0)
		await act(async () => items[0]!.click())
		expect(document.querySelector(".count-badge")?.textContent).toBe("1")
		expect(spoken.at(-1)).toBe("one")
	})

	test("settings are saved only to localStorage", async () => {
		sessionStorage.setItem("playhouse-parent-gate", "1")
		await goTo("settings")
		const input = document.querySelector<HTMLInputElement>("#main input[autocomplete=off]")!
		await act(async () => {
			const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
			setter.call(input, "Mia")
			input.dispatchEvent(new Event("input", { bubbles: true }))
		})
		expect(JSON.parse(localStorage.getItem("playhouse-settings-v1") ?? "{}").name).toBe("Mia")
	})

	test("tapping a status on the week check saves progress only to localStorage", async () => {
		const { level, unit, week } = firstWeek((w) => w.checks.length > 0)
		const item = week.checks[0]!
		await goTo(`check/${level.id}/${unit.number}/${week.inUnit}`)
		expect(document.body.textContent).toContain(item.lookFor)
		const got = [...document.querySelectorAll<HTMLButtonElement>("[role=group] button")].find(
			(b) => b.textContent === "Got it",
		)!
		await act(async () => got.click())
		expect(got.getAttribute("aria-pressed")).toBe("true")
		const saved = JSON.parse(localStorage.getItem("playhouse-progress-v1") ?? "{}")
		expect(saved.checks[`${level.id}/${unit.number}/${week.inUnit}/${item.id}`]).toBe("got-it")
		if (item.milestone) expect(saved.milestones[item.milestone]).toBe("got-it")
		expect(saved.entries.at(-1).standards).toEqual(item.standards)
		const correction = [
			...document.querySelectorAll<HTMLButtonElement>("[role=group] button"),
		].find((b) => b.textContent === "Not yet")!
		await act(async () => correction.click())
		const updated = JSON.parse(localStorage.getItem("playhouse-progress-v1") ?? "{}")
		expect(updated.entries).toHaveLength(saved.entries.length)
		expect(updated.entries.at(-1).status).toBe("not-yet")
		if (item.milestone) expect(updated.milestones[item.milestone]).toBe("not-yet")
	})

	test("a quick check runs 3 rounds with no hints and records the score", async () => {
		const { level, unit, week } = firstWeek((w) =>
			w.games.some((g) => g.spec.kind !== "letter-intro"),
		)
		const index = week.games.find((g) => g.spec.kind !== "letter-intro")!.index
		const key = `${level.id}/${unit.number}/${week.inUnit}/${index}`
		const spec = mod.findLesson(level.id, unit.number, week.inUnit, index)!
		const seed = mod.seedFrom(key) + Math.floor(Date.now() / 86_400_000) + 7
		const rounds = mod.generateRounds(spec, { pace: "steady", seed }).slice(0, 3)
		expect(rounds).toHaveLength(3)
		const before = (JSON.parse(localStorage.getItem("playhouse-progress-v1") ?? "{}").entries ?? [])
			.length
		await goTo(`check-play/${key}`)
		expect(document.querySelector(".check-badge")?.textContent).toBe("Quick check")
		for (let i = 0; i < rounds.length; i++) {
			const r = rounds[i]!
			expect(document.querySelector(".prompt-text")?.textContent).toBe(r.prompt)
			const pick =
				i === 0
					? r.choices.find((c) => c.id !== r.answer)!
					: r.choices.find((c) => c.id === r.answer)!
			await act(async () => {
				button(pick.label).click()
				await sleep(20)
			})
			expect(document.querySelector(".choice.hint")).toBeNull()
			expect(spoken.at(-1)).toBe("Thank you!")
			await act(async () => sleep(500))
		}
		expect(document.body.textContent).toContain("2 of 3 right on the first try")
		const saved = JSON.parse(localStorage.getItem("playhouse-progress-v1") ?? "{}")
		expect(saved.entries.length).toBe(before + 1)
		expect(saved.entries.at(-1)).toMatchObject({ status: "emerging", source: `lesson:${key}` })
	})

	test("progress screen exports a local JSON file", async () => {
		const level = mod.levels[0]!
		await goTo(`progress/${level.id}`)
		let downloaded = ""
		const origClick = HTMLAnchorElement.prototype.click
		HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
			downloaded = this.download
		}
		try {
			const btn = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
				b.textContent?.includes("Export progress"),
			)!
			await act(async () => btn.click())
		} finally {
			HTMLAnchorElement.prototype.click = origClick
		}
		expect(downloaded).toBe("progress.local.json")
	})

	test("free play builds and plays a custom lesson", async () => {
		await goTo("free")
		expect(document.body.textContent).toContain("Make your own lesson")
		const play = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
			b.textContent?.startsWith("Play"),
		)!
		await act(async () => {
			play.click()
			await sleep(10)
		})
		expect(document.querySelector(".player")).not.toBeNull()
	})
})
