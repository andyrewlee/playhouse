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

/** What to do, by touch and in front of the camera, from the blocks. */
export function howTo(spec: PlaySpec, seated = false): How {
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

/** How a question of this sort is answered in this game: said once, before the first of its sort. */
export function howToAnswer(
	spec: PlaySpec,
	asking: Asking,
	{ seated, camera }: { readonly seated: boolean; readonly camera: boolean },
): string {
	const how = howTo(spec, seated)[camera ? "camera" : "touch"]
	switch (asking) {
		case "pick":
			return how
		case "every":
			return `${how} Get every one that fits, and leave the others.`
		case "order":
			return `${how} Go in order, one after another.`
		case "make":
			return `${how} Keep adding until you make the number.`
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
		case "place":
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
