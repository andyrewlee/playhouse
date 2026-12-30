import { describe, expect, test } from "bun:test"
import {
	LEVEL_NAMES,
	isElementary,
	type CourseLesson,
	type CourseUnit,
	type LevelId,
	type Screen,
} from "@playhouse/curriculum"
import { AtomRegistry } from "effect/reactivity"
import { practiceLevels, findLesson } from "../data"
import { DEFAULT_SETTINGS } from "../engine/settings"
import { PracticeHome } from "../islands/course/PracticeHome"
import { renderPage } from "../islands/testing"
import { settingsAtom } from "../state/atoms"
import { generateRounds } from "../engine/rounds"
import { factResult, isGradeSpec, type GameSpec } from "../engine/gradegames"
import { COURSE, courseLevelIds } from "./data"
import {
	gamesForLesson,
	gamesForLessons,
	gradeGamesForLesson,
	practiceUnit,
	unitWeeks,
} from "./practice"

/** Every level's practice games (the test preload adds every level's part first). */
const levels = practiceLevels()

const K_LEVELS: LevelId[] = ["k1", "k2", "k3"]
/** Screens a child doesn't answer (packages/content/src/coverage.ts UNSCORED_SCREENS). */
const UNSCORED = new Set(["show", "listen", "say-aloud", "story", "draw", "done"])
const scored = (u: CourseUnit) =>
	u.lessons.some((l) => (l.interactive?.screens ?? []).some((s) => !UNSCORED.has(s.type)))
const gradeLevels = () => levels.filter((l) => isElementary(l.id))

function lesson(over: Partial<CourseLesson> & Pick<CourseLesson, "id">): CourseLesson {
	return {
		level: "k2",
		unitId: "u",
		order: 1,
		title: over.id,
		strand: "literacy",
		standards: [],
		foundations: [],
		objective: "",
		durationMin: 10,
		materials: [],
		manipulatives: [],
		vocabulary: [],
		review: [],
		prerequisites: [],
		teacherEdition: [],
		printablePdfs: [],
		checks: [],
		source: "test",
		...over,
	}
}

