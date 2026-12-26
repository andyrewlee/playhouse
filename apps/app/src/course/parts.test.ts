/**
 * Loading each level's part of the course one level at a time (course/parts.ts) and holding pages
 * back until it has arrived (shell/LevelGate.ts). These tests use their own stores over a fresh outline, so
 * the app's store (filled by the test preload) is untouched.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { splitCourse, type Course, type LevelId, type LevelPart } from "@playhouse/curriculum"
import raw from "@playhouse/content/course.json"
import { buildIndex, type CourseIndex } from "./data"
import { levelsForPage, LevelParts } from "./parts"

const registered = !GlobalRegistrator.isRegistered
if (registered) GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(async () => {
	if (registered) await GlobalRegistrator.unregister()
})

const FULL = raw as unknown as Course
const { parts: SPLIT } = splitCourse(FULL)
const part = (level: string) => SPLIT.find((p) => p.level === level)!

/** A fresh outline (its own objects) and a store over it. */
function fresh(loader?: (level: LevelId) => Promise<LevelPart>): {
	index: CourseIndex
	store: LevelParts
	calls: string[]
} {
	const index = buildIndex(splitCourse(FULL).outline)
	const store = new LevelParts(index)
	const calls: string[] = []
	store.setLoader(async (level) => {
		calls.push(level)
		if (loader) return loader(level)
		return structuredClone(part(level))
	})
	return { index, store, calls }
}

const firstLesson = (index: CourseIndex, level: LevelId) => index.ordered.get(level)![0]!

describe("LevelParts", () => {
	test("a level's part is empty until it is loaded, then filled in place", async () => {
		const { index, store } = fresh()
		const lesson = firstLesson(index, "g2")
		expect(store.isReady("g2")).toBe(false)
		expect([lesson.teacherEdition, lesson.checks, lesson.interactive]).toEqual([[], [], undefined])
		expect([lesson.objectiveChild, lesson.printablePdfs, lesson.source]).toEqual([
			undefined,
			[],
			"",
		])
		expect(lesson.objective.length).toBeGreaterThan(0)
		expect(index.levels.get("g2")!.readiness).toEqual([])
		await store.load(["g2"])
		expect(store.isReady("g2")).toBe(true)
		expect(firstLesson(index, "g2")).toBe(lesson)
		expect(lesson.teacherEdition.length).toBeGreaterThan(0)
		expect(lesson.teacherEdition).toEqual(part("g2").lessons[lesson.id]!.teacherEdition)
		expect(lesson.interactive?.screens.length).toBeGreaterThan(0)
		expect(lesson.source).toBe(part("g2").lessons[lesson.id]!.source)
		expect(lesson.source.length).toBeGreaterThan(0)
		expect(index.levels.get("g2")!.readiness.length).toBeGreaterThan(0)
		expect(
			index.levels.get("g2")!.units.some((u) => u.guide.length > 0 || u.activities.length > 0),
		).toBe(true)
		// Other levels stay as they were.
		expect(store.isReady("k1")).toBe(false)
		expect(firstLesson(index, "k1").teacherEdition).toEqual([])
		expect(firstLesson(index, "k1").interactive).toBeUndefined()
	})

	test("asking twice at once loads a level once", async () => {
		const { store, calls } = fresh()
		await Promise.all([store.load(["k2"]), store.load(["k2", "k2"])])
		await store.load(["k2"])
		expect(calls).toEqual(["k2"])
	})

	test("a level this build doesn't have needs nothing", async () => {
		const { store, calls } = fresh()
		expect(store.isReady("g9")).toBe(true)
		await store.load(["g9"])
		expect(calls).toEqual([])
	})

	test("a failed load is remembered, and trying again can succeed", async () => {
		let fail = true
		const { store } = fresh(async (level) => {
			if (fail) throw new Error("offline")
			return structuredClone(part(level))
		})
		await store.load(["k3"])
		expect(store.isReady("k3")).toBe(false)
		expect(store.failure("k3")).toBeInstanceOf(Error)
		fail = false
		await store.load(["k3"])
		expect(store.isReady("k3")).toBe(true)
		expect(store.failure("k3")).toBeUndefined()
	})

	test("with no loader set, a load fails instead of waiting forever", async () => {
		const store = new LevelParts(buildIndex(splitCourse(FULL).outline))
		await store.load(["k1"])
		expect(store.failure("k1")).toBeInstanceOf(Error)
	})

	test("tells its listeners when a part arrives", async () => {
		const { store } = fresh()
		let heard = 0
		const stop = store.subscribe(() => heard++)
		const before = store.snapshot()
		await store.load(["g1"])
		stop()
		expect(heard).toBeGreaterThan(0)
		expect(store.snapshot()).not.toBe(before)
	})

	test("every level of the course has a part that fills every lesson, unit and level back in", async () => {
		const { index, store } = fresh()
		await store.load(index.course.levels.map((l) => l.id))
		for (const level of FULL.levels) {
			expect(index.levels.get(level.id)!.readiness).toEqual(level.readiness)
			expect(index.levels.get(level.id)!.guide).toEqual(level.guide)
			for (const unit of level.units) {
				const u = index.units.get(unit.id)!
				expect([u.guide, u.activities, u.checks, u.manipulativePdfs]).toEqual([
					unit.guide,
					unit.activities,
					unit.checks,
					unit.manipulativePdfs,
				])
				for (const lesson of unit.lessons) {
					const l = index.lessons.get(lesson.id)!
					expect([
						l.teacherEdition,
						l.checks,
						l.interactive,
						l.objectiveChild,
						l.printablePdfs,
						l.source,
					]).toEqual([
						lesson.teacherEdition,
						lesson.checks,
						lesson.interactive,
						lesson.objectiveChild,
						lesson.printablePdfs,
						lesson.source,
					])
				}
			}
		}
	})
})

