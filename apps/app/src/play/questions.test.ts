/** The questions behind the moving games: from every lesson of the course, and from the number makers. */
import { describe, expect, test } from "bun:test"
import {
	followsRule,
	freshFor,
	freshSet,
	GAME_KINDS,
	isRight,
	LEVEL_IDS,
	PLAY_BLOCKS,
	PLAY_STYLES,
	PlaySpecSchema,
	problemsWith,
	reaches,
	readNumber,
	SKILL_GAMES,
	type Ask,
	type PlayRound,
	type PlaySpec,
} from "@playhouse/curriculum"
import { Schema } from "effect"
import { COURSE } from "../course/data"
import { askFrom, movingGame, movingGames, wordsBy } from "../course/movinggames"
import { makeRng } from "../engine/rng"
import { Play, STILL } from "./engine"
import { onLine } from "./forms"
import {
	COUNTED_MOVING,
	countsHere,
	fromGame,
	fromScreens,
	LONGEST,
	questionsFor,
	ROUNDS_PER_GAME,
	spokenQuestion,
	type Question,
} from "./questions"

const spec = (ask: Ask, more: Partial<PlaySpec> = {}): PlaySpec => ({
	kind: "play",
	title: "Test",
	you: "hands",
	ask,
	...more,
})
const asked = (ask: Ask, seed = 5) => questionsFor(spec(ask), askFrom(seed, "steady"))

const labels = (question: Question): readonly string[] =>
	question.aim === "pick"
		? question.choices.map((choice) => choice.label)
		: question.aim === "every"
			? [...question.fits, ...question.others].map((item) => item.label)
			: question.aim === "order" || question.aim === "sort"
				? question.items.map((item) => item.label)
				: []

describe("a lesson's own questions", () => {
	test("most lessons at every level have some, and each can be answered and read", () => {
		const lessons = [...COURSE.lessons.values()]
		const share = new Map<string, { with: number; all: number }>()
		for (const lesson of lessons) {
			const questions = asked({ from: "lesson", lesson: lesson.id })
			const at = share.get(lesson.level) ?? { with: 0, all: 0 }
			share.set(lesson.level, { with: at.with + (questions.length > 0 ? 1 : 0), all: at.all + 1 })
			for (const question of questions) {
				expect(question.say.length).toBeGreaterThan(0)
				for (const label of labels(question)) expect(label.length).toBeLessThanOrEqual(LONGEST)
				if (question.aim === "pick") {
					expect(question.choices[question.answer]).toBeDefined()
					expect(new Set(labels(question)).size).toBe(question.choices.length)
				}
			}
		}
		console.log([...share].map(([level, n]) => `${level} ${n.with}/${n.all}`).join(", "))
		for (const level of LEVEL_IDS) {
			const at = share.get(level)!
			expect(at.with / at.all).toBeGreaterThan(0.5)
		}
	}, 60_000)
})