describe("practice games come from the real course", () => {
	test("every level, unit and week is the course's own, and nothing is a stand-in", () => {
		// K1 to K3 first, then each grade level that has lessons, as the course has them.
		expect(levels.map((l) => l.id)).toEqual(courseLevelIds())
		expect(levels.slice(0, 3).map((l) => l.id)).toEqual(K_LEVELS)
		for (const l of levels) {
			const real = COURSE.levels.get(l.id)!
			expect(COURSE.samples.has(l.id)).toBe(false)
			expect(l.units.map((u) => u.id)).toEqual(
				[...real.units].sort((a, b) => a.number - b.number).map((u) => u.id),
			)
			for (const u of l.units) {
				const ids = u.weeks.flatMap((w) => w.lessonIds)
				expect(new Set(ids)).toEqual(new Set(COURSE.units.get(u.id)!.lessons.map((x) => x.id)))
			}
		}
	})

	test("each game draws from lessons of its own level and week, and matches their codes", () => {
		let games = 0
		for (const l of levels) {
			for (const u of l.units) {
				for (const w of u.weeks) {
					for (const g of w.games) {
						games++
						expect(g.from.length).toBeGreaterThan(0)
						const from = g.from.map((f) => COURSE.lessons.get(f.id)!)
						for (const x of from) {
							expect(x.level).toBe(l.id)
							expect(w.lessonIds).toContain(x.id)
						}
						const codes = new Set(from.flatMap((x) => x.standards))
						for (const c of g.standards) expect(codes.has(c)).toBe(true)
					}
				}
			}
		}
		expect(games).toBeGreaterThan(100)
	})

	test("every level has games, and counting games stay within what the level counts to", () => {
		const limit: Record<LevelId, number> = {
			k1: 10,
			k2: 20,
			k3: 20,
			g1: 20,
			g2: 20,
			g3: 20,
			g4: 20,
			g5: 20,
			g6: 20,
			g7: 20,
			g8: 20,
		}
		for (const l of levels) {
			const all = l.units.flatMap((u) => u.weeks.flatMap((w) => w.games.map((g) => g.spec)))
			if (!isElementary(l.id)) expect(all.length).toBeGreaterThan(10)
			else expect(all.length).toBeGreaterThan(0)
			for (const s of all) if (s.kind === "count") expect(s.max).toBeLessThanOrEqual(limit[l.id])
		}
	})

	test("every grade unit with scored screens has a game, made only of grade games", () => {
		for (const l of gradeLevels()) {
			for (const u of l.units) {
				const games = u.weeks.flatMap((w) => w.games)
				if (scored(COURSE.units.get(u.id)!)) expect(games.length).toBeGreaterThan(0)
				for (const g of games) expect(isGradeSpec(g.spec)).toBe(true)
				// A grade unit has no weeks: its games come from all its lessons together.
				expect(u.weeks.length).toBeLessThanOrEqual(1)
			}
		}
	})

	test("a grade game's facts, lines, words and questions are its lessons' own screens", () => {
		for (const l of gradeLevels()) {
			for (const u of l.units) {
				for (const g of u.weeks.flatMap((w) => w.games)) {
					const screens: Screen[] = g.from.flatMap(
						(f) => COURSE.lessons.get(f.id)!.interactive?.screens ?? [],
					)
					const spec = g.spec as GameSpec
					if (spec.kind === "math-facts")
						for (const f of spec.facts)
							expect(
								screens.some(
									(s) => s.type === "equation" && s.a === f.a && s.b === f.b && s.op === f.op,
								),
							).toBe(true)
					if (spec.kind === "number-line")
						for (const x of spec.lines)
							expect(
								screens.some((s) => s.type === "number-line" && s.from === x.from && s.to === x.to),
							).toBe(true)
					if (spec.kind === "read-words")
						for (const w of spec.words)
							expect(
								screens.some(
									(s) =>
										(s.type === "read-word" && s.word === w.word) ||
										(s.type === "blend" && s.parts.join("") === w.word),
								),
							).toBe(true)
					if (spec.kind === "spell-words")
						for (const w of spec.words)
							expect(screens.some((s) => s.type === "build-word" && s.word === w.word)).toBe(true)
					if (spec.kind === "lesson-questions")
						for (const q of spec.questions)
							expect(screens.some((s) => (s.standalone ?? s.say) === q.say)).toBe(true)
					// Every round has one right answer among distinct choices.
					for (const pace of ["gentle", "stretch"] as const) {
						const rounds = generateRounds(spec, { pace, seed: 7 })
						expect(rounds.length).toBeGreaterThan(0)
						for (const r of rounds) {
							const ids = r.choices.map((c) => c.id)
							expect(ids.filter((id) => id === r.answer)).toHaveLength(1)
							expect(new Set(ids).size).toBe(ids.length)
						}
					}
				}
			}
		}
	})

	test("letters and words in a game are the ones its lessons use", () => {
		for (const l of levels) {
			for (const u of l.units) {
				for (const w of u.weeks) {
					for (const g of w.games) {
						const text = g.from
							.map((f) => JSON.stringify(COURSE.lessons.get(f.id)))
							.join(" ")
							.toLowerCase()
						if (g.spec.kind === "find-letter" || g.spec.kind === "letter-sound")
							for (const x of g.spec.letters) expect(text).toContain(`"${x}`)
						if (g.spec.kind === "cvc-blend")
							for (const x of g.spec.words)
								expect(text).toMatch(new RegExp(x.split("").join("[^a-z]*"), "i"))
					}
				}
			}
		}
	})

	test("the practice home opens at the child's level, with that week's games from its lessons", async () => {
		for (const l of levels) {
			const u = l.units.find((x) => x.weeks.some((w) => w.games.length > 0))
			if (!u) {
				// Only a grade level that has no scored screens yet may have no games.
				expect(isElementary(l.id)).toBe(true)
				continue
			}
			const w = u.weeks.find((x) => x.games.length > 0)!
			const settings = {
				...DEFAULT_SETTINGS,
				current: { level: l.id, unit: u.number, week: w.inUnit },
			}
			const registry = AtomRegistry.make({ initialValues: [[settingsAtom, settings]] })
			const html = await renderPage(PracticeHome, {}, registry)
			expect(html).toContain(`${LEVEL_NAMES[l.id]} · Unit ${u.number}`)
			expect(html).toContain(
				`${w.games.length === 1 ? "1 game" : `${w.games.length} games`} from this week`,
			)
			expect(findLesson(l.id, u.number, w.inUnit, 0)).toEqual(w.games[0]!.spec)
		}
	})
})

