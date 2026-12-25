/**
 * What a parent's agent can do with the course, as plain functions over the course and the
 * family's file: lessons (words, screens, teacher's edition, checks, worksheets and games), units
 * (title, theme, guide, activities, checks and manipulatives) and levels (guide and readiness checks). The MCP tools (server.ts) are thin wrappers around these, so they're tested
 * without a transport.
 *
 * Every change is checked before it's saved, with the same rules the content build uses: screens
 * must match the course's screen schema and pass its screen checks (lib/screens.ts), worksheets and
 * games must match their spec schemas (specs.ts in @playhouse/curriculum) and worksheets must draw, and a
 * lesson keeps its id, level, unit, standards and skills; a check keeps its id and standards. Softer rules of the program (at least 3
 * scored screens, the five-part Questions to ask, no em dashes) come back as warnings: the family
 * decides. Each saved change is recorded with what it replaced, so it can be undone.
 */
import * as Schema from "effect/Schema"
import {
	applyFamily,
	ELEMENTARY_STANDARDS,
	MATH_PRACTICES,
	PROGRAM_CODES,
	STANDARDS,
	ColorSchema,
	describeSpec,
	editChecks,
	editLesson,
	editSections,
	GAME_KINDS,
	headingKey,
	isElementary,
	ManipulativeKindSchema,
	MODEL_TOOLS,
	modelProblem,
	MoodSchema,
	PatternKindSchema,
	pictureExists,
	PICTURE_NAMES,
	PLAY_BLOCKS,
	freshFor,
	PRINTABLE_KINDS,
	PrintableSpecSchema,
	problemsWith,
	ShapeSchema,
	type CheckEdit,
	type CheckItem,
	type Course,
	type CourseLesson,
	type CourseLevel,
	type CourseUnit,
	type FamilyEdits,
	type LessonEdit,
	type LessonSpec,
	type LevelEdit,
	type Together,
	type WeekEdit,
	applyFamilyToTogether,
	readingWeeks,
	weekKey,
	type Model,
	type PagesEdit,
	type PlaySpec,
	type PrintableSpec,
	type Screen,
	type TeacherSection,
	type UnitEdit,
} from "@playhouse/curriculum"
import { officialText } from "@playhouse/curriculum/official"
import { GameSpecSchema, ScreenSchema } from "@playhouse/curriculum/schema"
import {
	isSocratic,
	MIN_SCORED_SCREENS,
	scoredScreens,
	UNSCORED_SCREENS,
} from "@playhouse/content/coverage"
import { screenProblems } from "@playhouse/content/screens"
import type { EditStore, HistoryEntry, OwnerEdit } from "./store"

