/**
 * What a "place" question is answered on, drawn from the same numbers the engine plays by (play/board.ts):
 * a number line, a clock, an angle, a grid of points or a rectangle to build. And the scale of a "weigh"
 * question. The marker's steps and "Here!" are real buttons, so a place can be reached with a keyboard, a
 * switch or a screen reader, one mark at a time.
 */
import type { Move, PlayScale } from "@playhouse/curriculum"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import {
	footOf,
	isRound,
	layoutOf,
	nameOf,
	placeOf,
	stepsIn,
	timeOf,
	turnAt,
	valueAt,
	written,
	type Board,
	type Spot,
} from "../../play/board"
import type { BoardNow, ScaleNow } from "../../play/stage"
import { kidFocus } from "../child/Kid"
import { sx } from "../sx"
import { MOVE_SIGNS } from "./how"

const INK = "#1f2b2d"
const SOFT = "rgba(31, 43, 45, 0.28)"
const FAINT = "rgba(31, 43, 45, 0.13)"
const MARKER = "#6b3fd4"
const FILL = "rgba(107, 63, 212, 0.22)"
const GIVEN = "#c2410c"
const LIT = "#ffd13f"

const n = (value: number) => value.toFixed(1)
const line = <M>(
	h: Html.H<M>,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	color: string,
	width: number,
) =>
	h.line.attrs({
		x1: n(x1),
		y1: n(y1),
		x2: n(x2),
		y2: n(y2),
		stroke: color,
		"stroke-width": String(width),
		"stroke-linecap": "round",
	})
const words = <M>(h: Html.H<M>, x: number, y: number, size: number, text: string, color = INK) =>
	h.svgText
		.attrs({
			x: n(x),
			y: n(y),
			"font-size": n(size),
			"font-weight": "800",
			"text-anchor": "middle",
			"dominant-baseline": "central",
			fill: color,
		})
		.children(text)
const dot = <M>(h: Html.H<M>, x: number, y: number, r: number, fill: string, stroke = "#fff") =>
	h.circle.attrs({ cx: n(x), cy: n(y), r: n(r), fill, stroke, "stroke-width": "4" })

/** Letters are about this wide, of their height. */
const LETTER = 0.62
/** The name of a place, white on the marker's color, so that it reads anywhere. */
const tag = <M>(h: Html.H<M>, x: number, top: number, size: number, name: string) => {
	const wide = Math.max(90, name.length * LETTER * size + 44)
	return h.g.children(
		h.rect.attrs({
			x: n(x - wide / 2),
			y: n(top),
			width: n(wide),
			height: n(size * 1.4),
			rx: "26",
			fill: MARKER,
		}),
		words(h, x, top + size * 0.7, size, name, "#fff"),
	)
}
/** The size at which the longest of some labels has room. */
const fitting = (labels: readonly string[], room: number, most: number) =>
	Math.min(most, room / (Math.max(1, ...labels.map((label) => label.length)) * LETTER))

const marksOf = (scale: PlayScale) =>
	Array.from({ length: stepsIn(scale) + 1 }, (_, i) => ({
		i,
		value: valueAt(scale, i),
		named: i % (scale.label ?? 1) === 0,
	}))

function NumberLine<M>(h: Html.H<M>, { board, spot, width }: BoardNow) {
	const { left, right, cy } = layoutOf(board, width)
	const marks = marksOf(board.x)
	const labels = marks.filter(({ named }) => named).map(({ value }) => written(board.x, value))
	const apart = (right - left) / (marks.length - 1)
	const size = fitting(labels, apart * (board.x.label ?? 1) * 0.74, 56)
	const at = placeOf(board, spot, width)
	const name = board.tells ? nameOf(board, spot) : ""
	const big = Math.min(76, (width * 0.5) / Math.max(1, name.length * LETTER))
	const wide = Math.max(90, name.length * LETTER * big + 44)
	const middle = Math.max(wide / 2 + 8, Math.min(width - wide / 2 - 8, at.x))
	return [
		line(h, left - 30, cy, right + 30, cy, INK, 8),
		marks.map(({ i, value, named }) => {
			const { x } = placeOf(board, [i, 0], width)
			const tall = named ? 34 : 20
			return h.g
				.key(`mark-${i}`)
				.children(
					line(h, x, cy - tall, x, cy + tall, named ? INK : SOFT, named ? 7 : 5),
					named && words(h, x, cy + 80, size, written(board.x, value)),
				)
		}),
		// what it stands on is told under the line, where no hero is in the way
		name !== "" && tag(h, middle, cy + 150, big, name),
		line(h, at.x, cy + 120, at.x, cy + 146, MARKER, 10),
		dot(h, at.x, cy, 22, MARKER),
	]
}