describe("turning lessons into games", () => {
	test("letter, sound and counting codes pick the game; screens give its letters and numbers", () => {
		const l = lesson({
			id: "k2-x",
			standards: ["RF.K.1.d", "RF.K.3.a", "K.CC.B.5"],
			interactive: {
				screens: [
					{ type: "trace", say: "Trace m.", glyph: "m" },
					{
						type: "choose",
						say: "Which is s?",
						options: [{ letter: "s" }, { letter: "m" }],
						answer: 0,
					},
					{
						type: "count",
						say: "How many?",
						picture: "duck",
						count: 7,
						options: [6, 7],
						answer: 7,
					},
				],
			},
		})
		const games = gamesForLesson(l).map((g) => g.spec)
		expect(games).toContainEqual({ kind: "find-letter", letters: ["m", "s"], case: "lower" })
		expect(games).toContainEqual({ kind: "letter-sound", letters: ["m", "s"] })
		expect(games).toContainEqual({ kind: "count", max: 7, picture: "duck" })
		expect(games.some((g) => g.kind === "add")).toBe(false)
	})

	test("a lesson with no matching codes makes no games", () => {
		expect(gamesForLesson(lesson({ id: "w", standards: ["W.K.2"] }))).toEqual([])
	})

	test("games of one kind in a week merge their letters and keep both lessons", () => {
		const a = lesson({
			id: "a",
			standards: ["RF.K.1.d"],
			interactive: { screens: [{ type: "trace", say: "t", glyph: "a" }] },
		})
		const b = lesson({
			id: "b",
			standards: ["RF.K.1.d"],
			interactive: { screens: [{ type: "trace", say: "t", glyph: "b" }] },
		})
		const find = gamesForLessons([a, b]).find((g) => g.spec.kind === "find-letter")!
		expect(find.spec).toEqual({ kind: "find-letter", letters: ["a", "b"], case: "lower" })
		expect(find.from.map((f) => f.id)).toEqual(["a", "b"])
	})

	test("lessons without weeks spread over the unit's weeks", () => {
		const lessons = Array.from({ length: 9 }, (_, i) => lesson({ id: `l${i}`, order: i }))
		const unit: CourseUnit = {
			id: "u",
			level: "k2",
			number: 1,
			title: "U",
			weeks: [1, 2, 3, 4],
			guide: [],
			activities: [],
			checks: [],
			manipulativePdfs: [],
			lessons,
		}
		expect(unitWeeks(unit).map((w) => w.length)).toEqual([3, 3, 3])
		expect(practiceUnit(unit).weeks.map((w) => w.inUnit)).toEqual([1, 2, 3])
	})
})