/** What a lesson's fields are called on the parent's list of changes. */
const PLAIN_FIELDS: Readonly<Record<string, string>> = {
	title: "the title",
	objective: "the goal",
	objectiveChild: "the goal in a child's words",
	parentIntro: "the introduction for you",
	durationMin: "how long it takes",
	sessions: "how many days it takes",
	materials: "what you need",
	manipulatives: "the things to handle",
	vocabulary: "the words to know",
}
const listed = (parts: readonly string[]): string =>
	parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`

/** The program's plain wording of a code, for agents that show it to a parent. */
const PARENT_WORDING = new Map(
	[...STANDARDS, ...ELEMENTARY_STANDARDS, ...MATH_PRACTICES, ...PROGRAM_CODES].map((s) => [
		s.code,
		s.text,
	]),
)

/** The longest a name (a title, a heading) and a note may be: they are shown on one line, and printed. */
const LONGEST = { name: 200, note: 500 } as const
const notTooLong = (what: string, words: string, most: number): string => {
	if (words.length > most)
		throw new NotSaved(`Keep the ${what} to ${most} letters or fewer: that is ${words.length}.`)
	return words
}

/** The most screens in one lesson. */
const MOST_SCREENS = 100

/** What a set of pages may hold before it is drawn. The course's longest is under a tenth of this. */
const PAGES_MOST = { letters: 100_000, word: 200 } as const
const holdsLongWord = (value: unknown): boolean =>
	typeof value === "string"
		? value.split(/\s/u).some((word) => word.length > PAGES_MOST.word)
		: value !== null && typeof value === "object" && Object.values(value).some(holdsLongWord)

/** A failed request: nothing was saved, and the message says why. */
export class NotSaved extends Error {}

/** The lesson fields a family can change with `editLesson` (screens and sections have their own calls). */
export interface LessonFields {
	title?: string | undefined
	objective?: string | undefined
	objectiveChild?: string | undefined
	durationMin?: number | undefined
	sessions?: number | undefined
	materials?: readonly string[] | undefined
	manipulatives?: readonly string[] | undefined
	vocabulary?: readonly string[] | undefined
	parentIntro?: string | undefined
}

/** The wording of a check a family can change; its id and standards stay as the course has them. */
export interface CheckFields {
	prompt?: string | undefined
	lookFor?: string | undefined
	ifNotYet?: string | undefined
	/** Empty to leave the "if it's easy" line out. */
	ifEasy?: string | undefined
}

const FIELD_NAMES = [
	"title",
	"objective",
	"objectiveChild",
	"durationMin",
	"sessions",
	"materials",
	"manipulatives",
	"vocabulary",
	"parentIntro",
	"screens",
	"sections",
	"checks",
	"worksheets",
	"games",
] as const
const UNIT_FIELDS = ["title", "theme", "guide", "activities", "checks", "pages"] as const
/** The parts of a week, as a change names them. */
const WEEK_PARTS: Readonly<Record<string, string>> = {
	art: "the art",
	music: "the music",
	body: "the moving idea",
	words: "word work",
	mix: "the math mix",
	book: "the book talk",
}
const LEVEL_FIELDS = ["guide", "readiness", "weeks"] as const
/** Fields that hold one change per heading or check id, and what each is called. */
const LESSON_RECORDS = { sections: "section", checks: "check" } as const
const UNIT_RECORDS = { guide: "guide section", activities: "activity", checks: "check" } as const
const LEVEL_RECORDS = {
	guide: "guide section",
	readiness: "readiness check",
	weeks: "week",
} as const

const decodeScreen = Schema.decodeUnknownExit(ScreenSchema, {
	errors: "all",
	onExcessProperty: "error",
})
const decodePage = Schema.decodeUnknownExit(PrintableSpecSchema, {
	errors: "all",
	onExcessProperty: "error",
})
const decodeGame = Schema.decodeUnknownExit(GameSpecSchema, {
	errors: "all",
	onExcessProperty: "error",
})

/** What a schema found wrong, without the names of the classes that carry it. */
const wrongIn = (cause: unknown): string =>
	String(cause).replace(/^Cause\(\[Fail\(SchemaError\(([\s\S]*)\)\)\]\)$/u, "$1")

/** Decode a list of specs, or refuse the whole list with every problem. */
function decodeAll<T>(
	items: readonly unknown[],
	decode: (u: unknown) => { _tag: string },
	what: string,
	help: string,
): T[] {
	const out: T[] = []
	const errors: string[] = []
	items.forEach((raw, i) => {
		const exit = decode(raw) as { _tag: "Success"; value: T } | { _tag: "Failure"; cause: unknown }
		if (exit._tag === "Failure") errors.push(`${what} ${i + 1}: ${wrongIn(exit.cause)}`)
		else out.push(exit.value)
	})
	if (errors.length) throw new NotSaved(`Not saved:\n- ${errors.join("\n- ")}\n${help}`)
	return out
}

export const MATERIAL_PARTS = ["worksheets", "games", "mathTools"] as const
/** The worksheet kinds and game kinds a family can add, each with an example, and the words their fields take. */
export function materialKinds(only?: (typeof MATERIAL_PARTS)[number]): object {
	const literals = (s: { literals: readonly string[] }) => s.literals
	const wanted = (part: typeof only) => only === undefined || only === part
	return {
		...(wanted("worksheets") ? { worksheets: PRINTABLE_KINDS } : {}),
		...(wanted("games") ? { movingGame: PLAY_BLOCKS, games: GAME_KINDS } : {}),
		...(wanted("mathTools") ? { mathTools: MODEL_TOOLS } : {}),
		fields: {
			picture: PICTURE_NAMES,
			color: literals(ColorSchema),
			shape: literals(ShapeSchema),
			mood: literals(MoodSchema),
			pattern: literals(PatternKindSchema),
			manipulativeItem: literals(ManipulativeKindSchema),
		},
		rules:
			'Give each worksheet or game as one object with its kind and that kind\'s fields, like the examples. To change one of the course\'s own pages, read coursePages in get_lesson and write it again as kind "questions". A picture for a letter should start with that letter\'s sound. A "show", a choice, a bin and a thing in a game are all the same: one of picture, numeral, text, letter, dots, shape or model (a math tool). A family picture ("my:rex") works in questions pages, screens and moving games. Worksheets print from the lesson\'s page in the app; games replace the app\'s own practice games for that lesson, and the ready moving games stay.',
	}
}

export interface SessionOptions {
	readonly store: EditStore
	/** The course: each level the call touches in full, the others as the outline has them. */
	readonly course: Course
	/** Where the app is, for the links the agent shows. */
	readonly appUrl: string
	/** Who is making changes: an agent's name, or null for the parent in the app. */
	readonly by: string | null
	/** Draws worksheet pages, failing in words when one can't be drawn. */
	readonly draw: (
		level: CourseLesson["level"],
		id: string,
		pages: PrintableSpec[],
	) => Promise<unknown>
	/** The family's own pictures' names, so a screen that shows one that isn't there is refused. */
	readonly pictures?: ReadonlySet<string> | undefined
	readonly now?: (() => Date) | undefined
}

export class FamilySession {
	private readonly lessons = new Map<string, CourseLesson>()
	private readonly units = new Map<string, CourseUnit>()
	private readonly levelsById = new Map<string, CourseLevel>()
	private readonly course: Course

	constructor(private readonly options: SessionOptions) {
		this.course = options.course
		for (const level of this.course.levels) {
			this.levelsById.set(level.id, level)
			for (const u of level.units) {
				this.units.set(u.id, u)
				for (const l of u.lessons) this.lessons.set(l.id, l)
			}
		}
	}

	private now(): Date {
		return this.options.now?.() ?? new Date()
	}

	private link(kind: "lesson" | "unit" | "level", id: string): string {
		return `${this.options.appUrl}/#/${kind}/${id}`
	}

	// ---- reading

	edits(): FamilyEdits {
		return this.options.store.read()
	}

	private lesson(id: string): CourseLesson {
		const l = this.lessons.get(id.trim())
		if (!l) throw new NotSaved(`There is no lesson "${id}". Use list_lessons to find its id.`)
		return l
	}

	private unit(id: string): CourseUnit {
		const u = this.units.get(id.trim())
		if (!u) throw new NotSaved(`There is no unit "${id}". Use list_units to find its id.`)
		return u
	}

	private level(id: string): CourseLevel {
		const l = this.levelsById.get(id.trim().toLowerCase())
		if (!l)
			throw new NotSaved(
				`There is no level "${id}". Levels: ${this.course.levels.map((x) => x.id).join(", ")}.`,
			)
		return l
	}

	/** Every level, with its units' and lessons' counts and how many lessons the family changed. */
	levels(): object {
		const edits = this.edits()
		return {
			levels: this.course.levels.map((l) => {
				const lessons = l.units.flatMap((u) => u.lessons)
				return {
					id: l.id,
					name: l.name,
					ages: l.ages,
					units: l.units.length,
					lessons: lessons.length,
					changedByFamily: lessons.filter((x) => edits.lessons[x.id]).length,
					unitsChangedByFamily: l.units.filter((u) => edits.units[u.id]).length,
					guideChangedByFamily: Boolean(edits.levels?.[l.id]),
				}
			}),
		}
	}

	/** A level's units, in order. */
	listUnits(level: string): object {
		const lv = this.level(level)
		const edits = this.edits()
		return {
			level: lv.id,
			units: [...lv.units]
				.sort((a, b) => a.number - b.number)
				.map((u) => ({
					id: u.id,
					number: u.number,
					title: edits.units[u.id]?.title ?? u.title,
					theme: edits.units[u.id]?.theme ?? u.theme,
					lessons: u.lessons.length,
					activities: u.activities.length,
					changedByFamily: Boolean(edits.units[u.id]) || u.lessons.some((l) => edits.lessons[l.id]),
				})),
		}
	}

	/** Lessons by level, unit or words in the title, goal or standards, in teaching order. */
	listLessons(options: {
		level?: string | undefined
		unit?: string | undefined
		search?: string | undefined
		anywhere?: string | undefined
	}): object {
		const edits = this.edits()
		const course = applyFamily(this.course, edits)
		const inLevel = options.level?.trim() ? this.level(options.level).id : undefined
		const inUnit = options.unit?.trim() ? this.unit(options.unit).id : undefined
		const words = [
			...new Set((options.search ?? "").slice(0, 200).toLowerCase().split(/\s+/).filter(Boolean)),
		]
		const phrase = options.anywhere?.trim().toLowerCase()
		if (phrase === "") throw new NotSaved("Give a word or a phrase to look for.")
		if (phrase !== undefined && inLevel === undefined && inUnit === undefined)
			throw new NotSaved("To look anywhere in the lessons, give a level or a unit too.")
		const out: object[] = []
		for (const level of course.levels) {
			if (inLevel !== undefined && level.id !== inLevel) continue
			for (const u of [...level.units].sort((a, b) => a.number - b.number)) {
				if (inUnit !== undefined && u.id !== inUnit) continue
				for (const l of [...u.lessons].sort(
					(a, b) => (a.week ?? 0) - (b.week ?? 0) || a.order - b.order,
				)) {
					const hay =
						`${l.id} ${l.title} ${l.objective} ${l.standards.join(" ")} ${u.title}`.toLowerCase()
					if (words.some((w) => !hay.includes(w))) continue
					if (phrase !== undefined && !JSON.stringify(l).toLowerCase().includes(phrase)) continue
					out.push({
						id: l.id,
						unit: u.id,
						week: l.week,
						order: l.order,
						title: l.title,
						strand: l.strand,
						standards: l.standards,
						changedByFamily: Boolean(edits.lessons[l.id]),
					})
				}
			}
		}
		const LIMIT = 200
		return {
			count: out.length,
			lessons: out.slice(0, LIMIT),
			more: out.length > LIMIT ? out.length - LIMIT : undefined,
		}
	}

	/** One lesson as the family sees it, with what they changed and the course's own values for those fields. */
	getLesson(id: string, coursePages?: unknown): object {
		const base = this.lesson(id)
		const edit = this.edits().lessons[base.id]
		const l = editLesson(base, edit)
		const unit = this.units.get(l.unitId)
		return {
			id: l.id,
			level: l.level,
			unit: { id: l.unitId, title: unit?.title },
			week: l.week,
			order: l.order,
			title: l.title,
			strand: l.strand,
			standards: l.standards,
			standardsWording: l.standards.map((code) => ({
				code,
				parent: PARENT_WORDING.get(code),
				official: officialText(code),
			})),
			objective: l.objective,
			objectiveChild: l.objectiveChild,
			durationMin: l.durationMin,
			sessions: l.sessions,
			materials: l.materials,
			manipulatives: l.manipulatives,
			vocabulary: l.vocabulary,
			coursePrintables: l.printablePdfs,
			coursePages,
			// the skill for a "fresh" worksheet, when the app can make new problems for this lesson
			freshSkill: freshFor(l)?.id,
			familyWorksheets: l.pages?.map((p) => ({ page: p, says: describeSpec(p) })),
			games: l.games
				? l.games.map((g) => ({ game: g, says: describeSpec(g) }))
				: "The app makes this lesson's practice games from its standards and screens. set_games puts the family's own in their place.",
			interactive: l.interactive && {
				screenMin: l.interactive.screenMin,
				parentIntro: l.interactive.parentIntro,
				screens: l.interactive.screens,
			},
			teacherEdition: l.teacherEdition,
			checks: l.checks,
			locked:
				"id, level, unit, standards, skills and prerequisites stay as the course has them; a check keeps its id and standards",
			family: edit
				? { changed: changedFields(edit), note: edit.note, updatedAt: edit.updatedAt }
				: undefined,
			courseValues: edit ? courseValues(base, edit) : undefined,
			app: this.link("lesson", l.id),
		}
	}

	/** A unit as the family sees it: lessons, guide, hands-on activities, checks and manipulatives. */
	getUnit(id: string): object {
		const base = this.unit(id)
		const edits = this.edits()
		const ue = edits.units[base.id]
		const u = applyFamily(
			{ generatedAt: "", levels: [{ ...this.level(base.level), units: [base] }] },
			edits,
		).levels[0]!.units[0]!
		return {
			id: u.id,
			level: u.level,
			number: u.number,
			title: u.title,
			theme: u.theme,
			weeks: u.weeks,
			lessons: u.lessons.map((l) => ({
				id: l.id,
				title: l.title,
				changedByFamily: Boolean(edits.lessons[l.id]),
			})),
			guide: u.guide,
			activities: u.activities,
			checks: u.checks,
			words: u.words,
			courseManipulatives: u.manipulativePdfs,
			familyManipulatives: u.pages?.map((p) => ({ page: p, says: describeSpec(p) })),
			family: ue
				? {
						changed: changedOf(ue, UNIT_FIELDS, UNIT_RECORDS),
						note: ue.note,
						updatedAt: ue.updatedAt,
					}
				: undefined,
		}
	}

	/** A level as the family sees it: its guide for the grown-up and its readiness checks. */
	getLevel(id: string): object {
		const base = this.level(id)
		const edits = this.edits()
		const le = edits.levels?.[base.id]
		const guide = le?.guide ? editSections(base.guide, le.guide) : base.guide
		const readiness = le?.readiness ? editChecks(base.readiness, le.readiness) : base.readiness
		return {
			id: base.id,
			name: base.name,
			ages: base.ages,
			summary: base.summary,
			units: base.units.length,
			guide,
			readiness,
			family: le
				? {
						changed: changedOf(le, LEVEL_FIELDS, LEVEL_RECORDS),
						note: le.note,
						updatedAt: le.updatedAt,
					}
				: undefined,
		}
	}

	/** The lesson as the grown-up and the child will see it, with any problems and warnings. */
	preview(id: string): string {
		const base = this.lesson(id)
		const edit = this.edits().lessons[base.id]
		const l = editLesson(base, edit)
		const { problems, warnings } = checkLesson(l, base)
		return renderPreview(l, {
			problems,
			warnings,
			changed: edit ? changedFields(edit) : [],
			untouched: edit ? courseParts(l, edit) : [],
			link: this.link("lesson", l.id),
		})
	}

	/** Everything the family changed, newest first, and the last few saved changes. */
	changes(): object {
		const edits = this.edits()
		return {
			lessons: Object.entries(edits.lessons).map(([id, e]) => ({
				id,
				title: this.lessons.get(id)
					? editLesson(this.lessons.get(id)!, e).title
					: "(not in the course any more)",
				changed: changedFields(e),
				note: e.note,
				updatedAt: e.updatedAt,
			})),
			units: Object.entries(edits.units).map(([id, e]) => ({
				id,
				title: e.title ?? this.units.get(id)?.title ?? "(not in the course any more)",
				changed: changedOf(e, UNIT_FIELDS, UNIT_RECORDS),
				note: e.note,
				updatedAt: e.updatedAt,
			})),
			levels: Object.entries(edits.levels ?? {}).map(([id, e]) => ({
				id,
				name: this.levelsById.get(id)?.name ?? "(not in the course any more)",
				changed: changedOf(e, LEVEL_FIELDS, LEVEL_RECORDS),
				note: e.note,
				updatedAt: e.updatedAt,
			})),
			recent: this.options.store
				.recent(30)
				.map((h) => ({ at: h.at, summary: h.summary, by: h.by ?? "the parent" })),
		}
	}

	// ---- changing

	editLesson(id: string, fields: LessonFields, note?: string): string {
		const base = this.lesson(id)
		const next: LessonEdit = {}
		for (const key of ["title", "objective", "objectiveChild", "parentIntro"] as const) {
			const v = fields[key]
			if (v === undefined) continue
			if (!v.trim())
				throw new NotSaved(`${key} can't be empty. To go back to the course's ${key}, use revert.`)
			next[key] = key === "title" ? notTooLong(key, v.trim(), LONGEST.name) : v.trim()
		}
		if (fields.durationMin !== undefined) {
			if (
				!Number.isInteger(fields.durationMin) ||
				fields.durationMin < 1 ||
				fields.durationMin > 120
			)
				throw new NotSaved("durationMin must be a whole number of minutes, from 1 to 120.")
			next.durationMin = fields.durationMin
		}
		if (fields.sessions !== undefined) {
			if (!Number.isInteger(fields.sessions) || fields.sessions < 1 || fields.sessions > 10)
				throw new NotSaved("sessions must be a whole number from 1 to 10.")
			next.sessions = fields.sessions
		}
		for (const key of ["materials", "manipulatives", "vocabulary"] as const) {
			const v = fields[key]
			if (v === undefined) continue
			next[key] = v.map((s) => s.trim()).filter(Boolean)
		}
		if (Object.keys(next).length === 0)
			throw new NotSaved("Nothing to change: give at least one field.")
		const out = this.saveLesson(
			base,
			(e) => ({ ...e, ...next }),
			`Changed ${listed(Object.keys(next).map((key) => PLAIN_FIELDS[key] ?? key))} of ${base.id}`,
			note,
		)
		return next.objective === undefined ? out : `${out}\n${mustTeach(base)}`
	}

	setScreens(id: string, screens: readonly unknown[], note?: string): string {
		const base = this.lesson(id)
		if (screens.length === 0)
			throw new NotSaved(
				"A lesson needs at least one screen. To go back to the course's screens, use revert.",
			)
		if (screens.length > MOST_SCREENS)
			throw new NotSaved(
				`At most ${MOST_SCREENS} screens for one lesson: a child has had enough by then.`,
			)
		const decoded: Screen[] = []
		const errors: string[] = []
		screens.forEach((raw, i) => {
			const exit = decodeScreen(raw)
			if (exit._tag === "Failure") {
				errors.push(`screen ${i + 1}: ${wrongIn(exit.cause)}`)
				return
			}
			const s = exit.value as Screen
			const p = [...screenProblems(s), ...unanswerable(s), ...this.missingPictures(s)]
			if (p.length) errors.push(`screen ${i + 1} (${s.type}): ${p.join("; ")}`)
			decoded.push(s)
		})
		if (errors.length)
			throw new NotSaved(
				`These screens weren't saved:\n- ${errors.join("\n- ")}\nget_screen_types lists every type and its fields.`,
			)
		const course = askingScreens(base.interactive?.screens ?? [])
		const own = askingScreens(decoded)
		if (own.length === 0 && course.length > 0)
			throw new NotSaved(
				`These screens weren't saved: none of them asks your child anything, so the lesson can't teach or show the skill. The course's ask ${course.length}. Keep at least one question (choose, sort, order, count, equation...).`,
			)
		const out = this.saveLesson(
			base,
			(e) => ({ ...e, screens: decoded }),
			`Replaced the screens of ${base.id} (${decoded.length})`,
			note,
		)
		return `${out}\n${mustTeach(base)}\n${comparedWith(base, course, own)}`
	}

	/** Family pictures a screen names ("my:rex") that the family doesn't have. */
	private missingPictures(shown: unknown): string[] {
		return [...new Set(familyPicturesIn(shown))]
			.filter((name) => !this.options.pictures?.has(name))
			.map(
				(name) => `there is no family picture "${PICTURE_PREFIX}${name}": add it with add_picture`,
			)
	}

	setSection(id: string, heading: string, markdown: string | null, note?: string): string {
		const base = this.lesson(id)
		const h = sectionHeading(heading)
		if (markdown !== null && !markdown.trim())
			throw new NotSaved(
				"The section's text is empty. To leave the section out, pass remove: true.",
			)
		const has = base.teacherEdition.some((s) => headingKey(s.heading) === headingKey(h))
		const verb = markdown === null ? "Left out" : has ? "Rewrote" : "Added"
		return this.saveLesson(
			base,
			(e) => ({
				...e,
				sections: { ...withoutKey(e.sections, h), [h]: markdown === null ? null : markdown.trim() },
			}),
			`${verb} the "${h}" section of ${base.id}`,
			note,
		)
	}

	/** Rewrites a check's wording: a lesson's, a unit's, or a level's readiness check (by the lesson, unit or level id). */
	setCheck(ownerId: string, checkId: string, fields: CheckFields, note?: string): string {
		const key = ownerId.trim()
		const edit: CheckEdit = {}
		for (const f of ["prompt", "lookFor", "ifNotYet"] as const) {
			const v = fields[f]
			if (v === undefined) continue
			if (!v.trim())
				throw new NotSaved(
					`${f} can't be empty. To go back to the course's wording, use revert with the check's id.`,
				)
			edit[f] = v.trim()
		}
		if (fields.ifEasy !== undefined)
			edit.ifEasy = fields.ifEasy.trim() ? fields.ifEasy.trim() : null
		if (Object.keys(edit).length === 0)
			throw new NotSaved("Nothing to change: give prompt, lookFor, ifNotYet or ifEasy.")
		const cid = checkId.trim()
		const find = (items: CheckItem[], where: string) => {
			if (!items.some((c) => c.id === cid))
				throw new NotSaved(
					`${where} has no check "${cid}". Its checks: ${items.map((c) => c.id).join(", ") || "none"}.`,
				)
		}
		const merge = (had: Record<string, CheckEdit> | undefined) => ({
			...had,
			[cid]: { ...had?.[cid], ...edit },
		})
		const summary = (where: string) => `Reworded check ${cid} of ${where}`
		if (this.lessons.has(key)) {
			const base = this.lesson(key)
			find(base.checks, `Lesson ${base.id}`)
			return this.saveLesson(
				base,
				(e) => ({ ...e, checks: merge(e.checks) }),
				summary(base.id),
				note,
			)
		}
		if (this.units.has(key)) {
			const base = this.unit(key)
			find(base.checks, `Unit ${base.id}`)
			return this.saveUnit(base, (e) => ({ ...e, checks: merge(e.checks) }), summary(base.id), note)
		}
		const level = this.level(key)
		find(level.readiness, `Level ${level.id}'s readiness check`)
		return this.saveLevel(
			level,
			(e) => ({ ...e, readiness: merge(e.readiness) }),
			summary(`${level.id}'s readiness check`),
			note,
		)
	}

	/** The family's own worksheets for a lesson, after or instead of the course's printables. */
	async setWorksheets(
		id: string,
		pages: readonly unknown[],
		coursePages: PagesEdit["coursePages"] = "keep",
		note?: string,
	): Promise<string> {
		const base = this.lesson(id)
		const decoded = await this.drawablePages(base.level, base.id, pages, coursePages)
		const what = decoded.length
			? `${decoded.length} worksheet ${decoded.length === 1 ? "page" : "pages"}`
			: "no worksheets"
		const summary = `Set ${what} for ${base.id}${coursePages === "replace" ? ", in place of the course's printables" : ""}`
		const out = this.saveLesson(
			base,
			(e) => ({ ...e, worksheets: { pages: decoded, coursePages } }),
			summary,
			note,
		)
		return [
			out,
			"The parent can print them from the page in the app.",
			...guideStillSays(base, this.edits().lessons[base.id], coursePages),
			...(decoded.length > 0 ? [mustTeach(base), WORK_IT_OUT] : []),
		].join("\n")
	}

	/** The family's own manipulatives for a unit, after or instead of the course's. */
	async setUnitPages(
		id: string,
		pages: readonly unknown[],
		coursePages: PagesEdit["coursePages"] = "keep",
		note?: string,
	): Promise<string> {
		const base = this.unit(id)
		const decoded = await this.drawablePages(base.level, base.id, pages, coursePages)
		const what = decoded.length
			? `${decoded.length} manipulative ${decoded.length === 1 ? "page" : "pages"}`
			: "no manipulatives"
		const summary = `Set ${what} for ${base.id}${coursePages === "replace" ? ", in place of the course's" : ""}`
		const out = this.saveUnit(
			base,
			(e) => ({ ...e, pages: { pages: decoded, coursePages } }),
			summary,
			note,
		)
		return `${out}\nThe parent can print them from the page in the app.`
	}

	/** The family's own practice games for a lesson, in place of the ones the app makes. */
	setGames(id: string, games: readonly unknown[], note?: string): string {
		const base = this.lesson(id)
		if (games.length === 0)
			throw new NotSaved(
				'Give at least one game. To go back to the app\'s games, use revert with "games".',
			)
		if (games.length > 8) throw new NotSaved("At most 8 games for one lesson.")
		const decoded = decodeAll<LessonSpec | PlaySpec>(
			games,
			decodeGame,
			"game",
			"get_material_kinds lists every game kind with an example.",
		)
		const wrong = decoded.flatMap((game, i) =>
			game.kind === "play"
				? [
						...problemsWith(game),
						...this.missingPictures(game),
						...undrawable(game),
						...this.askedElsewhere(game, base),
					].map((problem) => `game ${i + 1}: ${problem}`)
				: [],
		)
		if (wrong.length)
			throw new NotSaved(
				`Not saved:\n- ${wrong.join("\n- ")}\nget_material_kinds says what each block of a moving game takes.`,
			)
		const out = this.saveLesson(
			base,
			(e) => ({ ...e, games: decoded }),
			`Set ${decoded.length} practice ${decoded.length === 1 ? "game" : "games"} for ${base.id}`,
			note,
		)
		const grade =
			isElementary(base.level) && decoded.some((game) => game.kind !== "play")
				? "\nNote: in the grades the app's own games use the lesson's facts and words; these take their place for this lesson."
				: ""
		return `${out}${grade}\n${mustTeach(base)}\n${WORK_IT_OUT}`
	}

	/** A game can ask another lesson's questions, of the same level (the app holds one level at a time). */
	private askedElsewhere(game: PlaySpec, base: CourseLesson): string[] {
		const from = game.ask.from === "lesson" ? game.ask.lesson : undefined
		if (from === undefined || from === base.id) return []
		const other = this.lessons.get(from)
		if (!other) return [`there is no lesson "${from}" to ask from`]
		return other.level === base.level
			? []
			: [`it can only ask from a lesson of the same level, and ${from} is in another`]
	}

	setActivity(unitId: string, heading: string, markdown: string | null, note?: string): string {
		const base = this.unit(unitId)
		const h = sectionHeading(heading, "Give the activity's heading (its name).")
		if (markdown !== null && !markdown.trim())
			throw new NotSaved("The activity's text is empty. To leave it out, pass remove: true.")
		const has = base.activities.some((s) => headingKey(s.heading) === headingKey(h))
		if (markdown === null && !has && !hasKey(this.edits().units[base.id]?.activities, h))
			throw new NotSaved(
				`Unit ${base.id} has no activity called "${h}". Activities: ${base.activities.map((a) => a.heading).join("; ")}.`,
			)
		const verb = markdown === null ? "Left out" : has ? "Rewrote" : "Added"
		return this.saveUnit(
			base,
			(e) => ({
				...e,
				activities: {
					...withoutKey(e.activities, h),
					[h]: markdown === null ? null : markdown.trim(),
				},
			}),
			`${verb} the activity "${h}" in ${base.id}`,
			note,
		)
	}

	/** Changes a unit's title or theme. */
	editUnit(
		unitId: string,
		fields: { title?: string | undefined; theme?: string | undefined },
		note?: string,
	): string {
		const base = this.unit(unitId)
		const next: UnitEdit = {}
		for (const key of ["title", "theme"] as const) {
			const v = fields[key]
			if (v === undefined) continue
			if (!v.trim())
				throw new NotSaved(`${key} can't be empty. To go back to the course's ${key}, use revert.`)
			next[key] = notTooLong(key, v.trim(), LONGEST.name)
		}
		if (Object.keys(next).length === 0)
			throw new NotSaved("Nothing to change: give title or theme.")
		return this.saveUnit(
			base,
			(e) => ({ ...e, ...next }),
			`Changed ${Object.keys(next).join(" and ")} of ${base.id}`,
			note,
		)
	}

	/** Rewrites, adds or leaves out a section of a unit's guide for the grown-up. */
	setUnitGuideSection(
		unitId: string,
		heading: string,
		markdown: string | null,
		note?: string,
	): string {
		const base = this.unit(unitId)
		const h = sectionHeading(heading)
		const verb = this.sectionVerb(
			base.guide,
			this.edits().units[base.id]?.guide,
			h,
			markdown,
			`Unit ${base.id}'s guide`,
		)
		return this.saveUnit(
			base,
			(e) => ({
				...e,
				guide: { ...withoutKey(e.guide, h), [h]: markdown === null ? null : markdown.trim() },
			}),
			`${verb} the "${h}" section of ${base.id}'s guide`,
			note,
		)
	}

	/** Rewrites, adds or leaves out a section of a level's guide for the grown-up. */
	setLevelGuideSection(
		levelId: string,
		heading: string,
		markdown: string | null,
		note?: string,
	): string {
		const level = this.level(levelId)
		const h = sectionHeading(heading)
		const verb = this.sectionVerb(
			level.guide,
			this.edits().levels?.[level.id]?.guide,
			h,
			markdown,
			`Level ${level.id}'s guide`,
		)
		return this.saveLevel(
			level,
			(e) => ({
				...e,
				guide: { ...withoutKey(e.guide, h), [h]: markdown === null ? null : markdown.trim() },
			}),
			`${verb} the "${h}" section of ${level.id}'s guide`,
			note,
		)
	}

	/** One week of art, music, moving and word work as the family has it. */
	getWeek(levelId: string, week: number, course: Together | undefined): object {
		const level = this.level(levelId)
		const has = this.checkedWeek(level, week, course)
		const mine = applyFamilyToTogether(has, level.id, this.edits())
		const words = mine.words?.[week - 1]
		const reading = readingWeeks(mine.reading ?? [])[week - 1]
		return {
			level: level.id,
			week,
			...mine.weeks[week - 1],
			...(words ? { words } : {}),
			...(mine.mix?.[week - 1] ? { mix: mine.mix[week - 1] } : {}),
			...(reading
				? {
						book: {
							title: reading.book.title,
							by: reading.book.by,
							part: reading.part,
							of: reading.book.weeks.length,
							longPiece: reading.book.piece.ask,
							week: reading.week,
						},
					}
				: {}),
			changed: Object.keys(this.edits().levels?.[level.id]?.weeks?.[weekKey(week)] ?? {}),
		}
	}

	/** The family's own ideas or words for a week. Word work's fields are changed one by one. */
	setWeek(
		levelId: string,
		week: number,
		given: WeekEdit,
		course: Together | undefined,
		note?: string,
	): string {
		const level = this.level(levelId)
		const has = this.checkedWeek(level, week, course)
		const fields = Object.entries(given).filter(([, value]) => value !== undefined)
		if (fields.length === 0) throw new NotSaved("Give art, music, body, words, mix or book.")
		if (given.words && !has.words) throw new NotSaved(`${level.name} has no word work.`)
		if (given.mix && !has.mix) throw new NotSaved(`${level.name} has no weekly math mix.`)
		if (given.mix?.problems.length === 0) throw new NotSaved("Give at least one problem.")
		if (given.book && !has.reading) throw new NotSaved(`${level.name} has no whole books.`)
		for (const [field, list] of Object.entries(given.words ?? {}))
			if (Array.isArray(list) && list.length === 0 && !["tricky", "chain", "more"].includes(field))
				throw new NotSaved(`Give at least one of words.${field}.`)
		return this.saveLevel(
			level,
			(e) => {
				const before = e.weeks?.[weekKey(week)]
				const next: WeekEdit = {
					...before,
					...Object.fromEntries(fields),
					...(given.words ? { words: { ...before?.words, ...given.words } } : {}),
					...(given.book ? { book: { ...before?.book, ...given.book } } : {}),
				}
				return { ...e, weeks: { ...e.weeks, [weekKey(week)]: next } }
			},
			`Changed ${fields.map(([name]) => WEEK_PARTS[name] ?? name).join(" and ")} in week ${week} of ${level.id}`,
			note,
		)
	}

	private checkedWeek(level: CourseLevel, week: number, course: Together | undefined): Together {
		if (!course) throw new NotSaved(`${level.name}'s weeks couldn't be read. Try again.`)
		if (!Number.isInteger(week) || week < 1 || week > course.weeks.length)
			throw new NotSaved(`Weeks go from 1 to ${course.weeks.length}.`)
		return course
	}

	/** Takes back the family's edit to a lesson, unit or level: all of it, or one field, section, activity or check. */
	revert(id: string, what?: string): string {
		const key = id.trim()
		const edits = this.edits()
		// what a family changed can be put back even when the course no longer has it
		if (this.units.has(key) || edits.units[key]) {
			const before = edits.units[key]
			if (!before) throw new NotSaved(`The family hasn't changed unit ${key}.`)
			const r = what
				? revertPart(before, what, UNIT_FIELDS, UNIT_RECORDS, `unit ${key}`)
				: { next: undefined, label: "changes" }
			const summary = `Put back the course's ${r.label} in ${key}`
			this.save(r.next ?? null, { kind: "unit", id: key, summary, before })
			return `Saved. ${summary}.`
		}
		if (this.levelsById.has(key.toLowerCase()) && !this.lessons.has(key)) {
			const lid = key.toLowerCase()
			const before = edits.levels?.[lid]
			if (!before) throw new NotSaved(`The family hasn't changed level ${lid}.`)
			const r = what
				? revertPart(before, what, LEVEL_FIELDS, LEVEL_RECORDS, `level ${lid}`)
				: { next: undefined, label: "guide and readiness check" }
			const summary = `Put back the course's ${r.label} in ${lid}`
			this.save(r.next ?? null, { kind: "level", id: lid, summary, before })
			return `Saved. ${summary}.`
		}
		const before = edits.lessons[key]
		if (!before) throw new NotSaved(`The family hasn't changed lesson ${this.lesson(key).id}.`)
		const r = what
			? revertPart(before, what, FIELD_NAMES, LESSON_RECORDS, `lesson ${key}`)
			: { next: undefined, label: "lesson" }
		const summary = what
			? `Put back the course's ${r.label} in ${key}`
			: `Put back the course's version of ${key}`
		this.save(r.next ?? null, { kind: "lesson", id: key, summary, before })
		return `Saved. ${summary}.`
	}

	/** Undoes the last saved change. */
	undo(seen?: string): string {
		const newest = this.options.store.recent(1)[0]
		if (seen !== undefined && newest !== undefined && newest.at !== seen)
			throw new NotSaved(
				"Something was changed after this page was opened, so nothing was undone. Look at the newest changes first.",
			)
		const last = this.options.store.undo()
		if (last === null) throw new NotSaved("There is nothing to undo.")
		const [next] = this.options.store.recent(1)
		return [
			`Undid: ${last.summary}.`,
			next === undefined
				? "Nothing else is left to undo."
				: `The change before it, by ${next.by ?? "the parent"} at ${next.at}: ${next.summary}. If the parent meant that one too, call undo again.`,
		].join("\n")
	}

	// ---- saving

	private sectionVerb(
		sections: TeacherSection[],
		edited: Record<string, string | null> | undefined,
		h: string,
		markdown: string | null,
		where: string,
	): string {
		if (markdown !== null && !markdown.trim())
			throw new NotSaved("The section's text is empty. To leave it out, pass remove: true.")
		const has = sections.some((s) => headingKey(s.heading) === headingKey(h))
		if (markdown === null && !has && !hasKey(edited, h))
			throw new NotSaved(
				`${where} has no section called "${h}". Sections: ${sections.map((s) => s.heading).join("; ")}.`,
			)
		return markdown === null ? "Left out" : has ? "Rewrote" : "Added"
	}

	private async drawablePages(
		level: string,
		id: string,
		pages: readonly unknown[],
		coursePages: PagesEdit["coursePages"],
	): Promise<PrintableSpec[]> {
		if (coursePages !== "keep" && coursePages !== "replace")
			throw new NotSaved('coursePages is "keep" or "replace".')
		if (pages.length === 0 && coursePages === "keep")
			throw new NotSaved(
				'Give at least one page. To leave out the course\'s pages, pass coursePages: "replace" with no pages; to go back, use revert.',
			)
		if (pages.length > 20) throw new NotSaved("At most 20 pages at a time.")
		const decoded = decodeAll<PrintableSpec>(
			pages,
			decodePage,
			"page",
			"get_material_kinds lists every worksheet kind with an example.",
		)
		const missing = this.missingPictures(decoded)
		if (missing.length) throw new NotSaved(`Not saved: ${missing.join("; ")}`)
		if (JSON.stringify(decoded).length > PAGES_MOST.letters)
			throw new NotSaved(
				"Not saved: that is too much for one lesson's pages. Make fewer, or shorter ones.",
			)
		if (holdsLongWord(decoded))
			throw new NotSaved(
				`Not saved: a word on a page is over ${PAGES_MOST.word} letters long. Put spaces in it.`,
			)
		try {
			await this.options.draw(level as CourseLesson["level"], id, decoded)
		} catch (e) {
			throw new NotSaved(`Not saved: ${e instanceof Error ? e.message : String(e)}`)
		}
		return decoded
	}

	private saveLesson(
		base: CourseLesson,
		change: (e: LessonEdit) => LessonEdit,
		summary: string,
		note: string | undefined,
	): string {
		const edits = this.edits()
		const before = edits.lessons[base.id] ?? null
		const next: LessonEdit = { ...change(before ?? {}), updatedAt: this.now().toISOString() }
		if (note !== undefined) next.note = note
		const lesson = editLesson(base, next)
		const { problems, warnings } = checkLesson(lesson, base)
		if (problems.length) throw new NotSaved(`Not saved:\n- ${problems.join("\n- ")}`)
		this.save(next, { kind: "lesson", id: base.id, summary: withNote(summary, note), before })
		const lines = [`Saved. ${summary}.`]
		if (warnings.length)
			lines.push(
				`Warnings (saved anyway; the program's own lessons keep these rules):\n- ${warnings.join("\n- ")}`,
			)
		lines.push(`See it with preview_lesson, or in the app at ${this.link("lesson", base.id)}.`)
		// a part added to the course's own leaves nothing of it to change
		const reworded = base.teacherEdition.some((part) =>
			Object.keys(next.sections ?? {}).some((h) => headingKey(h) === headingKey(part.heading)),
		)
		if (reworded || next.screens || next.worksheets || next.games || next.title || next.objective)
			lines.push(
				"If you changed the story or the numbers, preview_lesson also lists the parts that still have the course's.",
			)
		return lines.join("\n")
	}

	private saveUnit(
		base: CourseUnit,
		change: (e: UnitEdit) => UnitEdit,
		summary: string,
		note: string | undefined,
	): string {
		const edits = this.edits()
		const before = edits.units[base.id] ?? null
		const next: UnitEdit = { ...change(before ?? {}), updatedAt: this.now().toISOString() }
		if (note !== undefined) next.note = note
		this.save(next, { kind: "unit", id: base.id, summary: withNote(summary, note), before })
		return [
			`Saved. ${summary}.`,
			emDashWarning(next),
			`See it with get_unit, or in the app at ${this.link("unit", base.id)}.`,
		]
			.filter(Boolean)
			.join("\n")
	}

	private saveLevel(
		level: CourseLevel,
		change: (e: LevelEdit) => LevelEdit,
		summary: string,
		note: string | undefined,
	): string {
		const edits = this.edits()
		const before = edits.levels?.[level.id] ?? null
		const next: LevelEdit = { ...change(before ?? {}), updatedAt: this.now().toISOString() }
		if (note !== undefined) next.note = note
		this.save(next, { kind: "level", id: level.id, summary: withNote(summary, note), before })
		return [
			`Saved. ${summary}.`,
			emDashWarning(next),
			`See it with get_level, or in the app at ${this.link("level", level.id)}.`,
		]
			.filter(Boolean)
			.join("\n")
	}

	private save(next: OwnerEdit | null, entry: Omit<HistoryEntry, "at" | "by">): void {
		if (next?.note !== undefined && next.note !== entry.before?.note)
			notTooLong("note", next.note, LONGEST.note)
		this.options.store.save(entry.kind, entry.id, next, {
			at: this.now().toISOString(),
			by: this.options.by,
			...entry,
		})
	}
}

