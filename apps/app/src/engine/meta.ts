import type { LessonKind } from "@playhouse/curriculum"
import { plural } from "../course/plural"
import { WORDS } from "@playhouse/art"
import {
	GRADE_KIND_META,
	gradeTitle,
	isGradeSpec,
	isMoving,
	type GameKind,
	type GameSpec,
} from "./gradegames"

interface KindMeta {
	name: string
	/** Common Core Kindergarten codes (or program codes for skills Common Core doesn't cover). */
	standards: string[]
	tip: string
	icon: string
}

export const KIND_META: Record<LessonKind, KindMeta> = {
	"letter-intro": {
		name: "Meet a letter",
		standards: ["RF.K.1d", "RF.K.3a"],
		tip: "Say the letter's sound yourself too; the voice can only approximate it.",
		icon: "Aa",
	},
	"find-letter": {
		name: "Find the letter",
		standards: ["RF.K.1d"],
		tip: "Afterward, hunt for the same letter on cereal boxes and signs.",
		icon: "🔤",
	},
	"letter-sound": {
		name: "Letter sounds",
		standards: ["RF.K.3a", "RF.K.2d"],
		tip: 'Model the pure sound ("b", not "buh") and have your child copy you.',
		icon: "🗣️",
	},
	count: {
		name: "Count with me",
		standards: ["K.CC.4a", "K.CC.4b", "K.CC.5"],
		tip: "Guide your child's finger to touch each picture once as you both count.",
		icon: "🔢",
	},
	subitize: {
		name: "Quick look dots",
		standards: ["K.CC.4b", "K.CC.5"],
		tip: 'Ask "How did you know?" Your child might see 2 and 2 make 4.',
		icon: "🎲",
	},
	"number-order": {
		name: "What comes next?",
		standards: ["K.CC.2", "K.CC.4c"],
		tip: "Count up the stairs together to practice the number order.",
		icon: "➡️",
	},
	"find-color": {
		name: "Find the color",
		standards: ["L.K.5a", "L.K.6"],
		tip: 'Play "I spy something red" on your next walk.',
		icon: "🎨",
	},
	"find-shape": {
		name: "Find the shape",
		standards: ["K.G.2", "K.G.1"],
		tip: 'Talk about corners and sides: "A triangle has 3 corners."',
		icon: "🔺",
	},
	"big-small": {
		name: "Big and small",
		standards: ["K.MD.1", "K.MD.2"],
		tip: "Line up shoes from smallest to biggest at the door.",
		icon: "🐘",
	},
	feelings: {
		name: "Feelings faces",
		standards: ["PK.SEL", "SL.K.6"],
		tip: "Share a time you felt the same way, then practice one calming breath.",
		icon: "😊",
	},
	pattern: {
		name: "Patterns",
		standards: ["PK.EF", "K.MD.3"],
		tip: "Make the same pattern with blocks or claps and stomps.",
		icon: "🔁",
	},
	rhyme: {
		name: "Rhyme time",
		standards: ["RF.K.2a"],
		tip: "Read a rhyming book and pause so your child can fill in the rhyme.",
		icon: "🎵",
	},
	syllables: {
		name: "Clap the parts",
		standards: ["RF.K.2b"],
		tip: "Clap family names together: Ma-ma, Grand-pa.",
		icon: "👏",
	},
	"beginning-sound": {
		name: "First sounds",
		standards: ["RF.K.2d", "RF.K.3a"],
		tip: 'Stretch the first sound: "sssun". Then play I Spy with sounds.',
		icon: "👂",
	},
	"cvc-blend": {
		name: "Blend a word",
		standards: ["RF.K.2d", "RF.K.3a", "RF.K.3b"],
		tip: "Use magnetic letters to build the same words after the lesson.",
		icon: "🧩",
	},
	"sight-word": {
		name: "Sight words",
		standards: ["RF.K.3c"],
		tip: "Point to the word each time it shows up in tonight's book.",
		icon: "👀",
	},
	add: {
		name: "Adding",
		standards: ["K.OA.1", "K.OA.2", "K.OA.5"],
		tip: "Act it out with snacks: 2 crackers and 1 more.",
		icon: "➕",
	},
	subtract: {
		name: "Take away",
		standards: ["K.OA.1", "K.OA.2", "K.OA.5"],
		tip: 'Sing "Five Little Ducks" and hold up fingers as they leave.',
		icon: "➖",
	},
	compare: {
		name: "More or fewer?",
		standards: ["K.CC.6", "K.CC.7"],
		tip: 'Ask "How do you know?" Lining things up helps check.',
		icon: "⚖️",
	},
	"teen-numbers": {
		name: "Teen numbers",
		standards: ["K.NBT.1", "K.CC.3"],
		tip: "Build teens with 10 pennies in a cup plus loose ones.",
		icon: "🔟",
	},
	"count-by-tens": {
		name: "Count by tens",
		standards: ["K.CC.1"],
		tip: "Count fingers of the family by tens: 10, 20, 30.",
		icon: "💯",
	},
}