describe("grade games come from the lesson's own screens", () => {
	const g = (screens: Screen[], over: Partial<CourseLesson> = {}) =>
		lesson({
			id: "g3-m01-l01",
			level: "g3",
			strand: "math",
			standards: ["3.OA.C.7", "MP7"],
			interactive: { screens },
			...over,
		})

	test("a word blended from sounds is spelled as its picture is", () => {
		const blend: Screen = {
			type: "blend",
			say: "k ... at. Which one?",
			parts: ["k", "at"],
			options: [{ picture: "bed" }, { picture: "cat" }],
			answer: 1,
		}
		const games = gradeGamesForLesson(g([blend]))
		expect(games.map(({ spec }) => spec)).toMatchObject([
			{ kind: "read-words", words: [{ word: "cat" }] },
		])
	})

	test("equation screens make a facts game, times and divided by included", () => {
		const l = g([
			{
				type: "equation",
				say: "6 times 7?",
				a: 6,
				b: 7,
				op: "×",
				options: [42, 36, 48],
				answer: 42,
			},
			{
				type: "equation",
				say: "56 divided by 8?",
				a: 56,
				b: 8,
				op: "÷",
				options: [6, 7, 8],
				answer: 7,
			},
			{
				type: "equation",
				say: "4 times what is 36?",
				a: 4,
				b: 9,
				op: "×",
				unknown: "b",
				options: [8, 9, 10],
				answer: 9,
			},
		])
		const games = gamesForLesson(l)
		expect(games.map((x) => x.spec.kind)).toEqual(["math-facts"])
		expect(games[0]!.standards).toEqual(["3.OA.C.7"])
		const spec = games[0]!.spec
		if (spec.kind !== "math-facts") throw new Error("not facts")
		expect(spec.facts.map((f) => `${f.a}${f.op}${f.b}=${factResult(f)}`)).toEqual([
			"6×7=42",
			"56÷8=7",
			"4×9=36",
		])
		const rounds = generateRounds(spec, { pace: "steady", seed: 1 })
		expect(rounds).toHaveLength(6)
		for (const r of rounds) {
			expect(r.choices.some((c) => c.id === r.answer)).toBe(true)
			expect(r.stimulus).toBeDefined()
		}
		const texts = rounds.map((r) => (r.stimulus?.t === "text" ? r.stimulus.text : ""))
		expect(texts).toContain("6 × 7 = ?")
		expect(texts).toContain("56 ÷ 8 = ?")
		expect(texts).toContain("4 × ? = 36")
		// The lesson's own distractors come along.
		const sixSeven = rounds.find(
			(r) => r.stimulus?.t === "text" && r.stimulus.text === "6 × 7 = ?",
		)!
		expect(sixSeven.choices.map((c) => c.id)).toEqual(expect.arrayContaining(["n42", "n36", "n48"]))
	})

	test("number-line, word and question screens make their own games, and a unit keeps at least one", () => {
		const l = g(
			[
				{
					type: "number-line",
					say: "Count by tens.",
					from: 0,
					to: 100,
					step: 10,
					missing: [40, 70],
					options: [40, 45, 70],
				},
				{
					type: "read-word",
					say: "Read it.",
					word: "ship",
					options: [{ picture: "ship" }, { picture: "sheep" }],
					answer: 0,
				},
				{
					type: "blend",
					say: "Blend.",
					parts: ["f", "r", "o", "g"],
					options: [{ picture: "frog" }, { picture: "dog" }],
					answer: 0,
				},
				{
					type: "read-word",
					say: "Read it.",
					word: "chin",
					options: [{ picture: "chick" }, { picture: "chin" }],
					answer: 1,
				},
				{
					type: "build-word",
					say: "Spell drum.",
					word: "drum",
					letters: ["d", "r", "u", "m", "b"],
				},
				{
					type: "choose",
					say: "Which is a fact?",
					options: [{ text: "Bees can fly." }, { text: "Bees are the best." }],
					answer: 0,
				},
				{
					type: "sort",
					say: "Fact or opinion?",
					bins: [{ text: "Fact" }, { text: "Opinion" }],
					items: [{ text: "Cats purr.", bin: 0 }],
				},
				{
					type: "order",
					say: "Put them in order.",
					items: [{ numeral: 20 }, { numeral: 50 }, { numeral: 90 }],
				},
			],
			{ standards: ["1.NBT.A.1", "RF.1.3.b"] },
		)
		const kinds = gamesForLessons([l]).map((x) => x.spec.kind)
		// The spelling game has one word, too few on its own beside the others.
		expect(kinds).toEqual(["number-line", "read-words", "lesson-questions"])
		const line = generateRounds(gamesForLessons([l])[0]!.spec, { pace: "steady", seed: 2 })
		for (const r of line) expect(Number(r.answer.slice(1)) % 10).toBe(0)
		// With nothing bigger in the unit, the one-word spelling game is kept.
		const spellOnly = g(
			[
				{
					type: "build-word",
					say: "Spell drum.",
					word: "drum",
					letters: ["d", "r", "u", "m", "b"],
				},
			],
			{
				standards: ["RF.1.3.b"],
			},
		)
		const spell = gamesForLessons([spellOnly])
		expect(spell.map((x) => x.spec.kind)).toEqual(["spell-words"])
		const rounds = generateRounds(spell[0]!.spec, { pace: "stretch", seed: 4 })
		for (const r of rounds) {
			expect(r.answer).toBe("wdrum")
			expect(r.choices).toHaveLength(4)
		}
		// A lesson with only screens a child doesn't answer makes no game.
		expect(gamesForLessons([g([{ type: "show", say: "Look.", show: { text: "Hi" } }])])).toEqual([])
	})

	test("grade games of one kind merge across a unit's lessons", () => {
		const a = g(
			[{ type: "equation", say: "2 x 3", a: 2, b: 3, op: "×", options: [5, 6, 7], answer: 6 }],
			{ id: "a" },
		)
		const b = g(
			[
				{ type: "equation", say: "2 x 3", a: 2, b: 3, op: "×", options: [5, 6, 7], answer: 6 },
				{ type: "equation", say: "12 / 4", a: 12, b: 4, op: "÷", options: [3, 4, 8], answer: 3 },
				{ type: "equation", say: "5 x 5", a: 5, b: 5, op: "×", options: [10, 25, 20], answer: 25 },
			],
			{ id: "b" },
		)
		const games = gamesForLessons([a, b])
		expect(games).toHaveLength(1)
		expect(games[0]!.from.map((f) => f.id)).toEqual(["a", "b"])
		const spec = games[0]!.spec
		expect(spec.kind === "math-facts" && spec.facts.length).toBe(3)
	})
})