/** A change as the parent reads it in the list of changes, with why it was made. */
const withNote = (summary: string, note: string | undefined): string =>
	note?.trim() ? `${summary}: ${note.trim()}` : summary

// ---- does a changed lesson still teach the same thing? What is plainly broken is refused; the rest is for the agent to judge

const askingScreens = (screens: readonly Screen[]) =>
	screens.filter((s) => !UNSCORED_SCREENS.includes(s.type))

/** A question nobody could answer rightly, or get wrong. The course has none of these. */
function unanswerable(s: Screen): string[] {
	if (s.type === "count" && s.answer !== s.count)
		return [`it draws ${s.count} but the answer is ${s.answer}`]
	if (s.type === "flash" && s.answer !== s.dots)
		return [`it shows ${s.dots} dots but the answer is ${s.answer}`]
	if (!("options" in s) || !("answer" in s)) return []
	const options = (s.options as readonly unknown[]).map((each) => JSON.stringify(each))
	const numbers = s.type === "count" || s.type === "flash" || s.type === "equation"
	if (numbers) return new Set(options).size < options.length ? ["a choice is there twice"] : []
	const right = new Set<unknown>(Array.isArray(s.answer) ? s.answer : [s.answer])
	const rights = new Set(options.filter((_, i) => right.has(i)))
	const wrongs = options.filter((_, i) => !right.has(i))
	if (wrongs.length === 0) return ["every choice is right, so it asks nothing"]
	return wrongs.some((each) => rights.has(each))
		? ["a wrong choice is the same as the right one"]
		: []
}

