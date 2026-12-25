/**
 * The parent's card on Today for a fall, winter or spring look (parent/quickLooks.ts): where the lists are,
 * and one answer for reading and one for numbers. The child does the lists beside the parent, off this page.
 */
import { Button } from "@playhouse/uicontext/Button"
import { ToggleGroup } from "@playhouse/uicontext/ToggleGroup"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { STATUS_ORDER, type Progress, type Status } from "../../engine/progress"
import { lookStatus, lookTitle, type Look } from "../../parent/quickLooks"
import { sx } from "../sx"

const styles = stylex.create({
	card: { marginBottom: 20 },
	title: { marginTop: 0 },
	skip: { marginTop: 12 },
})

/** The columns of the page's tables, best first. */
const COLUMNS: ReadonlyArray<{ readonly value: Status; readonly label: string }> = [
	{ value: "got-it", label: "On the way" },
	{ value: "emerging", label: "Practice more" },
	{ value: "not-yet", label: "Extra help now" },
]

const NEXT: Readonly<Record<Status, string>> = {
	"got-it": "Carry on. There is nothing to add.",
	emerging:
		"Do the practice under that look for 5 minutes a day, and look at that one line again in 4 weeks.",
	"not-yet": "The note at the top of this page says what to do this week.",
}

export interface QuickLooksOptions<M> {
	readonly looks: ReadonlyArray<Look>
	readonly progress: Progress
	/** Timers are off for this child: the minute is kept where they don't see it. */
	readonly noTimers?: boolean | undefined
	readonly onMark: (look: Look, status: Status) => M
	readonly onSkip: (looks: ReadonlyArray<Look>) => M
}

/** The card, or nothing when no look is up. */
export const QuickLooks = <M>(
	h: Html.H<M>,
	{ looks, progress, noTimers, onMark, onSkip }: QuickLooksOptions<M>,
) => {
	if (looks.length === 0) return null
	const open = looks.filter((look) => lookStatus(progress, look) === undefined)
	return sx(h.section, "quick-looks", ps.card, styles.card)
		.attr("aria-labelledby", "quick-looks-title")
		.children(
			sx(h.h2, undefined, ps.subTitle, styles.title)
				.id("quick-looks-title")
				.children("For you: is your child keeping up?"),
			sx(h.p, undefined, ps.m0).children(
				"Three times a year, do a few one-minute lists side by side, reading one day and numbers another. Any day in the next week or two is fine. Don't tell your child a score.",
				noTimers
					? " Timers are off for your child: keep the minute on a clock they can't see, and stop them with a thank you."
					: null,
			),
			looks.map((look) => {
				const status = lookStatus(progress, look)
				return h.div.key(look.id).children(
					sx(h.h3, undefined, ps.subTitle).children(lookTitle(look)),
					sx(h.p, undefined, ps.m0).children(
						h.a
							.attr("href", `#/level/${look.level}?at=quick-looks`)
							.children(
								`Open the ${look.season} ${look.part === "math" ? "number" : "reading"} lists`,
							),
						". Then mark where the lowest line came out.",
					),
					ToggleGroup<M>(h, {
						key: look.id,
						label: `${lookTitle(look)}, the lowest line`,
						items: COLUMNS,
						value: status ? [status] : [],
						// Pressing the answer that is already on keeps it.
						onChange: (value) =>
							onMark(look, STATUS_ORDER.find((s) => s === value[0]) ?? status ?? "not-yet"),
						style: ps.my3,
					}),
					status ? sx(h.p, undefined, ps.m0).children(NEXT[status]) : null,
				)
			}),
			open.length > 0
				? Button(h, { size: "sm", emphasis: "ghost", style: styles.skip })
						.on("click", onSkip(open))
						.children("Skip it this time")
				: null,
		)
}
