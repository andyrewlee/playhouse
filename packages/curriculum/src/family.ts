/**
 * A family's own changes to the course, kept apart from it.
 *
 * Parents change lessons for their child through their own AI agent (the MCP server in
 * packages/family) or by hand. Those changes never touch `content/`: they live in one private file,
 * `personal/family.local.json` (gitignored), as edits keyed by lesson, unit and level id. Whatever
 * reads the course lays the edits over it: the lessons app (on the device, `course/family.ts`), the
 * printables (`bun run printables:pdf`), the MCP server's previews, and anything else that calls
 * `applyFamily`. A course update still reaches everything the family didn't change, and removing an
 * edit gives back the course's own material.
 *
 * Any material a family sees can change: a lesson's title, goals, minutes, materials, manipulatives
 * and words, its screens, teacher's edition, check-for-understanding wording, worksheets and practice
 * games; a unit's title, theme, guide, hands-on activities, checks and printed manipulatives; a
 * level's guide and readiness check. What stays is the skill: ids, levels, units, order, standards,
 * skills and prerequisites, and each check item's standards and skills. A family's worksheets,
 * manipulatives and games are checked specs (specs.ts) that the printables draw and the app plays.
 */
import * as Schema from "effect/Schema"
import type {
	Course,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	Screen,
	TeacherSection,
} from "./course"
import type { PlaySpec } from "./play"
import { GameSpecSchema, ScreenSchema } from "./schema"
import { PrintableSpecSchema } from "./specs"
import type { LessonPart, LevelPart, UnitPart } from "./split"
import {
	BookWeekSchema,
	IdeaSchema,
	MixWeekSchema,
	WordWeekSchema,
	type BookWeek,
	type Idea,
	type MixWeek,
	type Together,
	type WordWeek,
} from "./together"
import type { CheckItem, LessonSpec, PrintableSpec } from "./types"

export const FAMILY_VERSION = 1

/** New wording for one check item; null takes out its optional `ifEasy`. Its id, standards and skills stay. */
export interface CheckEdit {
	prompt?: string
	lookFor?: string
	ifNotYet?: string
	ifEasy?: string | null
}

/** A family's own printed pages, drawn from specs, and whether the course's own pages still print. */
export interface PagesEdit {
	pages: PrintableSpec[]
	/** "keep": the course's pages, then these. "replace": only these. */
	coursePages: "keep" | "replace"
}

/** A family's changes to one lesson. Every field is optional; a field left out keeps the course's value. */
export interface LessonEdit {
	title?: string
	objective?: string
	/** The "I can" line for the child. */
	objectiveChild?: string
	durationMin?: number
	sessions?: number
	materials?: string[]
	/** Manipulatives the lesson uses (names of the level's manipulatives, or the family's own things). */
	manipulatives?: string[]
	vocabulary?: string[]
	/** What the grown-up reads before the on-screen part. */
	parentIntro?: string
	/** The on-screen part, replacing the course's screens as a whole. */
	screens?: Screen[]
	/**
	 * Teacher's edition sections by heading: new Markdown for a section, or null to leave it out. A
	 * heading the lesson doesn't have is added after its own sections, in the order written here.
	 */
	sections?: Record<string, string | null>
	/** Check-for-understanding wording, by check item id. */
	checks?: Record<string, CheckEdit>
	/** The lesson's printed student pages. */
	worksheets?: PagesEdit
	/** Practice games played instead of the ones the app finds in the lesson (an empty list: none). */
	games?: (LessonSpec | PlaySpec)[]
	/** Why the family changed it, in their words (shown to the parent). */
	note?: string
	/** When it last changed (ISO date and time). */
	updatedAt?: string
}

/** A family's changes to one unit. */
export interface UnitEdit {
	title?: string
	theme?: string
	/** The unit guide's sections by heading, the same way as a lesson's `sections`. */
	guide?: Record<string, string | null>
	/** Hands-on activities by heading, the same way as a lesson's `sections`. */
	activities?: Record<string, string | null>
	/** End-of-unit check wording, by check item id. */
	checks?: Record<string, CheckEdit>
	/** The unit's printed manipulatives and other unit pages. */
	pages?: PagesEdit
	note?: string
	updatedAt?: string
}

