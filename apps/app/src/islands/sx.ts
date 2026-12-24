/**
 * StyleX for Effect UI's `h` builder: `sx(h.div, "progress-card", styles.card)` puts the marker
 * class and StyleX's hashed classes on the element, and any dynamic style inline. The marker is a
 * plain class name tests can find, as `@playhouse/ui/sx` does for a class name string.
 */
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import type { SxStyle } from "@playhouse/ui/sx"

/** Any element builder: `.class` returns the element, whose `.style` returns it again. */
interface Styleable {
	class(...tokens: ReadonlyArray<Html.ClassToken>): { style(style: Html.Style): unknown }
}

export function sx<B extends Styleable>(
	builder: B,
	marker: string | undefined,
	...styles: ReadonlyArray<SxStyle>
): ReturnType<B["class"]> {
	const { className, style } = stylex.props(...styles)
	const classed = builder.class(marker, className)
	return (style ? classed.style(style as Html.Style) : classed) as ReturnType<B["class"]>
}
