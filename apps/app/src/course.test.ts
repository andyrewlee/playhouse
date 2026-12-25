/**
 * Course routes in a simulated browser (#/, #/level/<id>, #/unit/<id>, #/lesson/<id>, #/lesson/<id>/play),
 * the parent's 3-tap log, the parent gate, the export with attempts, the safe Markdown renderer
 * and the sample fallback for levels with no lessons yet.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { isElementary, LEVEL_IDS, type Course } from "@playhouse/curriculum"
import { renderView } from "./islands/testing"
import { Markdown } from "./islands/shared/Markdown"
import { safeHref } from "./parent/markdown"
import { buildIndex, COURSE } from "./course/data"
import { FIXTURE_COURSE } from "./course/fixture"
import { exportProgress, emptyProgress } from "./engine/progress"

describe("safe Markdown", () => {
	test("renders headings, lists, tables, bold and links, and never raw HTML", async () => {
		const html = (
			await renderView((h) =>
				Markdown(
					h,
					"# Title\n\nSome **bold** and *soft* text with `code`.\n\n- one\n- two\n\n1. first\n2. second\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> Say: hello\n\n<script>alert(1)</script> <img src=x onerror=alert(1)>\n\n[ok](https://example.org) [bad](javascript:alert(1)) [rel](../content/k1/a.pdf)",
				),
			)
		).replace(/ class="[^"]*"/g, "")
		expect(html).toContain("<h3>Title</h3>")
		expect(html).toContain("<strong>bold</strong>")
		expect(html).toContain("<em>soft</em>")
		expect(html).toContain("<code>code</code>")
		expect(html).toContain("<ul><li>one</li><li>two</li></ul>")
		expect(html).toContain("<ol><li>first</li><li>second</li></ol>")
		expect(html).toContain('<th role="columnheader">A</th>')
		expect(html).toContain('<td role="cell" data-label="B">2</td>')
		expect(html).toContain("<blockquote>Say: hello</blockquote>")
		expect(html).not.toContain("<script")
		expect(html).not.toContain("<img")
		expect(html).toContain("&lt;script&gt;")
		expect(html).toContain('href="https://example.org"')
		expect(html).not.toContain("javascript:")
		// The app doesn't serve the content folders' files: a link to one is only its words.
		expect(html).not.toContain("../content/k1/a.pdf")
		expect(safeHref("data:text/html,x")).toBeNull()
		expect(safeHref("//evil.example")).toBeNull()
	})
})

describe("course data", () => {
	test("levels with no lessons fall back to the sample, marked as a sample", () => {
		const empty: Course = {
			generatedAt: "x",
			levels: [
				{ id: "k1", name: "K1", ages: "3", summary: "", guide: [], units: [], readiness: [] },
			],
		}
		const idx = buildIndex(empty)
		expect([...idx.samples].sort()).toEqual(["k1", "k2", "k3"])
		expect(idx.lessons.has("sample-k1-count-3")).toBe(true)
		const full = buildIndex(FIXTURE_COURSE)
		expect(full.samples.size).toBe(0)
		expect(full.ordered.get("k2")!.map((l) => l.id)).toEqual(["sample-k2-mixed"])
	})

	test("the built course has K1 to K3 first, then each grade level with lessons, and every lesson is reachable by id", () => {
		const ids = COURSE.course.levels.map((l) => l.id)
		expect(ids.slice(0, 3)).toEqual(["k1", "k2", "k3"])
		// Grade levels follow in order, each only once it has lessons; they never show a sample.
		expect(ids).toEqual(LEVEL_IDS.filter((id) => ids.includes(id)))
		for (const l of COURSE.course.levels.slice(3)) {
			expect(isElementary(l.id)).toBe(true)
			expect(COURSE.samples.has(l.id)).toBe(false)
			expect(l.units.some((u) => u.lessons.length > 0)).toBe(true)
		}
		for (const [id, l] of COURSE.lessons) expect(l.id).toBe(id)
	})

	test("the export includes the attempt log", () => {
		const file = JSON.parse(exportProgress(emptyProgress(), [])) as Record<string, unknown>
		expect(file.attempts).toEqual([])
	})
})

// ---------------------------------------------------------------- routes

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
let root: import("./shell/testing").Mounted

async function goTo(path: string) {
	await act(async () => {
		window.location.hash = `#/${path}`
		window.dispatchEvent(new HashChangeEvent("hashchange"))
		await sleep(10)
	})
}
function byName(name: string): HTMLButtonElement | undefined {
	return [...document.querySelectorAll<HTMLButtonElement>("button")].find(
		(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
	)
}

beforeAll(async () => {
	localStorage.clear()
	sessionStorage.clear()
	// A family that has started: a first visit only gets the welcome (navigation.test.ts).
	localStorage.setItem(
		"playhouse-settings-v1",
		JSON.stringify({ setup: { done: true, starts: {} } }),
	)
	T = await import("./shell/testing")
	act = T.act
	const el = document.createElement("div")
	document.body.appendChild(el)
	root = await T.mountApp(el)
})

afterAll(async () => {
	await root.unmount()
	await GlobalRegistrator.unregister()
})

/** A lesson with screens, from the real course when it has one, else the sample. */
const playable = () =>
	[...COURSE.lessons.values()].find(
		(l) => (l.interactive?.screens.length ?? 0) > 1 && l.standards.length > 0,
	) ?? COURSE.lessons.get("sample-k1-count-3")!

