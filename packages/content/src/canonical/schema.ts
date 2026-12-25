/**
 * The canonical source format: what a level, a unit and a lesson look like on disk under content/<level>/.
 * See docs/content-format.md for the layout and how to add a lesson by hand.
 *
 * Every schema here is built from the course model's own schemas in @playhouse/curriculum, so a screen, a check or a
 * standard code is written in source exactly as the app and the printables read it. The build fills in only what
 * the folders already say (level, unit id, the teacher's edition from the lesson's Markdown, the source path).
 */
import {
	CheckItemSchema,
	LevelIdSchema,
	ScreenSchema,
	StandardCodeSchema,
	StrandSchema,
} from "@playhouse/curriculum/schema"
import { normalizeStandard } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"

const opt = Schema.optionalKey
const mut = <S extends Schema.Top>(s: S) => Schema.mutable(Schema.Array(s))

const Text = Schema.String.check(
	Schema.isTrimmed(),
	Schema.makeFilter((s: string) => (s ? undefined : "is empty")),
)
const Whole = Schema.Number.check(Schema.isInt(), Schema.isGreaterThan(0))
const Strings = mut(Schema.String)

const isStandard = Schema.is(StandardCodeSchema)
// A plain boolean, not a type guard: a guard would narrow `code` to never in the message below.
const isStandardCode = (code: string): boolean => isStandard(code)

/**
 * A standard code in canonical long form, as packages/curriculum/src/standards.ts writes it ("RF.K.1.d",
 * "K.CC.B.4.a", "MP7", "PK.CS"). Another spelling of a real code is an error that names the right spelling.
 */
export const StandardSourceSchema = Schema.String.check(
	Schema.makeFilter((code: string) => {
		if (isStandardCode(code)) return undefined
		const canonical = normalizeStandard(code)
		return canonical
			? `write "${code}" as "${canonical}"`
			: `"${code}" is not a Common Core, science, social studies, math practice or program code (see packages/curriculum/src/standards.ts)`
	}),
)

/**
 * A check item: the course's CheckItem, plus `lessons`, the lesson ids it checks. `lessons` stays in source for
 * people and tools; the build leaves it out of the course.
 */
export const CheckSourceSchema = Schema.Struct({
	...CheckItemSchema.fields,
	standards: mut(StandardSourceSchema),
	lessons: opt(Strings),
})
export type CheckSource = typeof CheckSourceSchema.Type

/** An id: lower case letters, digits and dashes ("k2-u01-l02"). */
export const SourceIdSchema = Schema.String.check(
	Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
		message: "use lower case letters, digits and dashes",
	}),
)

/** A path inside the level's folder, with forward slashes ("printables/u01/k2-u01-l02.pdf"). */
export const LevelPathSchema = Schema.String.check(
	Schema.makeFilter((p: string) =>
		p && !p.startsWith("/") && !p.includes("\\") && !p.split("/").includes("..")
			? undefined
			: `"${p}" is not a path inside the level's folder`,
	),
)

/**
 * Where a unit's or level's guide comes from, in order: a Markdown file split into one section per `##` heading,
 * or `{ heading, file }` for a whole file shown as one section under that heading. With `nest: true` that file is
 * a document of its own: its `#` title line is left out and every heading moves down one level, so it reads as
 * part of the section.
 */
export const GuideEntrySchema = Schema.Union([
	LevelPathSchema,
	Schema.Struct({ heading: Text, file: LevelPathSchema, nest: opt(Schema.Boolean) }),
])
export type GuideEntry = typeof GuideEntrySchema.Type

const interactiveFields = <S extends Schema.Top>(screen: S) => ({
	/** On-screen minutes. */
	screenMin: opt(Schema.Finite),
	/** Off-screen minutes; left out, the build uses the lesson's minutes less the screen minutes. */
	offscreenMin: opt(Schema.Finite),
	parentIntro: opt(Schema.String),
	screens: mut(screen),
})

/**
 * A vocabulary word, or a word with its meaning in words a child understands. The lesson keeps the word, and
 * its unit keeps the first meaning given (`CourseUnit.words`); a lesson keeps a meaning that differs (`CourseLesson.words`).
 */
