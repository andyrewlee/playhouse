/**
 * Math tools: a fraction bar, a number line, an array and the like, as plain data.
 *
 * One `Model` is drawn the same everywhere (@playhouse/art `modelArt`): as a picture on any screen or
 * choice, riding a thing in a game, on a worksheet, and as something to work with (the "model"
 * screen, where the child sets the tool and the model is what it should show).
 */
import {
	FIGURE_KINDS,
	FIGURE_SCHEMAS,
	FIGURE_TOOLS,
	figureLabel,
	figureProblem,
	isFigure,
	type Figure,
} from "./figures"
import { signed } from "./strokes"
import * as Schema from "effect/Schema"

export type Model =
	/**
	 * `shaded` of `parts` equal parts of one whole. Seen, not set: `uneven`, cut in parts that aren't
	 * equal, and "triangles", a square cut corner to corner in 2 or 4.
	 */
	| {
			kind: "fraction"
			parts: number
			shaded: number
			as?: "bar" | "circle" | "triangles"
			uneven?: boolean
	  }
	/**
	 * `from` to `to`, each unit cut in `parts` (default 1), with a point at `point`. With `xs`, a line plot
	 * to look at: how many Xs stand above each mark, first to last, and no point.
	 */
	| { kind: "number-line"; from: number; to: number; parts?: number; point: number; xs?: number[] }
	/** Rows and columns of squares. */
	| { kind: "array"; rows: number; columns: number }
	/** Points on a grid from `min` (default 0) to `max` both ways. */
	| {
			kind: "coordinate-plane"
			min?: number
			max: number
			points: { x: number; y: number }[]
			/** Seen, not set: a "line" through each two points, a "path" joining them in order, or a closed "shape". */
			join?: "line" | "path" | "shape"
			/** Seen, not set: a name by each point, and a second shape, such as where the first one moves to. */
			names?: string[]
			image?: { x: number; y: number }[]
	  }
	| { kind: "clock"; hour: number; minute: number }
	| { kind: "base-ten"; hundreds?: number; tens: number; ones: number }
	/** Seen, not set: an angle of so many degrees. */
	| { kind: "angle"; degrees: number }
	/** Seen, not set: a line, part of one, or two together, turned `turn` degrees (default 0). */
	| { kind: "lines"; show: LinesShown; turn?: number }
	/** Seen, not set: a bar graph or a picture graph. Its scale goes up by `step` (default 1). */
	| {
			kind: "graph"
			as: "bar" | "picture" | "histogram"
			title?: string
			bars: { label: string; value: number }[]
			step?: number
	  }
	/** Seen, not set: coins to count, in the order given. */
	| { kind: "coins"; coins: Coin[] }
	/** Seen, not set: the drawings of figures.ts. */
	| Figure

export const COINS = ["penny", "nickel", "dime", "quarter"] as const
export type Coin = (typeof COINS)[number]

export const LINES_SHOWN = [
	"point",
	"line",
	"segment",
	"ray",
	"parallel",
	"perpendicular",
	"intersecting",
] as const
export type LinesShown = (typeof LINES_SHOWN)[number]

export const MODEL_KINDS = [
	"fraction",
	"number-line",
	"array",
	"coordinate-plane",
	"clock",
	"base-ten",
	"angle",
	"lines",
	"graph",
	"coins",
	...FIGURE_KINDS,
] as const

