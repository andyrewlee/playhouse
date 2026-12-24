/**
 * Trace and draw screens: a pad to draw on with a finger or the mouse. Tracing shows the letter as
 * a dashed outline with a green dot where to start; Clear wipes it. Nothing drawn is scored or kept.
 */
import { Schema } from "effect"
import { Mount, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { DrawPoints } from "./Mounts"

const DrawPadMessage = UiSchema.TaggedEnum({
	Started: { at: Schema.String },
	Drew: { at: Schema.String },
	ClickedClear: {},
})

export const DrawPad = Html.component({
	name: "DrawPad",
	props: Schema.Struct({ glyph: Schema.NullOr(Schema.String), label: Schema.String }),
	model: Schema.Struct({ paths: Schema.Array(Schema.String) }),
	message: DrawPadMessage,
}).make({
	init: () => ({ paths: [] }),
	update: {
		Started: ($, { at }) => $.evolve({ paths: (p) => [...p, `M${at}`] }),
		Drew: ($, { at }) =>
			$.evolve({ paths: (p) => [...p.slice(0, -1), `${p.at(-1) ?? ""} L${at}`] }),
		ClickedClear: ($) => $.evolve({ paths: [] }),
	},
	view: (h, model) => {
		const { glyph, label } = h.props
		return h.div.class("sp-draw").children(
			h.svg
				.class("sp-draw-pad")
				.attrs({ viewBox: "0 0 200 200", role: "img", "aria-label": label })
				.onMount(
					DrawPoints({}).pipe(
						Mount.map((r) =>
							r._tag === "Started"
								? DrawPadMessage.Started({ at: r.at })
								: DrawPadMessage.Drew({ at: r.at }),
						),
					),
				)
				.children(
					glyph !== null &&
						h.svgText
							.key("glyph")
							.attrs({
								x: "100",
								y: "160",
								"text-anchor": "middle",
								"font-size": "170",
								fill: "none",
								stroke: "#c9bfae",
								"stroke-width": "3",
								"stroke-dasharray": "6 6",
							})
							.children(glyph),
					glyph !== null &&
						h.circle
							.key("start")
							.attrs({ cx: "60", cy: "40", r: "8", fill: "#43AA5B", "aria-hidden": "true" }),
					model.paths.map((d, i) =>
						h.path.key(`p${i}`).attrs({
							d,
							fill: "none",
							stroke: "#2E86DE",
							"stroke-width": "9",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
						}),
					),
				),
			h.button
				.class("btn btn-soft")
				.attr("type", "button")
				.on("click", DrawPadMessage.ClickedClear())
				.children("Clear"),
		)
	},
})
