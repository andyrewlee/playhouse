/**
 * A crossword from a unit's own words (`#/unit/<id>/crossword`), to print: the clues are the
 * meanings the unit's lessons teach. curriculum crossword.ts picks the words and lays them out, so
 * the same seed always makes the same puzzle and its answers.
 */
import {
	clueText,
	crosswordSquares,
	LEVEL_NAMES,
	unitCrossword,
	type Crossword,
	type CrosswordUnit,
	type PlacedWord,
} from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { SegmentedControl } from "@playhouse/uicontext/SegmentedControl"
import { font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseUnit } from "../../course/data"
import { NotFoundEvents, NotFoundView } from "../course/NotFoundPage"
import { enc } from "../course/parts"
import { PrintSheet } from "../fresh/FreshPage"
import { Crumbs } from "../shared/Crumbs"
import { sx } from "../sx"

export const CrosswordMessage = UiSchema.TaggedEnum({
	ClickedToday: {},
	PickedBank: { bank: Schema.String },
	ClickedNew: {},
	/** The puzzle and its answers print apart, so the answers are never on its back. */
	ClickedPrint: { answers: Schema.Boolean },
})
type CrosswordMessage = typeof CrosswordMessage.Type

const PRINT = "@media print"
const SMALL = "@media (max-width: 640px)"

const styles = stylex.create({
	noPrint: { display: { default: null, [PRINT]: "none" } },
	bar: {
		display: { default: "flex", [PRINT]: "none" },
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.md,
		marginBlock: space.lg,
	},
	name: { display: { default: "none", [PRINT]: "block" }, marginBlock: space.md },
	/** Always black on white, like the page it prints. */
	grid: {
		display: "block",
		marginInline: "auto",
		marginBlock: { default: space.lg, [PRINT]: space.sm },
		maxWidth: "100%",
		maxHeight: { default: null, [PRINT]: 420 },
	},
	square: { fill: "#fff", stroke: "#222", strokeWidth: 1.4 },
	number: { fill: "#222", fontSize: 16 },
	letter: { fill: "#222", fontSize: 21, fontWeight: 700, textAnchor: "middle" },
	bank: {
		listStyle: "none",
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "center",
		columnGap: 28,
		rowGap: 4,
		padding: 12,
		marginInline: 0,
		marginBlock: { default: space.lg, [PRINT]: space.sm },
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "currentColor",
		borderRadius: 8,
		fontSize: font.lg,
		fontWeight: weight.medium,
	},
	clues: {
		display: "grid",
		gridTemplateColumns: { default: "1fr 1fr", [SMALL]: "1fr", [PRINT]: "1fr 1fr" },
		columnGap: 40,
		// clues that don't fit under the puzzle go to the next page together
		breakInside: "avoid",
	},
	list: {
		listStyle: "none",
		padding: 0,
		margin: 0,
		fontSize: { default: font.lg, [PRINT]: "14pt" },
		lineHeight: { default: 1.5, [PRINT]: 1.25 },
	},
	clue: {
		display: "grid",
		gridTemplateColumns: "2.2em 1fr",
		paddingBlock: { default: 5, [PRINT]: 2 },
		breakInside: "avoid",
	},
	clueNumber: { fontWeight: weight.medium, fontVariantNumeric: "tabular-nums" },
	key: { marginBlock: space.xl, display: { default: null, [PRINT]: "none" } },
	summary: { cursor: "pointer", fontWeight: weight.medium },
	onlyPrint: { display: { default: "none", [PRINT]: "block" } },
	never: { display: "none" },
})

type H = Html.H<CrosswordMessage>
const SQUARE = 36

const Grid = (h: H, puzzle: Crossword, letters: boolean) => {
	const [w, tall] = [puzzle.cols * SQUARE + 2, puzzle.rows * SQUARE + 2]
	return sx(h.svg, undefined, styles.grid)
		.attrs({
			viewBox: `-1 -1 ${w} ${tall}`,
			width: String(w),
			role: "img",
			"aria-label": letters
				? "The finished crossword"
				: `An empty crossword of ${puzzle.words.length} words`,
		})
		.children(
			crosswordSquares(puzzle).map((s) => {
				const [x, y] = [s.col * SQUARE, s.row * SQUARE]
				return h.g.key(`${s.row}-${s.col}`).children(
					sx(h.rect, undefined, styles.square).attrs({
						x: String(x),
						y: String(y),
						width: String(SQUARE),
						height: String(SQUARE),
					}),
					// the filled-in squares have their numbers in the list under them
					s.number === undefined || letters
						? null
						: sx(h.svgText, undefined, styles.number)
								.attrs({ x: String(x + 3), y: String(y + 15) })
								.children(String(s.number)),
					letters
						? sx(h.svgText, undefined, styles.letter)
								.attrs({ x: String(x + SQUARE / 2), y: String(y + 28) })
								.children(s.letter)
						: null,
				)
			}),
		)
}