/** Sections of the guide that go with the course's page, once it no longer prints: many give its problems and answers. */
function guideStillSays(
	base: CourseLesson,
	edit: LessonEdit | undefined,
	coursePages: PagesEdit["coursePages"],
): string[] {
	if (coursePages !== "replace") return []
	const sections = base.teacherEdition
		.filter(
			({ heading, markdown }) =>
				!hasKey(edit?.sections, heading) &&
				/printed page|practice page|worksheet|answer key/iu.test(markdown),
		)
		.map(({ heading }) => `"${heading}"`)
	return sections.length === 0
		? []
		: [
				`The guide still speaks of the course's own page in ${listed(sections)}, often with its problems and answers: change that with set_lesson_section.`,
			]
}

const WORK_IT_OUT =
	"Check that each question needs that skill, and work every answer out again. If one doesn't fit, change it now or use undo."

/** The goal and standards a lesson keeps, whatever it is dressed in. */
function mustTeach(base: CourseLesson): string {
	return [
		`This lesson must still teach: ${base.objective}`,
		...base.standards
			// the practices (MP4) say how to work, not what is taught
			.filter((code) => !/^MP\d/u.test(code))
			.map((code) => `- ${code}: ${PARENT_WORDING.get(code) ?? officialText(code) ?? ""}`),
	].join("\n")
}