describe("levelsForPage", () => {
	const index = buildIndex(splitCourse(FULL).outline)
	const g2 = firstLesson(index, "g2")
	const k3unit = index.levels.get("k3")!.units[0]!

	test("the child's current level, and nothing else on a page that names none", () => {
		expect(levelsForPage("/today", "k2", [], index)).toEqual(["k2"])
		expect(levelsForPage("/", "g4", [], index)).toEqual(["g4"])
	})

	test("a lesson, unit or level in the address adds its level", () => {
		expect(levelsForPage(`/lesson/${g2.id}`, "k1", [], index)).toEqual(["k1", "g2"])
		expect(levelsForPage(`/lessons/${g2.id}/play`, "g2", [], index)).toEqual(["g2"])
		expect(levelsForPage(`/unit/${k3unit.id}`, "k1", [], index)).toEqual(["k1", "k3"])
		expect(levelsForPage("/level/k2", "k1", [], index)).toEqual(["k1", "k2"])
		expect(levelsForPage("/play/g3/1/1/0", "k1", [], index)).toEqual(["k1", "g3"])
		expect(levelsForPage("/check/g1/2/1", "k1", [], index)).toEqual(["k1", "g1"])
	})

	test("words in the address that aren't course ids add nothing", () => {
		expect(levelsForPage("/search/not-a-lesson", "k1", [], index)).toEqual(["k1"])
	})

	test("a broken escape in a shared link doesn't block loading the current level", () => {
		expect(levelsForPage("/lesson/bad%2", "k2", [], index)).toEqual(["k2"])
	})
	test("weekly reading uses the English level without downloading previous school years", () => {
		for (const path of ["/book", "/together"]) {
			expect(levelsForPage(path, "g8", [g2.id], index, "g7")).toEqual(["g8", "g7"])
			expect(levelsForPage(path, "g8", [g2.id], index)).toEqual(["g8"])
		}
	})
	test("the levels of the lessons the child has tried, for the review and the letter seeds", () => {
		const k1 = firstLesson(index, "k1")
		expect(levelsForPage("/today", "k2", [k1.id, "review", k1.id, g2.id], index)).toEqual([
			"k2",
			"k1",
			"g2",
		])
	})

	test("the one-minute read gets the grade the child reads in", () => {
		expect(levelsForPage("/one-minute-read", "k1", [], index, "k3")).toEqual(["k1", "k3"])
		expect(levelsForPage("/one-minute-read", "g3", [], index, "g2")).toEqual(["g3", "g2"])
		expect(levelsForPage("/today", "g3", [], index, "g2")).toEqual(["g3"])
	})
})

