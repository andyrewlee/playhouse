/**
 * The course model: the lesson-by-lesson program written by the K1, K2 and K3 content teams.
 *
 * Each level is authored in its own native format under content/<level>/ (Markdown with YAML
 * front matter for K1 and K2, JSON for K3). Importers in packages/content turn those files into
 * these types, so the lessons app and the printables generator have one shape to work with.
 */
import type { Model } from "./models"
import type { PlaySpec } from "./play"
import type { CheckItem, LessonSpec, LevelId, PrintableSpec } from "./types"

export type Strand = "literacy" | "math" | "science" | "history" | "social" | "motor" | "world"

/** A visual on a screen or a choice: one of these is set. */
export interface Visual {
	/** A picture key. Drawn from @playhouse/art when it exists there, otherwise from the app's emoji fallback. */
	picture?: string
	letter?: string
	numeral?: number | string
	/** Number of dots (dice layout up to 6, ten-frame layout above). */
	dots?: number
	shape?: string
	/** A pattern token such as "circle-red". */
	token?: string
	/** Short text, only where the child is expected to read (K3) or the parent reads it. */
	text?: string
	/** A math tool, such as a fraction bar or a number line (models.ts). */
	model?: Model
	/** Relative size 0.4 to 1, for big/little tasks. */
	size?: number
	/** Turn the picture or shape by this many degrees clockwise (a triangle standing on its point). */
	rotate?: number
}

/** A thing to drag on a place screen. `name` is spoken and used as its button name when the visual alone would read badly. */
export type PlaceItem = Visual & { name?: string }

/**
 * A spot on a place screen. Every spot is a drop target; a spot with `empty` is drawn as an outlined
 * gap (any visual on it is drawn faintly inside as a guide), and the rest are pictures to drop onto.
 * A spot with both `picture` and `dots` is that many copies of the picture ("the two clouds").
 */
export type PlaceSpot = PlaceItem & { empty?: boolean }

/** An arrow step in a program: which way the character moves one square. */
export type Direction = "up" | "down" | "left" | "right"

/** A square on a program grid. Row 0 is the top row, column 0 the left column. */
export interface GridCell {
	row: number
	col: number
}

/**
 * A small square grid (3 x 3 up to 5 x 5) for the computing screens: a character starts on `start`
 * and should reach `goal`, going around any `rocks`.
 */
export interface ProgramGrid {
	/** Squares across and down: 3, 4 or 5. */
	size: number
	start: GridCell
	goal: GridCell
	rocks?: GridCell[]
	/** Picture key for the character (default "rabbit"). */
	character?: string
	/** Picture key for the goal (default "carrot"). */
	goalPicture?: string
}

/** One step on a debug screen: a picture step (a visual) or an arrow step (`arrow`). `name` is spoken when set. */
export type DebugStep = Visual & { arrow?: Direction; name?: string }

/**
 * An item the child sorts for the robot, or one the robot guesses. `group` is the index of the group
 * it belongs in. `looks` lists what it looks like ("red", "round", "wings"): the robot sees only
 * these and the picture, never the group, so it can make silly mistakes when examples are missing.
 */
export type RobotItem = Visual & { group: number; looks?: string[]; name?: string }

interface ScreenBase {
	/** Spoken line (text to speech). Short. */
	say: string
	/** Optional phoneme key so the app can play a modelled sound, e.g. "m". */
	phoneme?: string
	/** Hint ladder: re-prompt, then narrow or model. The app shows the answer after the last hint. */
	hints?: string[]
	/** Praise that names what she did. */
	praise?: string
	/** Optional question for the grown-up to ask off screen. */
	parentCard?: string
	/** A picture kept in sight above the task: the graph, the coins or the shape the question is about. */
	look?: Visual
	/**
	 * Whether worded choices are read out after the line. Left out, the app does so for children who
	 * can't read yet when a choice is more than one word. false: reading them is the task.
	 */
	aloud?: boolean
	/** Outside this lesson, use a question with its own evidence, or false if it needs the passage. */
	standalone?: string | false
}