function Clock<M>(h: Html.H<M>, { board, spot, width }: BoardNow) {
	const { cx, cy, r } = layoutOf(board, width)
	const value = valueAt(board.x, spot[0])
	const { hour, minute } = timeOf(board, value)
	const point = (share: number, out: number) => {
		const turn = Math.PI / 2 - 2 * Math.PI * share
		return [cx + out * Math.cos(turn), cy - out * Math.sin(turn)] as const
	}
	const [mx, my] = point(minute / 60, r * 0.82)
	const [hx, hy] = point((hour + minute / 60) / 12, r * 0.52)
	// the hand that is turned is the one in the marker's color
	const long = board.hour !== undefined
	return [
		h.circle.attrs({
			cx: n(cx),
			cy: n(cy),
			r: n(r + 34),
			fill: "#fff",
			stroke: INK,
			"stroke-width": "10",
		}),
		Array.from({ length: 60 }, (_, i) => {
			const [x1, y1] = point(i / 60, r + 24)
			const [x2, y2] = point(i / 60, r + (i % 5 === 0 ? 2 : 12))
			return h.g
				.key(`tick-${i}`)
				.children(line(h, x1, y1, x2, y2, i % 5 === 0 ? INK : SOFT, i % 5 === 0 ? 7 : 4))
		}),
		Array.from({ length: 12 }, (_, i) => {
			const [x, y] = point((i + 1) / 12, r * 0.84)
			return h.g.key(`hour-${i}`).children(words(h, x, y, r * 0.17, String(i + 1)))
		}),
		line(h, cx, cy, hx, hy, long ? INK : MARKER, 20),
		line(h, cx, cy, mx, my, long ? MARKER : INK, 12),
		dot(h, cx, cy, 16, INK),
	]
}

function Angle<M>(h: Html.H<M>, { board, spot, width }: BoardNow) {
	const { cx, cy, r } = layoutOf(board, width)
	const at = placeOf(board, spot, width)
	const value = valueAt(board.x, spot[0])
	const turn = turnAt(board, value)
	const arc = r * 0.3
	const end = [cx + arc * Math.cos(turn), cy - arc * Math.sin(turn)] as const
	const middle = turn / 2
	return [
		marksOf(board.x).map(({ i, named }) => {
			const { x, y } = placeOf(board, [i, 0], width)
			return h.g.key(`mark-${i}`).children(dot(h, x, y, named ? 9 : 5, named ? INK : SOFT, "none"))
		}),
		h.path.attrs({
			d: `M ${n(cx)} ${n(cy)} L ${n(cx + arc)} ${n(cy)} A ${n(arc)} ${n(arc)} 0 ${value > 180 ? 1 : 0} 0 ${n(end[0])} ${n(end[1])} Z`,
			fill: FILL,
			stroke: MARKER,
			"stroke-width": "5",
		}),
		line(h, cx, cy, cx + r, cy, INK, 12),
		line(h, cx, cy, at.x, at.y, MARKER, 14),
		dot(h, cx, cy, 14, INK),
		dot(h, at.x, at.y, 24, MARKER),
		board.tells &&
			words(
				h,
				cx + r * 0.5 * Math.cos(middle),
				cy - r * 0.5 * Math.sin(middle) - (value < 20 ? 50 : 0),
				68,
				nameOf(board, spot),
				MARKER,
			),
	]
}