/** Across and down, each line said by `say`. */
const Clues = (h: H, puzzle: Crossword, say: (w: PlacedWord) => string) =>
	sx(h.div, undefined, styles.clues).children(
		([true, false] as const).map((across) =>
			h.section.key(across ? "across" : "down").children(
				h.h2.children(across ? "Across" : "Down"),
				sx(h.ul, undefined, styles.list).children(
					puzzle.words
						.filter((w) => w.across === across)
						.map((w) =>
							sx(h.li, undefined, styles.clue)
								.key(w.letters)
								.children(
									sx(h.span, undefined, styles.clueNumber).children(`${w.number}.`),
									h.span.children(say(w)),
								),
						),
				),
			),
		),
	)

/** The last puzzle made, so drawing the page again doesn't lay it out again. */
let last: { unit: CrosswordUnit; seed: number; puzzle: Crossword | undefined } | undefined
const puzzleOf = (unit: CrosswordUnit, seed: number) => {
	if (last?.unit !== unit || last.seed !== seed)
		last = { unit, seed, puzzle: unitCrossword(unit, seed) }
	return last.puzzle
}

export const CrosswordPageNoDeps = Html.component({
	name: "CrosswordPage",
	props: Schema.Struct({ id: Schema.String, seed: Schema.Finite }),
	model: Schema.Struct({
		seed: Schema.Finite,
		bank: Schema.String,
		/** Which of the two the next print is. */
		sheet: Schema.Literals(["puzzle", "answers"]),
	}),
	message: CrosswordMessage,
	events: NotFoundEvents,
}).make({
	init: ($) => ({ seed: $.props.seed, bank: "yes", sheet: "puzzle" as const }),
	update: {
		ClickedToday: ($) => $.emit(NotFoundEvents.RequestedPage({ path: "" })),
		PickedBank: ($, { bank }) => $.evolve({ bank }),
		ClickedNew: ($) => $.evolve({ sheet: "puzzle", seed: (($.model.seed + 7919) % 1_000_000) + 1 }),
		ClickedPrint: ($, { answers }) =>
			$.evolve({ sheet: answers ? "answers" : "puzzle" }).run(PrintSheet.make()),
	},
	view: (h, model) => {
		const unit = courseUnit(h.props.id)
		const puzzle = unit && puzzleOf(unit, model.seed)
		if (!unit || !puzzle) return NotFoundView(h, CrosswordMessage.ClickedToday())
		const levelName = LEVEL_NAMES[unit.level]
		const onAnswers = model.sheet === "answers"
		const words = puzzle.words.map((w) => w.word).toSorted((a, b) => a.localeCompare(b, "en"))
		return sx(h.div, undefined, ps.page).children(
			sx(h.div, undefined, styles.noPrint).children(
				Crumbs(h, [
					["All lessons", "#/library"],
					[levelName, `#/level/${unit.level}`],
					[`Unit ${unit.number}`, `#/unit/${enc(unit.id)}`],
					["Crossword", `#/unit/${enc(unit.id)}/crossword`],
				]),
			),
			PageHeader(h, {
				title: `Crossword: ${unit.title}`,
				description: `${levelName}. ${words.length} words from this unit.`,
			}),
			sx(h.p, undefined, styles.name, onAnswers && styles.noPrint).children(
				"Name: ______________________________",
			),
			sx(h.div, undefined, styles.bar).children(
				SegmentedControl(h, {
					key: "bank",
					label: "Word box",
					value: model.bank,
					options: [
						{ value: "yes", label: "With the words" },
						{ value: "no", label: "Without, harder" },
					],
					onChange: (bank) => CrosswordMessage.PickedBank({ bank }),
				}),
				Button(h, { tone: "neutral" })
					.on("click", CrosswordMessage.ClickedNew())
					.children("New puzzle"),
				Button(h, { tone: "primary" })
					.on("click", CrosswordMessage.ClickedPrint({ answers: false }))
					.children("Print"),
				Button(h, { tone: "neutral" })
					.on("click", CrosswordMessage.ClickedPrint({ answers: true }))
					.children("Print the answers"),
			),
			sx(h.div, undefined, onAnswers && styles.noPrint)
				.key(`puzzle-${model.seed}`)
				.children(
					Grid(h, puzzle, false),
					model.bank === "yes"
						? sx(h.ul, undefined, styles.bank)
								.key("bank")
								.attr("aria-label", "Words to choose from")
								.children(words.map((w) => h.li.key(w).children(w)))
						: null,
					Clues(h, puzzle, clueText),
				),
			sx(h.details, undefined, styles.key)
				.key(`key-${model.seed}`)
				.children(
					sx(h.summary, undefined, styles.summary).children("Answers for the grown-up"),
					Grid(h, puzzle, true),
				),
			sx(h.section, undefined, onAnswers ? styles.onlyPrint : styles.never).children(
				h.h2.children(`Answers: ${unit.title}`),
				Grid(h, puzzle, true),
				Clues(h, puzzle, (w) => w.word),
			),
		)
	},
})

export const CrosswordPage = CrosswordPageNoDeps.pipe(Component.provide(PrintSheet.layer))
