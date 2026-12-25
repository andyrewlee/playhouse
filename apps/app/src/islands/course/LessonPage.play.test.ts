/**
 * The lesson page run for real on Effect UI's TestHost (a plain-object host, no DOM), with its
 * Command's Layer and a real AtomRegistry over the app's atoms: a mark lands in the attempt log the
 * review schedule reads, as it does in the browser.
 */
import { describe, expect, test } from "bun:test"
import { Effect, Layer } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { attemptsAtom, logAtom, settingsAtom, toggleLogAtom } from "../../state/atoms"
import { levelTracks } from "../../parent/year"
import { LessonPage } from "./LessonPage"

const TODAY = "2026-12-16"

describe("Lesson page on TestHost (HtmlPlay)", () => {
	const tick = (id: string, registry: AtomRegistry.AtomRegistry, checked: boolean) =>
		Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(LessonPage, { id, today: TODAY })
				yield* play.change(HtmlLocator.role("checkbox", { name: /^Day 1/ }), { checked })
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)

	test("a day taught from here is the tick Today would make, and comes off again", async () => {
		// the log is read back from this browser's storage, which this host doesn't have
		const kept = new Map<string, string>()
		const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: (key: string) => kept.get(key) ?? null,
				setItem: (key: string, value: string) => void kept.set(key, value),
			},
		})
		const registry = AtomRegistry.make()
		const settings = registry.get(settingsAtom)
		registry.set(settingsAtom, { ...settings, current: { ...settings.current, level: "g2" } })
		const id = "g2-s02-l02"
		const step = levelTracks("g2")
			.flatMap((t) => t.steps)
			.find((s) => s.key === `${id}:1`)!
		await tick(id, registry, true)
		expect(registry.get(logAtom)).toMatchObject([
			{ day: TODAY, key: step.key, minutes: step.minutes },
		])
		await tick(id, registry, false)
		expect(registry.get(logAtom)).toEqual([])
		// ticked on Today last week, taken off here
		registry.set(toggleLogAtom, { day: "2026-12-09", key: step.key, minutes: step.minutes })
		await tick(id, registry, false)
		expect(registry.get(logAtom)).toEqual([])
		if (had) Object.defineProperty(globalThis, "localStorage", had)
		else Reflect.deleteProperty(globalThis, "localStorage")
	})

	test("done before, it goes back on the list and off again, and the old tick stays", async () => {
		const kept = new Map<string, string>()
		const had = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
		Object.defineProperty(globalThis, "localStorage", {
			configurable: true,
			value: {
				getItem: (key: string) => kept.get(key) ?? null,
				setItem: (key: string, value: string) => void kept.set(key, value),
			},
		})
		const registry = AtomRegistry.make()
		const settings = registry.get(settingsAtom)
		registry.set(settingsAtom, { ...settings, current: { ...settings.current, level: "g2" } })
		const id = "g2-s02-l02"
		const old = levelTracks("g2")
			.flatMap((t) => t.steps)
			.filter((s) => s.lessonId === id)
			.map(({ key, minutes }) => ({ day: "2026-12-15", key, minutes }))
		for (const each of old) registry.set(toggleLogAtom, each)
		const button = (name: string) => HtmlLocator.role("button", { name })
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(LessonPage, { id, today: TODAY })
				yield* play.click(button("Do this again"))
				expect(registry.get(logAtom)).toMatchObject([...old, { day: TODAY, key: `again:${id}` }])
				yield* play.expect(Locator.text("done before, yesterday")).toExist()
				yield* play.click(button("Take it off the list"))
				expect(registry.get(logAtom)).toMatchObject(old)
				yield* play.click(button("Do this again"))
				// done again, then that tick taken off: the old one stays
				const box = HtmlLocator.role("checkbox", { name: /^Day 1/ })
				yield* Effect.sleep(5)
				yield* play.change(box, { checked: true })
				expect(registry.get(logAtom).filter((e) => e.key === old[0]!.key)).toHaveLength(2)
				yield* play.expect(button("Take it off the list")).toExist()
				yield* play.change(box, { checked: false })
				expect(registry.get(logAtom)).toMatchObject([...old, { key: `again:${id}` }])
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
		if (had) Object.defineProperty(globalThis, "localStorage", had)
		else Reflect.deleteProperty(globalThis, "localStorage")
	})

	test("a mark writes a parent attempt to the shared log", async () => {
		const registry = AtomRegistry.make()
		const before = registry.get(attemptsAtom).length
		await Effect.runPromise(
			Effect.gen(function* () {
				const play = yield* HtmlPlay.make(LessonPage, { id: "k1-u01-l1", today: "2026-12-16" })
				yield* play.click(HtmlLocator.role("button", { name: "Not yet" }))
				yield* play.expect(Locator.text('Saved "Not yet".')).toExist()
			}).pipe(
				Effect.provide(
					Layer.succeed(AtomRegistry.AtomRegistry, registry).pipe(
						Layer.provideMerge(TestHost.layer()),
					),
				),
				Effect.scoped,
			),
		)
		const rows = registry.get(attemptsAtom)
		expect(rows.length).toBe(before + 1)
		expect(rows.at(-1)).toMatchObject({
			skill_id: "k1-u01-l1",
			scored_by: "parent",
			result: "incorrect",
		})
	})
})
