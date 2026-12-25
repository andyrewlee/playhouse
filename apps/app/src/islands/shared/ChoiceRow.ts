/** A segmented control whose words are never cut: on a narrow phone the row scrolls sideways instead. */
import * as stylex from "@stylexjs/stylex"
import {
	SegmentedControl,
	type SegmentedControlOptions,
} from "@playhouse/uicontext/SegmentedControl"
import type { Html } from "effect/ui/html"
import { sx } from "../sx"

const styles = stylex.create({
	row: { overflowX: "auto", maxInlineSize: "100%", scrollbarWidth: "none" },
	whole: { inlineSize: "max-content", maxInlineSize: "none" },
})

export const ChoiceRow = <M>(h: Html.H<M>, options: Omit<SegmentedControlOptions<M>, "style">) =>
	sx(h.div, undefined, styles.row)
		.key(`row-${options.key ?? options.label}`)
		.children(SegmentedControl(h, { ...options, style: styles.whole }))
