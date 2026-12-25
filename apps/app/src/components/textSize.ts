import * as stylex from "@stylexjs/stylex"
import { density, font } from "@playhouse/uicontext/tokens.stylex"

const COARSE = "@media (pointer: coarse)"

/**
 * The kit's text sizes and row heights, the same at a browser's usual 16px text but in rem, so grown-up pages
 * grow for someone who asks their browser for larger text. The app's own sizes are in rem for the same reason.
 * A size added to the kit needs its line here (textSize.test.ts).
 */
const text = stylex.createTheme(font, {
	xxs: "0.625rem",
	xs: "0.6875rem",
	meta: "0.75rem",
	sm: "0.8125rem",
	base: "0.875rem",
	prose: "0.9375rem",
	lg: "1rem",
	xl: "1.25rem",
	xxl: "1.5rem",
})

/** Rows with a set height, or larger words would be cut off in them. */
const rows = stylex.createTheme(density, {
	chip: "1.5rem",
	control: { default: "1.75rem", [COARSE]: "max(1.75rem, 44px)" },
	field: { default: "2rem", [COARSE]: "max(2rem, 44px)" },
	menuRow: { default: "2rem", [COARSE]: "max(2rem, 44px)" },
	navRow: { default: "1.75rem", [COARSE]: "max(1.75rem, 44px)" },
	row: { default: "2.25rem", [COARSE]: "max(2.25rem, 44px)" },
	listRow: "2.75rem",
	header: "2.75rem",
	sidebar: "min(15.25rem, 340px)",
	prose: "41rem",
})

/** Set on <html> before the app starts, so menus and dialogs outside the app's root have it too. */
export const growWithText = (): void => {
	const { className } = stylex.props(text, rows)
	document.documentElement.classList.add(...(className ?? "").split(" ").filter(Boolean))
}
