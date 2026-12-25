/** What the three weekly pages (words, math mix, book) share. */
import { color, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { Inline } from "../shared/Markdown"
import { sx } from "../sx"

export const styles = stylex.create({
	head: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		justifyContent: "space-between",
		gap: space.md,
	},
	turn: { display: "flex", gap: space.sm },
	days: { listStyle: "none", padding: 0, margin: 0, maxWidth: "68ch" },
	day: {
		paddingBlock: space.xl,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
	},
	dayHead: { display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: space.md },
	title: { fontSize: font.lg, fontWeight: weight.semibold, margin: 0 },
	text: { marginBlock: space.sm, lineHeight: 1.5 },
	/** What the child reads: large, with room between the words. */
	words: {
		listStyle: "none",
		padding: 0,
		marginBlock: space.lg,
		display: "flex",
		flexWrap: "wrap",
		columnGap: space.xxl,
		rowGap: space.md,
		fontSize: "1.5rem",
		lineHeight: 1.4,
	},
	story: { fontSize: "1.25rem", lineHeight: 1.7, marginBlock: space.lg },
	problems: { paddingInlineStart: 32, marginBlock: space.lg, maxWidth: "68ch" },
	/** Room to work under each one when it is printed. */
	problem: { listStyleType: "decimal", paddingBlock: space.md, fontSize: font.lg, lineHeight: 1.5 },
	answer: { listStyleType: "decimal", paddingBlock: space.sm, lineHeight: 1.5 },
	summary: { cursor: "pointer", fontWeight: weight.semibold, paddingBlock: space.md },
	list: { listStyle: "none", padding: 0, marginBlock: space.md },
	item: { paddingBlock: space.md, lineHeight: 1.5 },
	good: { paddingInlineStart: space.xl, marginBlock: space.sm },
	bullet: { listStyleType: "disc", paddingBlock: space.xs, lineHeight: 1.5 },
	column: { maxWidth: "68ch" },
})

export const Text = <M>(h: Html.H<M>, text: string) =>
	sx(h.p, undefined, styles.text).children(...Inline(h, text))
