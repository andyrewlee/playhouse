/**
 * More like this (`#/lesson/<id>/more`): new problems for a math lesson's skill, to print or to do
 * here. The problems are made on the device by curriculum fresh.ts, so there are always more, and
 * the same step and seed always make the same sheet with the same answers.
 */
import {
	freshFor,
	freshSet,
	isRight,
	LEVEL_NAMES,
	nearlyRight,
	type FreshProblem,
	type FreshStep,
} from "@playhouse/curriculum"
import { Button } from "@playhouse/uicontext/Button"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { color, corner, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLesson } from "../../course/data"
import { lessonPath } from "../../course/paths"
import { Crumbs } from "../shared/Crumbs"
import { ModelArt } from "../shared/Pic"
import { NotFoundEvents, NotFoundView } from "../course/NotFoundPage"
import { ChoiceRow } from "../shared/ChoiceRow"
import { sx } from "../sx"

export const FreshMessage = UiSchema.TaggedEnum({
	ClickedToday: {},
	PickedStep: { step: Schema.String },
	ClickedNew: {},
	/** The problems and their answers print apart: together, a short set has its answers on its back. */
	ClickedPrint: { answers: Schema.Boolean },
	Answered: { index: Schema.Finite, value: Schema.String },
	ClickedCheck: {},
})
type FreshMessage = typeof FreshMessage.Type

/** Opens the browser's own print window for the page. */
export class PrintSheet extends Command.Service<PrintSheet>()("fresh/PrintSheet") {
	static readonly layer = this.toLayer(
		Effect.succeed(() =>
			Effect.callback<void>((resume) => {
				// after the page has drawn what this click asked for
				const print = () => resume(Effect.sync(() => window.print()))
				requestAnimationFrame(() => requestAnimationFrame(print))
			}),
		),
	)
}

const STEPS = [
	{ value: "1", label: "Easier" },
	{ value: "2", label: "Like the lesson" },
	{ value: "3", label: "Harder" },
] as const
const stepOf = (value: string): FreshStep => (value === "1" ? 1 : value === "3" ? 3 : 2)

const PRINT = "@media print"

const styles = stylex.create({
	noPrint: { display: { default: null, [PRINT]: "none" } },
	never: { display: "none" },
	onlyPrint: { display: { default: "none", [PRINT]: "block" } },
	bar: {
		display: { default: "flex", [PRINT]: "none" },
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.md,
		marginBlock: space.lg,
	},
	name: { display: { default: "none", [PRINT]: "block" }, marginBlock: space.md },
	list: {
		listStyle: "none",
		padding: 0,
		marginBlock: space.lg,
		marginInline: 0,
		display: "grid",
		columnGap: 48,
	},
	/** Short problems sit side by side when there is room. */
	pairs: { gridTemplateColumns: { default: "1fr 1fr", "@media (max-width: 640px)": "1fr" } },
	item: {
		display: "grid",
		gridTemplateColumns: "2.2em 1fr",
		alignItems: "baseline",
		paddingBlock: space.lg,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
		breakInside: "avoid",
		fontSize: 20,
		lineHeight: 1.6,
	},
	number: { color: color.muted, fontSize: font.base, fontVariantNumeric: "tabular-nums" },
	/** Room to work on paper. */
	room: { minHeight: { default: null, [PRINT]: 100 } },
	roomInPairs: { minHeight: { default: null, [PRINT]: 140 } },
	/** From Grade 6 the working is longer. */
	roomToWork: { minHeight: { default: null, [PRINT]: 150 } },
	/** Up to Grade 2, print is bigger and lines are longer to write on. */
	early: { fontSize: { default: 20, [PRINT]: 28 } },
	earlyLine: {
		width: { default: "5.5em", [PRINT]: "4.2em" },
		paddingBlock: { default: 6, [PRINT]: 10 },
	},
	picture: { width: 220, maxWidth: "100%", marginBlock: space.sm },
	input: {
		width: "5.5em",
		boxSizing: "border-box",
		fontFamily: "inherit",
		fontSize: "inherit",
		textAlign: "center",
		color: { default: color.fg, [PRINT]: "transparent" },
		backgroundColor: { default: color.panel, [PRINT]: "transparent" },
		borderWidth: { default: 1, [PRINT]: "0 0 1px" },
		borderStyle: "solid",
		borderColor: { default: color.controlLine, [PRINT]: "currentColor" },
		borderBottomColor: { default: color.controlLine, [PRINT]: "#222" },
		borderRadius: { default: corner.control, [PRINT]: 0 },
		paddingBlock: 6,
		paddingInline: 4,
	},
	small: { width: "3.2em" },
	wide: { width: "min(100%, 16em)", textAlign: "start", paddingInline: 10 },
	answerLine: { marginBlockStart: space.sm },
	blank: {
		display: "inline-block",
		minWidth: "2.4em",
		textAlign: "center",
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: "currentColor",
	},
	choices: { display: "flex", flexWrap: "wrap", gap: space.md, marginBlockStart: space.sm },
	/** Signs are written on the line, so paper needs no buttons. */
	signs: { display: { default: "flex", [PRINT]: "none" } },
	fraction: {
		display: "inline-flex",
		flexDirection: "column",
		alignItems: "center",
		verticalAlign: "middle",
		lineHeight: 1.25,
		marginInline: 3,
	},
	under: {
		borderTopWidth: 1.5,
		borderTopStyle: "solid",
		borderTopColor: "currentColor",
		paddingInline: 4,
		alignSelf: "stretch",
		textAlign: "center",
	},
	mark: {
		display: { default: "block", [PRINT]: "none" },
		fontSize: font.base,
		fontWeight: weight.medium,
	},
	right: { color: color.success },
	wrong: { color: color.danger },
	key: { marginBlock: space.xl },
	summary: { cursor: "pointer", fontWeight: weight.medium },
	answers: {
		listStyleType: "decimal",
		columnCount: { default: 2, "@media (max-width: 640px)": 1 },
		paddingInlineStart: "1.6em",
		lineHeight: 2.1,
		fontSize: font.lg,
	},
})

