import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import { reviewState, type Attempt } from "./mastery"
import { isSpoken, SPOKEN_HINTS, SPOKEN_LATER, spokenStep } from "./saymark"

describe("the grown-up marks each read-aloud", () => {
	test("say-aloud and a read-word with nothing to tap are speaking screens; tap screens are not", () => {
		const screens: [Screen, boolean][] = [
			[{ type: "say-aloud", say: "Say a word that rhymes with bed." }, true],
			[{ type: "read-word", say: "Read this word to your grown-up.", word: "dog" }, true],
			[
				{
					type: "read-word",
					say: "Read it.",
					word: "cat",
					options: [{ picture: "cat" }, { picture: "car" }],
					answer: 0,
				},
				false,
			],
			[{ type: "choose", say: "Find the cat", options: [{ picture: "cat" }], answer: 0 }, false],
			[{ type: "listen", say: "Listen." }, false],
		]
		for (const [s, spoken] of screens) expect(isSpoken(s)).toBe(spoken)
	})

	test("Got it logs right, or not yet once the answer was modelled; Not yet climbs the ladder, then logs not yet", () => {
		expect(spokenStep(0, "got-it")).toEqual({ kind: "log", result: "correct", hint: 0 })
		expect(spokenStep(2, "got-it")).toEqual({ kind: "log", result: "correct", hint: 2 })
		expect(spokenStep(3, "got-it")).toEqual({ kind: "log", result: "incorrect", hint: 3 })
		expect(spokenStep(0, "not-yet")).toEqual({ kind: "narrow", hint: 1 })
		expect(spokenStep(2, "not-yet")).toEqual({ kind: "narrow", hint: 3 })
		expect(spokenStep(3, "not-yet")).toEqual({ kind: "log", result: "incorrect", hint: 3 })
	})

	test("the words the child hears are calm, with no score and no em dashes", () => {
		for (const line of [...SPOKEN_HINTS, SPOKEN_LATER]) {
			expect(line).not.toMatch(/—|wrong|score|point|star/i)
		}
	})

	test("a grown-up's mark moves the review box like a right tap", () => {
		const row = (day: string, result: Attempt["result"], hint: 0 | 3 = 0): Attempt => ({
			attempt_id: `${day}-${result}`,
			child_id: "c1",
			skill_id: "read-aloud",
			standard: "RF.K.3.a",
			timestamp: `${day}T10:00:00.000Z`,
			session_id: day,
			source: "app",
			prompt_type: "recall_say",
			num_choices: null,
			result,
			hint_level: hint,
			scored_by: "parent",
			box_before: null,
			box_after: null,
			context: { before_nap_or_bed: false, child_state: null },
			note: "screen 2 (say-aloud): grown-up marked",
			evidence_ref: null,
		})
		const up = reviewState(
			[row("2026-12-01", "correct"), row("2026-12-02", "correct")],
			"read-aloud",
			"k3",
		)
		expect(up.box).toBe(2)
		expect(up.mastery).toBe("developing")
		const helped = reviewState([row("2026-12-01", "incorrect", 3)], "read-aloud", "k3")
		expect(helped.box).toBe(1)
		expect(helped.mastery).toBe("not-started")
	})
})
