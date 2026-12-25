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
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ModelArt } from "../shared/Pic"
import type { Of } from "./rules"
import { missed, pop, solved, TaskEvents, TaskProps, unlock } from "./Task"

const Tool = ModelSchema as unknown as Schema.Codec<Model>

const ModelMessage = UiSchema.TaggedEnum({
	SetModel: { model: Tool },
	ClickedDone: {},
	ShowedAnswer: {},
})

export const ModelTask = Html.component({
	name: "ModelTask",
	props: TaskProps,
	model: Schema.Struct({ set: Tool }),
	message: ModelMessage,
	events: TaskEvents,
}).make({
	init: ($) => ({ set: blankModel(($.props.screen as Of<"model">).model) }),
	onPropsChange: (props, previous) =>
		props.hint >= 3 && !props.solved && (previous.hint < 3 || previous.solved)
			? ModelMessage.ShowedAnswer()
			: undefined,
	update: {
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
	view: (h, { set }) => {
		const { solved: done } = h.props
		const steps = modelSteps(set)
		/** Solved, or shown by the last hint. */
		const fixed = done || h.props.hint >= 3
		return h.div.children(
			h.div
				.class(
					"sp-model",
					`sp-model-${set.kind === "fraction" && set.as === "circle" ? "circle" : set.kind}`,
				)
				.children(
					ModelArt(h, set, set.kind === "array" ? ARRAY_ROOM : undefined),
					!fixed &&
						modelSpots(set).map((spot, i) =>
							h.button
								.key(String(i))
								.class("sp-model-spot")
								.attrs({
									type: "button",
									"aria-label": spot.label,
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
