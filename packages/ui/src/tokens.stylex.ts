/**
 * The design tokens, owned by StyleX, with uicontext's default theme as their values: neutral
 * grays, one burgundy accent, Inter. A test in packages/uicontext checks they still match the kit
 * (packages/uicontext/src/tokens.stylex.ts). Every key starts with "--", so StyleX keeps the
 * literal custom property names and the lesson screens' named classes can read them.
 *
 * Every colour is a light-dark() pair, as in the kit: the nearest `color-scheme` picks the value.
 * THEME_SCRIPT sets it on <html>, and the child's screens set `light` for themselves.
 */
import * as stylex from "@stylexjs/stylex"

/** Text on --primary and --accent, and each tone's ink on its background, pass WCAG AA (4.5:1). */
export const colors = stylex.defineVars({
	"--background": "light-dark(#fafafa, #09090b)",
	"--foreground": "light-dark(#18181b, #fafafa)",
	"--card": "light-dark(#ffffff, #111113)",
	"--primary": "light-dark(#7a2248, #dd90ae)",
	"--primary-foreground": "light-dark(#ffffff, #2a0b18)",
	"--secondary": "light-dark(#f4f4f5, #1f1f23)",
	"--secondary-foreground": "light-dark(#18181b, #fafafa)",
	"--muted": "light-dark(#f4f4f5, #18181b)",
	"--muted-foreground": "light-dark(#5c5c66, #a1a1aa)",
	"--border": "light-dark(#e2e2e6, #303036)",
	"--ring": "light-dark(#7a2248, #dd90ae)",
	"--destructive": "light-dark(#a32824, #fa9696)",
	/** Unit numbers and highlights: a soft tint of the accent, with ink on it. */
	"--accent": "light-dark(#f3e4ea, #3a2430)",
	"--accent-foreground": "light-dark(#5e1a37, #f0c6d6)",
	/** A soft wash of the primary, for selected rows. */
	"--primary-wash": "light-dark(#faf3f6, #21161b)",

	"--tone-green-bg": "light-dark(#e7f5ec, #12291b)",
	"--tone-green-ink": "light-dark(#116534, #4ade80)",
	"--tone-yellow-bg": "light-dark(#fcf3dc, #2b230c)",
	"--tone-yellow-ink": "light-dark(#785204, #facc15)",
	"--tone-blue-bg": "light-dark(#e8eefc, #14213a)",
	"--tone-blue-ink": "light-dark(#1c4acd, #7eb6fb)",
	"--tone-red-bg": "light-dark(#fbeae9, #331716)",
	"--tone-red-ink": "light-dark(#a32824, #fa9696)",
	"--tone-gray-bg": "light-dark(#efeff1, #27272a)",
	"--tone-gray-ink": "light-dark(#4b4b55, #c4c4cc)",

	/** The child's screens: bright, countable colours. Always on a light page. */
	"--kid-red": "#e5484d",
	"--kid-blue": "#3b82c4",
	"--kid-yellow": "#f5c142",
	"--kid-green": "#46a758",
	"--kid-purple": "#8a5cc2",
	"--kid-orange": "#f08a3c",
})

/** Corner radius of cards and panels: the kit's `corner.card` and `corner.control`. */
export const radii = stylex.defineVars({
	"--radius": "12px",
	/** Buttons, fields and small panels. */
	"--radius-control": "8px",
})

/** Elevation: the kit's `elevation.card` and `elevation.raised`. */
export const shadows = stylex.defineVars({
	"--shadow-card": "0 1px 2px light-dark(rgb(24 24 27 / 0.05), rgb(0 0 0 / 0.5))",
	"--shadow-raised":
		"0 1px 2px light-dark(rgb(24 24 27 / 0.04), rgb(0 0 0 / 0.4)), 0 4px 12px -2px light-dark(rgb(24 24 27 / 0.1), rgb(0 0 0 / 0.5))",
})

/**
 * Child sizing: tap target and gap between targets. These are the pre-K defaults; ChildArea sets
 * them per level inline (see sizes.ts, which holds the research numbers).
 */
export const space = stylex.defineVars({
	"--tap": "96px",
	"--child-gap": "24px",
})

/** Type: the child's text size (per level, like --tap) and the grown-up font stacks and sizes. */
export const type = stylex.defineVars({
	"--child-font": "24px",
	/** Grown-up text and titles: Inter, bundled with the app (fonts.css), so it looks the same offline. */
	"--type-sans":
		'"Inter Variable", "Inter", "Inter Fallback", ui-sans-serif, system-ui, -apple-system, sans-serif',
	/**
	 * The child's words: Andika, made for early readers (single-storey a and g, clear l, I and 1),
	 * so letters on screen look like the ones they learn to write.
	 */
	"--type-child": '"Andika", "Inter Variable", system-ui, sans-serif',
	"--type-mono": 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
	"--type-meta": "0.75rem",
	"--type-control": "0.8125rem",
})
