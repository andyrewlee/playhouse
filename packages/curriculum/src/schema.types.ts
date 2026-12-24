/**
 * Compile-time proof that each schema in schema.ts describes exactly the interface it stands for.
 * `tsc --noEmit` fails here if a field is added, removed or retyped on one side only.
 */
import type {
	Course,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	DebugStep,
	GridCell,
	InteractiveLesson,
	PlaceItem,
	PlaceSpot,
	ProgramGrid,
	RobotItem,
	Screen,
	TeacherSection,
	Visual,
} from "./course"
import type * as S from "./schema"
import type * as P from "./specs"
import type {
	CheckItem,
	LearnerProfile,
	LessonSpec,
	LevelId,
	PrintableSpec,
	Standard,
} from "./types"

/** Arrays the schemas mark mutable are already plain arrays; strip any readonly left on objects. */
type Plain<T> =
	T extends ReadonlyArray<infer U>
		? Plain<U>[]
		: T extends object
			? { -readonly [K in keyof T]: Plain<T[K]> }
			: T

type Same<A, B> = [Plain<A>] extends [Plain<B>]
	? [Plain<B>] extends [Plain<A>]
		? true
		: false
	: false

const ok = <T extends true>(t: T): T => t

export const proofs = [
	ok<Same<typeof S.LevelIdSchema.Type, LevelId>>(true),
	ok<Same<typeof S.StandardSchema.Type, Standard>>(true),
	ok<Same<typeof S.CheckItemSchema.Type, CheckItem>>(true),
	ok<Same<typeof S.VisualSchema.Type, Visual>>(true),
	ok<Same<typeof S.PlaceItemSchema.Type, PlaceItem>>(true),
	ok<Same<typeof S.PlaceSpotSchema.Type, PlaceSpot>>(true),
	ok<Same<typeof S.GridCellSchema.Type, GridCell>>(true),
	ok<Same<typeof S.ProgramGridSchema.Type, ProgramGrid>>(true),
	ok<Same<typeof S.DebugStepSchema.Type, DebugStep>>(true),
	ok<Same<typeof S.RobotItemSchema.Type, RobotItem>>(true),
	ok<Same<typeof S.ScreenSchema.Type, Screen>>(true),
	ok<Same<typeof S.InteractiveLessonSchema.Type, InteractiveLesson>>(true),
	ok<Same<typeof S.TeacherSectionSchema.Type, TeacherSection>>(true),
	ok<Same<typeof S.CourseLessonSchema.Type, CourseLesson>>(true),
	ok<Same<typeof S.CourseUnitSchema.Type, CourseUnit>>(true),
	ok<Same<typeof S.CourseLevelSchema.Type, CourseLevel>>(true),
	ok<Same<typeof S.CourseSchema.Type, Course>>(true),
	ok<Same<typeof S.LearnerProfileSchema.Type, LearnerProfile>>(true),
	ok<Same<typeof P.PrintableSpecSchema.Type, PrintableSpec>>(true),
	ok<Same<typeof P.LessonSpecSchema.Type, LessonSpec>>(true),
] as const
