/**
 * Math tool screens: the child sets a fraction bar, number line, array, grid, clock or blocks until it
 * shows what the question asks, then presses "I'm done". The tool is touched where it is drawn, or
 * moved a step at a time with the buttons under it. The last hint step sets it, and she presses
 * "I'm done" herself: from then on it can't be changed, or a tap would take the answer apart for good.
 */
import {
	ARRAY_ROOM,
	blankModel,
	modelLabel,
	modelMatches,
	modelSpots,
	modelSteps,
	ModelSchema,
	type Model,
} from "@playhouse/curriculum"
import { Select } from "@playhouse/uicontext/FormControls"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ModelArt } from "../shared/Pic"
import type { Of } from "./rules"
import { missed, pop, solved, TaskEvents, TaskProps, unlock } from "./Task"

const Tool = ModelSchema as unknown as Schema.Codec<Model>

const ModelMessage = UiSchema.TaggedEnum({
	SetModel: { model: Tool },
	PickedCoordinate: { axis: Schema.Literals(["x", "y"]), value: Schema.Finite },
	ClickedDone: {},
	ShowedAnswer: {},
})

export const ModelTask = Html.component({
	name: "ModelTask",
	props: TaskProps,
	model: Schema.Struct({ set: Tool, x: Schema.Finite, y: Schema.Finite }),
	message: ModelMessage,
	events: TaskEvents,
}).make({
	init: ($) => ({ x: 0, y: 0, set: blankModel(($.props.screen as Of<"model">).model) }),
	onPropsChange: (props, previous) =>
		props.hint >= 3 && !props.solved && (previous.hint < 3 || previous.solved)
			? ModelMessage.ShowedAnswer()
			: undefined,
	update: {
		PickedCoordinate: ($, { axis, value }) => {
			const { set } = $.model
			if (
				set.kind !== "coordinate-plane" ||
				$.props.solved ||
				$.props.hint >= 3 ||
				!Number.isInteger(value) ||
				value < (set.min ?? 0) ||
				value > set.max
			)
				return $.model
			return $.evolve(axis === "x" ? { x: value } : { y: value })
		},
		SetModel: ($, { model }) =>
			$.props.solved || $.props.hint >= 3
				? $.model
				: $.evolve({ set: model }).run(unlock(), ...pop($.props, 1)),
		ClickedDone: ($) => {
			const asked = ($.props.screen as Of<"model">).model
			return $.emit(
				modelMatches($.model.set, asked)
					? solved(null, "produce_write")
					: missed(modelLabel($.model.set)),
			)
		},
		ShowedAnswer: ($) =>
			$.props.solved ? $.model : $.evolve({ set: ($.props.screen as Of<"model">).model }),
	},
	view: (h, { set, x, y }) => {
		const { solved: done } = h.props
		const steps = modelSteps(set)
		/** Solved, or shown by the last hint. */
		const fixed = done || h.props.hint >= 3
		const spots = fixed ? [] : modelSpots(set)
		const picker = (
			label: string,
			value: number,
			min: number,
			max: number,
			change: (value: number) => typeof ModelMessage.Type,
		) =>
			h.label.key(label).children(
				label,
				Select(h)
					.attrs({ "aria-label": label === "x" || label === "y" ? label + " coordinate" : label })
					.value(String(value))
					.on("change", ({ value }) => change(Number(value)))
					.children(
						Array.from({ length: max - min + 1 }, (_, i) => String(i + min)).map((v) =>
							h.option.key(v).attr("value", v).children(v),
						),
					),
			)
		const gridControls = () => {
			if (fixed) return null
			if (set.kind === "array") {
				return h.div
					.key("dimensions")
					.class("sp-axes")
					.children(
						picker("Rows", set.rows, 1, ARRAY_ROOM.rows, (rows) =>
							ModelMessage.SetModel({ model: { ...set, rows } }),
						),
						picker("Columns", set.columns, 1, ARRAY_ROOM.columns, (columns) =>
							ModelMessage.SetModel({ model: { ...set, columns } }),
						),
					)
			}
			if (set.kind !== "coordinate-plane") return null
			const min = set.min ?? 0
			// The drawing lists its targets by row, starting at the upper left.
			const selected = spots[(set.max - y) * (set.max - min + 1) + (x - min)]!
			return h.div.key("coordinates").children(
				h.div.class("sp-axes").children(
					picker("x", x, min, set.max, (value) =>
						ModelMessage.PickedCoordinate({ axis: "x", value }),
					),
					picker("y", y, min, set.max, (value) =>
						ModelMessage.PickedCoordinate({ axis: "y", value }),
					),
					h.button
						.class("btn")
						.attr("type", "button")
						.on("click", ModelMessage.SetModel({ model: selected.next }))
						.children(selected.on ? "Remove point" : "Plot point"),
				),
				h.div
					.class("sp-plotted")
					.attr("role", "status")
					.children(
						set.points.length === 0
							? "No points yet"
							: "Plotted: " + set.points.map((p) => "(" + p.x + ", " + p.y + ")").join(", "),
					),
			)
		}
		return h.div.children(
			h.div
				.class(
					"sp-model",
					`sp-model-${set.kind === "fraction" && set.as === "circle" ? "circle" : set.kind}`,
				)
				.children(
					ModelArt(h, set, set.kind === "array" ? ARRAY_ROOM : undefined),
					spots.map((spot, i) =>
						h.button
							.key(String(i))
							.class("sp-model-spot")
							.attrs({
								type: "button",
								"aria-label": spot.label,
								...(set.kind === "coordinate-plane" || set.kind === "array"
									? { tabindex: "-1" }
									: {}),
								"aria-pressed": spot.on ? "true" : "false",
							})
							.style({
								left: `${(spot.x * 100).toFixed(3)}%`,
								top: `${(spot.y * 100).toFixed(3)}%`,
								width: `${(spot.w * 100).toFixed(3)}%`,
								height: `${(spot.h * 100).toFixed(3)}%`,
							})
							.on("click", ModelMessage.SetModel({ model: spot.next })),
					),
				),
			gridControls(),
			!fixed &&
				steps.length > 0 &&
				h.div.class("sp-model-steps").children(
					steps.map((step) =>
						h.button
							.key(step.label)
							.class("btn")
							.attrs({ type: "button", "aria-label": step.label })
							.disabled(step.next === null)
							.on("click", ModelMessage.SetModel({ model: step.next ?? set }))
							.children(step.text),
					),
				),
			!done &&
				h.button
					.class("btn btn-big sp-check")
					.attr("type", "button")
					.on("click", ModelMessage.ClickedDone())
					.children("I'm done"),
		)
	},
})
