/** The weekly math mix: old and new problems in any order, with the answers folded away underneath. */
import type { MixWeek } from "@playhouse/curriculum"
import type { Html } from "effect/ui/html"
import { courseLesson } from "../../course/data"
import { Inline } from "../shared/Markdown"
import { sx } from "../sx"
import { styles, Text } from "./styles"

/** `timers` false: the family has clocks off, so a timed week is one like any other. */
export const MixPart = <M>(h: Html.H<M>, w: MixWeek, timers: boolean) => [
	Text(
		h,
		w.timed && timers
			? `This one is practice for a timed test. Clear the table, set a timer for ${w.timed} minutes, and don't help. When it rings, draw a line and let your child finish. Look at what they knew, not at the clock.`
			: "Your child works alone, on paper, and shows the steps. A hard one gets a circle and another try at the end. After about 30 minutes, stop. What's left can wait for another day, or be left out.",
	),
	sx(h.ol, undefined, styles.problems).children(
		w.problems.map((p, i) =>
			sx(h.li, undefined, styles.problem)
				.key(`${i} ${p.ask}`)
				.children(...Inline(h, p.ask)),
		),
	),
	h.details.key("answers").children(
		sx(h.summary, undefined, styles.summary).children("Answers, for the grown-up"),
		Text(
			h,
			"Go over it together the same day. For a wrong one, ask “How did you think about it?” before you say anything. Two misses from one lesson? Open that lesson again next week.",
		),
		sx(h.ol, undefined, styles.problems).children(
			w.problems.map((p, i) => {
				const lesson = courseLesson(p.from)
				return sx(h.li, undefined, styles.answer)
					.key(`${i} ${p.ask}`)
					.children(
						h.b(...Inline(h, p.answer)),
						p.how ? h.span.children(" ", ...Inline(h, p.how)) : null,
						lesson
							? h.span.children(
									" From ",
									h.a.attr("href", `#/lesson/${encodeURIComponent(p.from)}`).children(lesson.title),
									".",
								)
							: null,
					)
			}),
		),
	),
]
