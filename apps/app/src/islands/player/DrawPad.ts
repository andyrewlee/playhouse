/**
 * Trace and draw screens: a pad to draw on with a finger or the mouse. Tracing shows the letter as
 * the strokes a pencil makes (engine/strokes.ts) between writing lines, with a green dot where to
 * start; when a stroke is drawn to its end, the dot goes to where the next one starts. Clear wipes it. Nothing drawn
 * is scored or kept.
 */
import { Schema } from "effect"
import { Mount, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { strokesDrawn, strokesFor, type Point, type Stroke } from "../../engine/strokes"
import { DrawPoints } from "./Mounts"

/** The pad is 200 across and down; the writing line is at 132, and a tall letter reaches 22. */
const BASE = 132
const TALL = 55
const lay = (width: number) => {
	const unit = Math.min(TALL, 176 / Math.max(width, 0.1))
	const left = 100 - (width * unit) / 2
	return ([x, y]: Point): Point => [
		Math.round((left + x * unit) * 10) / 10,
		Math.round((BASE - y * unit) * 10) / 10,
	]
}
/** How far from a stroke a finger may be, about the width of the road it follows. */
const REACH = 14
/** The points of a drawn line, "M10 20 L12 24". */
const pointsOf = (path: string): Point[] =>
	path.split(" L").map((at) => {
		const [x, y] = at.replace("M", "").split(" ").map(Number)
		return [x ?? 0, y ?? 0]
	})
/** A stroke as an SVG path; a dot is a line that goes nowhere, which round ends draw as a dot. */
const pathOf = (stroke: Stroke) => {
	const points = stroke.length === 1 ? [stroke[0]!, stroke[0]!] : stroke
	return points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ")
}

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
		const letter = glyph === null ? undefined : strokesFor(glyph)
		const place = lay(letter?.width ?? 1)
		const strokes = letter?.strokes.map((stroke) => stroke.map(place)) ?? []
		const start = strokes[strokesDrawn(strokes, model.paths.map(pointsOf), REACH)]?.[0]
		return h.div.class("sp-draw").children(
			// Above the pad, so Next, which stays at the bottom of the window, can never cover it.
			h.button
				.class("btn btn-soft")
				.attr("type", "button")
				.on("click", DrawPadMessage.ClickedClear())
				.children("Clear"),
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
					letter === undefined && glyph !== null
						? h.svgText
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
								.children(glyph)
						: null,
					letter &&
						[2, 1, 0].map((y) =>
							h.line.key(`line${y}`).attrs({
								x1: "8",
								x2: "192",
								y1: String(BASE - y * TALL),
								y2: String(BASE - y * TALL),
								stroke: y === 0 ? "#b9c6d3" : "#dfe6ed",
								"stroke-width": "1.5",
								"stroke-dasharray": y === 1 ? "5 5" : undefined,
							}),
						),
					strokes.map((stroke, i) =>
						h.path.key(`road${i}`).attrs({
							d: pathOf(stroke),
							fill: "none",
							stroke: "#ece7dc",
							"stroke-width": "18",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
						}),
					),
					strokes.map((stroke, i) =>
						h.path.key(`middle${i}`).attrs({
							d: pathOf(stroke),
							fill: "none",
							stroke: "#a89d88",
							"stroke-width": "2.5",
							"stroke-dasharray": "5 6",
							"stroke-linecap": "round",
						}),
					),
					model.paths.map((d, i) =>
						h.path.key(`p${i}`).attrs({
							// a tap is a dot
							d: d.includes("L") ? d : `${d} L${d.slice(1)}`,
							fill: "none",
							stroke: "#2E86DE",
							"stroke-width": "9",
							"stroke-linecap": "round",
							"stroke-linejoin": "round",
						}),
					),
					start &&
						h.circle
							.key("start")
							.class("sp-draw-start")
							.attrs({
								cx: String(start[0]),
								cy: String(start[1]),
								r: "8",
								fill: "#43AA5B",
								"aria-hidden": "true",
							}),
				),
		)
	},
})