type H = Html.H<FreshMessage>

/** Fractions stand up, as a book prints them; everything else is as written. `blank` draws a ___. */
function MathText(h: H, text: string, blank: (small: boolean) => View.Input<FreshMessage>) {
	return text.split(/((?:\d+|___)\/(?:\d+|___)|___)/).map((part, i) => {
		const key = String(i)
		if (part === "___") return h.span.key(key).children(blank(false))
		const m = /^(\d+|___)\/(\d+|___)$/.exec(part)
		if (!m) return part === "" ? null : h.span.key(key).children(part)
		const [top, bottom] = [m[1]!, m[2]!].map((n) => (n === "___" ? blank(true) : n))
		return sx(h.span, undefined, styles.fraction)
			.key(key)
			.children(
				h.span.children(top),
				// read aloud as "3/4"
				sx(h.span, undefined, ps.srOnly).children("/"),
				sx(h.span, undefined, styles.under).children(bottom),
			)
	})
}
const Blank = (h: H, text = "\u00a0") => sx(h.span, undefined, styles.blank).children(text)

/** The keyboard a tablet opens: digits when that is all the answer needs. */
const keysFor = (p: FreshProblem): "numeric" | "decimal" | "text" => {
	if (p.takes?.as !== "number" || p.takes.form === "pi" || p.takes.value.n < 0) return "text"
	const { d } = p.takes.value
	if (d === 1) return "numeric"
	return /^\$?[\d,]+\.\d+[^/]*$/.test(p.answer) ? "decimal" : "text"
}

/** How to type what a keyboard has no key for, for the kinds of answer in this set. */
export const typingHelp = (set: readonly FreshProblem[]): string[] => {
	const answers = set.filter((p) => !p.choices).map((p) => p.answer)
	const any = (pattern: RegExp) => answers.some((a) => pattern.test(a))
	return [
		any(/\d\/\d/) ? "Type a fraction like 3/4, and a mixed number like 1 3/4." : "",
		any(/ R\d/) ? "Write what is left over with an R, like 5 R2." : "",
		any(/π/) ? "Type pi for π." : "",
		any(/×/) ? "Type x or * for ×." : "",
		any(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/) ? "Type a raised number with ^, like 3^4." : "",
		any(/[≤≥]/) ? "Type <= for ≤ and >= for ≥." : "",
	].filter(Boolean)
}

