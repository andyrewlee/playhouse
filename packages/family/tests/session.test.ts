import { beforeEach, describe, expect, test } from "bun:test"
import {
	applyFamily,
	freshFor,
	parseFamily,
	type Course,
	type PLAY_BLOCKS,
	type PrintableSpec,
} from "@playhouse/curriculum"
import course from "@playhouse/content/course.json"
import { renderPages } from "@playhouse/printables/draw-pages"
import { FamilySession, familyPicturesIn, materialKinds, NotSaved } from "../src/session"
import { memoryStore } from "../src/store"

const COURSE = course as unknown as Course

const session = (): FamilySession =>
	new FamilySession({
		store: memoryStore(),
		course: COURSE,
		appUrl: "https://playhouse.example",
		by: "Test agent",
		draw: (level, id, pages) => renderPages(level, id, pages),
		pictures: new Set(["rex"]),
		now: () => new Date("2026-12-14T10:00:00Z"),
	})

const K2 = COURSE.levels.find((l) => l.id === "k2")!
const FIRST = K2.units[0]!
const LESSON = FIRST.lessons[0]!
const WITH_CHECK = COURSE.levels
	.flatMap((l) => l.units.flatMap((u) => u.lessons))
	.find((l) => l.checks.length > 0)!
const UNIT_WITH_CHECK = COURSE.levels.flatMap((l) => l.units).find((u) => u.checks.length > 0)!
const LEVEL_WITH_READINESS = COURSE.levels.find((l) => l.readiness.length > 0)!

const fileOf = (s: FamilySession) => JSON.parse(JSON.stringify(s.edits()))

