/**
 * Effect Schema for the course model.
 *
 * The interfaces in course.ts and types.ts stay the documented, mutable shapes that the importers build and the
 * lessons app reads. These schemas describe the same shapes at runtime, so a generated course.json can be decoded
 * and checked before anything ships. `schema.types.ts` proves at compile time that each schema's type matches its
 * interface, so the two can't drift apart.
 */
import { PICTURES, type PictureName } from "@playhouse/art"
import * as Schema from "effect/Schema"
import { LEVEL_IDS } from "./levels"
import { LessonSpecSchema, PrintableSpecSchema } from "./specs"
import { isPrekStandard } from "./prek"
import { ModelSchema } from "./models"
import { PlaySpecSchema } from "./play"
import { VisualSchema } from "./visual"
import {
	ELEMENTARY_STANDARDS,
	KNOWLEDGE_STANDARDS,
	MATH_PRACTICES,
	PROGRAM_CODES,
	STANDARDS,
} from "./standards"

const CANONICAL = new Set(
	[
		...STANDARDS,
		...ELEMENTARY_STANDARDS,
		...MATH_PRACTICES,
		...PROGRAM_CODES,
		...KNOWLEDGE_STANDARDS,
	].map((s) => s.code),
)

/** A standard code in canonical long form. Short forms ("K.CC.4a") and unknown codes are rejected. */
export const StandardCodeSchema = Schema.String.check(
	Schema.makeFilter((code: string) =>
		CANONICAL.has(code)
			? undefined
			: `"${code}" is not a canonical Common Core, science, social studies, math practice or program code`,
	),
)

/** A New York State pre-K standard code from prek.ts, e.g. "PK.ELAL.2". */
export const PrekCodeSchema = Schema.String.check(
	Schema.makeFilter((code: string) =>
		isPrekStandard(code) ? undefined : `"${code}" is not a pre-K standard code`,
	),
)

export const LevelIdSchema = Schema.Literals(LEVEL_IDS)
export const StrandSchema = Schema.Literals([
	"literacy",
	"math",
	"science",
	"history",
	"social",
	"motor",
	"world",
])

const opt = Schema.optionalKey
const mut = <S extends Schema.Top>(s: S) => Schema.mutable(Schema.Array(s))

export const StandardSchema = Schema.Struct({
	code: Schema.String,
	subject: Schema.Literals(["ELA", "Math", "Science", "Social studies", "Program"]),
	domain: Schema.String,
	text: Schema.String,
})

export const CheckItemSchema = Schema.Struct({
	id: Schema.String,
	prompt: Schema.String,
	lookFor: Schema.String,
	ifNotYet: Schema.String,
	ifEasy: opt(Schema.String),
	milestone: opt(Schema.String),
	skills: opt(mut(Schema.String)),
	standards: mut(StandardCodeSchema),
})

export { VisualSchema }

export const PlaceItemSchema = Schema.Struct({ ...VisualSchema.fields, name: opt(Schema.String) })
export const PlaceSpotSchema = Schema.Struct({
	...PlaceItemSchema.fields,
	empty: opt(Schema.Boolean),
})

export const DirectionSchema = Schema.Literals(["up", "down", "left", "right"])
export const GridCellSchema = Schema.Struct({ row: Schema.Finite, col: Schema.Finite })
export const ProgramGridSchema = Schema.Struct({
	size: Schema.Finite,
	start: GridCellSchema,
	goal: GridCellSchema,
	rocks: opt(mut(GridCellSchema)),
	character: opt(Schema.String),
	goalPicture: opt(Schema.String),
})
export const DebugStepSchema = Schema.Struct({
	...VisualSchema.fields,
	arrow: opt(DirectionSchema),
	name: opt(Schema.String),
})
export const RobotItemSchema = Schema.Struct({
	...VisualSchema.fields,
	group: Schema.Finite,
	looks: opt(mut(Schema.String)),
	name: opt(Schema.String),
})

const base = {
	say: Schema.String,
	phoneme: opt(Schema.String),
	hints: opt(mut(Schema.String)),
	praise: opt(Schema.String),
	parentCard: opt(Schema.String),
	look: opt(VisualSchema),
	aloud: opt(Schema.Boolean),
	standalone: opt(Schema.Union([Schema.String, Schema.Literal(false)])),
}