const Item = (
	h: H,
	p: FreshProblem,
	index: number,
	given: string,
	mark: boolean | undefined,
	pairs: boolean,
	grade: number,
) => {
	const signs = p.choices?.includes("<") === true
	const input = (size: "small" | "blank" | "wide") =>
		sx(
			h.input,
			undefined,
			styles.input,
			size === "small" && styles.small,
			size === "wide" && styles.wide,
			size === "blank" && grade <= 2 && styles.earlyLine,
		)
			.attrs({
				type: "text",
				inputmode: keysFor(p),
				autocomplete: "off",
				autocapitalize: "off",
				spellcheck: "false",
				"aria-label": `Answer to problem ${index + 1}`,
				"aria-invalid": mark === false ? "true" : undefined,
			})
			.value(given)
			.on("input", ({ value }) => FreshMessage.Answered({ index, value }))
	const inLine = p.ask.includes("___")
	// a short answer inside a sentence takes little room, so the sentence stays on its line
	const tight = /___\s*\S/.test(p.ask) && p.answer.length <= 3
	const long = p.takes?.as !== "number"
	return sx(
		h.li,
		undefined,
		styles.item,
		grade <= 2 && styles.early,
		!p.choices && (grade >= 6 ? styles.roomToWork : pairs ? styles.roomInPairs : styles.room),
	)
		.key(String(index))
		.children(
			sx(h.span, undefined, styles.number).children(`${index + 1}.`),
			h.div.children(
				h.span.children(
					MathText(h, p.ask, (small) =>
						p.choices
							? Blank(h, given || undefined)
							: input(small || tight ? "small" : long ? "wide" : "blank"),
					),
				),
				p.show ? sx(h.div, undefined, styles.picture).children(ModelArt(h, p.show)) : null,
				p.choices
					? sx(h.div, undefined, styles.choices, signs && styles.signs)
							.attrs({ role: "group", "aria-label": `Choices for problem ${index + 1}` })
							.children(
								p.choices.map((c) =>
									Button(h, {
										size: "lg",
										tone: given === c ? "primary" : "neutral",
										emphasis: "soft",
									})
										.key(c)
										.attr("aria-pressed", given === c ? "true" : "false")
										.on("click", FreshMessage.Answered({ index, value: c }))
										.children(c),
								),
							)
					: inLine
						? null
						: sx(h.div, undefined, styles.answerLine).children(input(long ? "wide" : "blank")),
				mark === undefined
					? null
					: sx(h.span, undefined, styles.mark, mark ? styles.right : styles.wrong)
							.key("mark")
							.children(mark ? "✓ Right" : (nearlyRight(p, given) ?? "Not yet. Try again.")),
			),
		)
}

const Answers = (h: H, set: readonly FreshProblem[]) =>
	sx(h.ol, undefined, styles.answers).children(
		set.map((p, i) => h.li.key(String(i)).children(MathText(h, p.answer, () => Blank(h)))),
	)