describe("LevelGate", () => {
	let T: typeof import("../shell/testing")
	let P: typeof import("../shell/pages")
	let levelGate: typeof import("../shell/LevelGate").levelGate
	let Html: typeof import("effect/ui/html").Html
	let Schema: typeof import("effect").Schema
	let UiSchema: typeof import("effect/ui").UiSchema
	let act: typeof import("../shell/testing").act

	beforeAll(async () => {
		T = await import("../shell/testing")
		act = T.act
		P = await import("../shell/pages")
		levelGate = (await import("../shell/LevelGate")).levelGate
		Html = (await import("effect/ui/html")).Html
		Schema = (await import("effect")).Schema
		UiSchema = (await import("effect/ui")).UiSchema
	})

	afterAll(() => {
		document.body.innerHTML = ""
	})

	/** The gate over `store`, with a page that shows what `read` gives when it opens. */
	async function mount(store: LevelParts, levels: string[], read: () => string) {
		const el = document.createElement("div")
		document.body.append(el)
		const Noop = UiSchema.TaggedEnum({ Noop: {} })
		const Page = Html.component({
			name: "Page",
			props: Schema.Struct({}),
			model: Schema.String,
			message: Noop,
		}).make({
			init: () => read(),
			update: { Noop: ($) => $ },
			view: (h, text) => h.p(text),
		})
		const Gate = levelGate(store)
		const Probe = Html.component({
			name: "GateProbe",
			props: Schema.Struct({ levels: Schema.Array(Schema.String) }),
			model: Schema.Null,
			message: Noop,
		}).make({
			init: () => null,
			update: { Noop: ($) => $ },
			view: (h) =>
				Gate(h, { props: { levels: h.props.levels }, slots: { page: Page(h, { props: {} }) } }),
		})
		const root = await T.mountPage(P.page(Probe, { levels }), el)
		return { el, root }
	}

	test("shows the page at once when its levels are loaded", async () => {
		const { index, store } = fresh()
		await store.load(["k1"])
		const lesson = firstLesson(index, "k1")
		const { el, root } = await mount(store, ["k1"], () => lesson.teacherEdition[0]!.heading)
		expect(el.textContent).toBe(lesson.teacherEdition[0]!.heading)
		await root.unmount()
	})

	test("waits for the part, then shows the page with it", async () => {
		let release!: () => void
		const gate = new Promise<void>((r) => (release = r))
		const { index, store } = fresh(async (level) => {
			await gate
			return structuredClone(part(level))
		})
		const lesson = firstLesson(index, "g5")
		const { el, root } = await mount(store, ["g5"], () => `TE: ${lesson.teacherEdition.length}`)
		expect(el.textContent).toContain("Getting the lessons ready")
		await act(async () => {
			release()
			await store.load(["g5"])
		})
		expect(el.textContent).toBe(`TE: ${part("g5").lessons[lesson.id]!.teacherEdition.length}`)
		await root.unmount()
	})

	test("shows the page when its part arrives just before the gate starts listening", async () => {
		const { store } = fresh()
		const listen = store.subscribe
		Object.assign(store, {
			subscribe: (listener: () => void) => {
				if (!store.isReady("g5")) store.add(structuredClone(part("g5")))
				return listen(listener)
			},
		})
		const { el, root } = await mount(store, ["g5"], () => "the page")
		await act(async () => {
			await new Promise((r) => setTimeout(r, 20))
		})
		expect(el.textContent).toBe("the page")
		await root.unmount()
	})

	test("says when a part can't be loaded, and Try again loads it", async () => {
		let fail = true
		const { store } = fresh(async (level) => {
			if (fail) throw new Error("offline")
			return structuredClone(part(level))
		})
		const { el, root } = await mount(store, ["k2"], () => "the page")
		await act(async () => {
			await store.load(["k2"])
		})
		expect(el.textContent).toContain("didn't load")
		fail = false
		const retry = [...el.querySelectorAll("button")].find((b) => b.textContent === "Try again")!
		await act(async () => {
			retry.click()
			await store.load(["k2"])
		})
		expect(el.textContent).toBe("the page")
		await root.unmount()
	})
})