export const VocabularySourceSchema = Schema.Union([
	Text,
	Schema.Struct({ word: Text, meaning: Text }),
])
export type VocabularySource = typeof VocabularySourceSchema.Type

const lessonFields = <S extends Schema.Top>(screen: S) => ({
	id: SourceIdSchema,
	/** The lesson's number in its unit, as the course shows it. The unit's `lessons` list sets the running order. */
	order: Whole,
	title: Text,
	strand: StrandSchema,
	domain: opt(Schema.String),
	week: opt(Whole),
	/** Common Core K, math practice or program codes, in canonical long form ("RF.K.1.d"). */
	standards: mut(StandardSourceSchema),
	/** Skill ids from docs/research/standards-map.md. */
	skills: opt(Strings),
	/** Per-item review cards ("<skill-id>.<item>"). Kept in source for the review scheduler; not in the course yet. */
	items: opt(Strings),
	/** Preschool framework codes (ELOF and similar), as written. */
	foundations: opt(Strings),
	objective: Text,
	/** The "I can" line for the child. */
	objectiveChild: opt(Schema.String),
	durationMin: Whole,
	/** Days the lesson runs over. */
	sessions: opt(Whole),
	materials: opt(Strings),
	/** Manipulative ids (files in the level's manipulatives/ folder). */
	manipulatives: opt(Strings),
	/** Words to use: a word, or `{ "word", "meaning" }`. */
	vocabulary: opt(mut(VocabularySourceSchema)),
	/** Earlier lesson ids revisited in the warm-up. */
	review: opt(Strings),
	prerequisites: opt(Strings),
	checks: opt(mut(CheckSourceSchema)),
	/** Student page PDFs, as paths inside the level's folder. */
	printablePdfs: opt(mut(LevelPathSchema)),
	/** The printable student page spec the level's renderer draws, kept as written. */
	printableSpec: opt(Schema.Unknown),
	interactive: opt(Schema.Struct(interactiveFields(screen))),
})

/** One lesson's JSON file: `lessons/<lesson id>-<slug>.json`, beside its teacher's edition `<same name>.md`. */
export const LessonSourceSchema = Schema.Struct(lessonFields(ScreenSchema))
export type LessonSource = typeof LessonSourceSchema.Type

/**
 * The same lesson with its screens unchecked, so the importer can check each screen on its own and keep the
 * rest of the lesson when one screen is wrong.
 */
export const LessonShellSchema = Schema.Struct(lessonFields(Schema.Unknown))

/**
 * Facts a level keeps for its own writers and tools (K1: each unit's movement game and feeling focus), as written.
 * Not checked by the build and not in the course.
 */
const extra = opt(Schema.Record(Schema.String, Schema.Unknown))

/** A unit's JSON file: `units/<unit folder>/unit.json`. */
export const UnitSourceSchema = Schema.Struct({
	id: SourceIdSchema,
	/** Units are sorted by number. */
	number: Whole,
	title: Text,
	theme: opt(Schema.String),
	weeks: opt(mut(Whole)),
	/** The unit's lesson ids, in the order they run. Each one's files are in `lessons/`, named starting with the id. */
	lessons: mut(SourceIdSchema),
	/** The unit guide, in order (paths inside the unit's folder). */
	guide: mut(GuideEntrySchema),
	/** End-of-unit check items. */
	checks: opt(mut(CheckSourceSchema)),
	/** Manipulative PDFs the unit uses, as paths inside the level's folder. */
	manipulativePdfs: opt(mut(LevelPathSchema)),
	extra,
})
export type UnitSource = typeof UnitSourceSchema.Type

/** The level's JSON file: `content/<level>/level.json`. */
export const LevelSourceSchema = Schema.Struct({
	id: LevelIdSchema,
	name: Text,
	ages: Text,
	summary: Schema.String,
	/** The level guide, in order (paths inside the level's folder). */
	guide: mut(GuideEntrySchema),
	/** End-of-level readiness check items. */
	readiness: opt(mut(CheckSourceSchema)),
	extra,
})
export type LevelSource = typeof LevelSourceSchema.Type

/** Source files are checked strictly: an unknown key (a typo such as "titel") is an error, not ignored. */
export const SOURCE_PARSE = { errors: "all", onExcessProperty: "error" } as const
