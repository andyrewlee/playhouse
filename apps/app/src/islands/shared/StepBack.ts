/**
 * "Step back when stuck" for Effect UI pages (parent/stepback.ts). A suggestion only: nothing is
 * locked, and the child never sees it.
 *
 * - On Today, every lesson of the level that was hard twice, newest first, three at most, with the
 *   lesson it builds on:
 *
 *     StepBackList(h, { items: stepBacks(plan, attempts, today), name, today })
 *
 * - On the lesson page, a note shown only when this lesson was hard twice, pointing to the lesson
 *   it builds on:
 *
 *     StepBackNote(h, { lesson, attempts, name, today })
 */
import type { CourseLesson } from "@playhouse/curriculum"
import { Callout } from "@playhouse/uicontext/Callout"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { fillText } from "../../course/personalize"
import type { Attempt } from "../../engine/mastery"
import { stepBack, stepBackWords, type StepBack } from "../../parent/stepback"
import { sx } from "../sx"

const href = (id: string) => `#/lesson/${encodeURIComponent(id)}`

const styles = stylex.create({
	/** The link line under the lesson page's note. */
	link: { marginTop: "0.5rem", marginInline: 0, marginBottom: 0 },
})

export interface StepBackListOptions {
	readonly items: ReadonlyArray<StepBack>
	/** The child's name, for lesson titles that use it. */
	readonly name: string
	/** Today, as YYYY-MM-DD: the come-back day is said from it ("Thursday"). */
	readonly today: string
}

/** The heading and the list, or nothing when no lesson was hard twice. */
export const StepBackList = <M>(h: Html.H<M>, { items, name, today }: StepBackListOptions) =>
	items.length === 0
		? null
		: [
				sx(h.h3, undefined, ps.subTitle)
					.key("step-back-title")
					.id("step-back-title")
					.children("A step back"),
				sx(h.ul, "ask-again-list")
					.key("step-back-list")
					.attr("aria-labelledby", "step-back-title")
					.children(
						items.slice(0, 3).map((s) =>
							h.li.key(s.lesson.id).children(
								sx(h.p, undefined, ps.m0).children(stepBackWords(s, name, today)),
								sx(h.p, undefined, ps.m0, ps.small).children(
									s.target && !s.ready
										? [
												h.a
													.key("target")
													.attr("href", href(s.target.id))
													.children(`Open "${fillText(s.target.title, name)}"`),
												" · ",
											]
										: null,
									h.a
										.attr("href", href(s.lesson.id))
										.children(`${s.ready ? "Try" : "See"} "${fillText(s.lesson.title, name)}"`),
								),
							),
						),
					),
			]

export interface StepBackNoteOptions {
	readonly lesson: CourseLesson
	readonly attempts: Attempt[]
	/** The child's name, for lesson titles that use it. */
	readonly name: string
	/** Today, as YYYY-MM-DD. */
	readonly today: string
}

/** The note on the lesson page, or nothing when this lesson isn't stuck. */
export const StepBackNote = <M>(
	h: Html.H<M>,
	{ lesson, attempts, name, today }: StepBackNoteOptions,
) => {
	const s = stepBack(lesson, attempts, today)
	if (!s) return null
	return (
		Callout(
			h,
			{ tone: "success", style: ps.my3 },
			h.span.children(
				sx(h.p, undefined, ps.m0).children(stepBackWords(s, name, today)),
				s.target &&
					!s.ready &&
					sx(h.p, undefined, styles.link).children(
						h.a
							.attr("href", href(s.target.id))
							.children(`Open "${fillText(s.target.title, name)}"`),
					),
			),
		)
			// A tip beside the lesson, not news: a note, not a live status.
			.attrs({ role: "note", "data-testid": "step-back" })
	)
}