/** What each math tool shows, with an example: for agents. */
export const MODEL_TOOLS: { readonly [K in Model["kind"]]: { about: string; example: Model } } = {
	fraction: {
		about:
			'Equal parts of one whole, some colored. as: "bar" (the default) or "circle". To look at only: uneven: true cuts it in parts that are not equal, and as: "triangles" is a square cut corner to corner in 2 or 4.',
		example: { kind: "fraction", parts: 4, shaded: 3 },
	},
	"number-line": {
		about:
			"A line from one whole number to another, each unit cut in equal parts, with a point. Give xs, how many Xs stand above each mark from first to last, to show a line plot instead of the point.",
		example: { kind: "number-line", from: 0, to: 2, parts: 4, point: 0.75 },
	},
	array: {
		about: "Rows and columns of squares, for multiplying and area.",
		example: { kind: "array", rows: 3, columns: 4 },
	},
	"coordinate-plane": {
		about:
			'Points on a grid. Give min for a grid with negative numbers. To look at only: join draws a "line" through each two points, a "path" from point to point, or a closed "shape"; names puts a letter by each point; image draws a second shape in blue, with open points.',

		example: { kind: "coordinate-plane", max: 6, points: [{ x: 2, y: 5 }] },
	},
	clock: {
		about: "A clock face showing a time.",
		example: { kind: "clock", hour: 3, minute: 30 },
	},
	"base-ten": {
		about: "Hundreds, tens and ones blocks.",
		example: { kind: "base-ten", hundreds: 1, tens: 2, ones: 4 },
	},
	angle: { about: "An angle of so many degrees.", example: { kind: "angle", degrees: 60 } },
	lines: {
		about: `A drawing for geometry, to look at. show: ${LINES_SHOWN.map((s) => `"${s}"`).join(", ")}. Give turn, in degrees, to tilt it.`,
		example: { kind: "lines", show: "ray", turn: 30 },
	},
	graph: {
		about:
			'A graph to read. as: "bar", "picture" or "histogram" (bars that touch, labels such as 10-19). Each bar has a short label and a value. step is what one line of the scale, or one picture, stands for (default 1); a picture graph can end in half a picture.',
		example: {
			kind: "graph",
			as: "bar",
			title: "Pets on our street",
			bars: [
				{ label: "cats", value: 7 },
				{ label: "dogs", value: 4 },
			],
		},
	},
	coins: {
		about: `Coins to look at and count: ${COINS.join(", ")}.`,
		example: { kind: "coins", coins: ["quarter", "dime", "penny"] },
	},
	...FIGURE_TOOLS,
}

const opt = Schema.optionalKey
const whole = (min: number, max: number) =>
	Schema.Finite.check(
		Schema.makeFilter((n: number) =>
			Number.isInteger(n) && n >= min && n <= max
				? undefined
				: `must be a whole number from ${min} to ${max}`,
		),
	)

const gridPoints = Schema.mutable(
	Schema.Array(Schema.Struct({ x: whole(-10, 12), y: whole(-10, 12) })),
)

export const ModelSchema = Schema.Union([
	Schema.Struct({
		kind: Schema.Literal("fraction"),
		parts: whole(1, 24),
		shaded: whole(0, 24),
		as: opt(Schema.Literals(["bar", "circle", "triangles"])),
		uneven: opt(Schema.Boolean),
	}),
	Schema.Struct({
		kind: Schema.Literal("number-line"),
		from: whole(-1000, 1000),
		to: whole(-1000, 1000),
		parts: opt(whole(1, 12)),
		point: Schema.Finite,
		xs: opt(Schema.mutable(Schema.Array(whole(0, 8)))),
	}),
	Schema.Struct({ kind: Schema.Literal("array"), rows: whole(1, 12), columns: whole(1, 12) }),
	Schema.Struct({
		kind: Schema.Literal("coordinate-plane"),
		min: opt(whole(-10, 0)),
		max: whole(2, 12),
		points: gridPoints,
		join: opt(Schema.Literals(["line", "path", "shape"])),
		names: opt(Schema.mutable(Schema.Array(Schema.String))),
		image: opt(gridPoints),
	}),
	Schema.Struct({ kind: Schema.Literal("clock"), hour: whole(1, 12), minute: whole(0, 59) }),
	Schema.Struct({
		kind: Schema.Literal("base-ten"),
		hundreds: opt(whole(0, 9)),
		tens: whole(0, 19),
		ones: whole(0, 19),
	}),
	Schema.Struct({ kind: Schema.Literal("angle"), degrees: whole(1, 359) }),
	Schema.Struct({
		kind: Schema.Literal("lines"),
		show: Schema.Literals(LINES_SHOWN),
		turn: opt(whole(0, 359)),
	}),
	Schema.Struct({
		kind: Schema.Literal("graph"),
		as: Schema.Literals(["bar", "picture", "histogram"]),
		title: opt(Schema.String),
		bars: Schema.mutable(
			Schema.Array(Schema.Struct({ label: Schema.String, value: whole(0, 1000) })),
		),
		step: opt(whole(1, 100)),
	}),
	Schema.Struct({
		kind: Schema.Literal("coins"),
		coins: Schema.mutable(Schema.Array(Schema.Literals(COINS))),
	}),
	...FIGURE_SCHEMAS,
])

const TICKS = 40

