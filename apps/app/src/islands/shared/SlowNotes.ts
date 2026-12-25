/**
 * Quiet notes that point to what to change and who to ask: once reading checks keep coming back "Not yet"
 * (parent/slowReading.ts), and after one quick look with a line in "Extra help now" (parent/quickLooks.ts).
 */
import type { LevelId } from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import type { Html } from "effect/ui/html"
import type { Progress } from "../../engine/progress"
import { ps } from "../../components/parentStyles"
import { lowLook, type Look, type LookPart, type LowLook } from "../../parent/quickLooks"
import { readingIsSlow, SLOW_MATH_HEADING, SLOW_READING_HEADING } from "../../parent/slowReading"
import { sx } from "../sx"

const PARTS = {
	reading: { subject: "Reading", at: "slow-reading", guide: SLOW_READING_HEADING },
	math: { subject: "Math", at: "slow-math", guide: SLOW_MATH_HEADING },
} as const

/** A note for each subject that needs one, at the level the child does it in. `onBetter`: the low line has moved up. */
export const SlowNotes = <M>(
	h: Html.H<M>,
	progress: Progress,
	levels: Readonly<Record<LookPart, LevelId>>,
	onBetter?: (look: Look) => M,
) =>
	(["reading", "math"] as const).map((part) => {
		const low = lowLook(progress, levels[part], part)
		if (low) return LowNote(h, low, onBetter)
		return part === "reading" && readingIsSlow(progress, levels.reading)
			? sx(h.div, undefined, ps.header)
					.key("slow reading")
					.children(
						Callout(h, { tone: "info", title: "Reading is slow to come" }, [
							"The latest reading checks came back mostly \"Not yet\". That's common, and it isn't your fault or your child's. ",
							h.a
								.attr("href", `#/level/${levels.reading}?at=slow-reading`)
								.children("What to change this week, and when to ask for help"),
						]).attr("role", "note"),
					)
			: null
	})

const LowNote = <M>(h: Html.H<M>, { look, again }: LowLook, onBetter?: (look: Look) => M) => {
	const { subject, at, guide } = PARTS[look.part]
	const link = (text: string) => h.a.attr("href", `#/level/${look.level}?at=${at}`).children(text)
	// In the first weeks of Kindergarten a low line mostly means nobody has taught it yet.
	const early = look.level === "k3" && look.season === "fall"
	return sx(h.div, undefined, ps.header)
		.key(`low ${look.id}`)
		.children(
			Callout(
				h,
				{
					tone: "info",
					title: early ? `${subject}: teach first, then look again` : `${subject}: extra help now`,
				},
				[
					early
						? 'A line of the fall look came out in "Extra help now". In fall that usually means nobody has taught it yet. Take more time over the first unit, and look at that line again in week 8. The same then? Start the list in '
						: `A line of the ${look.season} look came out in "Extra help now". That's common, and it isn't your fault or your child's. Start the list in `,
					link(`"${guide}"`),
					early ? "." : " this week, and look at that line again every 2 weeks.",
					again
						? " If the same line was there last time too, ask for an evaluation now. That page says who to ask and what to write."
						: null,
					onBetter
						? sx(h.div, undefined, ps.actions, ps.my3).children(
								Button(h, { size: "sm", emphasis: "soft" })
									.on("click", onBetter(look))
									.children("That line has moved up"),
							)
						: null,
				],
			).attr("role", "note"),
		)
}
