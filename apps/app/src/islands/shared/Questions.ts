/**
 * The lesson's "Questions to ask" (docs/socratic-teaching.md) as a list of its five labelled parts,
 * for Effect UI pages. The lesson player's panel (islands/player/Panels.ts) shows the same list.
 *
 *   QuestionList(h, questionsToAsk(lesson, name))
 */
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import type { SxStyle } from "@playhouse/ui/sx"
import type { Question } from "../../parent/questions"
import { sx } from "../sx"
import { Inline } from "./Markdown"

const styles = stylex.create({
	list: { margin: 0, display: "grid", gap: 8 },
	term: { fontWeight: 800 },
	detail: { margin: 0 },
})

export const QuestionList = <M>(
	h: Html.H<M>,
	questions: ReadonlyArray<Question>,
	style?: SxStyle,
) =>
	questions.length === 0
		? null
		: sx(h.dl, undefined, styles.list, style).children(
				questions.map((q, i) =>
					h.div
						.key(`${q.key}-${i}`)
						.children(
							sx(h.dt, undefined, styles.term).children(q.label),
							sx(h.dd, undefined, styles.detail).children(Inline(h, q.text)),
						),
				),
			)
