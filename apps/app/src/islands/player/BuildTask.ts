/**
 * Build screens: put just the right number in a frame or on a plate, then press "I'm done". With
 * two-colour counters she picks red or yellow for each one (on a double ten frame the colour
 * follows the frame: the full ten on top is red, the extras below yellow), and the two parts are
 * said back. The last hint step fills the frame with the answer and she presses "I'm done" herself.
 */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { wordFor } from "../../course/emoji"
import { numberWord, PictureArt } from "../shared/Pic"
import type { Of } from "./rules"
import { missed, pop, solved, TaskEvents, TaskProps, unlock } from "./Task"

type Colour = "red" | "yellow"
const ColourSchema = Schema.Literals(["red", "yellow"])
const COUNTER_FILL: Record<Colour, string> = { red: "#E63946", yellow: "#FFC93C" }

/** A two-colour counter, drawn so red and yellow read clearly side by side. */
const Counter = <M>(h: Html.H<M>, colour: Colour) =>
	h.svg
		.class("pic-svg")
		.attrs({ viewBox: "0 0 100 100", role: "img", "aria-label": `${colour} counter` })
		.children(
			h.circle.attrs({
				cx: "50",
				cy: "50",
				r: "40",
				fill: COUNTER_FILL[colour],
				stroke: "#222",
				"stroke-width": "4",
			}),
		)

/** The frames a build screen shows: how many, how big, and whether colour follows the frame. */
export function buildShape(screen: Of<"build">) {
	// Targets past one frame get more frames (Make 15 shows two ten frames); a double ten frame always shows two.
	const frame =
		screen.container === "five-frame"
			? 5
			: screen.container === "plate"
				? Math.max(screen.target + 2, 5)
				: 10
	const frames =
		screen.container === "plate"
			? 1
			: Math.max(screen.container === "double-ten-frame" ? 2 : 1, Math.ceil(screen.target / frame))
	const two = !!screen.twoColor
	// On a double ten frame the colour follows the frame: the full ten on top is red, the extras below are yellow.
	const byFrame = two && screen.container === "double-ten-frame"
	return { frame, frames, cells: frames * frame, two, byFrame }
}

/** The answer the last hint shows: the target, split as the screen asks (or about half and half). */
export function shownAnswer(screen: Of<"build">): (Colour | null)[] {
	const { frame, cells, two, byFrame } = buildShape(screen)
	const reds = screen.firstPart ?? Math.ceil(screen.target / 2)
	return Array.from({ length: cells }, (_, j) =>
		j >= screen.target
			? null
			: byFrame
				? j < frame
					? "red"
					: "yellow"
				: two && j >= reds
					? "yellow"
					: "red",
	)
}

const BuildMessage = UiSchema.TaggedEnum({
	ClickedCell: { i: Schema.Finite },
	ClickedPaint: { colour: ColourSchema },
	ClickedDone: {},
	/** The last hint step: the answer is shown in the frame. */
	ShowedAnswer: {},
})