/** A family's own version of one week beside the lessons: its ideas, and fields of its word work. */
export interface WeekEdit {
	art?: Idea
	music?: Idea
	body?: Idea
	words?: Partial<WordWeek>
	/** The week's math mix, whole. */
	mix?: MixWeek
	/** The week's part of a whole book, a field at a time. */
	book?: Partial<BookWeek>
}

/** What a week's changes are kept under: "week 12". */
export const weekKey = (week: number): string => `week ${week}`

/** A family's changes to one level. */
export interface LevelEdit {
	/** The level guide's sections by heading. */
	guide?: Record<string, string | null>
	/** Readiness check wording, by check item id. */
	readiness?: Record<string, CheckEdit>
	/** Weeks of art, music, moving and word work, by `weekKey`. */
	weeks?: Record<string, WeekEdit>
	note?: string
	updatedAt?: string
}

export interface FamilyEdits {
	version: typeof FAMILY_VERSION
	/** Edits by lesson id. */
	lessons: Record<string, LessonEdit>
	/** Edits by unit id. */
	units: Record<string, UnitEdit>
	/** Edits by level id (left out of files made before levels could change). */
	levels?: Record<string, LevelEdit>
}

const opt = Schema.optionalKey
const text = Schema.String
const words = Schema.mutable(Schema.Array(Schema.String))
const byHeading = Schema.Record(Schema.String, Schema.NullOr(Schema.String))

export const CheckEditSchema = Schema.Struct({
	prompt: opt(text),
	lookFor: opt(text),
	ifNotYet: opt(text),
	ifEasy: opt(Schema.NullOr(text)),
})
const byCheck = Schema.Record(Schema.String, CheckEditSchema)

export const PagesEditSchema = Schema.Struct({
	pages: Schema.mutable(Schema.Array(PrintableSpecSchema)),
	coursePages: Schema.Literals(["keep", "replace"]),
})

export const LessonEditSchema = Schema.Struct({
	title: opt(text),
	objective: opt(text),
	objectiveChild: opt(text),
	durationMin: opt(Schema.Finite),
	sessions: opt(Schema.Finite),
	materials: opt(words),
	manipulatives: opt(words),
	vocabulary: opt(words),
	parentIntro: opt(text),
	screens: opt(Schema.mutable(Schema.Array(ScreenSchema))),
	sections: opt(byHeading),
	checks: opt(byCheck),
	worksheets: opt(PagesEditSchema),
	games: opt(Schema.mutable(Schema.Array(GameSpecSchema))),
	note: opt(text),
	updatedAt: opt(text),
})

export const UnitEditSchema = Schema.Struct({
	title: opt(text),
	theme: opt(text),
	guide: opt(byHeading),
	activities: opt(byHeading),
	checks: opt(byCheck),
	pages: opt(PagesEditSchema),
	note: opt(text),
	updatedAt: opt(text),
})

const { focus, say, means, read, chain, spell, tricky, sentences, story, more } =
	WordWeekSchema.fields
const part = BookWeekSchema.fields
export const WeekEditSchema = Schema.Struct({
	art: opt(IdeaSchema),
	music: opt(IdeaSchema),
	body: opt(IdeaSchema),
	words: opt(
		Schema.Struct({
			focus: opt(focus),
			say: opt(say),
			read: opt(read),
			means,
			chain,
			spell: opt(spell),
			tricky: opt(tricky),
			sentences: opt(sentences),
			story,
			more,
		}),
	),
	mix: opt(MixWeekSchema),
	book: opt(
		Schema.Struct({
			read: opt(part.read),
			talk: opt(part.talk),
			words: opt(part.words),
			write: opt(part.write),
			instead: part.instead,
		}),
	),
})

export const LevelEditSchema = Schema.Struct({
	guide: opt(byHeading),
	readiness: opt(byCheck),
	weeks: opt(Schema.Record(Schema.String, WeekEditSchema)),
	note: opt(text),
	updatedAt: opt(text),
})

export const FamilyEditsSchema = Schema.Struct({
	version: Schema.Literal(FAMILY_VERSION),
	lessons: Schema.Record(Schema.String, LessonEditSchema),
	units: Schema.Record(Schema.String, UnitEditSchema),
	levels: opt(Schema.Record(Schema.String, LevelEditSchema)),
})

const decode = Schema.decodeUnknownExit(FamilyEditsSchema, {
	errors: "all",
	onExcessProperty: "error",
})