/** What can't be drawn or answered about a model of the right shape, or undefined. */
export function modelProblem(model: Model): string | undefined {
	if (isFigure(model)) return figureProblem(model)
	switch (model.kind) {
		case "fraction":
			if (model.uneven && model.parts < 2) return "uneven needs 2 or more parts"
			if (model.as === "triangles" && (model.uneven || (model.parts !== 2 && model.parts !== 4)))
				return "triangles are 2 or 4 equal parts"
			return model.shaded > model.parts ? "shaded can't be more than parts" : undefined
		case "graph": {
			const step = model.step ?? 1
			if (model.bars.length < 2 || model.bars.length > 6) return "give 2 to 6 bars"
			if (model.bars.some((b) => !b.label.trim() || b.label.length > 14))
				return "every bar needs a label of 14 letters or fewer"
			if ((model.title?.length ?? 0) > 40) return "a title can have at most 40 letters"
			if (model.bars.some((b) => b.value > step * 10))
				return "a bar can be at most 10 steps long: give a larger step"
			return model.as === "picture" && model.bars.some((b) => (b.value * 2) % step !== 0)
				? "each row of a picture graph must come out in whole or half pictures"
				: undefined
		}
		case "coins":
			return model.coins.length < 1 || model.coins.length > 12 ? "give 1 to 12 coins" : undefined
		case "number-line": {
			const parts = model.parts ?? 1
			if (model.from >= model.to) return "from must be less than to"
			if ((model.to - model.from) * parts > TICKS) return `a line can have at most ${TICKS} steps`
			if (model.point < model.from || model.point > model.to) return "the point must be on the line"
			const marks = (model.to - model.from) * parts + 1
			if (model.xs && model.xs.length !== marks)
				return `xs needs one number for each of the ${marks} marks`
			const at = (model.point - model.from) * parts
			return Math.abs(at - Math.round(at)) < 1e-3 ? undefined : "the point must be on a tick"
		}
		case "coordinate-plane": {
			const min = model.min ?? 0
			if (model.points.length === 0 || model.points.length > 6) return "give 1 to 6 points"
			if (model.join === "line" && model.points.length % 2 !== 0) return "a line needs two points"
			if (model.join === "shape" && model.points.length < 3) return "a shape needs 3 points"
			if (model.names && model.names.length !== model.points.length)
				return "give one name for each point"
			if (model.names?.some((n) => n.length > 3)) return "a point's name takes 3 letters or fewer"
			if (model.image && (model.image.length < 1 || model.image.length > 6))
				return "an image has 1 to 6 points"
			return [...model.points, ...(model.image ?? [])].some((p) =>
				[p.x, p.y].some((n) => n < min || n > model.max),
			)
				? "every point must be on the grid"
				: undefined
		}
		default:
			return undefined
	}
}

