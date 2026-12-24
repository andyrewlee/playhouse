/**
 * Training-wheel colours for new letter groups (engine/cues.ts, islands/shared/Cued.ts): which groups
 * are taught and where, how the cue fades with mastery, that every colour keeps its contrast, and
 * that reading screens draw it (and stop when the setting is off) while screen readers still hear
 * whole words.
 */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import type { CourseLesson, Screen } from "@playhouse/curriculum"
import { COURSE } from "./course/data"
import {
	contrastRatio,
	CUE_PALETTE,
	cueColors,
	cueLevels,
	groupsTaught,
	LETTER_GROUPS,
	splitCues,
	splitWords,
	strengthFor,
} from "./engine/cues"
import { parentAttempt, type Attempt } from "./engine/mastery"
import { planOrder } from "./parent/plan"
import { strandOf } from "./parent/strands"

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

let T: typeof import("./shell/testing")
let P: typeof import("./shell/pages")
let Cued: typeof import("./islands/shared/Cued")
let root: import("./shell/testing").Mounted | null = null
let host: HTMLDivElement

beforeAll(async () => {
	T = await import("./shell/testing")
	P = await import("./shell/pages")
	Cued = await import("./islands/shared/Cued")
})

afterAll(async () => {
	if (root) {
		const r = root
		await r.unmount()
	}
	await GlobalRegistrator.unregister()
})

const ALL = (["k1", "k2", "k3"] as const).flatMap((lv) => planOrder(lv))
const TEACHING = ALL.filter((l) => strandOf(l) === "phonics")
const ORDER = ALL.map((l) => l.id)
const SH = "k3-f10-l01"
const CH_TH = "k3-f10-l02"

const own = (skill: string, day: string, everyday = false): Attempt =>
	parentAttempt({ skill, standard: null, mark: "own", everyday, now: new Date(`${day}T10:00:00`) })

describe("which groups, and where", () => {
	test("the course teaches sh, then ch and th, in the K3 phonics lessons that name them", () => {
		const taught = TEACHING.filter((l) => groupsTaught(l).length > 0).map((l) => [
			l.id,
			groupsTaught(l),
		])
		expect(taught).toEqual([
			[SH, ["sh"]],
			[CH_TH, ["ch", "th"]],
		])
	})

	test("a title naming a vowel team would teach it too", () => {
		expect(groupsTaught({ title: "Vowel teams: ee and oo" })).toEqual(["ee", "oo"])
		expect(groupsTaught({ title: "Short a or short i?" })).toEqual([])
		expect(groupsTaught({ title: "Sight words: the, see" })).toEqual([])
	})

	test("a group is cued from its teaching lesson on, not before", () => {
		const before = ORDER[ORDER.indexOf(SH) - 1]!
		expect(
			cueLevels({ teaching: TEACHING, order: ORDER, attempts: [], current: before }).size,
		).toBe(0)
		const atSh = cueLevels({ teaching: TEACHING, order: ORDER, attempts: [], current: SH })
		expect([...atSh]).toEqual([["sh", 1]])
		const later = cueLevels({
			teaching: TEACHING,
			order: ORDER,
			attempts: [],
			current: "k3-f10-l06",
		})
		expect([...later.keys()].sort()).toEqual(["ch", "sh", "th"])
	})

	test("the cue fades as the teaching lesson moves to secure, then goes", () => {
		expect([
			strengthFor("not-started", 0),
			strengthFor("emerging", 1),
			strengthFor("developing", 2),
			strengthFor("developing", 4),
			strengthFor("secure", 5),
		]).toEqual([1, 1, 0.6, 0.35, 0])
		// Played once, it still counts as taught on any screen.
		const once = cueLevels({ teaching: TEACHING, order: ORDER, attempts: [own(SH, "2026-03-02")] })
		expect(once.get("sh")).toBeGreaterThan(0)
		// Secure (4 on their own over 3 days and a week, in two formats): no cue at all.
		const secure = cueLevels({
			teaching: TEACHING,
			order: ORDER,
			attempts: [
				own(SH, "2026-03-02"),
				own(SH, "2026-03-05", true),
				own(SH, "2026-03-12"),
				own(SH, "2026-03-20"),
			],
			current: "k3-f10-l06",
		})
		expect(secure.has("sh")).toBe(false)
		expect(secure.get("th")).toBe(1)
	})
})