const kindsOf = (screens: readonly Screen[]): string => {
	const kinds = new Map<string, number>()
	for (const { type } of screens) kinds.set(type, (kinds.get(type) ?? 0) + 1)
	return [...kinds].map(([type, n]) => `${n} ${type}`).join(", ")
}

/** Not part of what is asked: names of drawings, sizes, and help that comes after. */
const NOT_ASKED = new Set(
	"type picture hints praise parentCard answer size rotate phoneme item container".split(" "),
)
/** The largest number a child meets in these questions. */
function largestIn(value: unknown): number {
	if (typeof value === "number") return value
	if (typeof value === "string")
		return Math.max(
			0,
			...(value.match(/\d[\d,]*(?:\.\d+)?/gu) ?? []).map((n) => Number(n.replaceAll(",", ""))),
		)
	if (value === null || typeof value !== "object") return 0
	return Math.max(
		0,
		...Object.entries(value).map(([key, inner]) => (NOT_ASKED.has(key) ? 0 : largestIn(inner))),
	)
}

/** The course's questions beside the family's own, and what to look for in each. */
function comparedWith(base: CourseLesson, course: Screen[], own: Screen[]): string {
	const [was, is] = [largestIn(course), largestIn(own)]
	return [
		`Compare: the course asks ${course.length} questions (${kindsOf(course)}), yours ${own.length} (${kindsOf(own)}).${
			base.strand === "math" && was !== is
				? ` The largest number in the course's is ${was}, in yours ${is}.`
				: ""
		}`,
		"Read each of your questions as the child meets it, from what is said and drawn alone: does it need the skill above, is only one answer right, and does nothing give it away? Fix what fails now, or use undo.",
	].join("\n")
}

/** What a picture key starts with when it is one of the family's own: "my:rex". */
export const PICTURE_PREFIX = "my:"

/** The names of the family pictures a value mentions, anywhere inside it. */
export function familyPicturesIn(value: unknown): string[] {
	if (typeof value === "string")
		return value.startsWith(PICTURE_PREFIX) ? [value.slice(PICTURE_PREFIX.length)] : []
	if (Array.isArray(value)) return value.flatMap(familyPicturesIn)
	return value !== null && typeof value === "object"
		? Object.values(value).flatMap(familyPicturesIn)
		: []
}

/** What a moving game shows that can't be drawn: pictures there are none of, and math tools that don't work. */
function undrawable(game: PlaySpec): string[] {
	const keys: string[] = []
	const tools: string[] = []
	const walk = (value: unknown): void => {
		if (value === null || typeof value !== "object") return
		for (const [key, inner] of Object.entries(value)) {
			if (typeof inner === "string" && (key === "picture" || key === "hero" || key === "burst"))
				keys.push(inner)
			else if (key === "decor" && Array.isArray(inner)) keys.push(...(inner as string[]))
			else if (key === "model") {
				const wrong = modelProblem(inner as Model)
				if (wrong) tools.push(`model ${(inner as Model).kind}: ${wrong}`)
			} else walk(inner)
		}
	}
	walk(game)
	const unknown = [...new Set(keys)]
		.filter((key) => !key.startsWith(PICTURE_PREFIX) && !pictureExists(key))
		.map(
			(key) => `there is no picture "${key}": get_material_kinds lists them under fields.picture`,
		)
	return [...unknown, ...tools]
}

function emDashWarning(edit: object): string {
	return /—/.test(JSON.stringify(edit))
		? "Warning: the program writes no em dashes in what parents read."
		: ""
}

function sectionHeading(heading: string, missing = "Give the section's heading."): string {
	const h = heading.trim()
	if (!h) throw new NotSaved(missing)
	return notTooLong("heading", h, LONGEST.name)
}

function hasKey(o: Record<string, unknown> | undefined, key: string): boolean {
	return Object.keys(o ?? {}).some((k) => headingKey(k) === headingKey(key))
}

/** What the family changed in one lesson, unit or level ("section: Hands-on", "check: k2-u01-c1"...). */
function changedOf(
	edit: object,
	fields: readonly string[],
	records: Readonly<Record<string, string>>,
): string[] {
	const e = edit as Record<string, unknown>
	const out: string[] = []
	for (const f of fields) {
		if (e[f] === undefined) continue
		const label = records[f]
		if (label) out.push(...Object.keys(e[f] as object).map((k) => `${label}: ${k}`))
		else out.push(f)
	}
	return out
}

/** The edit with one field, or one entry of a field kept by heading or id, taken out (undefined when nothing is left). */
function revertPart<E extends object>(
	before: E,
	what: string,
	fields: readonly string[],
	records: Readonly<Record<string, string>>,
	where: string,
): { next: E | undefined; label: string } {
	const e = before as Record<string, unknown>
	const w = what.trim()
	const field = fields.find((f) => f.toLowerCase() === w.toLowerCase())
	let next: Record<string, unknown> | undefined
	let label: string
	if (field) {
		if (e[field] === undefined)
			throw new NotSaved(`The family hasn't changed ${field} in ${where}.`)
		next = withoutKey(e, field)
		label = field
	} else {
		let found: { field: string; key: string } | undefined
		for (const f of Object.keys(records)) {
			const key = Object.keys((e[f] as object | undefined) ?? {}).find(
				(k) => k === w || headingKey(k) === headingKey(w),
			)
			if (key) {
				found = { field: f, key }
				break
			}
		}
		if (!found)
			throw new NotSaved(
				`"${w}" isn't something the family changed in ${where}. Changed: ${changedOf(e, fields, records).join(", ")}.`,
			)
		const rest = withoutKey(e[found.field] as Record<string, unknown>, found.key)
		next = { ...withoutKey(e, found.field) }
		if (Object.keys(rest ?? {}).length) next[found.field] = rest
		label = `${records[found.field]} "${found.key}"`
	}
	return { next: changedOf(next ?? {}, fields, records).length ? (next as E) : undefined, label }
}