const screen = <T extends string, F extends Schema.Struct.Fields>(type: T, fields: F) =>
	Schema.Struct({ ...base, type: Schema.Literal(type), ...fields })

/** A lesson's own practice game: one of the kinds, or a moving game made of blocks (play.ts). */
export const GameSpecSchema = Schema.Union([...LessonSpecSchema.members, PlaySpecSchema])

const Visuals = mut(VisualSchema)
const Numbers = mut(Schema.Finite)

/** The 25 shared interactive screen types. */
export const ScreenSchema = Schema.Union([
	screen("show", { show: Schema.Union([VisualSchema, Visuals]) }),
	screen("listen", { word: opt(Schema.String) }),
	screen("say-aloud", { allowPointing: opt(Schema.Boolean) }),
	screen("choose", { options: Visuals, answer: Schema.Union([Schema.Finite, Numbers]) }),
	screen("count", {
		picture: Schema.String,
		count: Schema.Finite,
		arrangement: opt(Schema.Literals(["line", "scatter", "ten-frame", "circle", "array", "dice"])),
		columns: opt(Schema.Finite),
		options: Numbers,
		answer: Schema.Finite,
	}),
	screen("flash", {
		dots: Schema.Finite,
		layout: opt(Schema.Literals(["dice", "random", "ten-frame"])),
		flashMs: opt(Schema.Finite),
		options: Numbers,
		answer: Schema.Finite,
	}),
	screen("sort", {
		bins: Visuals,
		items: mut(Schema.Struct({ ...VisualSchema.fields, bin: Schema.Finite })),
	}),
	screen("build", {
		target: Schema.Finite,
		container: Schema.Literals(["ten-frame", "five-frame", "double-ten-frame", "plate"]),
		item: Schema.String,
		twoColor: opt(Schema.Boolean),
		firstPart: opt(Schema.Finite),
	}),
	screen("trace", { glyph: Schema.String, case: opt(Schema.Literals(["upper", "lower"])) }),
	screen("order", { items: Visuals }),
	screen("pattern", {
		sequence: mut(Schema.String),
		options: mut(Schema.String),
		answer: Schema.Finite,
	}),
	screen("blend", { parts: mut(Schema.String), options: Visuals, answer: Schema.Finite }),
	screen("build-word", { word: Schema.String, letters: mut(Schema.String) }),
	screen("read-word", { word: Schema.String, options: opt(Visuals), answer: opt(Schema.Finite) }),
	screen("equation", {
		a: Schema.Finite,
		b: Schema.Finite,
		op: Schema.Literals(["+", "-", "×", "÷"]),
		options: Numbers,
		answer: Schema.Finite,
		picture: opt(Schema.String),
		unknown: opt(Schema.Literals(["a", "b", "result"])),
		resultFirst: opt(Schema.Boolean),
	}),
	screen("number-line", {
		from: Schema.Finite,
		to: Schema.Finite,
		step: opt(Schema.Finite),
		missing: Numbers,
		options: opt(Numbers),
	}),
	screen("model", { model: ModelSchema }),
	screen("place", {
		items: mut(PlaceItemSchema),
		spots: mut(PlaceSpotSchema),
		answer: Numbers,
		layout: opt(Schema.Literals(["row", "column"])),
	}),
	screen("program", {
		grid: ProgramGridSchema,
		loops: opt(Schema.Boolean),
		maxSteps: opt(Schema.Finite),
	}),
	screen("debug", {
		steps: mut(DebugStepSchema),
		wrong: Schema.Finite,
		fix: opt(DebugStepSchema),
		grid: opt(ProgramGridSchema),
	}),
	screen("teach-robot", {
		groups: Visuals,
		examples: mut(RobotItemSchema),
		tests: mut(RobotItemSchema),
	}),
	screen("next-word", {
		words: Schema.String,
		options: Visuals,
		answer: Schema.Finite,
		robot: opt(Schema.String),
	}),
	screen("story", {
		pages: mut(
			Schema.Struct({ say: Schema.String, picture: opt(Schema.String), text: opt(Schema.String) }),
		),
	}),
	screen("draw", {}),
	screen("done", { offscreen: opt(Schema.String) }),
])