/** What each drawing of lines looks like, without its name. */
const LINES_LOOK: Readonly<Record<LinesShown, string>> = {
	point: "one dot",
	line: "a straight path with an arrow at both ends",
	segment: "a straight path with a dot at both ends",
	ray: "a straight path with a dot at one end and an arrow at the other",
	parallel: "two straight paths side by side, the same distance apart all the way",
	perpendicular: "two straight paths that cross and make square corners",
	intersecting: "two straight paths that cross, with no square corners",
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

/** What a mark of a number line is called: "3", "1/4", "3 1/2". */
export function markName(m: Extract<Model, { kind: "number-line" }>, mark: number): string {
	const parts = m.parts ?? 1
	const all = m.from * parts + mark
	const minus = all < 0 ? "\u2212" : ""
	const whole = Math.floor(Math.abs(all) / parts)
	const over = Math.abs(all) % parts
	if (over === 0) return minus + String(whole)
	const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
	const by = gcd(over, parts)
	return `${minus}${whole === 0 ? "" : `${whole} `}${over / by}/${parts / by}`
}

/** What a model shows, in words that don't give the answer's name away: for screen readers and speech. */
export const modelLabel = (model: Model): string => signed(labelOf(model))

function labelOf(model: Model): string {
	if (isFigure(model)) return figureLabel(model)
	switch (model.kind) {
		case "fraction":
			if (model.uneven)
				return `a ${model.as === "circle" ? "circle" : "bar"} cut in ${model.parts}, with ${model.shaded} shaded`
			return `a ${model.as === "circle" ? "circle" : model.as === "triangles" ? "square cut corner to corner" : "bar"} in ${plural(model.parts, "equal part")}, ${model.shaded} shaded`
		case "number-line":
			if (model.xs)
				return `a line plot from ${model.from} to ${model.to}, with ${model.xs
					.map((n, i) => (n ? `${plural(n, "X")} at ${markName(model, i)}` : ""))
					.filter(Boolean)
					.join(", ")}`
			return `a number line from ${model.from} to ${model.to}, with a point at ${Number(model.point.toFixed(3))}`
		case "array":
			return `${plural(model.rows, "row")} of ${model.columns}`
		case "coordinate-plane":
			if (model.points.length === 0) return "a grid with no points on it"
			return [
				`a grid with ${model.points.length === 1 ? "a point" : "points"} at ${model.points.map((p, i) => `${model.names?.[i] ? `${model.names[i]} ` : ""}(${p.x}, ${p.y})`).join(" and ")}`,
				model.join === "line" && "with a line through each two",
				model.join === "path" && "joined in order",
				model.join === "shape" && "joined in a shape",
				model.image &&
					`a second shape at ${model.image.map((p) => `(${p.x}, ${p.y})`).join(" and ")}`,
			]
				.filter(Boolean)
				.join(", ")
		case "clock":
			return `a clock, short hand by ${model.hour}, long hand at ${model.minute} minutes`
		case "base-ten":
			return [
				model.hundreds ? plural(model.hundreds, "hundred") : "",
				plural(model.tens, "ten"),
				plural(model.ones, "one"),
			]
				.filter(Boolean)
				.join(", ")
		case "angle":
			return `an angle of ${model.degrees} degrees`
		case "lines":
			return LINES_LOOK[model.show]
		case "graph":
			return `a ${model.as === "histogram" ? "histogram" : `${model.as} graph`}${model.title ? `, ${model.title}` : ""}: ${model.bars.map((b) => `${b.label} ${b.value}`).join(", ")}`
		case "coins":
			return model.coins.map((c) => `a ${c}`).join(", ")
	}
}

/** The tool as the child finds it, before setting it. */
export function blankModel(model: Model): Model {
	if (isFigure(model)) return model
	switch (model.kind) {
		case "fraction":
			return { ...model, shaded: 0 }
		case "number-line":
			return { ...model, point: model.from }
		case "array":
			return { ...model, rows: 1, columns: 1 }
		case "coordinate-plane":
			return { ...model, points: [] }
		case "clock":
			return { ...model, hour: 12, minute: 0 }
		case "base-ten":
			return {
				...model,
				...(model.hundreds === undefined ? {} : { hundreds: 0 }),
				tens: 0,
				ones: 0,
			}
		case "angle":
		case "lines":
		case "graph":
		case "coins":
			return model
	}
}

/** Why a child can only look at this tool, or undefined for one they can set. */
export function seenOnly(model: Model): string | undefined {
	if (isFigure(model)) return model.kind
	switch (model.kind) {
		case "angle":
		case "lines":
		case "graph":
		case "coins":
			return model.kind
		case "number-line":
			return model.xs ? "line plot (xs)" : undefined
		case "fraction":
			return model.uneven
				? "uneven fraction"
				: model.as === "triangles"
					? "fraction in triangles"
					: undefined
		case "coordinate-plane":
			return model.join || model.names || model.image ? "grid with lines or names" : undefined
		default:
			return undefined
	}
}

const value = (m: Extract<Model, { kind: "base-ten" }>) =>
	(m.hundreds ?? 0) * 100 + m.tens * 10 + m.ones

/** Whether the tool as set shows what was asked. Blocks count by what they are worth. */
export function modelMatches(set: Model, asked: Model): boolean {
	if (set.kind === "base-ten" && asked.kind === "base-ten") return value(set) === value(asked)
	if (set.kind === "number-line" && asked.kind === "number-line")
		return Math.abs(set.point - asked.point) < 1e-3
	if (set.kind === "coordinate-plane" && asked.kind === "coordinate-plane") {
		const key = (p: { x: number; y: number }) => `${p.x},${p.y}`
		const want = new Set(asked.points.map(key))
		return set.points.length === want.size && set.points.every((p) => want.has(key(p)))
	}
	if (set.kind === "fraction" && asked.kind === "fraction") return set.shaded === asked.shaded
	if (set.kind === "array" && asked.kind === "array")
		return set.rows === asked.rows && set.columns === asked.columns
	if (set.kind === "clock" && asked.kind === "clock")
		return set.hour === asked.hour && set.minute === asked.minute
	return false
}