/** An empty set of edits. */
export function emptyFamily(): FamilyEdits {
	return { version: FAMILY_VERSION, lessons: {}, units: {}, levels: {} }
}

/** True when the edits change nothing. */
export function isEmptyFamily(edits: FamilyEdits | null | undefined): boolean {
	return (
		!edits ||
		(Object.keys(edits.lessons).length === 0 &&
			Object.keys(edits.units).length === 0 &&
			Object.keys(edits.levels ?? {}).length === 0)
	)
}

/** Reads a family file's JSON. A file that isn't valid comes back as an error message, never a throw. */
export function parseFamily(
	value: unknown,
): { ok: true; edits: FamilyEdits } | { ok: false; error: string } {
	let raw = value
	if (typeof value === "string") {
		try {
			raw = JSON.parse(value)
		} catch (e) {
			return {
				ok: false,
				error: `This isn't a family file: ${e instanceof Error ? e.message : String(e)}`,
			}
		}
	}
	const exit = decode(raw)
	if (exit._tag === "Success") return { ok: true, edits: exit.value as FamilyEdits }
	return { ok: false, error: `This family file has a problem: ${String(exit.cause)}` }
}

/** Headings match whatever their case, spacing or `{#anchor}`. */
export function headingKey(heading: string): string {
	return heading
		.replace(/\s*\{#[a-z0-9-]+\}\s*$/i, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase()
}

/** Sections with the edits laid over them: replaced in place, left out, or added at the end. */
export function editSections(
	sections: TeacherSection[],
	edits: Record<string, string | null> | undefined,
): TeacherSection[] {
	if (!edits || Object.keys(edits).length === 0) return sections
	const byKey = new Map(
		Object.entries(edits).map(([h, md]) => [headingKey(h), { heading: h.trim(), markdown: md }]),
	)
	const used = new Set<string>()
	const out: TeacherSection[] = []
	for (const s of sections) {
		const key = headingKey(s.heading)
		const edit = byKey.get(key)
		if (!edit) {
			out.push(s)
			continue
		}
		used.add(key)
		if (edit.markdown !== null) out.push({ heading: s.heading, markdown: edit.markdown })
	}
	for (const [key, edit] of byKey) {
		if (!used.has(key) && edit.markdown !== null)
			out.push({ heading: edit.heading, markdown: edit.markdown })
	}
	return out
}

/** Check items with new wording laid over them (new objects only where something changed). */
export function editChecks(
	items: CheckItem[],
	edits: Record<string, CheckEdit> | undefined,
): CheckItem[] {
	if (!edits || Object.keys(edits).length === 0) return items
	return items.map((item) => {
		const e = edits[item.id]
		if (!e) return item
		const out: CheckItem = { ...item }
		if (e.prompt !== undefined) out.prompt = e.prompt
		if (e.lookFor !== undefined) out.lookFor = e.lookFor
		if (e.ifNotYet !== undefined) out.ifNotYet = e.ifNotYet
		if (e.ifEasy === null) delete out.ifEasy
		else if (e.ifEasy !== undefined) out.ifEasy = e.ifEasy
		return out
	})
}

/** The lesson's fields the app's outline keeps (see split.ts), with the edit laid over them. */
function editLessonOutline(lesson: CourseLesson, edit: LessonEdit): CourseLesson {
	const out: CourseLesson = { ...lesson }
	if (edit.title !== undefined) out.title = edit.title
	if (edit.objective !== undefined) out.objective = edit.objective
	if (edit.durationMin !== undefined) out.durationMin = edit.durationMin
	if (edit.sessions !== undefined) out.sessions = edit.sessions
	if (edit.materials !== undefined) out.materials = edit.materials
	if (edit.manipulatives !== undefined) out.manipulatives = edit.manipulatives
	if (edit.vocabulary !== undefined) out.vocabulary = edit.vocabulary
	if (edit.worksheets) out.pages = edit.worksheets.pages
	if (edit.games !== undefined) out.games = edit.games
	return out
}

/** The lesson's screens and introduction with the edit laid over them, or the same value when untouched. */
function editInteractive(
	interactive: CourseLesson["interactive"],
	edit: LessonEdit,
): CourseLesson["interactive"] {
	if (edit.screens === undefined && edit.parentIntro === undefined) return interactive
	const out = { ...(interactive ?? { screens: [] }) }
	if (edit.screens !== undefined) out.screens = edit.screens
	if (edit.parentIntro !== undefined) out.parentIntro = edit.parentIntro
	return out
}

/**
 * What the level part holds for a lesson (screens, teacher's edition, checks, the "I can" line and
 * printable PDFs), with the edit laid over it.
 */
function editLessonPart<
	T extends {
		teacherEdition: TeacherSection[]
		checks: CheckItem[]
		interactive?: CourseLesson["interactive"]
		objectiveChild?: string
		printablePdfs: string[]
	},
>(lesson: T, edit: LessonEdit): T {
	const out = { ...lesson }
	const interactive = editInteractive(lesson.interactive, edit)
	if (interactive !== undefined) out.interactive = interactive
	if (edit.objectiveChild !== undefined) out.objectiveChild = edit.objectiveChild
	if (edit.worksheets?.coursePages === "replace") out.printablePdfs = []
	if (edit.sections) out.teacherEdition = editSections(lesson.teacherEdition, edit.sections)
	if (edit.checks) out.checks = editChecks(lesson.checks, edit.checks)
	return out
}

/** One lesson with the family's edit laid over it (a new object; the lesson passed in is not changed). */
export function editLesson(lesson: CourseLesson, edit: LessonEdit | undefined): CourseLesson {
	if (!edit) return lesson
	return editLessonPart(editLessonOutline(lesson, edit), edit)
}

/** The unit's fields the outline keeps, with the edit laid over them. */
function editUnitOutline(unit: CourseUnit, edit: UnitEdit): CourseUnit {
	const out: CourseUnit = { ...unit }
	if (edit.title !== undefined) out.title = edit.title
	if (edit.theme !== undefined) out.theme = edit.theme
	if (edit.pages) out.pages = edit.pages.pages
	return out
}

/** What the level part holds for a unit (guide, activities, checks, manipulative PDFs), with the edit laid over it. */
function editUnitPart<
	T extends Pick<CourseUnit, "guide" | "activities" | "checks" | "manipulativePdfs">,
>(unit: T, edit: UnitEdit): T {
	const out = { ...unit }
	if (edit.pages?.coursePages === "replace") out.manipulativePdfs = []
	if (edit.guide) out.guide = editSections(unit.guide, edit.guide)
	if (edit.activities) out.activities = editSections(unit.activities, edit.activities)
	if (edit.checks) out.checks = editChecks(unit.checks, edit.checks)
	return out
}

type Layer = "all" | "outline"

/** One unit with the family's edits laid over it and its lessons. */
function editUnit(unit: CourseUnit, edits: FamilyEdits, layer: Layer): CourseUnit {
	const ue = edits.units[unit.id]
	const touched = unit.lessons.some((l) => edits.lessons[l.id])
	if (!touched && !ue) return unit
	let out: CourseUnit = ue ? editUnitOutline(unit, ue) : { ...unit }
	if (ue && layer === "all") out = editUnitPart(out, ue)
	out.lessons = unit.lessons.map((l) => {
		const e = edits.lessons[l.id]
		if (!e) return l
		return layer === "all" ? editLesson(l, e) : editLessonOutline(l, e)
	})
	return out
}

function editLevel(level: CourseLevel, edits: FamilyEdits, layer: Layer): CourseLevel {
	const le = edits.levels?.[level.id]
	const out: CourseLevel = { ...level, units: level.units.map((u) => editUnit(u, edits, layer)) }
	if (le && layer === "all") {
		if (le.guide) out.guide = editSections(level.guide, le.guide)
		if (le.readiness) out.readiness = editChecks(level.readiness, le.readiness)
	}
	return out
}

function editLevels(course: Course, edits: FamilyEdits | null | undefined, layer: Layer): Course {
	if (!edits || isEmptyFamily(edits)) return course
	return { ...course, levels: course.levels.map((level) => editLevel(level, edits, layer)) }
}

/** The whole course with the family's edits laid over it. The course passed in is not changed. */
export function applyFamily(course: Course, edits: FamilyEdits | null | undefined): Course {
	return editLevels(course, edits, "all")
}

/**
 * The lessons app's outline (the course with each level's part left out, see split.ts) with the
 * family's edits to what the outline keeps: titles, goals, minutes, materials, manipulatives,
 * words, unit themes, the family's own worksheets and manipulatives, and games. The rest (screens,
 * the introduction, teacher's editions, guides, activities, checks, the "I can" line, and leaving
 * out the course's printable and manipulative PDFs) goes on each level's part, `applyFamilyToPart`.
 */
export function applyFamilyToOutline(
	outline: Course,
	edits: FamilyEdits | null | undefined,
): Course {
	return editLevels(outline, edits, "outline")
}

/** A level's books, ideas and word work, with the weeks the family changed. */
export function applyFamilyToTogether(
	together: Together,
	level: string,
	edits: FamilyEdits | null | undefined,
): Together {
	const weeks = edits?.levels?.[level]?.weeks
	if (!weeks) return together
	let at = 0
	return {
		...together,
		weeks: together.weeks.map((week, i) => {
			const { words: _words, mix: _mix, book: _book, ...ideas } = weeks[weekKey(i + 1)] ?? {}
			return { ...week, ...ideas }
		}),
		...(together.words
			? { words: together.words.map((w, i) => ({ ...w, ...weeks[weekKey(i + 1)]?.words })) }
			: {}),
		...(together.mix ? { mix: together.mix.map((m, i) => weeks[weekKey(i + 1)]?.mix ?? m) } : {}),
		...(together.reading
			? {
					// The books share the year's weeks: the second book's first week may be week 8.
					reading: together.reading.map((b) => ({
						...b,
						weeks: b.weeks.map((w) => ({ ...w, ...weeks[weekKey(++at)]?.book })),
					})),
				}
			: {}),
	}
}

/**
 * One level's part with the family's screens, teacher's editions, guides, activities, checks and "I
 * can" lines, and the course's PDFs left out where the family replaced them (a new part).
 */
export function applyFamilyToPart(
	part: LevelPart,
	edits: FamilyEdits | null | undefined,
): LevelPart {
	if (!edits || isEmptyFamily(edits)) return part
	const lessons = { ...part.lessons }
	for (const [id, lesson] of Object.entries(part.lessons)) {
		const e = edits.lessons[id]
		if (e) lessons[id] = editLessonPart<LessonPart>(lesson, e)
	}
	const units = { ...part.units }
	for (const [id, unit] of Object.entries(part.units)) {
		const e = edits.units[id]
		if (e) units[id] = editUnitPart<UnitPart>(unit, e)
	}
	const out: LevelPart = { ...part, lessons, units }
	const le = edits.levels?.[part.level]
	if (le?.guide) out.guide = editSections(part.guide, le.guide)
	if (le?.readiness) out.readiness = editChecks(part.readiness, le.readiness)
	return out
}

/** The ids the edits name that the course doesn't have: lessons, units, levels, and check items. */
export function unknownFamilyIds(
	course: Course,
	edits: FamilyEdits,
): { lessons: string[]; units: string[]; levels: string[]; checks: string[] } {
	const lessons = new Map<string, CourseLesson>()
	const units = new Map<string, CourseUnit>()
	const levels = new Map<string, CourseLevel>()
	for (const level of course.levels) {
		levels.set(level.id, level)
		for (const u of level.units) {
			units.set(u.id, u)
			for (const l of u.lessons) lessons.set(l.id, l)
		}
	}
	const checks: string[] = []
	const missing = (
		where: string,
		items: CheckItem[] | undefined,
		ids: Record<string, CheckEdit> | undefined,
	) => {
		for (const id of Object.keys(ids ?? {}))
			if (items && !items.some((c) => c.id === id)) checks.push(`${where}: ${id}`)
	}
	for (const [id, e] of Object.entries(edits.lessons))
		missing(id, lessons.get(id)?.checks, e.checks)
	for (const [id, e] of Object.entries(edits.units)) missing(id, units.get(id)?.checks, e.checks)
	for (const [id, e] of Object.entries(edits.levels ?? {}))
		missing(id, levels.get(id)?.readiness, e.readiness)
	return {
		lessons: Object.keys(edits.lessons).filter((id) => !lessons.has(id)),
		units: Object.keys(edits.units).filter((id) => !units.has(id)),
		levels: Object.keys(edits.levels ?? {}).filter((id) => !levels.has(id)),
		checks,
	}
}