export const InteractiveLessonSchema = Schema.Struct({
	screenMin: opt(Schema.Finite),
	offscreenMin: opt(Schema.Finite),
	parentIntro: opt(Schema.String),
	screens: mut(ScreenSchema),
	unsupported: opt(mut(Schema.Struct({ type: Schema.String, raw: Schema.Unknown }))),
})

export const TeacherSectionSchema = Schema.Struct({
	heading: Schema.String,
	markdown: Schema.String,
})

const UnitWordSchema = Schema.Struct({ word: Schema.String, meaning: Schema.String })

export const CourseLessonSchema = Schema.Struct({
	id: Schema.String,
	level: LevelIdSchema,
	unitId: Schema.String,
	week: opt(Schema.Finite),
	order: Schema.Finite,
	title: Schema.String,
	strand: StrandSchema,
	domain: opt(Schema.String),
	standards: mut(StandardCodeSchema),
	foundations: mut(Schema.String),
	prek: opt(mut(PrekCodeSchema)),
	skills: opt(mut(Schema.String)),
	objective: Schema.String,
	objectiveChild: opt(Schema.String),
	durationMin: Schema.Finite,
	sessions: opt(Schema.Finite),
	materials: mut(Schema.String),
	manipulatives: mut(Schema.String),
	vocabulary: mut(Schema.String),
	words: opt(mut(UnitWordSchema)),
	review: mut(Schema.String),
	prerequisites: mut(Schema.String),
	teacherEdition: mut(TeacherSectionSchema),
	interactive: opt(InteractiveLessonSchema),
	printablePdfs: mut(Schema.String),
	printableSpec: opt(Schema.Unknown),
	pages: opt(mut(PrintableSpecSchema)),
	games: opt(mut(GameSpecSchema)),
	checks: mut(CheckItemSchema),
	source: Schema.String,
})

export const CourseUnitSchema = Schema.Struct({
	id: Schema.String,
	level: LevelIdSchema,
	number: Schema.Finite,
	title: Schema.String,
	theme: opt(Schema.String),
	weeks: opt(Numbers),
	guide: mut(TeacherSectionSchema),
	activities: mut(TeacherSectionSchema),
	checks: mut(CheckItemSchema),
	manipulativePdfs: mut(Schema.String),
	words: opt(mut(UnitWordSchema)),
	pages: opt(mut(PrintableSpecSchema)),
	lessons: mut(CourseLessonSchema),
})

export const CourseLevelSchema = Schema.Struct({
	id: LevelIdSchema,
	name: Schema.String,
	ages: Schema.String,
	summary: Schema.String,
	guide: mut(TeacherSectionSchema),
	units: mut(CourseUnitSchema),
	readiness: mut(CheckItemSchema),
})

export const CourseSchema = Schema.Struct({
	generatedAt: Schema.String,
	levels: mut(CourseLevelSchema),
})

// ---------------------------------------------------------------------------------------------
// The learner profile (learner.local.json), read by the printables generator and the skills.

const PICTURE_NAMES = Object.keys(PICTURES) as [PictureName, ...PictureName[]]

export const LearnerProfileSchema = Schema.Struct({
	name: opt(Schema.String),
	level: LevelIdSchema,
	interests: mut(Schema.String),
	favoritePictures: opt(mut(Schema.Literals(PICTURE_NAMES))),
	pace: Schema.Literals(["gentle", "steady", "stretch"]),
	knownLetters: opt(mut(Schema.String)),
	voice: opt(
		Schema.Struct({
			rate: opt(Schema.Finite),
			pitch: opt(Schema.Finite),
			lang: opt(Schema.String),
		}),
	),
})

/** Decode an unknown value (parsed course.json) as a Course, reporting every problem at once. */
export const decodeCourse = Schema.decodeUnknownEffect(CourseSchema, {
	errors: "all",
	onExcessProperty: "error",
})