function Grid<M>(h: Html.H<M>, { board, spot, width }: BoardNow) {
	const { left, right, top, bottom } = layoutOf(board, width)
	const y = board.y!
	const area = board.on === "area"
	const spots = (i: number, j: number) => placeOf(board, [i, j], width)
	const cell = (right - left) / stepsIn(board.x)
	const size = Math.min(40, cell * 0.62)
	const zero: Spot = [-board.x.min / (board.x.step ?? 1), -y.min / (y.step ?? 1)]
	const origin = spots(zero[0], zero[1])
	const at = spots(spot[0], spot[1])
	const name = board.tells ? nameOf(board, spot) : ""
	const given = (board.marks ?? []).map(([a, b]) => ({
		x: left + ((a! - board.x.min) / (board.x.max - board.x.min)) * (right - left),
		y: bottom - ((b! - y.min) / (y.max - y.min)) * (bottom - top),
		key: `${a},${b}`,
	}))
	return [
		marksOf(board.x).map(({ i, value, named }) => {
			const { x } = spots(i, 0)
			return h.g
				.key(`x-${i}`)
				.children(
					line(h, x, top, x, bottom, FAINT, 4),
					named && value !== 0 && words(h, x, origin.y + size, size, written(board.x, value)),
				)
		}),
		marksOf(y).map(({ i, value, named }) => {
			const { y: up } = spots(0, i)
			return h.g
				.key(`y-${i}`)
				.children(
					line(h, left, up, right, up, FAINT, 4),
					named && value !== 0 && words(h, origin.x - size, up, size, written(y, value)),
				)
		}),
		line(h, left, origin.y, right, origin.y, INK, 7),
		line(h, origin.x, top, origin.x, bottom, INK, 7),
		...(area
			? [
					h.rect.attrs({
						x: n(origin.x),
						y: n(at.y),
						width: n(Math.max(0, at.x - origin.x)),
						height: n(Math.max(0, origin.y - at.y)),
						fill: FILL,
						stroke: MARKER,
						"stroke-width": "9",
					}),
					...given.map(({ x, y: up, key }) =>
						h.rect.key(`given-${key}`).attrs({
							x: n(origin.x),
							y: n(up),
							width: n(x - origin.x),
							height: n(origin.y - up),
							fill: "none",
							stroke: GIVEN,
							"stroke-width": "7",
							"stroke-dasharray": "18 14",
						}),
					),
				]
			: given.map(({ x, y: up, key }) =>
					h.g.key(`given-${key}`).children(dot(h, x, up, Math.min(20, cell * 0.36), GIVEN)),
				)),
		dot(h, at.x, at.y, Math.min(24, cell * 0.42), MARKER),
		name !== "" && beside(h, name, { right, bottom: Math.max(bottom, origin.y + 2 * size), width }),
	]
}

/** Under the grid and its numbers where there is room, and to the right of it otherwise. */
function beside<M>(
	h: Html.H<M>,
	name: string,
	{ right, bottom, width }: { right: number; bottom: number; width: number },
) {
	const foot = footOf(width)
	if (bottom + 80 < foot) return tag(h, width / 2, foot - 76, 50, name)
	const room = width - right
	const size = Math.min(60, (room - 60) / (name.length * LETTER))
	return tag(h, right + room / 2, 400, size, name)
}

const DRAWN = { line: NumberLine, clock: Clock, angle: Angle, grid: Grid, area: Grid } as const

/** Where the marker is, for somebody who can't see it: its name, or how far along when that is the question. */
export function toldFor(board: Board, [i, j]: Spot): string {
	if (board.tells) return nameOf(board, [i, j])
	const across = `mark ${isRound(board) && i === 0 ? stepsIn(board.x) : i} of ${stepsIn(board.x)}`
	return board.y === undefined ? across : `${across} across, mark ${j} of ${stepsIn(board.y)} up`
}

const STEP_WORDS: Readonly<Record<string, string>> = {
	less: "Back one",
	more: "On one",
	down: "Down one",
	up: "Up one",
	here: "Here!",
}
const STEP_SIGNS: Readonly<Record<string, string>> = { less: "◀", more: "▶", down: "▼", up: "▲" }

export function BoardView<M>(h: Html.H<M>, now: BoardNow, say: string) {
	const { board, spot, width, lit, wrong, done, steps } = now
	const { left, right, top, bottom, r } = layoutOf(board, width)
	const at = placeOf(board, spot, width)
	const goal = lit === null ? null : placeOf(board, lit, width)
	const told = toldFor(board, spot)
	const flat = board.on === "line"
	const pad = flat ? 90 : r > 0 ? 60 : 70
	return sx(h.div, "play-board", s.board)
		.key("board")
		.children(
			sx(h.svg, undefined, s.drawing)
				.attrs({ viewBox: `0 0 ${n(width)} 1000`, role: "img", "aria-label": say })
				.children(
					// white under it, so that it reads by night and in space too
					h.rect.attrs({
						x: n(Math.max(4, left - pad)),
						y: n(flat ? 150 : Math.max(4, top - pad)),
						width: n(Math.min(width - 8, right - left + 2 * pad)),
						height: n(flat ? 660 : Math.min(footOf(width), bottom + pad) - Math.max(4, top - pad)),
						rx: "40",
						fill: "rgba(255, 255, 255, 0.9)",
					}),
					...DRAWN[board.on](h, now),
					goal !== null &&
						h.circle.attrs({
							cx: n(goal.x),
							cy: n(goal.y),
							r: "44",
							fill: "none",
							stroke: LIT,
							"stroke-width": "16",
						}),
					(wrong || done) &&
						h.circle.attrs({
							cx: n(at.x),
							cy: n(at.y),
							r: "44",
							fill: "none",
							stroke: done ? "#2f9e44" : "#c92a2a",
							"stroke-width": "12",
							"stroke-dasharray": done ? "none" : "14 12",
						}),
					// a body that stays fills the ring, and then it is said
					sx(h.circle, undefined, s.sure).attrs({
						"data-sure": "",
						cx: n(at.x),
						cy: n(at.y),
						r: "50",
						pathLength: "1",
						fill: "none",
						stroke: LIT,
						"stroke-width": "18",
						transform: `rotate(-90 ${n(at.x)} ${n(at.y)})`,
					}),
				),
			sx(h.div, undefined, s.steps).children(
				sx(h.span, "play-spot", s.told).attr("role", "status").children(told),
				...["less", "down", "here", "up", "more"].flatMap((key) => {
					const step = steps.find((each) => each.key === key)
					if (step === undefined) return []
					const { move } = step
					const here = key === "here"
					return [
						sx(h.button, "play-step", s.step, here && s.here, kidFocus.ring)
							.key(key)
							.attrs({
								type: "button",
								"aria-label": here ? `Here: ${told}` : STEP_WORDS[key]!,
								...(move === null ? { "data-step": key } : { "data-move": move }),
							})
							.children(
								move === null
									? here
										? "Here!"
										: STEP_SIGNS[key]!
									: `${MOVE_SIGNS[move as Move]} ${here ? "Here!" : (STEP_SIGNS[key] ?? "")}`,
							),
					]
				}),
			),
		)
}