test("One and Two stays within two on both quick checks", () => {
	const specs = gamesForLesson(COURSE.lessons.get("k1-u01-m3")!).map((g) => g.spec)
	expect(specs.map((s) => s.kind)).toEqual(["count", "subitize"])
	for (const spec of specs) {
		const rounds = generateRounds(spec, { pace: "steady", seed: 484 })
		expect(new Set(rounds.map((r) => r.answer))).toEqual(new Set(["n1", "n2"]))
		for (const r of rounds) expect(r.choices.map((c) => c.id).sort()).toEqual(["n1", "n2"])
	}
})

test("hearing ten or counting past thirty does not teach counting by tens", () => {
	expect(gamesForLesson(COURSE.lessons.get("k3-m01-l01")!).map((g) => g.spec)).toContainEqual({
		kind: "number-order",
		max: 20,
	})
	const tens = (id: string) =>
		gamesForLesson(COURSE.lessons.get(id)!).some((g) => g.spec.kind === "count-by-tens")
	for (const id of ["k1-u07-m4", "k2-u01-l05", "k2-u06-l05", "k3-m01-l01", "k3-m08-l01"])
		expect(tens(id)).toBe(false)
	for (const id of ["k3-m08-l02", "k3-m08-l03", "k3-m10-l06"]) expect(tens(id)).toBe(true)
})

test("updated counting weeks keep published game links and leave retired slots empty", () => {
	expect(findLesson("k1", 7, 4, 1)).toBeUndefined()
	expect(findLesson("k2", 1, 2, 2)).toBeUndefined()
	expect(findLesson("k2", 6, 2, 2)).toBeUndefined()
	expect(findLesson("k2", 6, 2, 3)?.kind).toBe("add")
	expect(findLesson("k3", 1, 1, 1)).toBeUndefined()
	expect(findLesson("k3", 1, 1, 2)?.kind).toBe("number-order")
	for (const week of [1, 2]) {
		expect(findLesson("k3", 8, week, 0)?.kind).toBe("count-by-tens")
		expect(findLesson("k3", 8, week, 1)?.kind).toBe("number-order")
	}
	expect([0, 1, 2, 3].map((i) => findLesson("k3", 10, 3, i)?.kind)).toEqual([
		"count-by-tens",
		"add",
		"subtract",
		"number-order",
	])
})

test("every weekly game resolves to itself by its saved index", () => {
	for (const level of levels)
		for (const unit of level.units)
			for (const week of unit.weeks)
				for (const game of week.games) {
					expect(findLesson(level.id, unit.number, week.inUnit, game.index)).toBe(game.spec)
				}
})

test("a quick check on zero includes an empty set without asking the child to tap missing pictures", () => {
	for (const id of ["k2-u05-l05", "k3-m02-l03"]) {
		const unit = practiceUnit(COURSE.units.get(COURSE.lessons.get(id)!.unitId)!)
		const game = unit.weeks
			.flatMap((w) => w.games)
			.find((g) => g.spec.kind === "count" && g.from.some((l) => l.id === id))!
		for (let seed = 0; seed < 40; seed++) {
			const rounds = generateRounds(game.spec, { pace: "steady", seed }).slice(0, 3)
			const zero = rounds.find((r) => r.answer === "n0")
			expect(zero?.stimulus).toMatchObject({ t: "group", n: 0 })
			expect(zero?.prompt).not.toContain("Tap each")
			expect(zero?.countable).toBe(false)
			expect(rounds.some((r) => r.answer !== "n0")).toBe(true)
		}
	}
})

test("every grade question gives each button a distinct spoken name, including diagrams and sizes", () => {
	for (const level of gradeLevels())
		for (const unit of level.units)
			for (const week of unit.weeks)
				for (const { spec } of week.games) {
					if (spec.kind !== "lesson-questions") continue
					for (const question of spec.questions) {
						const [round] = generateRounds(
							{ kind: "lesson-questions", questions: [question] },
							{ pace: "stretch", seed: 3 },
						)
						const labels = round!.choices.map((c) => c.label)
						expect(labels).not.toContain("picture")
						expect(new Set(labels).size).toBe(labels.length)
					}
				}
})