function withoutKey<T extends object>(o: T | undefined, key: string): T | undefined {
	if (!o) return o
	const out = { ...o } as Record<string, unknown>
	for (const k of Object.keys(out))
		if (k === key || headingKey(k) === headingKey(key)) delete out[k]
	return out as T
}

/** The fields of a lesson the family changed ("section: Hands-on" for each section, "check: id" for each check). */
export function changedFields(edit: LessonEdit): string[] {
	return changedOf(edit, FIELD_NAMES, LESSON_RECORDS)
}

function courseValues(base: CourseLesson, edit: LessonEdit): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	if (edit.title !== undefined) out.title = base.title
	if (edit.objective !== undefined) out.objective = base.objective
	if (edit.objectiveChild !== undefined) out.objectiveChild = base.objectiveChild
	if (edit.durationMin !== undefined) out.durationMin = base.durationMin
	if (edit.sessions !== undefined) out.sessions = base.sessions
	if (edit.materials !== undefined) out.materials = base.materials
	if (edit.manipulatives !== undefined) out.manipulatives = base.manipulatives
	if (edit.worksheets !== undefined) out.printables = base.printablePdfs
	if (edit.games !== undefined)
		out.games = "the games the app makes from the lesson (revert games to go back)"
	if (edit.checks) out.checks = base.checks.filter((c) => edit.checks![c.id])
	if (edit.vocabulary !== undefined) out.vocabulary = base.vocabulary
	if (edit.parentIntro !== undefined) out.parentIntro = base.interactive?.parentIntro
	if (edit.screens !== undefined)
		out.screens = `${base.interactive?.screens.length ?? 0} screens (revert screens to go back)`
	if (edit.sections)
		out.sections = Object.fromEntries(
			Object.keys(edit.sections).map((h) => [
				h,
				base.teacherEdition.find((s) => headingKey(s.heading) === headingKey(h))?.markdown ??
					"(new section)",
			]),
		)
	return out
}

