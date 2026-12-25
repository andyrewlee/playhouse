/**
 * The teacher's edition's safe Markdown, for Effect UI pages: the blocks and inline pieces that
 * parent/markdown.ts reads, drawn with the `h` builder. It builds elements only, so any raw HTML in
 * the source shows as plain text.
 *
 *   Markdown(h, lesson.teacherEdition[0].markdown, 3)
 */
import * as stylex from "@stylexjs/stylex"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { named } from "../../course/names"
import {
	inlineTokens,
	parseBlocks,
	type Block,
	type Inline as InlinePiece,
} from "../../parent/markdown"
import { sx } from "../sx"

/** On a phone each table row becomes a small card with its column names, so nothing scrolls sideways. */
const PHONE = "@media (max-width: 560px)"

const styles = stylex.create({
	md: { lineHeight: 1.6, maxWidth: "70ch" },
	heading: {
		color: "light-dark(#8a5cc2, #b99ae2)",
		marginTop: 14,
		marginInline: 0,
		marginBottom: 6,
	},
	nextHeading: { marginTop: 20 },
	/** The kit's reset takes every gap and list marker away, which would run a guide's paragraphs together. */
	after: { marginTop: "0.75em" },
	/** A verse, a script or an address keeps its lines. */
	lines: { whiteSpace: "pre-line" },
	list: { paddingLeft: 22 },
	bullets: { listStyleType: "disc" },
	numbers: { listStyleType: "decimal" },
	nextItem: { marginTop: "0.35em" },
	/** A list under a point starts close to it. */
	under: { marginTop: "0.2em" },
	quote: {
		borderLeftWidth: 4,
		borderLeftStyle: "solid",
		borderLeftColor: "var(--kid-yellow)",
		marginBlock: 8,
		marginInline: 0,
		paddingBlock: 4,
		paddingInline: 12,
		fontStyle: "italic",
	},
	code: { backgroundColor: "var(--secondary)", borderRadius: 5, paddingBlock: 1, paddingInline: 5 },
	tableWrap: { overflowX: "auto", maxWidth: "100%" },
	table: {
		borderCollapse: "collapse",
		marginBlock: 8,
		marginInline: 0,
		display: { default: null, [PHONE]: "block" },
		width: { default: null, [PHONE]: "100%" },
	},
	head: {
		position: { default: null, [PHONE]: "absolute" },
		width: { default: null, [PHONE]: 1 },
		height: { default: null, [PHONE]: 1 },
		overflow: { default: null, [PHONE]: "hidden" },
		clipPath: { default: null, [PHONE]: "inset(50%)" },
	},
	body: { display: { default: null, [PHONE]: "block" }, width: { default: null, [PHONE]: "100%" } },
	row: {
		display: { default: null, [PHONE]: "block" },
		width: { default: null, [PHONE]: "100%" },
		borderWidth: { default: null, [PHONE]: 1 },
		borderStyle: { default: null, [PHONE]: "solid" },
		borderColor: { default: null, [PHONE]: "var(--border)" },
		borderRadius: { default: null, [PHONE]: 12 },
		paddingBlock: { default: null, [PHONE]: 4 },
		paddingInline: { default: null, [PHONE]: 0 },
		marginTop: { default: null, [PHONE]: 0 },
		marginInline: { default: null, [PHONE]: 0 },
		marginBottom: { default: null, [PHONE]: 8 },
	},
	headCell: {
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		paddingBlock: 6,
		paddingInline: 10,
		textAlign: "left",
		verticalAlign: "top",
	},
	cell: {
		borderWidth: { default: 1, [PHONE]: 0 },
		borderStyle: "solid",
		borderColor: "var(--border)",
		paddingBlock: { default: 6, [PHONE]: 4 },
		paddingInline: 10,
		textAlign: "left",
		verticalAlign: "top",
		display: { default: null, [PHONE]: "block" },
		width: { default: null, [PHONE]: "100%" },
	},
	/** The column name above each cell on a phone. */
	labelled: {
		"::before": {
			content: { default: null, [PHONE]: "attr(data-label)" },
			display: { default: null, [PHONE]: "block" },
			fontWeight: { default: null, [PHONE]: 700 },
			fontSize: { default: null, [PHONE]: "0.85rem" },
			color: { default: null, [PHONE]: "var(--muted-foreground)" },
		},
	},
})

