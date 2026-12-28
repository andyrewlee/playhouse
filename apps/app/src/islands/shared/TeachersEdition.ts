/**
 * Small parts of the teacher's edition for Effect UI pages: standard codes as chips with their
 * wording on hover, a check's status, and the guidance for one check item.
 *
 *   Codes(h, lesson.standards)
 *   StatusChip(h, "got-it")
 *   CheckGuide(h, item)
 */
import type { CheckItem } from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { DescriptionList } from "@playhouse/uicontext/DescriptionList"
import type { Tone } from "@playhouse/uicontext/variants"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { STATUS_LABEL, type Status } from "../../engine/progress"
import { sortCodes, standardInfo } from "../../engine/standards"
import { stepLines } from "../../parent/steps"
import { sx } from "../sx"
import { Inline } from "./Markdown"

const styles = stylex.create({
	mono: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" },
	/** Some prompts and notes run over several lines. */
	guide: {
		whiteSpace: "pre-line",
		marginBlock: 8,
		marginInline: 0,
	},
})

/** A standard code as a small chip in a mono face, its wording (when known) on hover or long-press. */
export const CodeChip = <M>(h: Html.H<M>, code: string, tone: Tone = "info", title?: string) =>
	Badge(h, { tone, style: styles.mono }).class("std-chip").attr("title", title).children(code)

/** Common Core (and program) codes as small chips, sorted; nothing when there are none. */
export const Codes = <M>(h: Html.H<M>, codes: ReadonlyArray<string>) => {
	const sorted = sortCodes([...codes])
	if (sorted.length === 0) return null
	return sx(h.span, undefined, ps.codes).children(
		sorted.map((c) => CodeChip(h, c, "info", standardInfo(c)?.text ?? c).key(c)),
	)
}

/** Each check status as a badge tone. */
const STATUS_TONE: Record<Status, Tone> = {
	"not-yet": "warning",
	emerging: "info",
	"got-it": "success",
}

/** What was seen for a check item, or "Not checked". */
export const StatusChip = <M>(h: Html.H<M>, status: Status | undefined) =>
	Badge(h, { tone: status ? STATUS_TONE[status] : "neutral", pill: true }).children(
		status ? STATUS_LABEL[status] : "Not checked",
	)

/** The guidance for one check item: what to do, what to look for, and what next. */
export const CheckGuide = <M>(h: Html.H<M>, item: CheckItem, scoring = false) =>
	DescriptionList(h, {
		style: styles.guide,
		items: [
			{ term: "Try this", value: h.span.children(...Inline(h, stepLines(item.prompt))) },
			{ term: "Look for", value: h.span.children(...Inline(h, item.lookFor)) },
			...(!scoring
				? [{ term: "If not yet", value: h.span.children(...Inline(h, item.ifNotYet)) }]
				: []),
			...(!scoring && item.ifEasy
				? [{ term: "If it's easy", value: h.span.children(...Inline(h, item.ifEasy)) }]
				: []),
		],
	})