const PLAY_META: KindMeta = {
	name: "Moving game",
	standards: [],
	tip: "Clear a little space first. Play it together: ask what your child is looking for.",
	icon: "🤸",
}

/** Name, tip and icon of any practice game, K or grade (the grade kinds live in gradegames.ts). */
export function kindMeta(kind: GameKind): KindMeta {
	if (kind === "play") return PLAY_META
	return kind in GRADE_KIND_META
		? GRADE_KIND_META[kind as keyof typeof GRADE_KIND_META]
		: KIND_META[kind as LessonKind]
}

export function lessonTitle(spec: GameSpec): string {
	if (isGradeSpec(spec)) return gradeTitle(spec)
	if (isMoving(spec)) return spec.title
	switch (spec.kind) {
		case "letter-intro": {
			const l = spec.letter.toLowerCase()
			return `Meet ${spec.case === "lower" ? l : spec.case === "upper" ? l.toUpperCase() : `${l.toUpperCase()}${l}`}`
		}
		case "find-letter":
			return `Find ${spec.letters.map((l) => (spec.case === "upper" ? l.toUpperCase() : l.toLowerCase())).join(", ")}`
		case "letter-sound":
			return `Sounds: ${spec.letters.map((l) => l.toLowerCase()).join(", ")}`
		case "count":
			return `Count to ${spec.max}${spec.picture ? ` ${plural(WORDS[spec.picture].word, spec.max)}` : ""}`
		case "subitize":
			return `Quick look: 1 to ${spec.max}`
		case "number-order":
			return `Number order to ${spec.max}`
		case "find-color":
			return `Colors: ${spec.colors.join(", ")}`
		case "find-shape":
			return `Shapes: ${spec.shapes.join(", ")}`
		case "big-small":
			return "Big and small"
		case "feelings":
			return `Feelings: ${spec.moods.join(", ")}`
		case "pattern":
			return `${spec.pattern} patterns`
		case "rhyme":
			return "Rhyme time"
		case "syllables":
			return "Clap the parts"
		case "beginning-sound":
			return `First sounds: ${spec.letters.map((l) => l.toLowerCase()).join(", ")}`
		case "cvc-blend":
			return `Blend: ${spec.words.slice(0, 4).join(", ")}`
		case "sight-word":
			return `Sight words: ${spec.words.slice(0, 5).join(", ")}`
		case "add":
			return `Adding within ${spec.within}`
		case "subtract":
			return `Take away within ${spec.within}`
		case "compare":
			return `More or fewer to ${spec.max}`
		case "teen-numbers":
			return `Teen numbers ${Math.min(...spec.numbers)} to ${Math.max(...spec.numbers)}`
		case "count-by-tens":
			return "Count by tens to 100"
	}
}

export const ALL_KINDS = Object.keys(KIND_META) as LessonKind[]

/** Lesson kinds that can run as a 3-round quick check. A letter introduction teaches rather than asks, so it can't. */
export function isCheckable(spec: GameSpec): boolean {
	return spec.kind !== "letter-intro" && !isMoving(spec)
}