const TILT = { light: -9, heavy: 9, level: 0 } as const
const SAID = { light: "Too light", heavy: "Too heavy", level: "It balances!" } as const

/** The scale: the answer on the left, which nobody sees, and what has been put on the right. */
export function ScaleView<M>(h: Html.H<M>, { said, has }: ScaleNow) {
	const tilt = said === null ? 0 : TILT[said]
	const color = said === "level" ? "#2f9e44" : INK
	const pan = (x: number, text: string, fill: string) =>
		h.g.attr("transform", `translate(${x} 34) rotate(${-tilt})`).children(
			line(h, 0, 0, 0, 14, INK, 4),
			h.rect.attrs({
				x: "-62",
				y: "14",
				width: "124",
				height: "46",
				rx: "12",
				fill,
				stroke: INK,
				"stroke-width": "4",
			}),
			words(h, 0, 38, Math.min(32, 108 / (text.length * LETTER)), text),
		)
	return sx(h.div, "play-scale", s.scale)
		.key("scale")
		.children(
			sx(h.svg, undefined, s.drawnScale)
				.attrs({
					viewBox: "0 0 400 120",
					role: "img",
					"aria-label": `A scale with the answer on one side and ${has} on the other. ${said === null ? "" : SAID[said]}`,
				})
				.children(
					h.path.attrs({
						d: "M 200 30 L 222 108 L 178 108 Z",
						fill: "#cdd5d6",
						stroke: INK,
						"stroke-width": "4",
					}),
					h.g
						.attr("transform", `rotate(${tilt} 200 30)`)
						.children(
							line(h, 80, 34, 320, 34, color, 9),
							pan(80, "answer", "#ffe9b8"),
							pan(320, has, "#e5dcff"),
						),
				),
		)
}

const SIDEWAYS = "@media (orientation: landscape) and (max-height: 560px)"

const s = stylex.create({
	board: { position: "absolute", inset: 0 },
	drawing: { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" },
	sure: { strokeDasharray: "var(--sure, 0) 1", opacity: "calc(var(--sure, 0) * 20)" },
	steps: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: "2%",
		height: "14%",
		display: "flex",
		justifyContent: "center",
		// taller than its place on a low stage, and then it grows upward
		alignItems: "flex-end",
		gap: 10,
		paddingInline: 10,
	},
	step: {
		minWidth: 60,
		height: "100%",
		minHeight: { default: 52, [SIDEWAYS]: 44 },
		flexGrow: 1,
		flexBasis: 0,
		maxWidth: 150,
		borderWidth: 0,
		borderRadius: 22,
		backgroundColor: "#fff",
		boxShadow: "0 5px 0 rgba(0, 0, 0, 0.16)",
		color: INK,
		fontSize: "1.4rem",
		fontWeight: 800,
		whiteSpace: "nowrap",
		cursor: "pointer",
	},
	here: { flexGrow: 2, maxWidth: 260, backgroundColor: "#6b3fd4", color: "#fff" },
	/** For a screen reader: the drawing says it to everybody else. */
	told: {
		position: "absolute",
		width: 1,
		height: 1,
		overflow: "hidden",
		clipPath: "inset(50%)",
		whiteSpace: "nowrap",
	},
	scale: { display: "flex", justifyContent: "center", height: "clamp(64px, 11vh, 120px)" },
	drawnScale: { height: "100%", width: "auto", maxWidth: "100%" },
})