/** Problems stop a save; warnings don't. */
export function checkLesson(
	lesson: CourseLesson,
	base: CourseLesson,
): { problems: string[]; warnings: string[] } {
	const problems: string[] = []
	const warnings: string[] = []
	for (const [i, s] of (lesson.interactive?.screens ?? []).entries()) {
		const p = screenProblems(s)
		if (p.length) problems.push(`screen ${i + 1} (${s.type}): ${p.join("; ")}`)
	}
	if (!lesson.title.trim()) problems.push("the title is empty")
	if (!lesson.objective.trim()) problems.push("the goal (objective) is empty")
	if (base.interactive && scoredScreens(lesson) < Math.min(MIN_SCORED_SCREENS, scoredScreens(base)))
		warnings.push(
			`${scoredScreens(lesson)} scored screens: the program's lessons have at least ${MIN_SCORED_SCREENS} (show, listen, say-aloud, story, draw and done aren't scored)`,
		)
	if (isSocratic(base) && !isSocratic(lesson))
		warnings.push(
			'the teacher\'s edition lost its "Questions to ask" prompts, the heart of each lesson (docs/socratic-teaching.md)',
		)
	if (
		!lesson.interactive?.screens.some((s) => s.type === "done") &&
		base.interactive?.screens.some((s) => s.type === "done")
	)
		warnings.push('no "done" screen: the course ends every lesson with one')
	const text = JSON.stringify([
		lesson.title,
		lesson.objective,
		lesson.objectiveChild,
		lesson.interactive,
		lesson.teacherEdition,
	])
	if (/—/.test(text))
		warnings.push("an em dash: the program writes none in what parents and children read")
	return { problems, warnings }
}

