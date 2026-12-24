/**
 * The grown-up marks each read-aloud (after Once's tutors).
 *
 * Speaking screens (say-aloud, and a read-word screen with no pictures to pick from) can't be
 * judged by a tap, and speech recognition is not reliable for young voices, so the grown-up's ear
 * is the judge. Beside the screen the grown-up sees two buttons, "Got it" and "Not yet":
 *
 * - "Got it" logs one scored row, like a right tap, at the highest hint step used so far, so an
 *   answer said only after it was modelled (hint 3) counts as not yet (engine/mastery.ts).
 * - "Not yet" climbs the hint ladder, like a wrong tap. Once the ladder is at its last step, a
 *   further "Not yet" logs the screen as not yet and lets the lesson move on.
 *
 * The child sees no score: the buttons sit in the grown-up strip, and the spoken lines are the
 * same encouraging hints and praise as on any screen. Pressing neither (just Next) logs nothing.
 * Handed to the child, there is no grown-up listening, so the buttons are not shown at all.
 */
import type { Screen } from "@playhouse/curriculum"
import { scoredResult, type AttemptResult, type HintLevel } from "./mastery"

export type SpokenMark = "got-it" | "not-yet"

/** Screens the child answers out loud, with nothing to tap: the grown-up marks these. */
export function isSpoken(s: Screen): boolean {
	if (s.type === "say-aloud") return true
	if (s.type === "read-word")
		return !(Array.isArray(s.options) && s.options.length > 0 && s.answer !== undefined)
	return false
}

/**
 * The hint ladder for speaking screens when the lesson gives none. Each step makes the job
 * smaller; none of them voices a letter sound on its own (speech can't make pure sounds).
 */
export const SPOKEN_HINTS: [string, string, string] = [
	"Let's try again. Take your time.",
	"Listen to your grown-up say it first. Then you say it.",
	"Let's say it together.",
]

/** Said to the child when the grown-up marks "Not yet" at the last step: calm, no score. */
export const SPOKEN_LATER = "That's okay. We'll come back to it another day."

export type SpokenStep =
	| { kind: "narrow"; hint: HintLevel }
	| { kind: "log"; result: AttemptResult; hint: HintLevel }

/** What a grown-up's mark does, given the highest hint step used on the screen so far. */
export function spokenStep(hint: HintLevel, mark: SpokenMark): SpokenStep {
	if (mark === "got-it") return { kind: "log", result: scoredResult(hint), hint }
	if (hint < 3) return { kind: "narrow", hint: (hint + 1) as HintLevel }
	return { kind: "log", result: "incorrect", hint: 3 }
}