describe("course routes", () => {
	test("#/today is Today: a suggested lesson, reviews, levels and Practice games", async () => {
		await goTo("today")
		const t = document.body.textContent!
		expect(t).toContain("Today")
		// Nothing to review yet, so nothing says so.
		expect(t).not.toContain("Reviews due")
		// Pre-K 3 starts with a lesson taught over two days.
		expect(byName("Teach day 1")).toBeTruthy()
		expect(byName("Practice games")).toBeTruthy()
	})

	test("#/level/<id> and #/unit/<id> show the guide, units and lessons", async () => {
		const lesson = playable()
		const unit = COURSE.units.get(lesson.unitId)!
		await goTo(`level/${lesson.level}`)
		expect(document.querySelector("h1")?.textContent).toContain(
			COURSE.levels.get(lesson.level)!.name,
		)
		expect(document.body.textContent).toContain(unit.title)
		await goTo(`unit/${encodeURIComponent(unit.id)}`)
		expect(document.querySelector("h1")?.textContent).toContain(unit.title)
		expect(
			document.querySelector(`a[href="#/lesson/${encodeURIComponent(lesson.id)}"]`),
		).not.toBeNull()
	})

	test("#/lesson/<id> is the teacher's edition, with standards text, the log and a Start button", async () => {
		const lesson = playable()
		await goTo(`lesson/${encodeURIComponent(lesson.id)}`)
		const t = document.body.textContent!
		expect(document.querySelector("h1")?.textContent).toBe(
			lesson.title.replace(/\{\{\s*child_name\s*\}\}/g, "your child"),
		)
		expect(t).toContain("Teacher's edition")
		expect(document.querySelector(".std-list .std-code")).not.toBeNull()
		expect(document.querySelector(".md")).not.toBeNull()
		expect(byName("Start the screen part")).toBeTruthy()
		expect(byName("Got it on own")).toBeTruthy()
		expect(byName("With a little help")).toBeTruthy()
		expect(byName("Not yet")).toBeTruthy()
		expect(document.querySelector("script")).toBeNull()

		await act(async () => byName("Got it on own")!.click())
		const saved = JSON.parse(localStorage.getItem("playhouse-attempts-v1") ?? "[]")
		expect(saved.at(-1)).toMatchObject({
			skill_id: lesson.id,
			source: "hands_on",
			hint_level: 0,
			result: "correct",
			scored_by: "parent",
		})
		expect(document.body.textContent).toContain('Saved "Got it on own"')
	})

	test("the sample lesson page shows file names and the sample note", async () => {
		await goTo("lesson/sample-k1-count-3")
		if (!COURSE.lessons.has("sample-k1-count-3")) return // the real K1 course replaced the sample
		expect(document.body.textContent).toContain("sample-count-3.pdf")
		expect(document.body.textContent).toContain("<script>alert('x')</script> stays plain text.")
	})

	test("#/lesson/<id>/play opens the screen player, and holding Back returns to the lesson page", async () => {
		const lesson = playable()
		await goTo(`lesson/${encodeURIComponent(lesson.id)}/play`)
		expect(document.querySelector(".sp")).not.toBeNull()
		expect(byName("Say it again")).toBeTruthy()
		expect(document.querySelector(".app-child")).not.toBeNull()
		// A tap doesn't leave (a child's stray tap); pressing and holding does.
		const back = byName("Back to the lesson page (press and hold)")!
		await act(async () => {
			back.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
			back.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))
			back.click()
			await sleep(20)
		})
		expect(document.querySelector(".sp")).not.toBeNull()
		expect(document.body.textContent).toContain("Press and hold")
		await act(async () => {
			back.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
			await sleep(1300)
		})
		await act(async () => sleep(20))
		expect(window.location.hash).toBe(`#/lesson/${encodeURIComponent(lesson.id)}`)
	})

	test("#/lessons/<id> (QA's default path) shows the same lesson page", async () => {
		const lesson = playable()
		await goTo(`lessons/${encodeURIComponent(lesson.id)}`)
		expect(byName("Start the screen part")).toBeTruthy()
	})

	test("settings sit behind a parent gate", async () => {
		sessionStorage.clear()
		await goTo("settings")
		expect(document.body.textContent).toContain("For grown-ups")
		const q = /What is (\d+) × (\d+)\?/.exec(document.body.textContent!)!
		const answer = String(Number(q[1]) * Number(q[2]))
		await act(async () => byName(answer)!.click())
		expect(document.querySelector("h1")?.textContent).toBe("Settings")
	})

	test("practice games stay reachable", async () => {
		await goTo("practice")
		expect(document.querySelector("h1")?.textContent).toBe("Practice games")
		expect(byName("Start child mode")).toBeTruthy()
	})
})
