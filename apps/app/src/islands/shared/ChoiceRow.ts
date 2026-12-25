/**
 * A segmented control whose words are never cut: on a narrow phone the row scrolls sideways instead, and
 * its end fades while there is more to scroll to (in browsers that can tie a style to scrolling).
 */
import * as stylex from "@stylexjs/stylex"
import {
	SegmentedControl,
	type SegmentedControlOptions,
} from "@playhouse/uicontext/SegmentedControl"
import type { Html } from "effect/ui/html"
import { sx } from "../sx"

/** As uicontext's Table does it: a fade over the end that moves out past it as the row is scrolled. */
const edgeFade = stylex.keyframes({
	from: { maskPosition: "-32px 0" },
	to: { maskPosition: "0 0" },
})

const styles = stylex.create({
	row: {
		overflowX: "auto",
		maxInlineSize: "100%",
		scrollbarWidth: "none",
		maskImage: "linear-gradient(to right, black calc(100% - 32px), transparent)",
		maskRepeat: "no-repeat",
		// A row that fits has nothing to scroll, so its fade stays past the end.
		maskSize: "calc(100% + 32px) 100%",
		maskPosition: "0 0",
		animationName: edgeFade,
		animationFillMode: "both",
		animationTimingFunction: "linear",
		animationTimeline: "scroll(self inline)",
	},
	whole: { inlineSize: "max-content", maxInlineSize: "none" },
})

export const ChoiceRow = <M>(h: Html.H<M>, options: Omit<SegmentedControlOptions<M>, "style">) =>
	sx(h.div, undefined, styles.row)
		.key(`row-${options.key ?? options.label}`)
		.children(SegmentedControl(h, { ...options, style: styles.whole }))
