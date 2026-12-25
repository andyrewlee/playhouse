/**
 * How a moving game is played, in words, from its blocks: for the page before it, for the voice the first
 * time each sort of question comes, and for the pause.
 */
import type { Move, PlaySpec } from "@playhouse/curriculum"
import type { Asking } from "../../play/engine"

interface How {
	readonly touch: string
	readonly camera: string
}

export const MOVE_WORDS: Readonly<Record<Move, string>> = {
	left: "Step left",
	right: "Step right",
	jump: "Jump",
	squat: "Squat",
	"hands-up": "Hands up",
	clap: "Clap",
	march: "March",
	freeze: "Freeze",
}
export const MOVE_SIGNS: Readonly<Record<Move, string>> = {
	left: "⬅️",
	right: "➡️",
	jump: "⬆️",
	squat: "⬇️",
	"hands-up": "🙌",
	clap: "👏",
	march: "👣",
	freeze: "🧊",
}

/** The same moves in a chair (bodies.ts `seated`). */
export const SEATED_WORDS: Readonly<Record<Move, string>> = {
	...MOVE_WORDS,
	left: "Lean left",
	right: "Lean right",
	jump: "Hands up",
	squat: "Duck down",
	march: "March your arms",
}

/** Whether all a game asks is to go to a place. */
const goesPlaces = ({ ask }: PlaySpec): boolean =>
	ask.from === "points" ||
	ask.from === "turns" ||
	ask.from === "builds" ||
	(ask.from === "lesson" && ask.as === "line") ||
	(ask.from === "mine" && ask.rounds.every(({ aim }) => aim === "place"))

/** How to get to a place, and how to say "here". */
function toPlace(spec: PlaySpec, seated: boolean): How {
	const drag =
		"Slide your finger, or use the arrow keys, to get to the right spot. Then press Here."
	switch (spec.you) {
		case "hands":
			return {
				touch: "Touch the right spot, or use the arrow keys. Then press Here.",
				camera: "Hold your hand over the right spot until the ring is full.",
			}
		case "slide":
			return {
				touch: drag,
				camera: `${seated ? "Lean" : "Step"} side to side to get to the right spot. Stay there until the ring is full.`,
			}
		case "steer":
			return {
				touch: drag,
				camera: `${seated ? "Lean" : "Step"} to the side to go across, and raise your arms to go up. Stay on the right spot until the ring is full.`,
			}
		case "hop":
			return {
				touch: "It goes along by itself. Tap to jump when it's on the right spot.",
				camera: `It goes along by itself. ${seated ? "Put both hands up" : "Jump"} when it's on the right spot.`,
			}
		case "body": {
			if (spec.do === "march") {
				const march = seated ? "March your arms" : "March"
				return {
					touch: `${march} and tap the footprints to go along. Stop on the right spot and tap Here.`,
					camera: `${march} to go along. Freeze on the right spot.`,
				}
			}
			const flat = spec.ask.from === "points" || spec.ask.from === "builds"
			const steps = seated ? "Lean left or right" : "Step left or right"
			const camera = flat
				? `${steps} to go across. ${seated ? "Hands up to go up, duck" : "Jump to go up, squat"} to go down. Clap when you're there.`
				: `${steps} to go along. Hands up when you're there.`
			return { touch: `${camera} Tap each move as you do it.`, camera }
		}
	}
}

/** What to do, by touch and in front of the camera, from the blocks. */
export function howTo(spec: PlaySpec, seated = false): How {
	if (goesPlaces(spec)) return toPlace(spec, seated)
	const how = standing(spec)
	if (!seated) return how
	switch (spec.you) {
		case "slide":
			return { ...how, camera: "Lean side to side to get under the right one." }
		case "steer":
			return { ...how, camera: "Lean to the side to fly across. Raise your arms to fly up." }
		case "hop":
			return { ...how, camera: "Put both hands up when the right one is overhead." }
		case "body":
			return spec.do === "march"
				? {
						touch:
							"March your arms and tap March to see the next one. Tap Freeze when the right one comes.",
						camera: "March your arms up and down. Freeze when the right one comes.",
					}
				: how
		case "hands":
			return how
	}
}