describe("splitting words", () => {
	const cues = new Map([
		["sh", 1],
		["th", 0.6],
		["ai", 1],
	])

	test("a taught group is one piece; the rest stays plain", () => {
		expect(splitCues("fish", cues)).toEqual([
			{ text: "fi" },
			{ text: "sh", group: "sh", strength: 1 },
		])
		expect(splitCues("The", cues)).toEqual([
			{ text: "Th", group: "th", strength: 0.6 },
			{ text: "e" },
		])
		expect(splitCues("cat", cues)).toEqual([{ text: "cat" }])
		expect(splitCues("ship", new Map())).toEqual([{ text: "ship" }])
	})

	test("words where the letters don't make their usual sound get no cue", () => {
		expect(splitCues("said", cues)).toEqual([{ text: "said" }])
		expect(splitCues("rain", cues).some((p) => p.group === "ai")).toBe(true)
	})

	test("story lines split into words and what is between them", () => {
		expect(splitWords("The ship, the fish!")).toEqual([
			"The",
			" ",
			"ship",
			", ",
			"the",
			" ",
			"fish",
			"!",
		])
	})
})

describe("contrast", () => {
	test("every cue colour, at every strength, reads at 4.5 to 1 or better", () => {
		for (const kind of ["consonant", "vowel"] as const) {
			for (let s = 0.05; s <= 1.0001; s += 0.05) {
				const { color, background } = cueColors(kind, s)
				expect(
					contrastRatio(color, background),
					`${kind} at ${s.toFixed(2)}`,
				).toBeGreaterThanOrEqual(4.5)
			}
			const p = CUE_PALETTE[kind]
			expect(contrastRatio(p.text, p.tint)).toBeGreaterThanOrEqual(7)
		}
		// The two kinds look different: the tints are not the same colour.
		expect(CUE_PALETTE.consonant.tint).not.toBe(CUE_PALETTE.vowel.tint)
		expect(LETTER_GROUPS.some((g) => g.kind === "vowel" && g.group === "oo")).toBe(true)
	})

	test("the ratio itself is right", () => {
		expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5)
		expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2)
	})
})

describe("on reading screens", () => {
	const lesson = (screens: Screen[]): CourseLesson => {
		const base = COURSE.lessons.get(SH)!
		return { ...base, id: "cue-test", interactive: { screens } }
	}

	async function mount(
		l: CourseLesson,
		settings: Record<string, unknown> = {},
		cues?: Map<string, number>,
	) {
		if (root) {
			const r = root
			await r.unmount()
		}
		host?.remove()
		host = document.createElement("div")
		document.body.appendChild(host)
		root = await T.mountPage(
			P.playerPage({
				lesson: l,
				level: "k3",
				settings: { rate: 1, sound: false, name: "", ...settings },
				cues,
			}),
			host,
			{ onEmit: () => {} },
		)
	}

	const cueMap = new Map([
		["sh", 1],
		["th", 0.35],
	])

	test("read-word: the group is highlighted, and screen readers hear the whole word", async () => {
		await mount(lesson([{ type: "read-word", say: "Read it.", word: "ship" }]), {}, cueMap)
		const word = host.querySelector(".sp-word")!
		const cue = word.querySelector<HTMLElement>(".cue")!
		expect(cue.textContent).toBe("sh")
		expect(cue.dataset.cue).toBe("sh")
		expect(cue.style.color).toBeTruthy()
		expect(word.querySelector(".sr-only")?.textContent).toBe("ship")
		expect(word.querySelector("[aria-hidden=true]")?.textContent).toBe("ship")
	})

	test("blend and build-word tiles that are a whole group are highlighted", async () => {
		await mount(
			lesson([
				{
					type: "blend",
					say: "Blend it.",
					parts: ["sh", "i", "p"],
					options: [{ picture: "ship" }, { picture: "cat" }],
					answer: 0,
				},
			]),
			{},
			cueMap,
		)
		expect([...host.querySelectorAll(".sp-sound .cue")].map((e) => e.textContent)).toEqual(["sh"])
		await mount(
			lesson([{ type: "build-word", say: "Build fish.", word: "fish", letters: ["f", "i", "sh"] }]),
			{},
			cueMap,
		)
		expect([...host.querySelectorAll(".pic-glyph .cue")].map((e) => e.textContent)).toEqual(["sh"])
	})

	test("story text is cued word by word, and the setting turns it all off", async () => {
		const story: Screen = {
			type: "story",
			say: "",
			pages: [{ say: "The ship.", text: "The ship is big." }],
		}
		await mount(lesson([story]), {}, cueMap)
		expect([...host.querySelectorAll(".sp-say .cue")].map((e) => e.textContent)).toEqual([
			"Th",
			"sh",
		])
		expect(host.querySelector(".sp-say .sr-only")?.textContent).toBe("The")
		await mount(lesson([story]), { letterCues: false }, cueMap)
		expect(host.querySelectorAll(".cue").length).toBe(0)
		expect(host.querySelector(".sp-say")?.textContent).toBe("The ship is big.")
	})

	test("without a cue map, the child's record decides: a new lesson on sh shows it", () => {
		expect([...Cued.childCues(SH, [])]).toEqual([["sh", 1]])
		expect(Cued.childCues("k3-f03-l01", []).size).toBe(0)
	})
})
