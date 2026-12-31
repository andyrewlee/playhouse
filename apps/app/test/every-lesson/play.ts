/**
 * Plays every lesson of one level to its end in a simulated browser, as a child who asks for Help
 * on every screen would. Each level has a test file of its own beside this one, so the levels run
 * side by side: this is most of the time the app's tests take. Each unit is a test, with its own time limit.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, expect, test } from "bun:test"
import { shortestPath, type CourseLesson, type LevelId, type Screen } from "@playhouse/curriculum"

// QUICK=1 skips the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"
const SETTINGS = { rate: 1, sound: false, name: "", reduceMotion: false }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** `part` of `parts` plays every `parts`-th unit of the level only, for a level too long for one file. */
export async function everyLessonOf(level: LevelId, part = 1, parts = 1): Promise<void> {
	GlobalRegistrator.register({ url: "http://localhost/" })
	class FakeUtterance {
		onend: (() => void) | null = null
		onerror: (() => void) | null = null
		constructor(readonly text: string) {}
	}
	Object.assign(globalThis, { SpeechSynthesisUtterance: FakeUtterance })
	Object.defineProperty(window, "speechSynthesis", {
		configurable: true,
		value: { getVoices: () => [], cancel: () => {}, speak: () => {}, onvoiceschanged: null },
	})

	let act: typeof import("../../src/shell/testing").act
	let T: typeof import("../../src/shell/testing")
	let P: typeof import("../../src/shell/pages")
	let root: import("../../src/shell/testing").Mounted | undefined
	let host: HTMLDivElement | undefined

	beforeAll(async () => {
		T = await import("../../src/shell/testing")
		act = T.act
		P = await import("../../src/shell/pages")
	}, 240_000)
	afterAll(async () => {
		await GlobalRegistrator.unregister()
	})

	const mount = async (lesson: CourseLesson, stepMs: number): Promise<HTMLDivElement> => {
		if (root) await root.unmount()
		host?.remove()
		const next = document.createElement("div")
		host = next
		document.body.appendChild(next)
		root = await T.mountPage(
			P.playerPage({ lesson, level: lesson.level, settings: SETTINGS, stepMs }),
			next,
			{ onEmit: () => {} },
		)
		return next
	}

	const { COURSE } = await import("../../src/course/data")
	const playable = [...COURSE.lessons.values()].filter(
		(l) => l.level === level && l.interactive?.screens.length,
	)
	const all = [...new Set(playable.map((l) => l.unitId))]
	const units = all.filter((_, i) => i % parts === part - 1)

	test(`${level.toUpperCase()} has lessons to play`, () => {
		expect(all.length).toBeGreaterThanOrEqual(parts)
		expect(units.length).toBeGreaterThan(0)
	})

	test.skipIf(QUICK).each(units)(
		"%s: with Help, each screen narrows to the answer and the lesson reaches All done",
		async (unit) => {
			const stuck: string[] = []
			for (const lesson of playable) {
				if (lesson.unitId !== unit || !lesson.interactive) continue
				localStorage.clear()
				// Program screens animate each move; keep the steps short so the whole course plays quickly.
				const host = await mount(lesson, 1)
				const buttons = (name: string) =>
					[...host.querySelectorAll<HTMLButtonElement>("button")].filter(
						(b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
					)
				const type = () =>
					host.querySelector("[data-screen-type]")?.getAttribute("data-screen-type")
				// A program screen has no answer to show: tap the shortest plan, press Go and let it run.
				const programs = lesson.interactive.screens.filter(
					(s): s is Extract<Screen, { type: "program" }> => s.type === "program",
				)
				for (let guard = 0; guard < 200; guard++) {
					if (host.querySelector("h1")?.textContent === "All done") break
					// The player's own Next button: an answer choice can be the word "Next" too (a time word).
					const next = host.querySelector<HTMLButtonElement>("button.sp-next")
					if (next) {
						await act(async () => next.click())
						continue
					}
					// A program is running: let it move a square (each act lets the timer's update render).
					if (host.querySelector(".sp-step.now")) {
						await act(async () => sleep(5))
						continue
					}
					const go = type() === "program" ? buttons("Go")[0] : undefined
					const plan = go && programs.length ? shortestPath(programs.shift()!.grid) : null
					if (go && plan) {
						for (const dir of plan) await act(async () => buttons(`Add ${dir}`)[0]?.click())
						await act(async () => go.click())
						for (let w = 0; w < 100 && !host.querySelector("button.sp-next"); w++)
							await act(async () => sleep(50))
						continue
					}
					let answer = host.querySelector<HTMLButtonElement>("button.show-answer")
					for (let h = 0; h < 3 && !answer; h++) {
						const help = buttons("Help")[0]
						if (!help) break
						await act(async () => help.click())
						answer = host.querySelector<HTMLButtonElement>("button.show-answer")
					}
					const done = buttons("I'm done")[0]
					if (answer) await act(async () => answer!.click())
					else if (done) await act(async () => done.click())
					else {
						stuck.push(`${lesson.id} screen ${type()}`)
						break
					}
				}
				if (
					host.querySelector("h1")?.textContent !== "All done" &&
					!stuck.some((s) => s.startsWith(lesson.id))
				)
					stuck.push(`${lesson.id} (never reached All done)`)
			}
			expect(stuck).toEqual([])
		},
		// Long, for a busy computer. A stuck lesson is caught by the guard above, not by this.
		480_000,
	)
}