export const BuildTask = Html.component({
	name: "BuildTask",
	props: TaskProps,
	model: Schema.Struct({ filled: Schema.Array(Schema.NullOr(ColourSchema)), paint: ColourSchema }),
	message: BuildMessage,
	events: TaskEvents,
}).make({
	init: ($) => ({
		filled: Array.from({ length: buildShape($.props.screen as Of<"build">).cells }, () => null),
		paint: "red" as const,
	}),
	onPropsChange: (props, previous) =>
		props.hint >= 3 && !props.solved && (previous.hint < 3 || previous.solved)
			? BuildMessage.ShowedAnswer()
			: undefined,
	update: {
		ClickedCell: ($, { i }) => {
			const { props, model } = $
			if (props.solved) return $.run(unlock())
			const screen = props.screen as Of<"build">
			const { frame, byFrame } = buildShape(screen)
			const colourAt = byFrame ? (i < frame ? "red" : "yellow") : model.paint
			const filled = model.filled.map((f, j) => (j === i ? (f ? null : colourAt) : f))
			const n = filled.filter(Boolean).length
			return $.evolve({ filled })
				.run(unlock(), ...pop(props, n))
				.emit(TaskEvents.Said({ text: numberWord(n) }))
		},
		ClickedPaint: ($, { colour }) =>
			$.evolve({ paint: colour }).emit(TaskEvents.Said({ text: colour })),
		ClickedDone: ($) => {
			const { props, model } = $
			const screen = props.screen as Of<"build">
			const { frame, two, byFrame } = buildShape(screen)
			const count = model.filled.filter(Boolean).length
			const red = model.filled.filter((f) => f === "red").length
			const yellow = model.filled.filter((f) => f === "yellow").length
			if (count !== screen.target) return $.emit(missed(`${count}. We need ${screen.target}`))
			if (two) {
				const top = model.filled.slice(0, frame).filter(Boolean).length
				if (byFrame && screen.target >= frame && top < frame)
					return $.emit(missed(`${top} on the top frame. Fill the top ten frame first`))
				if (screen.firstPart !== undefined && red !== screen.firstPart)
					return $.emit(missed(`${red} red. We need ${screen.firstPart} red, and the rest yellow`))
				if (!byFrame && (red === 0 || yellow === 0))
					return $.emit(missed(`all ${red ? "red" : "yellow"}. Make some red and some yellow`))
			}
			return $.emit(
				solved(
					null,
					"produce_write",
					two ? `${red} red and ${yellow} yellow make ${count}.` : undefined,
				),
			)
		},
		ShowedAnswer: ($) =>
			$.props.solved ? $.model : $.evolve({ filled: shownAnswer($.props.screen as Of<"build">) }),
	},
	view: (h, model) => {
		const props = h.props
		const screen = props.screen as Of<"build">
		const { frame, frames, two, byFrame } = buildShape(screen)
		const shown = shownAnswer(screen)
		const count = model.filled.filter(Boolean).length
		const red = model.filled.filter((f) => f === "red").length
		const yellow = model.filled.filter((f) => f === "yellow").length
		const colourAt = (i: number): Colour => (byFrame ? (i < frame ? "red" : "yellow") : model.paint)
		return h.div.children(
			two &&
				!byFrame &&
				!props.solved &&
				h.div
					.class("sp-choices sp-paints")
					.attrs({ role: "group", "aria-label": "Counter colour" })
					.children(
						(["red", "yellow"] as const).map((c) =>
							h.button
								.key(c)
								.class("sp-choice", model.paint === c && "selected")
								.attrs({
									type: "button",
									"aria-label": `Use ${c}`,
									"aria-pressed": model.paint === c ? "true" : "false",
								})
								.on("click", BuildMessage.ClickedPaint({ colour: c }))
								.children(Counter(h, c)),
						),
					),
			h.div.class("sp-frames").children(
				Array.from({ length: frames }, (_, k) =>
					h.div
						.key(String(k))
						.class(
							"sp-build",
							`sp-build-${screen.container === "double-ten-frame" ? "ten-frame" : screen.container}`,
						)
						.children(
							model.filled.slice(k * frame, (k + 1) * frame).map((f, j) => {
								const i = k * frame + j
								const name = two ? `${colourAt(i)} counter` : wordFor(screen.item)
								return h.button
									.key(String(i))
									.class("sp-build-cell", f && "on", props.hint >= 2 && shown[i] && !f && "guide")
									.attrs({
										type: "button",
										"aria-label": f ? `Take out ${two ? `${f} counter` : name}` : `Put in ${name}`,
										"aria-pressed": f ? "true" : "false",
									})
									.on("click", BuildMessage.ClickedCell({ i }))
									.children(f && (two ? Counter(h, f) : PictureArt(h, screen.item)))
							}),
						),
				),
			),
			h.p
				.class("sp-tally")
				.children(
					two
						? [
								h.span.key("r").class("sp-part-red").children(String(red)),
								" + ",
								h.span.key("y").class("sp-part-yellow").children(String(yellow)),
								` = ${count}`,
							]
						: String(count),
				),
			!props.solved &&
				h.button
					.class("btn btn-big sp-check")
					.attr("type", "button")
					.on("click", BuildMessage.ClickedDone())
					.children("I'm done"),
		)
	},
})
