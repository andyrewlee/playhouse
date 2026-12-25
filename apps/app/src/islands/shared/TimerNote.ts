/**
 * What to do where the course asks for a timer, for a family that turned timers off (Settings, or their
 * agent). The words of a lesson stay as they are; this says how to play it without a clock.
 */
import { Callout } from "@playhouse/uicontext/Callout"
import type { Html } from "effect/ui/html"
import type { Settings } from "../../engine/settings"

const TIMER = /\b(?:timers?|stopwatch(?:es)?|(?:against|race|beat) the clock)\b/i

/** Whether this part of the course uses a timer anywhere in its words. */
export const usesTimer = (part: unknown): boolean => TIMER.test(JSON.stringify(part) ?? "")

/** The note, or nothing when timers are on or nothing here uses one. */
export const TimerNote = <M>(h: Html.H<M>, settings: Pick<Settings, "timers">, part: unknown) =>
	settings.timers === false && usesTimer(part)
		? h.div
				.key("timer-note")
				.children(
					Callout(
						h,
						{ tone: "info" },
						"Timers are off for your child, and this uses one. In a game, leave it out: take turns, or play until the cards or questions run out. Keep the clock only where time is what you are measuring, as in an experiment.",
					),
				)
		: null