describe("made questions", () => {
	test("none is about a picture or a table on another screen", () => {
		const screens = [
			"Which sentence goes with the picture?",
			"Tap the picture you heard.",
			"Use the table. Which is most?",
			"Which has the most legs?",
		].map((say) => ({
			type: "choose" as const,
			say,
			options: [{ text: "a cat" }, { text: "an ant" }],
			answer: 1,
		}))
		const lesson = { ...[...COURSE.lessons.values()][0]!, interactive: { screens } }
		expect(fromScreens(lesson).map((q) => q.say)).toEqual(["Which has the most legs?"])
	})

	test("a question about a picture above it brings the picture, or isn't asked", () => {
		const look = {
			model: {
				kind: "graph" as const,
				as: "bar" as const,
				bars: [
					{ label: "cats", value: 7 },
					{ label: "dogs", value: 4 },
				],
			},
		}
		const options = [{ numeral: 3 }, { numeral: 4 }]
		const screens = [
			{
				type: "choose" as const,
				say: "Use the graph. How many more cats?",
				look,
				options,
				answer: 0,
			},
			{ type: "choose" as const, say: "Tap each number on the graph.", look, options, answer: [1] },
		]
		const lesson = { ...[...COURSE.lessons.values()][0]!, interactive: { screens } }
		expect(fromScreens(lesson)).toMatchObject([{ aim: "pick", show: { t: "course", v: look } }])
		// the numbers of an equation about a graph are for the child to find there
		const equation = {
			type: "equation" as const,
			say: "How many more cats than dogs?",
			look,
			a: 7,
			b: 4,
			op: "-" as const,
			options: [3, 11],
			answer: 3,
		}
		const [sum] = fromScreens({ ...lesson, interactive: { screens: [equation] } })
		expect(sum).toMatchObject({ show: { t: "course", v: look } })
		expect(spokenQuestion(sum!)).toBe("How many more cats than dogs?")
	})

	test("things to count out come with how many", () => {
		const build = (say: string) => ({
			type: "build" as const,
			say,
			container: "five-frame" as const,
			item: "cow",
			target: 5,
		})
		const screens = [build("Fill the barn. How many make it full?"), build("Put in 5 cows.")]
		const lesson = { ...[...COURSE.lessons.values()][0]!, interactive: { screens } }
		expect(fromScreens(lesson)).toMatchObject([{ aim: "do", say: "Put in 5 cows.", times: 5 }])
	})

	test("a game stays with its lesson's skill: its own subject only, and the words last", () => {
		for (const [id, lesson] of COURSE.lessons) {
			if (!/^(k2|g2|g5|g8)-/.test(id)) continue
			const context = askFrom(3, "steady")
			expect(context.before(lesson).every(({ strand }) => strand === lesson.strand)).toBe(true)
			const isWord = ({ say }: Question) => say.startsWith("Which word means this?")
			const questions = asked({ from: "lesson", lesson: id }, 3)
			const first = questions.findIndex(isWord)
			expect([id, first < 0 || questions.slice(first).every(isWord)]).toEqual([id, true])
		}
	})

	test("no game replays a question its lesson's story has to answer", () => {
		const { games } = askFrom(5, "steady")
		const lesson = COURSE.lessons.get("g1-r01-l01")!
		const replayed = [
			...fromScreens(lesson),
			...games(lesson).flatMap((g) => fromGame(g, "steady", 5)),
		]
		expect(replayed.length).toBeGreaterThan(0)
		expect(
			replayed.filter((q) => /^(Who|Where|Why|When|How many)\b.*(Rosa|sprouts)/.test(q.say)),
		).toEqual([])
		// a story lesson with nothing else to ask is played with what came before it in its unit
		const story = COURSE.lessons.get("k3-f05-l05")!
		expect(fromScreens(story)).toEqual([])
		expect(asked({ from: "lesson", lesson: story.id })).toHaveLength(ROUNDS_PER_GAME)
	})

	test("big groups to count are only on things that hold still", () => {
		const ask = { from: "lesson", lesson: "k3-m09-l04" } as const
		const biggest = (more: Partial<PlaySpec>) =>
			Math.max(
				...Array.from({ length: 12 }, (_, seed) =>
					questionsFor(spec(ask, more), askFrom(seed, "steady")).flatMap((q) =>
						labels(q).map((label) => Number(/^(\d+) [a-z]+s$/.exec(label)?.[1] ?? 0)),
					),
				).flat(),
			)
		expect(biggest({ things: { path: "still" } })).toBe(19)
		for (const more of [{}, { you: "slide" }, { you: "hop" }, { things: { path: "arc" } }] as const)
			expect(biggest(more)).toBeLessThanOrEqual(COUNTED_MOVING)
		const skill = { from: "skill", skill: { kind: "compare", max: 10 } } as const
		for (const seed of [1, 2, 3]) {
			const questions = asked(skill, seed)
			expect(questions).toHaveLength(ROUNDS_PER_GAME)
			for (const q of questions)
				if (q.aim === "pick" && /group/.test(q.say)) {
					expect(countsHere(spec(skill), q)).toBe(true)
					// drawn to fit the thing it is on
					expect(q.choices.every(({ visual }) => visual.t === "course")).toBe(true)
				}
		}
	})

	test("a counting question doesn't ask to tap or to be quick: its picture can't be tapped or hidden", () => {
		for (const kind of ["count", "subitize"] as const)
			for (const q of asked({ from: "skill", skill: { kind, max: 5 } }))
				expect(q.say).toMatch(/^How many [a-z ]+\?$/)
	})

	test("the voice names the pictures of a question for the ear, and reads an equation", () => {
		const screens = [
			{
				type: "choose" as const,
				say: "Which one starts with /m/?",
				options: [{ picture: "mop" }, { picture: "sock" }],
				answer: 0,
			},
			{
				type: "equation" as const,
				say: "What is missing?",
				a: 3,
				b: 2,
				op: "+" as const,
				options: [4, 5],
				answer: 5,
			},
		]
		const lesson = { ...[...COURSE.lessons.values()][0]!, interactive: { screens } }
		const [ear, sum] = fromScreens(lesson).map(spokenQuestion)
		expect(ear).toBe("Which one starts with /m/? Mop. Sock.")
		expect(sum).toBe("What is missing? 3 plus 2 equals what?")
	})

	test("facts are right, and stay in their table", () => {
		for (const op of ["+", "-", "×", "÷"] as const)
			for (const table of [undefined, 6])
				for (const question of asked({
					from: "facts",
					op,
					upTo: 12,
					...(table ? { table } : {}),
				})) {
					if (question.aim !== "pick" || question.show?.t !== "text") throw new Error("no fact")
					const [a, , b] = question.show.text.split(" ")
					const [x, y] = [Number(a), Number(b)]
					const right = { "+": x + y, "-": x - y, "×": x * y, "÷": x / y }[op]
					expect(question.choices[question.answer]!.label).toBe(String(right))
					if (table !== undefined) expect([x, y]).toContain(6)
				}
	})

	test("number rules sort every number the right way", () => {
		const [question] = asked({ from: "numbers", rule: "multiples-of", of: 6, min: 1, max: 60 })
		if (question?.aim !== "every") throw new Error("not every")
		expect(question.fits.every((item) => Number(item.label) % 6 === 0)).toBe(true)
		expect(question.others.some((item) => Number(item.label) % 6 === 0)).toBe(false)
		expect([2, 3, 5, 7, 11, 1, 9].map((n) => followsRule("prime", n))).toEqual([
			true,
			true,
			true,
			true,
			true,
			false,
			false,
		])
	})

	test("facts to know by heart stay in the tables, and a rule can take a new number each time", () => {
		for (const op of ["×", "÷"] as const)
			for (const seed of [1, 2, 3, 4, 5])
				for (const q of asked({ from: "facts", op, upTo: 100 }, seed)) {
					if (q.aim !== "pick" || q.show?.t !== "text") throw new Error("no fact")
					const [a, , b] = q.show.text.split(" ").map(Number)
					expect([q.say, op === "×" ? Math.max(a!, b!) <= 10 : a! / b! <= 10 && b! <= 10]).toEqual([
						q.say,
						true,
					])
				}
		const factors = asked({
			from: "numbers",
			rule: "factors-of",
			ofs: [12, 18, 20, 24, 30],
			min: 1,
			max: 36,
		})
		expect(new Set(factors.map((q) => q.say)).size).toBe(5)
		for (const q of factors) {
			if (q.aim !== "every") throw new Error(q.aim)
			const of = Number(/\d+/.exec(q.say)![0])
			for (const { label } of q.fits) expect(of % Number(label)).toBe(0)
			for (const { label } of q.others) expect(of % Number(label)).not.toBe(0)
		}
		const pairs = asked({ from: "numbers", rule: "makes", of: 10, min: 0, max: 10 })
		expect(new Set(pairs.map((q) => q.say)).size).toBe(5)
	})

	test("a line-up over zero has numbers from both sides of it", () => {
		for (const q of asked({ from: "line-up", min: -12, max: 12, many: 5 })) {
			const values = labels(q).map((label) => Number(label.replace("−", "-")))
			expect([values[0]! < 0, values.at(-1)! >= 0]).toEqual([true, true])
		}
	})

	test("every math lesson from Grade 1 has a race for two, and no word game leads one", () => {
		for (const lesson of COURSE.lessons.values()) {
			if (lesson.strand !== "math" || !lesson.level.startsWith("g")) continue
			const games = movingGames(lesson)
			expect([lesson.id, games.filter(({ spec: { ask } }) => ask.from === "race").length]).toEqual([
				lesson.id,
				1,
			])
			expect([lesson.id, games[0]?.spec.ask.from]).not.toEqual([lesson.id, "words"])
		}
	}, 60_000)

	test("every lesson's questions can all be answered, in each style in turn", () => {
		const stuck: string[] = []
		let n = 0
		for (const lesson of COURSE.lessons.values())
			for (let i = 0; i < 2; i++) {
				const { id } = PLAY_STYLES[n++ % PLAY_STYLES.length]!
				const game = movingGame(id, lesson)
				if (!game) continue
				const questions = questionsFor(game, askFrom(n, "steady"))
				const play = new Play({ spec: game, questions, seed: n, width: n % 4 < 2 ? 1600 : 620 })
				for (let t = 0; t < 6000 && play.phase !== "done"; t++) {
					play.step(0.1)
					if (play.phase !== "play") continue
					if (play.placing) play.act(play.nextNudge)
					else if (play.bins.length > 0 && play.things.length > 0) {
						const { key } = play.things[0]!
						play.act(key)
						play.act(`bin:${play.binOf(key)}`)
					} else {
						const all = play.you === "body" ? play.options : play.things
						// of weights that still fit, the biggest: they are kept from small to big
						const right = [...all]
							.toSorted((a, b) => b.key.localeCompare(a.key))
							.find((each) => play.isRight(each.key))
						if (right) play.act(right.key)
						// one at a time comes by: march on to the next
						else if (game.do === "march")
							for (let s = 0; s < 4; s++)
								play.step(0.1, { ...STILL, march: { steps: 1, on: true, froze: false } })
					}
				}
				if (play.phase !== "done") stuck.push(`${id} ${lesson.id}: ${play.question?.say}`)
			}
		expect(stuck).toEqual([])
	}, 60_000)

	test("no lesson's game is over at once", () => {
		const thin: string[] = []
		for (const lesson of COURSE.lessons.values()) {
			const game = movingGame("pop", lesson)
			if (!game) continue
			const n = questionsFor(game, askFrom(3, "steady")).length
			if (n < ROUNDS_PER_GAME) thin.push(`${lesson.id} ${n}`)
		}
		expect(thin).toEqual([])
	}, 30_000)

	test("totals, counts and line-ups are right, and new each time", () => {
		const sums = asked({ from: "sums", values: [1, 5, 10, 25], upTo: 99, unit: "cents" })
		expect(sums).toHaveLength(5)
		expect(new Set(sums.map((q) => q.say)).size).toBe(5)
		for (const q of sums) {
			if (q.aim !== "make") throw new Error(q.aim)
			expect(q.target).toBeLessThanOrEqual(99)
			expect(reaches(q.target, q.values)).toBe(true)
		}
		// a number built from hundreds, tens and ones has hundreds in it
		for (const q of asked({ from: "sums", values: [1, 10, 100], upTo: 500 }))
			expect(q.aim === "make" && q.target > 100 && reaches(q.target, q.values)).toBe(true)
		const decimals = asked({ from: "sums", values: [0.1, 0.25, 0.5], upTo: 2 })
		for (const q of decimals) expect(q.aim === "make" && reaches(q.target, q.values)).toBe(true)

		for (const q of asked({ from: "count", by: [1, 10], upTo: 100, times: 10 })) {
			if (q.aim !== "do") throw new Error(q.aim)
			expect(q.from % q.by).toBe(0)
			const last = q.from + (q.times - 1) * q.by
			expect(last).toBeLessThanOrEqual(100)
			expect(q.say).toEndWith(` ${last}.`)
		}
		const read = (label: string) => Number(label.replace("−", "-"))
		for (const down of [false, true])
			for (const q of asked({ from: "line-up", min: -5, max: 5, step: 0.5, down })) {
				const values = labels(q).map(read)
				expect(values).toHaveLength(5)
				expect(values).toEqual(values.toSorted((a, b) => (down ? b - a : a - b)))
				expect(new Set(values).size).toBe(5)
			}
		for (const q of asked({ from: "numbers", rule: "prime", min: 1, max: 20, sort: true })) {
			if (q.aim !== "sort") throw new Error(q.aim)
			for (const { label, bin } of q.items)
				expect(bin).toBe(followsRule("prime", Number(label)) ? 0 : 1)
		}
	})

	test("a line for what comes next has the numbers it goes on from", () => {
		const lines = (say: string, answer: number, others: number[]) => {
			const choices = [answer, ...others].map((n) => ({
				label: String(n),
				visual: { t: "text" as const, text: String(n) },
			}))
			const q = { aim: "pick", say, choices, answer: 0 } as never
			return [true, false].map((steps) => {
				const line = onLine(q, "k3", steps, makeRng(4))
				if (line?.aim !== "place") throw new Error(say)
				return [line.x.min, line.x.max, line.x.step]
			})
		}
		expect(lines("What comes after fourteen?", 15, [16, 24])[0]).toEqual([10, 20, 1])
		expect(lines("What comes after 29?", 30, [20, 28])[0]).toEqual([20, 30, 1])
		for (const [min, max, step] of lines("70, 80, 90... what comes next?", 100, [91, 110]))
			expect([min, max, step]).toEqual([0, 100, 10])
	})

	test("the ready games for a skill are sound, and there is one for each code they name", () => {
		const codes = new Set([...COURSE.lessons.values()].flatMap((lesson) => lesson.standards))
		for (const { id, codes: named, spec: game } of SKILL_GAMES) {
			expect([id, problemsWith(game)]).toEqual([id, []])
			expect([id, questionsFor(game, askFrom(2, "steady")).length]).toEqual([id, game.rounds ?? 5])
			// and it can be played to its end
			const played = new Play({
				spec: game,
				questions: questionsFor(game, askFrom(2, "steady")),
				seed: 2,
			})
			for (let i = 0; i < 6000 && played.phase !== "done"; i++) {
				played.step(0.1)
				if (played.phase !== "play") continue
				if (played.placing) {
					played.act(played.nextNudge)
					continue
				}
				const all = played.you === "body" ? played.options : played.things
				const next = all.find(({ key }) => played.isRight(key))
				if (next) played.act(next.key)
				if (next && played.bins.length > 0) played.act(`bin:${played.binOf(next.key)}`)
			}
			expect([id, played.phase, played.firsts]).toEqual([id, "done", played.total])
			for (const code of named)
				expect([code, [...codes].some((c) => c === code || c.startsWith(`${code}.`))]).toEqual([
					code,
					true,
				])
		}
	})

	test("new problems of a lesson's skill have one right answer, and differ from game to game", () => {
		let some = 0
		for (const lesson of COURSE.lessons.values()) {
			const skill = freshFor(lesson)
			if (skill === undefined) continue
			const pool = freshSet(skill, 1, 5, 12)
			for (const q of asked({ from: "lesson", lesson: lesson.id })) {
				if (q.aim === "weigh" || q.aim === "place") {
					// a number to build or to go to is the answer of the problem it was made from
					const made = pool.filter((p) => p.ask === q.say)
					if (made.length === 0) continue
					some++
					const [low, by] = q.aim === "place" ? [q.x.min, q.x.parts ?? 1] : [0, 1]
					const values =
						q.aim === "weigh" ? [q.target / (q.parts ?? 1)] : q.at.map(([at]) => at! / by)
					const answers = made.map(({ answer }) => {
						const [bare] = answer.replace(/^[a-z] = |\$/g, "").split(/ \(or | (?=[a-z])|[°%¢]/)
						const read = readNumber(bare!)
						return read ? read.n / read.d : Number.NaN
					})
					expect(low).toBeLessThanOrEqual(values[0]! * by)
					expect([q.say, answers.some((a) => values.some((v) => Math.abs(a - v) < 1e-9))]).toEqual([
						q.say,
						true,
					])
					continue
				}
				if (q.aim !== "pick") continue
				const answer = q.choices[q.answer]!.label
				// clocks all ask the same, so the answer says which problem this is
				const problem = pool.find(
					(p) => p.ask === q.say && p.answer.replace(/ \(or [^)]*\)/, "") === answer,
				)
				if (problem === undefined) continue
				some++
				const alsoRight = q.choices.filter(
					({ label }) => label !== answer && isRight(problem, label),
				)
				expect([q.say, alsoRight]).toEqual([q.say, []])
			}
		}
		expect(some).toBeGreaterThan(300)
	})

	test("words are asked by meanings that don't say them, once their unit has taught them", () => {
		const lesson = [...COURSE.lessons.values()].find(
			(each) => each.level === "g5" && each.id.includes("-r") && wordsBy(each).length > 5,
		)!
		const taught = wordsBy(lesson)
		const questions = asked({ from: "words", lesson: lesson.id })
		expect(questions.length).toBe(5)
		for (const q of questions) {
			if (q.aim !== "pick") throw new Error(q.aim)
			const word = q.choices[q.answer]!.label
			expect(taught.find((each) => each.word === word)!.meaning).toContain(
				q.say.replace("Which word means this? ", ""),
			)
			expect(q.say.toLowerCase()).not.toContain(` ${word.toLowerCase()} `)
		}
		// Kindergarten doesn't read them yet
		expect(wordsBy([...COURSE.lessons.values()].find((each) => each.level === "k3")!)).toEqual([])
	})

	test("a lesson about the child's name asks for their own", () => {
		const lesson = [...COURSE.lessons.values()].find((each) =>
			fromScreens(each).some((q) => q.say.includes("child_name")),
		)!
		const ask = { from: "lesson", lesson: lesson.id } as const
		const questions = questionsFor(spec(ask, { rounds: 12 }), askFrom(5, "steady", "Mo"))
		expect(JSON.stringify(questions)).not.toContain("child_name")
		expect(questions.flatMap(labels)).toContain("Mo")
	})

	test("nearly every lesson fills a whole game", () => {
		const lessons = [...COURSE.lessons.values()].filter(
			(each) => asked({ from: "lesson", lesson: each.id }).length > 0,
		)
		const short = lessons.filter((each) => asked({ from: "lesson", lesson: each.id }).length < 5)
		expect(short.length / lessons.length).toBeLessThan(0.03)
	}, 60_000)

	test("every practice game kind can be played moving", () => {
		for (const { example } of Object.values(GAME_KINDS)) {
			if (example.kind === "letter-intro") continue
			expect([example.kind, asked({ from: "skill", skill: example }).length]).toEqual([
				example.kind,
				5,
			])
		}
	})
})