export const FreshPageNoDeps = Html.component({
	name: "FreshPage",
	props: Schema.Struct({ id: Schema.String, seed: Schema.Finite }),
	model: Schema.Struct({
		step: Schema.String,
		seed: Schema.Finite,
		/** Which of the two the next print is. */
		sheet: Schema.Literals(["problems", "answers"]),
		given: Schema.Record(Schema.String, Schema.String),
		/** Marks from the last check; changing an answer takes its mark away. */
		marks: Schema.Record(Schema.String, Schema.Boolean),
	}),
	message: FreshMessage,
	events: NotFoundEvents,
}).make({
	init: ($) => ({
		step: "2",
		seed: $.props.seed,
		sheet: "problems" as const,
		given: {},
		marks: {},
	}),
	update: {
		ClickedToday: ($) => $.emit(NotFoundEvents.RequestedPage({ path: "" })),
		PickedStep: ($, { step }) => $.evolve({ step, sheet: "problems", given: {}, marks: {} }),
		ClickedNew: ($) =>
			$.evolve({
				sheet: "problems",
				seed: (($.model.seed + 7919) % 1_000_000) + 1,
				given: {},
				marks: {},
			}),
		ClickedPrint: ($, { answers }) =>
			$.evolve({ sheet: answers ? "answers" : "problems" }).run(PrintSheet.make()),
		Answered: ($, { index, value }) => {
			const { [String(index)]: _, ...marks } = $.model.marks
			return $.evolve({ given: { ...$.model.given, [String(index)]: value }, marks })
		},
		ClickedCheck: ($) => {
			const lesson = courseLesson($.props.id)
			const skill = lesson && freshFor(lesson)
			if (!skill) return $.model
			const set = freshSet(skill, stepOf($.model.step), $.model.seed)
			return $.evolve({
				marks: Object.fromEntries(
					set.flatMap((p, i) => {
						const given = $.model.given[String(i)]?.trim()
						return given ? [[String(i), isRight(p, given)] as const] : []
					}),
				),
			})
		},
	},
	view: (h, model) => {
		const lesson = courseLesson(h.props.id)
		const skill = lesson && freshFor(lesson)
		if (!lesson || !skill) return NotFoundView(h, FreshMessage.ClickedToday())
		const set = freshSet(skill, stepOf(model.step), model.seed)
		const marks = Object.values(model.marks)
		const right = marks.filter(Boolean).length
		const short = set.every((p) => p.ask.length <= 34)
		const help = typingHelp(set)
		const onAnswers = model.sheet === "answers"
		const grade = Number(/^g(\d)$/.exec(lesson.level)?.[1] ?? 0)
		const levelName = LEVEL_NAMES[lesson.level]
		return sx(h.div, undefined, ps.page).children(
			sx(h.div, undefined, styles.noPrint).children(
				Crumbs(h, [
					["All lessons", "#/library"],
					[levelName, `#/level/${lesson.level}`],
					[lesson.title, `#/${lessonPath(lesson.id)}`],
					["More like this", `#/${lessonPath(lesson.id)}/more`],
				]),
			),
			PageHeader(h, {
				title: skill.name,
				description: `${levelName}. ${set.length} new problems.`,
			}),
			sx(h.p, undefined, styles.name, onAnswers && styles.noPrint).children(
				"Name: ______________________________",
			),
			sx(h.div, undefined, styles.bar).children(
				ChoiceRow(h, {
					label: "How hard",
					value: model.step,
					options: STEPS,
					onChange: (step) => FreshMessage.PickedStep({ step }),
				}),
				Button(h, { tone: "neutral" })
					.on("click", FreshMessage.ClickedNew())
					.children("New problems"),
				Button(h, { tone: "neutral" })
					.on("click", FreshMessage.ClickedPrint({ answers: false }))
					.children("Print"),
				Button(h, { tone: "neutral" })
					.on("click", FreshMessage.ClickedPrint({ answers: true }))
					.children("Print the answers"),
			),
			help.length > 0
				? sx(h.p, undefined, ps.muted, styles.noPrint).key("help").children(help.join(" "))
				: null,
			sx(h.form, undefined, onAnswers && styles.noPrint)
				.key(`${model.step}-${model.seed}`)
				.on("submit", FreshMessage.ClickedCheck())
				.children(
					sx(h.ol, undefined, styles.list, short && styles.pairs).children(
						set.map((p, i) =>
							Item(h, p, i, model.given[String(i)] ?? "", model.marks[String(i)], short, grade),
						),
					),
					sx(h.div, undefined, styles.bar).children(
						Button(h, { tone: "primary", size: "lg", type: "submit" }).children("Check answers"),
						h.span
							.attr("role", "status")
							.children(marks.length > 0 ? `${right} of ${set.length} right.` : ""),
					),
				),
			sx(h.details, undefined, styles.key, styles.noPrint)
				.key(`key-${model.step}-${model.seed}`)
				.children(
					sx(h.summary, undefined, styles.summary).children("Answers for the grown-up"),
					Answers(h, set),
				),
			sx(h.section, undefined, onAnswers ? styles.onlyPrint : styles.never).children(
				h.h2.children(`Answers: ${skill.name}`),
				Answers(h, set),
			),
		)
	},
})

export const FreshPage = FreshPageNoDeps.pipe(Component.provide(PrintSheet.layer))