/** A value in words: scalars as they are, anything else as JSON. */
function show(x: unknown): string {
	if (typeof x === "string") return x
	if (typeof x === "number" || typeof x === "boolean" || typeof x === "bigint") return x.toString()
	if (x === null || x === undefined) return String(x)
	return JSON.stringify(x) ?? typeof x
}

function visual(v: unknown): string {
	if (!v || typeof v !== "object") return String(v)
	const o = v as Record<string, unknown>
	for (const k of ["text", "picture", "letter", "numeral", "shape", "token"])
		if (o[k] !== undefined) return `${k} ${show(o[k])}`
	if (o.dots !== undefined) return `${show(o.dots)} dots`
	return JSON.stringify(o)
}

/** One screen in a line or two: what's said, and what the child picks or does. */
export function describeScreen(s: Screen, i: number): string {
	const o = s as unknown as Record<string, unknown>
	const head = `${i + 1}. ${s.type}${s.say ? `: "${s.say}"` : ""}`
	const rest: string[] = []
	if (Array.isArray(o.options)) {
		const answers = new Set(Array.isArray(o.answer) ? o.answer : [o.answer])
		rest.push(
			`options ${(o.options as unknown[]).map((x, j) => `${typeof x === "object" ? visual(x) : show(x)}${answers.has(j) || answers.has(x) ? " (right)" : ""}`).join(", ")}`,
		)
	}
	for (const [k, v] of Object.entries(o)) {
		if (["type", "say", "options", "answer"].includes(k)) continue
		rest.push(`${k} ${show(v)}`)
	}
	return rest.length ? `${head}\n   ${rest.join("; ")}` : head
}

function sectionsText(sections: TeacherSection[]): string {
	return sections.map((s) => `### ${s.heading}\n${s.markdown.trim()}`).join("\n\n")
}

/** The parts of a changed lesson that a parent or child still reads in the course's own words. */
export function courseParts(l: CourseLesson, edit: LessonEdit): string[] {
	const parts: string[] = []
	if (edit.objective === undefined) parts.push("objective")
	if (l.objectiveChild && edit.objectiveChild === undefined) parts.push("objectiveChild")
	if (l.materials.length && edit.materials === undefined) parts.push("materials")
	if (l.interactive && edit.screens === undefined) parts.push("screens")
	if (l.interactive?.parentIntro && edit.parentIntro === undefined) parts.push("parentIntro")
	for (const { heading } of l.teacherEdition)
		if (edit.sections?.[heading] === undefined) parts.push(`section: ${heading}`)
	for (const { id } of l.checks) if (edit.checks?.[id] === undefined) parts.push(`check: ${id}`)
	if (l.printablePdfs?.length && edit.worksheets?.coursePages !== "replace")
		parts.push("course worksheets")
	return parts
}

export function renderPreview(
	l: CourseLesson,
	info: {
		problems: string[]
		warnings: string[]
		changed: string[]
		untouched: string[]
		link: string
	},
): string {
	const lines = [
		`# ${l.title} (${l.id})`,
		info.changed.length
			? `Changed by the family: ${info.changed.join(", ")}`
			: "The course's own lesson: the family hasn't changed it.",
		info.untouched.length
			? `Still the course's own words and numbers: ${info.untouched.join(", ")}. If you changed the lesson's story or numbers, read these and change any that no longer match.`
			: "",
		info.problems.length ? `Problems:\n- ${info.problems.join("\n- ")}` : "",
		info.warnings.length ? `Warnings:\n- ${info.warnings.join("\n- ")}` : "",
		"",
		`Goal: ${l.objective}`,
		l.objectiveChild ? `I can: ${l.objectiveChild}` : "",
		`Time: ${l.durationMin} minutes${l.interactive?.screenMin ? ` (${l.interactive.screenMin} on screen)` : ""}`,
		`Standards: ${l.standards.join(", ")}`,
		...l.standards.flatMap((code) => {
			const official = officialText(code)
			return official ? [`- ${code} (Common Core): ${official}`] : []
		}),
		l.materials.length ? `Materials: ${l.materials.join("; ")}` : "",
		l.vocabulary.length ? `Words: ${l.vocabulary.join(", ")}` : "",
		"",
		l.interactive
			? `## On screen (what your child sees and hears)\n${l.interactive.parentIntro ? `Before you start: ${l.interactive.parentIntro}\n` : ""}${l.interactive.screens.map(describeScreen).join("\n")}`
			: "No on-screen part.",
		"",
		`## Teacher's edition\n${sectionsText(l.teacherEdition)}`,
		"",
		l.checks.length
			? `## Checks\n${l.checks.map((c) => `- ${c.id}: ${c.prompt}\n  Look for: ${c.lookFor}\n  If not yet: ${c.ifNotYet}`).join("\n")}`
			: "",
		"",
		`In the app: ${info.link}`,
	]
	return lines.filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n")
}