describe("FamilySession", () => {
	let s: FamilySession
	beforeEach(() => {
		s = session()
	})

	test("reads the course with no family file", () => {
		const levels = s.levels() as {
			levels: { id: string; lessons: number; changedByFamily: number }[]
		}
		expect(levels.levels.map((l) => l.id)).toEqual(COURSE.levels.map((l) => l.id))
		expect(levels.levels.every((l) => l.lessons > 0 && l.changedByFamily === 0)).toBe(true)
		expect(s.edits().lessons).toEqual({})
		const found = s.listLessons({ level: "k2", search: LESSON.title }) as {
			lessons: { id: string }[]
		}
		expect(found.lessons.map((l) => l.id)).toContain(LESSON.id)
		// a level or unit there is none of is said, not answered with an empty list
		expect(() => s.listLessons({ level: "Grade 20" })).toThrow("There is no level")
		expect(() => s.listLessons({ unit: "k2-u99" })).toThrow("There is no unit")
	})

	test("a change to a lesson the course no longer has can still be put back", () => {
		const store = memoryStore()
		const entry = { at: "", kind: "lesson" as const, summary: "", by: null, before: null }
		store.save("lesson", "k2-u99-l01", { title: "Gone" }, { ...entry, id: "k2-u99-l01" })
		const after = new FamilySession({
			store,
			course: COURSE,
			appUrl: "",
			by: null,
			draw: async () => undefined,
		})
		expect(after.revert("k2-u99-l01")).toContain("Put back")
		expect(store.read().lessons).toEqual({})
		expect(() => after.revert("k2-u98-l01")).toThrow("There is no lesson")
	})

	test("edits a lesson into the family file only, and the course is unchanged", () => {
		const out = s.editLesson(
			LESSON.id,
			{ title: "Dino Rhymes", materials: ["toy dinosaurs", " "] },
			"she loves dinosaurs",
		)
		expect(out).toStartWith("Saved.")
		const file = fileOf(s)
		expect(file.lessons[LESSON.id]).toMatchObject({
			title: "Dino Rhymes",
			materials: ["toy dinosaurs"],
			note: "she loves dinosaurs",
		})
		expect(parseFamily(file).ok).toBe(true)
		const view = s.getLesson(LESSON.id) as {
			title: string
			standards: string[]
			family: { changed: string[] }
			courseValues: { title: string }
		}
		expect(view.title).toBe("Dino Rhymes")
		expect(view.standards).toEqual(LESSON.standards)
		expect(view.family.changed).toEqual(["title", "materials"])
		expect(view.courseValues.title).toBe(LESSON.title)
		expect(LESSON.title).not.toBe("Dino Rhymes")
	})

	test("refuses bad screens and saves good ones", () => {
		expect(() =>
			s.setScreens(LESSON.id, [
				{ type: "choose", say: "Pick", options: [{ picture: "cat" }], answer: 5 },
			]),
		).toThrow(NotSaved)
		expect(() => s.setScreens(LESSON.id, [{ type: "no-such-type", say: "Hi" }])).toThrow(NotSaved)
		expect(s.edits().lessons).toEqual({})
		const screens = [
			{ type: "show", say: "Dino and rhino rhyme.", show: { picture: "cat" } },
			{
				type: "choose",
				say: "Which one rhymes with cat?",
				options: [{ picture: "hat" }, { picture: "sun" }],
				answer: 0,
			},
			{ type: "done", say: "Roar!" },
		]
		const out = s.setScreens(LESSON.id, screens)
		expect(out).toContain("Saved.")
		expect(out).toContain("scored screens") // only one scored screen: a warning, not a refusal
		expect(fileOf(s).lessons[LESSON.id].screens).toHaveLength(3)
		expect(s.preview(LESSON.id)).toContain('2. choose: "Which one rhymes with cat?"')
	})

	test("after new screens, says what the lesson must still teach and how the questions compare", async () => {
		const division = COURSE.levels
			.flatMap((l) => l.units.flatMap((u) => u.lessons))
			.find((l) => l.id === "g3-m02-l01")!
		const ask = (say: string, options: string[], answer: number | number[]) => ({
			type: "choose",
			say,
			options: options.map((text) => ({ text })),
			answer,
		})
		const trains = [
			ask("900 trains share 3 tracks equally. How many on each?", ["300", "30", "3"], 0),
			{ type: "done", say: "Choo choo!" },
		]
		const out = s.setScreens(division.id, trains)
		expect(out).toContain(`must still teach: ${division.objective}`)
		expect(out).toContain("- 3.OA.A.2: ")
		expect(out).not.toContain("- MP4")
		expect(out).toContain("yours 1 (1 choose). The largest number in the course's is ")
		expect(out).toContain("in yours 900")
		const guide = division.teacherEdition.find((each) => /Answer key/u.test(each.markdown))!
		const page = { kind: "questions", title: "Trains", items: [{ type: "problem", text: "9 ÷ 3" }] }
		const own = await s.setWorksheets(division.id, [page], "replace")
		expect(own).toContain(`the course's own page in "${guide.heading}"`)
		s.setSection(division.id, guide.heading, "Do the train page.")
		expect(await s.setWorksheets(division.id, [page], "replace")).not.toContain(guide.heading)
		expect(Object.keys(materialKinds("mathTools"))).toEqual(["mathTools", "fields", "rules"])
		expect(s.setGames(division.id, [{ kind: "subtract", within: 10 }])).toContain(
			"must still teach",
		)
		expect(s.editLesson(division.id, { title: "Trains" })).not.toContain("must still teach")
		expect(s.editLesson(division.id, { objective: "Your child shares trains." })).toContain(
			division.objective,
		)

		// what nobody could answer, or that asks nothing, is refused
		for (const [bad, why] of [
			[[ask("Which?", ["5", "5"], 0)], "same as the right one"],
			[[ask("Which?", ["5", "6"], [0, 1])], "every choice is right"],
			[
				[{ type: "count", say: "How many?", picture: "cat", count: 3, options: [3, 4], answer: 4 }],
				"draws 3 but the answer is 4",
			],
			[[{ type: "done", say: "Bye!" }], "asks your child anything"],
		] as const)
			expect(() => s.setScreens(division.id, bad)).toThrow(why)
	})

	test("rewrites, adds and leaves out sections and activities", () => {
		const heading = LESSON.teacherEdition[0]!.heading
		s.setSection(LESSON.id, heading, "Count toy dinosaurs.")
		s.setSection(LESSON.id, "Dino song", "Sing it.")
		const te = (
			s.getLesson(LESSON.id) as { teacherEdition: { heading: string; markdown: string }[] }
		).teacherEdition
		expect(te[0]).toEqual({ heading, markdown: "Count toy dinosaurs." })
		expect(te.at(-1)).toEqual({ heading: "Dino song", markdown: "Sing it." })
		const act = FIRST.activities.find((a) => !/about/i.test(a.heading))!
		s.setActivity(FIRST.id, act.heading, null)
		s.setActivity(FIRST.id, "Dino Stomp", "**Skill:** rhymes\nStomp on each rhyme.")
		const unit = s.getUnit(FIRST.id) as { activities: { heading: string }[] }
		expect(unit.activities.map((a) => a.heading)).not.toContain(act.heading)
		expect(unit.activities.at(-1)!.heading).toBe("Dino Stomp")
		expect(() => s.setActivity(FIRST.id, "Not an activity", null)).toThrow(NotSaved)
		// the same edits laid over the course by @playhouse/curriculum give the same lesson
		const all = applyFamily(COURSE, s.edits())
		const l = all.levels.find((x) => x.id === "k2")!.units[0]!.lessons[0]!
		expect(l.teacherEdition).toEqual(te)
	})

	test("warns when the Questions to ask are left out", () => {
		const q = LESSON.teacherEdition.find((x) => /questions to ask/i.test(x.heading))
		if (!q) return
		expect(s.setSection(LESSON.id, q.heading, null)).toContain("Questions to ask")
	})

	test("reverts one field, a whole lesson, and undoes in order", () => {
		s.editLesson(LESSON.id, { title: "A", objective: "B" })
		s.revert(LESSON.id, "title")
		expect(fileOf(s).lessons[LESSON.id]).toMatchObject({ objective: "B" })
		expect(fileOf(s).lessons[LESSON.id].title).toBeUndefined()
		s.undo() // the title comes back
		expect(fileOf(s).lessons[LESSON.id].title).toBe("A")
		s.revert(LESSON.id)
		expect(fileOf(s).lessons[LESSON.id]).toBeUndefined()
		s.undo()
		s.undo()
		expect(fileOf(s).lessons[LESSON.id]).toBeUndefined()
		expect(() => s.undo()).toThrow(NotSaved)
		expect(() => s.revert(LESSON.id)).toThrow(NotSaved)
	})

	test("refuses unknown ids and empty text", () => {
		expect(() => s.getLesson("k9-u01-l01")).toThrow(NotSaved)
		expect(() => s.editLesson(LESSON.id, { title: "  " })).toThrow(NotSaved)
		expect(() => s.editLesson(LESSON.id, { durationMin: 0 })).toThrow(NotSaved)
		expect(() => s.editLesson(LESSON.id, {})).toThrow(NotSaved)
	})

	test("adds worksheets after or instead of the course's printables, checked and drawn first", async () => {
		await expect(
			s.setWorksheets(LESSON.id, [{ kind: "letter-trace", letter: "dd", case: "both" }]),
		).rejects.toThrow(NotSaved)
		await expect(
			s.setWorksheets(LESSON.id, [{ kind: "count-circle", max: 5, picture: "not-a-picture" }]),
		).rejects.toThrow(/page 1/)
		await expect(s.setWorksheets(LESSON.id, [])).rejects.toThrow(/at least one page/)
		expect(s.edits().lessons).toEqual({})
		const pages = [
			{ kind: "count-circle", max: 5, picture: "dog" },
			{ kind: "letter-trace", letter: "d", case: "both", picture: "dog" },
		]
		expect(await s.setWorksheets(LESSON.id, pages, "replace", "dog week")).toStartWith("Saved.")
		const view = s.getLesson(LESSON.id) as {
			familyWorksheets: { says: string }[]
			coursePrintables: string[]
			family: { changed: string[] }
		}
		expect(view.familyWorksheets).toHaveLength(2)
		expect(view.familyWorksheets[1]!.says).toContain("Trace a letter")
		expect(view.coursePrintables).toEqual([])
		expect(view.family.changed).toEqual(["worksheets"])
		s.revert(LESSON.id, "worksheets")
		expect(fileOf(s).lessons[LESSON.id]).toBeUndefined()
	})

	test("adds manipulatives to a unit, and changes its title, theme and guide", async () => {
		expect(
			await s.setUnitPages(FIRST.id, [
				{ kind: "manipulative", item: "letter-tiles", letters: ["d", "o", "g"] },
			]),
		).toStartWith("Saved.")
		s.editUnit(FIRST.id, { title: "Dino Days", theme: "Dinosaurs" })
		s.setUnitGuideSection(FIRST.id, FIRST.guide[0]!.heading, "Dinosaurs all week.")
		const u = s.getUnit(FIRST.id) as {
			title: string
			theme: string
			guide: { markdown: string }[]
			familyManipulatives: unknown[]
			courseManipulatives: string[]
			family: { changed: string[] }
		}
		expect(u.title).toBe("Dino Days")
		expect(u.theme).toBe("Dinosaurs")
		expect(u.guide[0]!.markdown).toBe("Dinosaurs all week.")
		expect(u.familyManipulatives).toHaveLength(1)
		expect(u.courseManipulatives).toEqual(FIRST.manipulativePdfs)
		expect(u.family.changed).toEqual([
			"title",
			"theme",
			`guide section: ${FIRST.guide[0]!.heading}`,
			"pages",
		])
		expect((s.listUnits("k2") as { units: { title: string }[] }).units[0]!.title).toBe("Dino Days")
		expect(() => s.editUnit(FIRST.id, {})).toThrow(NotSaved)
		expect(() => s.setUnitGuideSection(FIRST.id, "No such section", null)).toThrow(NotSaved)
		s.revert(FIRST.id, FIRST.guide[0]!.heading)
		expect(fileOf(s).units[FIRST.id].guide).toBeUndefined()
		s.undo()
		expect(fileOf(s).units[FIRST.id].guide).toBeDefined()
	})

	test("rewords checks of lessons, units and levels, keeping ids and standards", () => {
		const c = WITH_CHECK.checks[0]!
		expect(() => s.setCheck(WITH_CHECK.id, "no-such-check", { prompt: "x" })).toThrow(
			/has no check/,
		)
		expect(() => s.setCheck(WITH_CHECK.id, c.id, {})).toThrow(NotSaved)
		s.setCheck(WITH_CHECK.id, c.id, {
			prompt: "Show three toy dinosaurs. Ask: how many?",
			ifEasy: "",
		})
		const lc = (
			s.getLesson(WITH_CHECK.id) as {
				checks: { id: string; prompt: string; standards: string[]; ifEasy?: string }[]
			}
		).checks[0]!
		expect(lc).toMatchObject({
			id: c.id,
			prompt: "Show three toy dinosaurs. Ask: how many?",
			standards: c.standards,
		})
		expect(lc.ifEasy).toBeUndefined()
		const uc = UNIT_WITH_CHECK.checks[0]!
		s.setCheck(UNIT_WITH_CHECK.id, uc.id, { lookFor: "Counts to three." })
		expect(
			(s.getUnit(UNIT_WITH_CHECK.id) as { checks: { lookFor: string }[] }).checks[0]!.lookFor,
		).toBe("Counts to three.")
		const rc = LEVEL_WITH_READINESS.readiness[0]!
		s.setCheck(LEVEL_WITH_READINESS.id, rc.id, { ifNotYet: "Try again next month." })
		expect(
			(s.getLevel(LEVEL_WITH_READINESS.id) as { readiness: { ifNotYet: string }[] }).readiness[0]!
				.ifNotYet,
		).toBe("Try again next month.")
		const all = applyFamily(COURSE, s.edits())
		expect(all.levels.find((l) => l.id === LEVEL_WITH_READINESS.id)!.readiness[0]!.ifNotYet).toBe(
			"Try again next month.",
		)
		s.revert(WITH_CHECK.id, c.id)
		expect(fileOf(s).lessons[WITH_CHECK.id]).toBeUndefined()
	})

	test("replaces a lesson's practice games with checked ones", () => {
		expect(() => s.setGames(LESSON.id, [])).toThrow(NotSaved)
		expect(() => s.setGames(LESSON.id, [{ kind: "count", max: 0 }])).toThrow(/game 1/)
		expect(() => s.setGames(LESSON.id, [{ kind: "fly" }])).toThrow(NotSaved)
		s.setGames(LESSON.id, [
			{ kind: "count", max: 5, picture: "dog" },
			{
				kind: "rhyme",
				pairs: [
					["cat", "hat"],
					["fox", "box"],
				],
			},
		])
		const games = (s.getLesson(LESSON.id) as { games: { game: { kind: string } }[] }).games
		expect(games.map((g) => g.game.kind)).toEqual(["count", "rhyme"])
		const grade = COURSE.levels.find((l) => l.id === "g1")?.units[0]?.lessons[0]
		if (grade)
			expect(s.setGames(grade.id, [{ kind: "add", within: 10 }])).toContain("in the grades")
	})

	test("puts moving games together from blocks, every style and every aim", () => {
		const { movingGame } = materialKinds() as { movingGame: typeof PLAY_BLOCKS }
		for (const { spec } of movingGame.styles)
			expect(s.setGames(LESSON.id, [{ ...spec, ask: { from: "lesson" } }])).toStartWith("Saved.")
		const mine = (rounds: object[], more: object = {}) => ({
			kind: "play",
			title: "Rex's game",
			you: "body",
			look: { hero: "my:rex", place: "meadow", decor: ["tree", "my:rex"] },
			ask: { from: "mine", rounds },
			...more,
		})
		const rounds = Object.entries(movingGame.aims).map(([aim, example]) => ({ aim, ...example }))
		expect(rounds.length).toBe(11)
		expect(s.setGames(LESSON.id, [mine(rounds)])).toStartWith("Saved.")
		expect(parseFamily(fileOf(s)).ok).toBe(true)
		const { games } = s.getLesson(LESSON.id) as { games: { says: string }[] }
		expect(games[0]!.says).toBe("Moving game: Rex's game")

		const refuse = (game: object, why: RegExp) =>
			expect(() => s.setGames(LESSON.id, [game])).toThrow(why)
		refuse(mine(rounds, { you: "hop" }), /"body"/)
		refuse(mine(rounds, { look: { hero: "my:nobody" } }), /no family picture "my:nobody"/)
		refuse(mine(rounds, { look: { hero: "zzz" } }), /no picture "zzz"/)
		refuse(
			mine([{ aim: "pick", say: "?", choices: [{ picture: "qqq" }, { text: "b" }], answer: 0 }]),
			/no picture "qqq"/,
		)
		refuse(mine([], { ask: { from: "lesson", lesson: "nope" } }), /no lesson "nope"/)
		const other = COURSE.levels.find((l) => l.id === "g3")!.units[0]!.lessons[0]!
		refuse(mine([], { ask: { from: "lesson", lesson: other.id } }), /same level/)
	})

	test("makes a course page over with the family's own questions and picture", async () => {
		const page = (picture: string) => ({
			kind: "questions",
			title: "Rex counts",
			items: [{ type: "problem", text: "How many teeth?", show: { picture }, answer: "8" }],
		})
		expect(s.setWorksheets(LESSON.id, [page("my:nobody")])).rejects.toThrow(/no family picture/)
		expect(s.setWorksheets(LESSON.id, [page("zzz")])).rejects.toThrow(/no picture "zzz"/)
		expect(await s.setWorksheets(LESSON.id, [page("dog")], "replace")).toStartWith("Saved.")
		const view = s.getLesson(LESSON.id, { pages: ["as written"] }) as {
			coursePages: object
			familyWorksheets: { says: string }[]
		}
		expect(view.coursePages).toEqual({ pages: ["as written"] })
		expect(view.familyWorksheets[0]!.says).toBe("Rex counts (1 question)")
	})

	test("gives a math lesson new problems for its own skill, with the seed kept", async () => {
		const lesson = COURSE.levels.flatMap((l) => l.units.flatMap((u) => u.lessons)).find(freshFor)!
		const { freshSkill } = s.getLesson(lesson.id) as { freshSkill: string }
		const page = { kind: "fresh", skill: freshSkill, step: 3, seed: 41 }
		await expect(s.setWorksheets(lesson.id, [{ ...page, skill: "nope" }])).rejects.toThrow(
			/no skill "nope"/,
		)
		await expect(s.setWorksheets(lesson.id, [{ ...page, seed: undefined }])).rejects.toThrow(/seed/)
		await expect(s.setWorksheets(lesson.id, [{ ...page, count: 13 }])).rejects.toThrow(/1 to 12/)
		expect(await s.setWorksheets(lesson.id, [page])).toStartWith("Saved.")
		expect(fileOf(s).lessons[lesson.id]!.worksheets!.pages).toEqual([page as PrintableSpec])
		const view = s.getLesson(lesson.id) as { familyWorksheets: { says: string }[] }
		expect(view.familyWorksheets[0]!.says).toEndWith(", harder (10 new problems)")
	})

	test("changes a level's guide, lists it, and undoes it", () => {
		s.setLevelGuideSection("k2", "Our week", "Dinosaurs on Mondays.")
		s.setLevelGuideSection("k2", K2.guide[0]!.heading, null)
		const level = s.getLevel("k2") as {
			guide: { heading: string }[]
			family: { changed: string[] }
		}
		expect(level.guide.at(-1)!.heading).toBe("Our week")
		expect(level.guide.map((g) => g.heading)).not.toContain(K2.guide[0]!.heading)
		expect(
			(s.levels() as { levels: { id: string; guideChangedByFamily: boolean }[] }).levels.find(
				(l) => l.id === "k2",
			)!.guideChangedByFamily,
		).toBe(true)
		expect(
			(s.changes() as { levels: { id: string; changed: string[] }[] }).levels[0]!.changed,
		).toHaveLength(2)
		s.undo()
		s.undo()
		expect(fileOf(s).levels?.k2).toBeUndefined()
		expect(() => s.revert("k2")).toThrow(NotSaved)
		expect(() => s.setLevelGuideSection("k9", "x", "y")).toThrow(NotSaved)
	})

	test("changes a week's story and ideas, keeps the rest, and goes back", () => {
		const idea = { title: "Ro", do: "Do it.", need: [], minutes: 10, learn: "Seeing." }
		const own = { art: idea, music: idea, body: idea }
		const word = {
			focus: "ar",
			say: "The a and r say ar.",
			read: ["car"],
			spell: ["car"],
			tricky: [],
			sentences: ["The car is far."],
		}
		const books = { level: "g1", together: [], alone: [], units: [] }
		const together = { weeks: [own, own], books, words: [word, word] }
		const story = { title: "Rex and the Car", text: "Rex sat in the car." }
		s.setWeek("g1", 2, { words: { story } }, together)
		s.setWeek("g1", 2, { words: { read: ["car", "star"] } }, together)
		s.setWeek("g1", 2, { art: { ...idea, title: "Draw Rex" } }, together)
		const week = s.getWeek("g1", 2, together) as {
			art: { title: string }
			music: { title: string }
			words: typeof word & { story: typeof story }
		}
		expect(week.words.story).toEqual(story)
		expect(week.words.read).toEqual(["car", "star"])
		expect(week.words.spell).toEqual(["car"])
		expect([week.art.title, week.music.title]).toEqual(["Draw Rex", "Ro"])
		expect(s.getWeek("g1", 1, together)).toMatchObject({ words: word, changed: [] })
		expect(parseFamily(JSON.stringify(fileOf(s))).ok).toBe(true)

		expect(() => s.setWeek("g1", 3, { art: idea }, together)).toThrow(NotSaved)
		expect(() => s.setWeek("g1", 1, {}, together)).toThrow(NotSaved)
		expect(() => s.setWeek("g1", 1, { words: { read: [] } }, together)).toThrow(NotSaved)
		expect(() => s.setWeek("g8", 1, { words: { story } }, { weeks: [own], books })).toThrow(
			NotSaved,
		)

		s.revert("g1", "week 2")
		expect(s.getWeek("g1", 2, together)).toMatchObject({ art: idea, words: word, changed: [] })
	})

	test("changes a week's math mix and book, by the week of the year", () => {
		const idea = { title: "Ro", do: "Do it.", need: [], minutes: 10, learn: "Seeing." }
		const own = { art: idea, music: idea, body: idea }
		const bookWeek = (read: string) => ({
			read,
			talk: [{ ask: "Why?", listen: "A reason." }],
			words: [{ word: "gale", means: "a strong wind" }],
			write: "Draft a page.",
		})
		const book = (title: string) => ({
			title,
			by: "A. Writer",
			year: 1900,
			why: "It is good.",
			piece: { ask: "Write a report.", good: ["Facts"] },
			weeks: [bookWeek(`${title} 1`)],
		})
		const problem = { ask: "What is 6 × 7?", answer: "42", from: "g3-m01-l01" }
		const together = {
			weeks: [own, own],
			books: { level: "g3", together: [], alone: [], units: [] },
			mix: [{ problems: [problem] }, { problems: [problem] }],
			reading: [book("First"), book("Second")],
		}
		const horses = { ...problem, ask: "6 horses eat 7 apples each. How many?" }
		const instead = { title: "Black Beauty", by: "Anna Sewell" }
		s.setWeek("g3", 2, { mix: { problems: [horses] }, book: { instead } }, together)
		expect(s.getWeek("g3", 2, together)).toMatchObject({
			mix: { problems: [horses] },
			book: { title: "Second", part: 1, week: { read: "Second 1", instead } },
			changed: ["mix", "book"],
		})
		expect(s.getWeek("g3", 1, together)).toMatchObject({
			mix: { problems: [problem] },
			changed: [],
		})
		expect(parseFamily(JSON.stringify(fileOf(s))).ok).toBe(true)
		expect(() => s.setWeek("g3", 1, { mix: { problems: [] } }, together)).toThrow(NotSaved)
		const { mix: _, ...without } = together
		expect(() => s.setWeek("g1", 1, { mix: { problems: [horses] } }, without)).toThrow(NotSaved)
	})

	test("lists the worksheet and game kinds, each with an example that saves", async () => {
		const kinds = materialKinds() as {
			worksheets: Record<string, { example: unknown }>
			games: Record<string, { example: unknown }>
			fields: { picture: string[] }
		}
		expect(Object.keys(kinds.worksheets).length).toBeGreaterThan(20)
		expect(kinds.fields.picture).toContain("dog")
		expect(
			await s.setWorksheets(
				LESSON.id,
				Object.values(kinds.worksheets)
					.slice(0, 20)
					.map((k) => k.example),
			),
		).toStartWith("Saved.")
		expect(
			s.setGames(
				LESSON.id,
				Object.values(kinds.games)
					.slice(0, 8)
					.map((k) => k.example),
			),
		).toStartWith("Saved.")
	}, 30_000)

	test("shows the family's own pictures, and only ones it has", () => {
		const screens = (picture: string) => [
			{ type: "show", say: "Look, it's Rex!", show: { picture } },
			{
				type: "choose",
				say: "Which is a dog?",
				options: [{ picture: "dog" }, { picture: "cat" }],
				answer: 0,
			},
			{ type: "done", say: "Bye!" },
		]
		expect(() => s.setScreens(LESSON.id, screens("my:max"))).toThrow(/my:max/)
		expect(s.setScreens(LESSON.id, screens("my:rex"))).toContain("Saved.")
		expect(familyPicturesIn(s.edits())).toEqual(["rex"])
	})

	test("a changed lesson's preview names the parts still in the course's words", () => {
		const still = () => /Still the course's own words and numbers: (.*)/.exec(s.preview(LESSON.id))
		expect(still()).toBeNull()
		s.editLesson(LESSON.id, { objective: "Your child hears dinosaur rhymes." })
		expect(still()![1]).toContain("screens")
		expect(still()![1]).not.toContain("objective,")
		const { id } = LESSON.checks[0]!
		expect(still()![1]).toContain(`check: ${id}`)
		s.setScreens(LESSON.id, [
			{
				type: "choose",
				say: "Which is a dog?",
				options: [{ picture: "dog" }, { picture: "cat" }],
				answer: 0,
			},
			{ type: "done", say: "Bye!" },
		])
		expect(still()![1]).not.toContain("screens")
	})

	test("says who changed what, and links to it in the app", () => {
		expect(s.editLesson(LESSON.id, { title: "Dino Rhymes" })).toContain(
			`https://playhouse.example/#/lesson/${LESSON.id}`,
		)
		expect((s.changes() as { recent: { by: string }[] }).recent[0]!.by).toBe("Test agent")
	})
})
