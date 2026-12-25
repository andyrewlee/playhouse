/**
 * The weekly one-minute read (engine/fluency.ts, the Effect UI island in islands/one-minute-read) and its growth chart
 * on the progress page (the Effect UI island in islands/progress): passages from the K3 books in the course, the score, one point a week,
 * storage on this device, and the grown-up's flow by keyboard-reachable buttons.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import {
	bareWord,
	doneThisWeek,
	growth,
	loadReads,
	meaningOf,
	nextPassage,
	normOf,
	passages,
	READ_SECONDS,
	readLevel,
	saveReads,
	scoreRead,
	seasonAt,
	suggestPassage,
	weekOf,
	type FluencyRead,
} from "./engine/fluency"
import { gradePassages, pageGrade, storyPassages } from "./course/passages"
import { planOrder } from "./parent/plan"
import { englishShare, levelTracks } from "./parent/year"
import { chartTop } from "./islands/progress/GrowthChart"

GlobalRegistrator.register({ url: "http://localhost/" })

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
let act: typeof import("./shell/testing").act
let T: typeof import("./shell/testing")
let audit: typeof import("./a11y-audit").audit
let root: import("./shell/testing").Mounted | null = null
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	act = T.act
	audit = (await import("./a11y-audit")).audit
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

async function render(page: import("./shell/pages").Page) {
	if (root) {
		const r = root
		await r.unmount()
	}
	host?.remove()
	host = document.createElement("div")
	document.body.appendChild(host)
	root = await T.mountPage(page, host)
	await act(async () => sleep(5))
}

function button(name: string): HTMLButtonElement {
	const b = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
		(x) => (x.getAttribute("aria-label") ?? x.textContent?.trim()) === name,
	)
	if (!b) throw new Error(`No button "${name}"`)
	return b
}

async function click(el: HTMLElement, wait = 5) {
	await act(async () => {
		el.click()
		await sleep(wait)
	})
}

const LIST = passages(planOrder("k3"))

const read = (day: string, wcpm: number): FluencyRead => ({
	id: `${day}-${wcpm}`,
	day,
	week: weekOf(day),
	passageId: LIST[0]!.lessonId,
	title: LIST[0]!.title,
	read: wcpm,
	errors: 0,
	seconds: 60,
	wcpm,
	missed: [],
})

describe("passages", () => {
	test("come from the K3 books in the course, one per book, in plan order", () => {
		expect(LIST.length).toBeGreaterThanOrEqual(6)
		const order = planOrder("k3").map((l) => l.id)
		const at = LIST.map((p) => order.indexOf(p.lessonId))
		expect(at.every((n) => n >= 0)).toBe(true)
		expect([...at].sort((a, b) => a - b)).toEqual(at)
		expect(new Set(LIST.map((p) => p.words.join(" "))).size).toBe(LIST.length)
		for (const p of LIST) {
			expect(p.words.length).toBeGreaterThanOrEqual(20)
			expect(p.title).not.toMatch(/read the book/i)
			expect(p.lessonId.startsWith("k3-")).toBe(true)
		}
	})

	test("the suggestion is the latest book the child has met, else the first", () => {
		expect(suggestPassage(LIST, new Set())).toBe(LIST[0])
		expect(suggestPassage(LIST, new Set([LIST[0]!.lessonId, LIST[2]!.lessonId]))).toBe(LIST[2])
	})
})

describe("the score", () => {
	const words = "I see a fat cat. The fat cat sat.".split(" ")

	test("words read right in one minute, with misses after the last word left out", () => {
		expect(scoreRead({ words, missed: [3, 8], end: 6, seconds: 60 })).toEqual({
			read: 7,
			errors: 1,
			correct: 6,
			wcpm: 6,
		})
		expect(scoreRead({ words, missed: [], end: -1, seconds: 60 }).wcpm).toBe(0)
	})

	test("a passage finished early is scaled to a minute", () => {
		expect(scoreRead({ words, missed: [0], end: words.length - 1, seconds: 30 }).wcpm).toBe(16)
		expect(scoreRead({ words, missed: [], end: 99, seconds: 600 }).read).toBe(words.length)
	})

	test("words are said without their punctuation", () => {
		expect(bareWord("cat.")).toBe("cat")
		expect(bareWord("“Come")).toBe("Come")
	})
})

describe("from Grade 1", () => {
	const GRADES = ["g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const

	test("the passages are the grade's own, plain prose, long enough for a minute", () => {
		for (const level of GRADES) {
			const list = gradePassages(planOrder(level))
			expect(list.length).toBeGreaterThanOrEqual(36)
			expect(new Set(list.map((p) => p.lessonId)).size).toBe(list.length)
			for (const p of list) {
				expect(p.lessonId.startsWith(`${level}-`)).toBe(true)
				expect(p.words.length).toBeGreaterThanOrEqual(80)
				expect(`${p.title} ${p.words.join(" ")}`).not.toMatch(/[*_|#]|\]\(|your child/i)
			}
		}
	})

	test("a page is about as hard as the grade its speed is held to, so a good reader doesn't look slow", () => {
		expect(pageGrade("The cat sat. The dog ran.".split(" "))).toBeLessThan(1)
		for (const level of GRADES) {
			const grade = Math.min(Number(level[1]), 6)
			for (const p of gradePassages(planOrder(level)))
				expect([p.lessonId, Math.abs(pageGrade(p.words) - grade) <= 2.1]).toEqual([
					p.lessonId,
					true,
				])
		}
	})

	test("in Grade 1 they are the Word work stories, and the weeks done are behind the child", async () => {
		const { weeks } = await Bun.file(
			new URL("../../../content/words/g1.json", import.meta.url),
		).json()
		const { list, met } = storyPassages("g1", weeks, 10)
		expect(list.length).toBeGreaterThan(90)
		expect(new Set(list.map((p) => p.lessonId)).size).toBe(list.length)
		expect(met.size).toBe(6)
		expect([...met].every((id) => /^g1-words-[12]-/.test(id))).toBe(true)
	})

	test("the reading grade is the one English is done in, and Kindergarten before Grade 1", () => {
		expect(readLevel("g4", "g2")).toBe("g2")
		expect(readLevel("g4", undefined)).toBe("g4")
		expect(readLevel("k1", undefined)).toBe("k3")
	})

	test("never the passage read last time, nor one from the last few lessons while there is another", () => {
		const list = gradePassages(planOrder("g2")).slice(0, 8)
		const ids = list.map((p) => p.lessonId)
		const met = new Set(ids.slice(0, 6))
		const of = (...n: number[]) =>
			n.map((i, at) => ({ ...read(`2026-12-${10 + at}`, 60), passageId: ids[i]! }))
		expect(nextPassage(list, new Set(), [])?.lessonId).toBe(ids[0]!)
		expect(nextPassage(list, new Set(), [], 4)?.lessonId).toBe(ids[4]!)
		expect(nextPassage(list, new Set(), of(4), 4)?.lessonId).not.toBe(ids[4]!)
		expect(nextPassage(list, met, [])?.lessonId).toBe(ids[2]!)
		const reads: FluencyRead[] = []
		for (let i = 0; i < 30; i++) {
			const next = nextPassage(list, met, reads)!
			expect(next.lessonId).not.toBe(reads.at(-1)?.passageId ?? "")
			reads.push({ ...read("2026-12-08", 60), passageId: next.lessonId })
		}
		expect(new Set(reads.map((r) => r.passageId)).size).toBe(6)
	})

	test("a read is held to the grade and how far through it the child is", () => {
		expect([seasonAt(0), seasonAt(0.4), seasonAt(0.9)]).toEqual(["fall", "winter", "spring"])
		const english = [
			...new Set(
				levelTracks("g3")
					.find((t) => t.id === "english")!
					.steps.flatMap((s) => s.lessonId ?? []),
			),
		]
		expect(englishShare("g3", new Set(), undefined)).toBe(0)
		expect(englishShare("g3", new Set(english), undefined)).toBe(1)
		// Begun in the middle, with nothing done yet; one lesson opened early counts as one.
		const middle = english[Math.floor(english.length / 2)]!
		expect(englishShare("g3", new Set(), middle)).toBeCloseTo(0.5, 1)
		expect(englishShare("g3", new Set([english.at(-1)!]), undefined)).toBeLessThan(0.05)
		expect(normOf({ level: "g3", season: "winter" })?.[0]).toBe(97)
		expect(normOf({ level: "g1", season: "fall" })).toBeUndefined()
		expect(normOf({ level: "g8", season: "fall" })?.[0]).toBe(146)
	})

	test("what a slow, steady or fast read means, and what to do next", () => {
		const g3 = (wcpm: number, errors = 0) => ({
			...read("2026-12-08", wcpm),
			errors,
			level: "g3" as const,
			season: "winter" as const,
		})
		expect(meaningOf(g3(87), [])).toMatchObject({ pace: "slow", guide: false })
		expect(meaningOf(g3(88), [])).toMatchObject({ pace: "steady", guide: false })
		expect(meaningOf(g3(138), [])?.pace).toBe("fast")
		expect(meaningOf(g3(80), [g3(82)])).toMatchObject({ pace: "slow", guide: true })
		expect(meaningOf(g3(80), [g3(100)])?.guide).toBe(false)
		expect(meaningOf(g3(100, 9), [])?.text).toContain("More than 1 word in 20")
		expect(meaningOf(read("2026-12-08", 12), [])).toBeNull()
		expect(meaningOf({ ...g3(20), level: "g1", season: "fall" }, [])?.text).toContain("Nobody")
	})
})

describe("weeks and growth", () => {
	test("a week starts on Monday", () => {
		expect(weekOf("2026-12-07")).toBe("2026-12-07")
		expect(weekOf("2026-12-13")).toBe("2026-12-07")
		expect(weekOf("2026-12-14")).toBe("2026-12-14")
	})

	test("one point a week, the week's last read, oldest first", () => {
		const reads = [read("2026-12-15", 20), read("2026-12-08", 12), read("2026-12-10", 14)]
		expect(growth(reads)).toEqual([
			{ week: "2026-12-07", wcpm: 14 },
			{ week: "2026-12-14", wcpm: 20 },
		])
		expect(doneThisWeek(reads, "2026-12-18")).toBe(true)
		expect(doneThisWeek(reads, "2026-12-21")).toBe(false)
		expect(chartTop([{ week: "x", wcpm: 23 }])).toBe(30)
		expect(chartTop([])).toBe(10)
	})

	test("reads are kept in this browser only", () => {
		localStorage.clear()
		expect(loadReads()).toEqual([])
		saveReads([read("2026-12-08", 12)])
		expect(loadReads()[0]?.wcpm).toBe(12)
		localStorage.setItem("playhouse-fluency-v1", "not json")
		expect(loadReads()).toEqual([])
		localStorage.clear()
	})
})

describe("the grown-up's flow", () => {
	/** The one-minute read page, as the app opens it, on the test's clock. */
	async function showRead(clock: () => number) {
		const { oneMinuteReadPage } = await import("./shell/pages")
		const { loadAttempts } = await import("./engine/mastery")
		const { loadPlayed } = await import("./engine/played")
		localStorage.clear()
		window.location.hash = "#/one-minute-read"
		await render(oneMinuteReadPage(loadAttempts(), loadPlayed(), { clock, tickMs: 5 }))
		await act(async () => sleep(10))
	}

	test("start, tap words read wrong, time's up, tap the last word, save", async () => {
		let now = 1_000_000
		// With nothing met yet, the first book is the suggested one.
		const passage = LIST[0]!
		await showRead(() => now)
		expect(host.textContent).toContain("One-minute read")
		expect(host.querySelector("select")?.value).toBe(passage.lessonId)
		expect(audit(host)).toEqual([])
		await click(button("Start the minute"))
		expect(host.querySelector("[role=timer]")).toBeNull()
		const words = [...host.querySelectorAll<HTMLButtonElement>(".omr-word")]
		expect(words.length).toBe(passage.words.length)
		expect(document.activeElement?.id).toBe("omr-reading")
		await click(words[1]!)
		await click(words[3]!)
		// Fixed straight away: tapped again, it counts as right.
		await click(words[3]!)
		await click(words[4]!)
		expect(words[1]!.getAttribute("aria-pressed")).toBe("true")
		expect(words[3]!.getAttribute("aria-pressed")).toBe("false")
		expect(audit(host)).toEqual([])
		now += (READ_SECONDS + 1) * 1000
		await act(async () => sleep(30))
		expect(host.textContent).toContain("Stop there")
		await click([...host.querySelectorAll<HTMLButtonElement>(".omr-word")][9]!)
		await click(button("See the score"))
		expect(host.querySelector("h1")?.textContent).toBe("8 words read right in one minute")
		expect(host.textContent).toContain("Words to practice:")
		expect(host.textContent).not.toMatch(/—/)
		await click(button("Save this week's read"))
		// Saved once, on this device, and on to the Progress page.
		const saved = loadReads()
		expect(saved.length).toBe(1)
		expect(saved[0]).toMatchObject({ read: 10, errors: 2, wcpm: 8, passageId: passage.lessonId })
		expect(saved[0]!.missed).toEqual([bareWord(passage.words[1]!), bareWord(passage.words[4]!)])
		expect(window.location.hash).toBe("#/progress")
	})

	test("in Grade 2 the passage read last time isn't in the list", async () => {
		const { oneMinuteReadPage } = await import("./shell/pages")
		const list = gradePassages(planOrder("g2"))
		const id = list[3]!.lessonId
		await render(
			oneMinuteReadPage(
				[],
				{},
				{
					level: "g2",
					reads: [{ ...read("2026-12-08", 60), level: "g2", season: "fall", passageId: id }],
				},
			),
		)
		const options = [...host.querySelectorAll("option")].map((o) => o.value)
		expect(options.length).toBe(list.length - 1)
		expect(options).not.toContain(id)
		expect(host.querySelector("select")?.value).not.toBe(id)
		expect(audit(host)).toEqual([])
	})

	test("a passage read before the minute is up is scaled to a minute", async () => {
		let now = 0
		const passage = LIST[0]!
		await showRead(() => now)
		await click(button("Start the minute"))
		now += 30_000
		await click(button("Read it all before the minute"))
		await click(button("Save this week's read"))
		expect(loadReads()[0]).toMatchObject({ seconds: 30, wcpm: passage.words.length * 2 })
	})
})