/** The shared interactive screen types every level's lessons are converted into. */
export type Screen =
	| (ScreenBase & { type: "show"; show: Visual | Visual[] })
	| (ScreenBase & { type: "listen"; word?: string })
	| (ScreenBase & { type: "say-aloud"; allowPointing?: boolean })
	| (ScreenBase & { type: "choose"; options: Visual[]; answer: number | number[] })
	| (ScreenBase & {
			type: "count"
			picture: string
			count: number
			/** "array" is rows and columns (`columns` across); "dice" is the dot layout of a die, two dice above 6. */
			arrangement?: "line" | "scatter" | "ten-frame" | "circle" | "array" | "dice"
			columns?: number
			options: number[]
			answer: number
	  })
	| (ScreenBase & {
			type: "flash"
			dots: number
			layout?: "dice" | "random" | "ten-frame"
			flashMs?: number
			options: number[]
			answer: number
	  })
	| (ScreenBase & { type: "sort"; bins: Visual[]; items: (Visual & { bin: number })[] })
	| (ScreenBase & {
			type: "build"
			target: number
			container: "ten-frame" | "five-frame" | "double-ten-frame" | "plate"
			item: string
			/**
			 * Two-colour counters: the child builds the number as two parts, red and yellow, and both parts
			 * must be used. On a double ten frame the top frame is red and the bottom yellow.
			 */
			twoColor?: boolean
			/** How many must be red (the rest yellow), when the prompt fixes the split ("5 red, the rest yellow"). */
			firstPart?: number
	  })
	| (ScreenBase & { type: "trace"; glyph: string; case?: "upper" | "lower" })
	| (ScreenBase & { type: "order"; items: Visual[] })
	| (ScreenBase & { type: "pattern"; sequence: string[]; options: string[]; answer: number })
	| (ScreenBase & { type: "blend"; parts: string[]; options: Visual[]; answer: number })
	| (ScreenBase & { type: "build-word"; word: string; letters: string[] })
	| (ScreenBase & { type: "read-word"; word: string; options?: Visual[]; answer?: number })
	| (ScreenBase & {
			type: "equation"
			/** The whole fact, always true: a op b = result. `answer` is the value of the `unknown` slot. */
			a: number
			b: number
			/** "×" (U+00D7) and "÷" (U+00F7) for grade levels; a division is always exact. */
			op: "+" | "-" | "×" | "÷"
			options: number[]
			answer: number
			picture?: string
			/** Which number the child finds: "result" (the default, 3 + 2 = ?), "a" (? + 2 = 5) or "b" (3 + ? = 5). */
			unknown?: "a" | "b" | "result"
			/** Write the result first: 5 = 3 + ?. */
			resultFirst?: boolean
	  })
	| (ScreenBase & {
			type: "number-line"
			/** The line runs from `from` to `to` in steps of `step` (default 1); `from` above `to` counts down. */
			from: number
			to: number
			step?: number
			missing: number[]
			options?: number[]
	  })
	/** Set a math tool until it shows `model`: shade the parts, put the point, plot the points, set the clock. */
	| (ScreenBase & { type: "model"; model: Model })
	/** Drag each item onto its spot (tap an item, then tap a spot, also works). `answer[i]` is the spot index for `items[i]`. */
	| (ScreenBase & {
			type: "place"
			items: PlaceItem[]
			spots: PlaceSpot[]
			answer: number[]
			layout?: "row" | "column"
	  })
	/**
	 * Make a program: the child taps arrows to plan the character's path to the goal, presses Go and
	 * watches it move square by square. A rock or the edge stops it there, so she can find and fix the
	 * step (debugging). `loops` (K3) adds a "do it 2 or 3 times" block.
	 */
	| (ScreenBase & { type: "program"; grid: ProgramGrid; loops?: boolean; maxSteps?: number })
	/**
	 * Find the bug: a short sequence of steps where `steps[wrong]` is the wrong one; the child taps it.
	 * With `grid`, the steps are arrows and the path they make is drawn on the grid. `fix` is the right
	 * step, shown in its place once she finds it.
	 */
	| (ScreenBase & {
			type: "debug"
			steps: DebugStep[]
			wrong: number
			fix?: DebugStep
			grid?: ProgramGrid
	  })
	/**
	 * Teach the robot: the child sorts `examples` into the two `groups`; then the robot guesses where
	 * each of the `tests` goes, from the example that looks most like it, and she says if it is right.
	 * When it is wrong she shows it where the item goes, one more example, and it does better.
	 */
	| (ScreenBase & {
			type: "teach-robot"
			groups: Visual[]
			examples: RobotItem[]
			tests: RobotItem[]
	  })
	/**
	 * Guess the next word: a familiar rhyme or sentence (`words`) without its last word, and picture
	 * choices. After her choice a robot says that talking computers guess the next word too, and can
	 * be wrong. `robot` replaces that line.
	 */
	| (ScreenBase & {
			type: "next-word"
			words: string
			options: Visual[]
			answer: number
			robot?: string
	  })
	| (ScreenBase & { type: "story"; pages: { say: string; picture?: string; text?: string }[] })
	| (ScreenBase & { type: "draw" })
	| (ScreenBase & { type: "done"; offscreen?: string })

