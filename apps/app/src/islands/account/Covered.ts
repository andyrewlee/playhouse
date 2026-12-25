/** Over the whole window while another kid's day is brought here, so nothing is ticked for the wrong one. */
import { color, font, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { sx } from "../sx"

const styles = stylex.create({
	cover: {
		position: "fixed",
		inset: 0,
		zIndex: 1000,
		display: "grid",
		placeItems: "center",
		padding: 24,
		textAlign: "center",
		fontSize: font.lg,
		fontWeight: weight.semibold,
		color: color.fg,
		backgroundColor: "light-dark(rgb(255 255 255 / 0.9), rgb(24 24 27 / 0.9))",
	},
})

export const Covered = <M>(h: Html.H<M>, words: string) =>
	sx(h.div, "app-cover", styles.cover).key("cover").attr("role", "status").children(words)