describe("on the progress page", () => {
	/** The Progress page, over this device's saved level and reads. */
	async function showProgress(level: "k1" | "k3", reads: FluencyRead[]) {
		const { progressPage } = await import("./shell/pages")
		localStorage.clear()
		localStorage.setItem(
			"playhouse-settings-v1",
			JSON.stringify({ current: { level, unit: 1, week: 1 }, setup: { done: true, starts: {} } }),
		)
		saveReads(reads)
		await render(progressPage("2026-12-16"))
		await act(async () => sleep(10))
	}

	test("K3 shows the weekly read, the button and the growth chart", async () => {
		await showProgress("k3", [])
		expect(host.textContent).toContain("One-minute read")
		expect(button("Do this week's one-minute read")).toBeTruthy()
		expect(host.querySelector(".progress-growth")).toBeNull()

		await showProgress("k3", [
			read("2026-12-01", 11),
			read("2026-12-08", 15),
			read("2026-12-15", 19),
		])
		expect(host.textContent).toContain("Done this week: 19 words read right in one minute")
		const svg = host.querySelector(".progress-growth svg")!
		expect(svg.getAttribute("role")).toBe("img")
		expect(svg.getAttribute("aria-label")).toContain("From 11 to 19")
		expect(svg.querySelectorAll("circle").length).toBe(3)
		expect(host.querySelectorAll(".progress-growth-list li").length).toBe(3)
		expect(audit(host)).toEqual([])

		await showProgress("k1", [])
		expect(host.textContent).not.toContain("One-minute read")
		localStorage.clear()
	})
})
