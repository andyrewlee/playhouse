import * as stylex from "@stylexjs/stylex"
import type { CompiledStyles, InlineStyles, StyleXArray } from "@stylexjs/stylex"

/** What stylex.props takes: compiled styles, falsy values to skip, or a dynamic style's tuple. */
export type SxStyle = StyleXArray<
	CompiledStyles | null | undefined | boolean | Readonly<[CompiledStyles, InlineStyles]>
>

/**
 * StyleX's class names, and any inline style its dynamic styles need, with a plain marker class in
 * front, because tests and the research checks find elements by class name while StyleX's own class
 * names are hashed: `sx("sp-choice", styles.choice, on && styles.on).className`. Effect UI views use
 * apps/app/src/islands/sx.ts, which puts the same on an element.
 */
export function sx(
	marker: string | undefined,
	...styles: ReadonlyArray<SxStyle>
): { className: string; style?: Readonly<Record<string, string | number>> } {
	const { className, style } = stylex.props(...styles)
	const out = [marker, className].filter(Boolean).join(" ")
	return style
		? { className: out, style: style as Readonly<Record<string, string | number>> }
		: { className: out }
}
