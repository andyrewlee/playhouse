import type { PictureName, ShapeName, MoodName, Paint } from "@playhouse/art"
import type { Visual as CourseVisual } from "@playhouse/curriculum"

export type Pace = "gentle" | "steady" | "stretch"

/** Something drawn on screen: a stimulus or a choice. */
export type Visual =
	| { t: "pic"; name: PictureName; scale?: number }
	| { t: "shape"; shape: ShapeName; fill: Paint; scale?: number }
	| { t: "face"; mood: MoodName }
	| { t: "text"; text: string; size?: "huge" | "big" | "word" }
	| { t: "dots"; n: number }
	| { t: "group"; pic: PictureName; n: number; gone?: number }
	| { t: "frames"; n: number }
	| { t: "claps"; n: number }
	| { t: "blank" }
	| { t: "row"; items: Visual[] }
	/** A visual straight from a course lesson's screen (grade games), drawn as the lesson draws it. */
	| { t: "course"; v: CourseVisual }

export interface Choice {
	id: string
	visual: Visual
	/** What a screen reader (and the spoken echo on tap) calls this choice. */
	label: string
}

export interface Round {
	/** Shown as text for the grown-up. */
	prompt: string
	/** Spoken by speech synthesis; defaults to prompt. */
	say?: string
	stimulus?: Visual
	/** When set, the child can tap each object in the stimulus to count it aloud. */
	countable?: boolean
	choices: Choice[]
	answer: string
	/** Spoken after the right answer, before the praise. */
	echo?: string
}

export interface GenOptions {
	pace: Pace
	seed: number
}