describe("what an agent is told", () => {
	const decode = Schema.decodeUnknownSync(PlaySpecSchema)
	test("every style and every example in the blocks is a game that works", () => {
		for (const style of PLAY_STYLES)
			expect(problemsWith(decode({ ...style.spec, ask: { from: "lesson" } }) as PlaySpec)).toEqual(
				[],
			)
		const rounds = Object.entries(PLAY_BLOCKS.aims).map(([aim, round]) => ({ aim, ...round }))
		const made = decode({ kind: "play", title: "All", you: "body", ask: { from: "mine", rounds } })
		expect(problemsWith(made as PlaySpec)).toEqual([])
		for (const words of Object.values(PLAY_BLOCKS.ask)) {
			const example = /\{"from".*\}/.exec(words)?.[0]
			if (example)
				decode({ kind: "play", title: "x", you: "hands", ask: JSON.parse(example.split(". ")[0]!) })
		}
	})

	test("a mix that can't work says why", () => {
		const mine = (round: PlayRound, more: Partial<PlaySpec> = {}) =>
			problemsWith(spec({ from: "mine", rounds: [round] }, more)).join()
		expect(mine({ aim: "make", say: "Make 7.", target: 7, values: [2, 4] })).toContain(
			"adds up to 7",
		)
		expect(
			mine({ aim: "pick", say: "?", choices: [{ text: "a" }, { text: "b" }], answer: 2 }),
		).toContain("the first is 0")
		expect(problemsWith(spec({ from: "lesson" }, { you: "slide", do: "slice" })).join()).toContain(
			"do can be touch",
		)
		expect(
			problemsWith(spec({ from: "numbers", rule: "multiples-of", min: 1, max: 9 })).join(),
		).toContain('needs "of"')
	})

	test("no game leads a unit two lessons in a row, or more than three times", () => {
		const twice: string[] = []
		for (const unit of COURSE.units.values()) {
			const led = unit.lessons
				.map((lesson) => COURSE.lessons.get(lesson.id)!)
				.flatMap((lesson) => movingGames(lesson).slice(0, 1))
				// a race has its own day
				.map(({ id, spec: { ask } }) => (ask.from === "race" ? "" : id))
			led.forEach((id, i) => {
				if (id !== "" && id === led[i - 1]) twice.push(`${unit.id} ${id} two in a row`)
				if (id !== "" && led.filter((each) => each === id).length > 3)
					twice.push(`${unit.id} ${id} more than three times`)
			})
		}
		expect([...new Set(twice)]).toEqual([])
	}, 60_000)

	test("a game made for what a lesson teaches comes first, and a race once in five math lessons", () => {
		const first = (id: string) => movingGames(COURSE.lessons.get(id)!)[0]!
		const math = [...COURSE.lessons.values()].filter(({ strand }) => strand === "math")
		for (const level of ["g1", "g4", "g7"] as const) {
			const led = COURSE.ordered
				.get(level)!
				.filter(({ strand }) => strand === "math")
				.map(({ id }) => first(id).spec.ask.from === "race")
			for (let i = 0; i + 5 <= led.length; i += 5)
				expect([level, i, led.slice(i, i + 5).includes(true)]).toEqual([level, i, true])
		}
		const angles = math.find(({ title }) => title === "Measuring angles with a protractor")!
		expect(first(angles.id).id).toBe("open-angle")
	}, 60_000)

	test("in reading, writing, science and history a lesson's own things to sort or put in order lead", () => {
		const asked = (id: string, title: string) => {
			const lesson = [...COURSE.lessons.values()].find((each) => each.title === title)!
			const spec = movingGame(id, lesson)
			return spec === undefined ? [] : questionsFor(spec, askFrom(3, "steady"))
		}
		// its own come first, and nothing is picked
		const alive = asked("sort-cards", "Alive or not alive?")
		expect(alive).toHaveLength(3)
		expect(alive.every(({ aim }) => aim === "sort" || aim === "every")).toBe(true)
		expect(alive[0]!.say).toBe("Alive or not alive?")
		const words = asked("order-cards", "Short e: blending CVC words")
		for (const q of words) {
			if (q.aim !== "order") throw new Error(q.aim)
			if (q.show === undefined) continue
			// the word is heard and seen as a picture, and never read
			const word = q.items.map(({ label }) => label).join("")
			expect(q.aloud).toStartWith(`Spell ${word}.`)
			expect(q.say).not.toContain(word)
		}
		let [picked, all] = [0, 0]
		for (const lesson of COURSE.ordered.get("g2")!) {
			if (lesson.strand === "math") continue
			const spec = movingGames(lesson)[0]?.spec
			if (spec === undefined) continue
			for (const { aim } of questionsFor(spec, askFrom(3, "steady"))) {
				all++
				if (aim === "pick") picked++
			}
		}
		expect(picked / all).toBeLessThan(0.5)
	}, 60_000)

	test("each lesson has one word game at most", () => {
		const lesson = COURSE.lessons.get("g4-l01-l05")!
		const ids = movingGames(lesson).map((game) => game.id)
		expect(new Set(ids).size).toBe(ids.length)
		expect(ids.filter((id) => id.startsWith("word-"))).toHaveLength(1)
		// the other one still opens from an address kept from before
		for (const id of ["word-flight", "word-freeze"]) expect(movingGame(id, lesson)).toBeDefined()
	}, 60_000)

	test("adding stays within five before Kindergarten", () => {
		const lesson = COURSE.lessons.get("k2-u05-l06")!
		const adding = movingGame("add-up", lesson)!
		for (const q of questionsFor(adding, askFrom(1, "steady")))
			expect(q.aim === "make" && q.target <= 5 && reaches(q.target, q.values)).toBe(true)
	})

	test("a lesson's own games come before the ready ones", () => {
		const lesson = {
			...[...COURSE.lessons.values()][0]!,
			games: [spec({ from: "facts", op: "+", upTo: 9 }, { title: "Mine" })],
		}
		const games = movingGames(lesson)
		expect(games[0]).toMatchObject({ id: "own-0", own: true, spec: { title: "Mine" } })
		expect(games.length).toBeGreaterThanOrEqual(PLAY_STYLES.length + 1)
		// with nothing of the lesson's to ask, only the family's own are offered
		const { interactive: _screens, ...rest } = lesson
		const bare = {
			...rest,
			id: "none",
			unitId: "none",
			standards: [],
			title: "",
			objective: "",
			vocabulary: [],
		}
		expect(movingGames(bare).map((game) => game.id)).toEqual(["own-0"])
	})
})