function standing(spec: PlaySpec): How {
	switch (spec.you) {
		case "hands": {
			const does = spec.do ?? "touch"
			return does === "slice"
				? { touch: "Swipe through the right one.", camera: "Swing your arm through the right one." }
				: does === "hold"
					? {
							touch: "Press the right one and hold.",
							camera: "Put a hand on the right one and freeze.",
						}
					: { touch: "Tap the right one.", camera: "Reach out and touch the right one." }
		}
		case "slide":
			return {
				touch: "Slide your finger to move, or use the arrow keys. Get under the right one.",
				camera: "Step side to side to get under the right one.",
			}
		case "steer":
			return {
				touch: "Slide your finger to fly, or use the arrow keys. Fly to the right one.",
				camera: "Step to the side to fly across. Raise your arms to fly up.",
			}
		case "hop":
			return {
				touch: "Tap to jump when the right one is overhead.",
				camera: "Jump when the right one is overhead.",
			}
		case "body":
			if (spec.do === "march")
				return {
					touch:
						"March on the spot and tap March to see the next one. Tap Freeze when the right one comes.",
					camera: "March on the spot. Freeze when the right one comes.",
				}
			return {
				touch: "Do the move with your body, then tap it. Or use the arrow keys.",
				camera: "Do the move for the right answer.",
			}
	}
}

/** What a game that asks only one sort of thing asks for; a lesson's own questions are of several. */
const ONE_SORT: Partial<Record<PlaySpec["ask"]["from"], Asking>> = {
	race: "race",
	sums: "make",
	equations: "solve",
	patterns: "pattern",
	moves: "do",
}
/** A lesson's own questions of one form are all sorted, or all put in order. */
function formAsking({ you, ask }: PlaySpec): Asking | undefined {
	if (ask.from !== "lesson") return undefined
	if (ask.as === "order") return "order"
	if (ask.as !== "sort") return undefined
	return you === "hands" || you === "steer" ? "carry" : "bring"
}
/** What to do, for the page before a game and the pause in it. */
export function howToStart(spec: PlaySpec, seated = false): How {
	const asking = ONE_SORT[spec.ask.from] ?? formAsking(spec)
	return asking === undefined
		? howTo(spec, seated)
		: {
				touch: howToAnswer(spec, asking, { seated, camera: false }),
				camera: howToAnswer(spec, asking, { seated, camera: true }),
			}
}

/** How a question of this sort is answered in this game: said once, before the first of its sort. */
export function howToAnswer(
	spec: PlaySpec,
	asking: Asking,
	{ seated, camera }: { readonly seated: boolean; readonly camera: boolean },
): string {
	const by = camera ? "camera" : "touch"
	const how = howTo(spec, seated)[by]
	switch (asking) {
		case "place":
			return toPlace(spec, seated)[by]
		case "weigh":
			return `${how.replaceAll("the right one", "the weight you want")} Put weights on until you think they make the answer. Then get "Weigh it!"`
		case "solve":
			return `${how.replaceAll("the right one", "the step you want")} Each step is done to both sides. Go on until x is alone.`
		case "pattern":
			return spec.you === "body" && spec.do !== "march"
				? "Do the next move of the pattern, again and again."
				: `${how.replaceAll("the right one", "the next move")} Keep the pattern going.`
		case "pick":
			return how
		case "every":
			return `${how} Get every one that fits, and leave the others.`
		case "order":
			return `${how} Go in order, one after another.`
		case "make":
			return `${how.replaceAll("the right one", "the one you want")} Keep ${spec.ask.from === "sums" && spec.ask.base !== undefined ? "multiplying" : "adding"} until you make the number.`
		case "race":
			return `${how.replaceAll("the right one", "the one you want")} Whoever lands on the number exactly gets there first.`
		case "do":
			return spec.you === "body"
				? "Do the move, and count each one."
				: "Get them, and count each one."
		case "yes-no": {
			const no = seated ? "Duck down" : "Squat"
			return `Look at the one at the top. Hands up for yes. ${no} for no.`
		}
		case "carry":
			if (spec.you === "steer") return "Fly to one, then carry it to its place."
			return camera
				? "Put a hand on one, then carry it to its place."
				: "Tap one, then tap its place. Or drag it there."
		case "bring":
			switch (spec.you) {
				case "slide":
					return "Look at the one at the top. Get under the place it goes."
				case "hop":
					return "Look at the one at the top. Jump for the place it goes."
				default:
					return spec.do === "march"
						? "Look at the one at the top. March along, and freeze on the place it goes."
						: "Look at the one at the top. Do the move for the place it goes."
			}
	}
}
