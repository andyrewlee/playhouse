/**
 * What the child's home screens share, as Effect UI view functions: the top line (a hello and the
 * grown-ups' hold button), the grid of big coloured tiles, and the calm "time to play away from the
 * screen" note. Used by KidHomePage (Hand to child) and ChildModePage (a week's games).
 *
 * Big targets: each tile is a real button at least 180px tall, named by its words; its picture is
 * hidden from screen readers. Styled with StyleX; `tiles` and `tile` are marker classes tests find
 * the tiles by, with no CSS of their own.
 */
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { HoldButton } from "../shared/HoldButton"
import { sx } from "../sx"

/** A thicker focus ring than the grown-up pages', for buttons on the child's screens. */
export const kidFocus = stylex.create({
	ring: {
		outline: { default: null, ":focus-visible": "5px solid var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 4 },
	},
})

export const kid = stylex.create({
	/** The column every child screen sits in. */
	screen: { padding: 18, maxWidth: 1100, marginInline: "auto" },
	top: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 },
	hello: {
		fontSize: "clamp(2rem, 6vw, 3.2rem)",
		color: "var(--kid-purple)",
		lineHeight: 1.15,
		marginTop: 0,
		marginInline: 0,
		marginBottom: "0.4em",
	},
	tiles: {
		display: "grid",
		gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
		gap: 18,
		marginTop: 16,
	},
	tile: {
		position: "relative",
		borderWidth: 0,
		borderRadius: 30,
		minHeight: 180,
		padding: 18,
		cursor: "pointer",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "center",
		gap: 10,
		boxShadow: { default: "0 6px 0 rgba(0, 0, 0, 0.15)", ":active": "0 2px 0 rgba(0, 0, 0, 0.15)" },
		transform: { default: null, ":active": "translateY(4px)" },
		color: "#fff",
	},
	tileIcon: { fontSize: "3.4rem" },
	tileLabel: {
		fontSize: "1.25rem",
		fontWeight: 800,
		textAlign: "center",
		textShadow: "0 1px 2px rgba(0, 0, 0, 0.25)",
	},
	/** Light tiles take dark text, so labels stay readable (WCAG 3:1 for large text). */
	darkText: { color: "var(--foreground)", textShadow: "none" },
	red: { backgroundColor: "var(--kid-red)" },
	blue: { backgroundColor: "var(--kid-blue)" },
	yellow: { backgroundColor: "var(--accent)" },
	green: { backgroundColor: "var(--tone-green-ink)" },
	purple: { backgroundColor: "var(--kid-purple)" },
	orange: { backgroundColor: "var(--kid-orange)" },
	/** A calm full-height message in the middle of the screen. */
	calm: {
		minHeight: "100dvh",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		justifyContent: "center",
		textAlign: "center",
		padding: 24,
	},
	calmTitle: {
		fontSize: "clamp(2.2rem, 7vw, 3.6rem)",
		color: "var(--kid-purple)",
		lineHeight: 1.15,
		marginTop: 0,
		marginInline: 0,
		marginBottom: "0.4em",
	},
	calmMark: { fontSize: "clamp(4rem, 14vw, 7rem)" },
	text: { lineHeight: 1.45 },
	home: {
		minWidth: 60,
		minHeight: 60,
		borderRadius: 999,
		borderStyle: "none",
		backgroundColor: "#ececf1",
		fontSize: 28,
		lineHeight: 1,
		cursor: "pointer",
	},
})

/** A tile's colour. */
export type TileColor = "red" | "blue" | "yellow" | "green" | "purple" | "orange"

/** One big tile: its words (also its name), its picture, its colour, and what a press sends. */
export interface KidTile<M> {
	readonly key: string
	readonly label: string
	readonly icon: string
	readonly color: TileColor
	readonly onPress: M
}

/** "Hi, Sam!" (or "Let's play!") and the grown-ups' press-and-hold way out; `onHome` adds the child's own way back. */
export const KidTop = <M>(h: Html.H<M>, name: string, onGrownUps: M, onHome?: M) =>
	sx(h.div, undefined, kid.top).children(
		onHome === undefined
			? null
			: sx(h.button, undefined, kid.home, kidFocus.ring)
					.attrs({ type: "button", "aria-label": "Back to the start" })
					.on("click", onHome)
					.children("🏠"),
		sx(h.h1, undefined, kid.hello).children(name ? `Hi, ${name}!` : "Let's play!"),
		// kid-hold: the child screens' thicker focus ring (styles.css), on a button styled there.
		HoldButton(h, { label: "Grown-ups", look: "hold-btn kid-hold", onHold: onGrownUps }),
	)

/** The grid of big tiles. */
export const KidTiles = <M>(h: Html.H<M>, tiles: ReadonlyArray<KidTile<M>>) =>
	sx(h.div, "tiles", kid.tiles).children(
		tiles.map((t) => {
			const light = t.color === "yellow" || t.color === "orange"
			return sx(h.button, "tile", kid.tile, kid[t.color], light && kid.darkText, kidFocus.ring)
				.key(t.key)
				.attrs({ type: "button", "aria-label": t.label })
				.on("click", t.onPress)
				.children(
					sx(h.span, undefined, kid.tileIcon).attr("aria-hidden", "true").children(t.icon),
					sx(h.span, undefined, kid.tileLabel, light && kid.darkText).children(t.label),
				)
		}),
	)

/** A calm stop: a leaf, a heading and a line. */
export const KidCalm = <M>(
	h: Html.H<M>,
	options: { readonly title: string; readonly line: string; readonly heading?: "h1" | "h2" },
) =>
	sx(h.div, undefined, kid.calm).children(
		sx(h.div, undefined, kid.calmMark).attr("aria-hidden", "true").children("🌿"),
		options.heading === "h1"
			? sx(h.h1, undefined, kid.calmTitle).children(options.title)
			: h.h2.children(options.title),
		sx(h.p, undefined, kid.text).children(options.line),
	)