export type ScreenType = Screen["type"]

export interface InteractiveLesson {
	/** On-screen minutes (K1 up to 7, K2 up to 10, K3 up to 12). */
	screenMin?: number
	/** Off-screen minutes in the same lesson, so the off-screen ratio (2:1 at K1 and K2, 1.5:1 at K3) can be checked. */
	offscreenMin?: number
	parentIntro?: string
	screens: Screen[]
	/** Screens from the source that the importer could not convert, kept for review. */
	unsupported?: { type: string; raw: unknown }[]
}

export interface TeacherSection {
	heading: string
	/** Markdown body. */
	markdown: string
}

export interface CourseLesson {
	id: string
	level: LevelId
	unitId: string
	/** Week of the level (1 based), when the source gives one. */
	week?: number
	order: number
	title: string
	strand: Strand
	domain?: string
	/** Common Core codes in canonical long form, e.g. "RF.K.2.a", "K.CC.B.4.a". */
	standards: string[]
	/** Preschool framework codes (Head Start ELOF and similar), as written by the source. */
	foundations: string[]
	/**
	 * New York State Prekindergarten Learning Standards (2019) this lesson works on, e.g. "PK.MATH.3".
	 * Set on K1 and K2 lessons from their Common Core K codes and skills; see prek.ts.
	 */
	prek?: string[]
	/**
	 * Skill ids from docs/research/standards-map.md (e.g. "pa-phoneme-segment"). Spaced review and
	 * the secure rule track these skills, not lessons.
	 */
	skills?: string[]
	objective: string
	/** "I can" line for the child, when the source has one. */
	objectiveChild?: string
	durationMin: number
	sessions?: number
	materials: string[]
	manipulatives: string[]
	vocabulary: string[]
	/**
	 * What a word means in this lesson, for the few whose meaning here isn't the one its unit gives
	 * (`CourseUnit.words`): a "scale" on a map and on a graph. `lessonWords` reads both.
	 */
	words?: UnitWord[]
	/** Earlier lesson ids this lesson reviews (spaced review). */
	review: string[]
	prerequisites: string[]
	/** The teacher's edition, section by section, in the source's order. */
	teacherEdition: TeacherSection[]
	interactive?: InteractiveLesson
	/** Rendered student pages (repo-relative paths under content/). */
	printablePdfs: string[]
	/** The source's printable spec, kept as authored for re-rendering. */
	printableSpec?: unknown
	/**
	 * Student pages drawn from specs by @playhouse/printables, printed after `printablePdfs`: a family's own
	 * worksheets for this lesson (family.ts).
	 */
	pages?: PrintableSpec[]
	/**
	 * Practice games set by hand, played instead of the ones the app finds in the lesson's standards
	 * and screens (a family's own, family.ts). An empty list means no games from this lesson.
	 */
	games?: (LessonSpec | PlaySpec)[]
	checks: CheckItem[]
	/** Repo-relative path of the authored file. */
	source: string
}

/** A word the unit teaches, with its meaning in words a child understands. */
export interface UnitWord {
	word: string
	meaning: string
}

export interface CourseUnit {
	id: string
	level: LevelId
	number: number
	title: string
	theme?: string
	weeks?: number[]
	/** Unit teacher's guide sections (overview, weekly plan, vocabulary, books, review). */
	guide: TeacherSection[]
	/** Hands-on activities for the unit, as Markdown sections. */
	activities: TeacherSection[]
	/** End-of-unit check items. */
	checks: CheckItem[]
	manipulativePdfs: string[]
	/**
	 * The lessons' vocabulary that has a meaning, each word once with its first meaning, in the order
	 * it is taught.
	 */
	words?: UnitWord[]
	/** Manipulative and other pages drawn from specs by @playhouse/printables, printed after `manipulativePdfs` (a family's own, family.ts). */
	pages?: PrintableSpec[]
	lessons: CourseLesson[]
}

export interface CourseLevel {
	id: LevelId
	name: string
	ages: string
	summary: string
	/** Level introduction and scope and sequence, as Markdown sections. */
	guide: TeacherSection[]
	units: CourseUnit[]
	readiness: CheckItem[]
}

export interface Course {
	generatedAt: string
	levels: CourseLevel[]
}