const pieces = <M>(
	h: Html.H<M>,
	list: ReadonlyArray<InlinePiece>,
	md: boolean,
): Array<View.Content<M> | string> =>
	list.map((piece) => {
		if (typeof piece === "string") return piece
		switch (piece.kind) {
			case "code":
				return md
					? sx(h.code, undefined, styles.code).children(piece.text)
					: h.code.children(piece.text)
			case "strong":
				return h.strong.children(pieces(h, piece.children, md))
			case "em":
				return h.em.children(pieces(h, piece.children, md))
			case "link":
				return piece.href === null
					? h.span.children(piece.text)
					: h.a
							.attrs({
								href: piece.href,
								target: /^(https?:|\/printables\/)/i.test(piece.href) ? "_blank" : undefined,
								rel: "noreferrer",
							})
							.children(pieces(h, piece.children, md))
		}
	})

/** Inline Markdown in a line of text: `code`, **bold**, *italic* and safe links. `md` styles code as the teacher's edition does. */
export const Inline = <M>(
	h: Html.H<M>,
	text: string,
	md = false,
): Array<View.Content<M> | string> => pieces(h, inlineTokens(named(text)), md)

/** The same line as words alone, for a name a screen reader says: no marks, and names in place of ids. */
export const inWords = (text: string): string => {
	const words = (tokens: ReadonlyArray<InlinePiece>): string =>
		tokens
			.map((t) => (typeof t === "string" ? t : "children" in t ? words(t.children) : t.text))
			.join("")
	return words(inlineTokens(named(text)))
}

type ListBlock = Extract<Block, { kind: "ul" | "ol" }>
const isList = (b: Block): b is ListBlock => b.kind === "ul" || b.kind === "ol"

/** A list, with the lists set in under its items. */
const List = <M>(h: Html.H<M>, b: ListBlock, gap: stylex.StyleXStyles | false) =>
	sx(
		h[b.kind],
		undefined,
		styles.list,
		b.kind === "ul" ? styles.bullets : styles.numbers,
		gap,
	).children(
		b.items.map((t, j): View.Content<M> =>
			sx(h.li, undefined, styles.lines, j > 0 && styles.nextItem)
				.key(String(j))
				.children(
					Inline(h, t, true),
					(b.under?.[j] ?? [])
						.filter(isList)
						.map((lower, k): View.Content<M> => List(h, lower, styles.under).key(`u${k}`)),
				),
		),
	)

/** A block of Markdown. Headings start at `baseLevel` whatever level the source used, so a page's outline never skips one. */
export const Markdown = <M>(h: Html.H<M>, text: string, baseLevel = 3) => {
	const blocks = parseBlocks(text)
	const top = Math.min(7, ...blocks.map((b) => (b.kind === "h" ? b.level : 7)))
	return sx(h.div, "md", styles.md).children(
		blocks.map((b, k) => {
			const key = `b${k}`
			const before = blocks[k - 1]
			const gap = before !== undefined && before.kind !== "h" && styles.after
			switch (b.kind) {
				case "h": {
					const lv = Math.min(6, baseLevel + b.level - top)
					const tag = h[`h${lv}` as "h3"]
					// Only h3 to h5 take the purple heading style.
					return sx(
						tag,
						undefined,
						before !== undefined && styles.nextHeading,
						lv >= 3 && lv <= 5 && styles.heading,
					)
						.key(key)
						.children(Inline(h, b.text, true))
				}
				case "p":
					return sx(h.p, undefined, styles.lines, gap)
						.key(key)
						.children(Inline(h, b.text, true))
				case "ul":
				case "ol":
					return List(h, b, gap).key(key)
				case "quote":
					return sx(h.blockquote, undefined, styles.quote, styles.lines)
						.key(key)
						.children(Inline(h, b.text, true))
				case "hr":
					return h.hr.key(key)
				case "table":
					// Explicit roles keep it a table to screen readers when a phone stacks each row as a card.
					return sx(h.div, undefined, styles.tableWrap)
						.key(key)
						.children(
							sx(h.table, undefined, styles.table)
								.attr("role", "table")
								.children(
									sx(h.thead, undefined, styles.head).children(
										h.tr.attr("role", "row").children(
											b.head.map((c, j) =>
												sx(h.th, undefined, styles.headCell)
													.key(String(j))
													.attr("role", "columnheader")
													.children(Inline(h, c, true)),
											),
										),
									),
									sx(h.tbody, undefined, styles.body).children(
										b.rows.map((r, j) =>
											sx(h.tr, undefined, styles.row)
												.key(String(j))
												.attr("role", "row")
												.children(
													r.map((c, q) =>
														sx(h.td, undefined, styles.cell, !!b.head[q] && styles.labelled)
															.key(String(q))
															.attrs({ role: "cell", "data-label": b.head[q] ?? "" })
															.children(Inline(h, c, true)),
													),
												),
										),
									),
								),
						)
			}
		}),
	)
}
