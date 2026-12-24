/**
 * The computing screens (docs/socratic-teaching.md section 9):
 *
 * - program: tap arrows to plan the character's path, press Go, watch it move square by square; a
 *   rock or the edge stops it there and marks the step to fix (debugging).
 * - debug: tap the one wrong step in a short sequence of pictures or arrows.
 * - teach-robot: sort examples for a robot, then say if its guesses are right; when it is wrong,
 *   show it one more example and it does better (computers learn from examples).
 *
 * Every control is a real button, so they work by touch, mouse, keyboard and switch. On a program
 * screen the arrow keys add arrows and Backspace takes the last one back.
 */
import {
	DIRECTIONS,
	expandProgram,
	pathCells,
	robotGuess,
	runProgram,
	sameCell,
	shortestPath,
	stepCell,
	toBlocks,
	type DebugStep,
	type Direction,
	type GridCell,
	type ProgramBlock,
	type ProgramGrid,
	type RobotItem,
	type RunResult,
} from "@playhouse/curriculum"
import { Effect, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { wordFor } from "../../course/emoji"
import { Pic, PictureArt, visualLabel } from "../shared/Pic"
import type { Of } from "./rules"
import { Mark, missed, pop, solved, TaskEvents, TaskProps, unlock } from "./Task"

const ARROW_WORD: Record<Direction, string> = {
	up: "up",
	down: "down",
	left: "left",
	right: "right",
}
const ARROW_TURN: Record<Direction, number> = { up: 0, right: 90, down: 180, left: 270 }

/** A big arrow, drawn (not a font glyph), pointing up, down, left or right. */
export const ArrowArt = <M>(h: Html.H<M>, dir: Direction, label?: string) =>
	h.svg
		.class("pic-svg sp-arrow-art")
		.attrs({ viewBox: "0 0 100 100", role: "img", "aria-label": label ?? ARROW_WORD[dir] })
		.children(
			h.g.attr("transform", `rotate(${ARROW_TURN[dir]} 50 50)`).children(
				h.path.attrs({
					d: "M50 10 L86 50 L62 50 L62 90 L38 90 L38 50 L14 50 Z",
					fill: "#2E86DE",
					stroke: "#1d4f86",
					"stroke-width": "4",
					"stroke-linejoin": "round",
				}),
			),
		)

const human = (c: GridCell) => `row ${c.row + 1}, column ${c.col + 1}`
const cellKey = (c: GridCell) => `${c.row},${c.col}`

interface GridViewOptions {
	readonly grid: ProgramGrid
	/** Where the character is now. */
	readonly at: GridCell
	/** Squares it has passed through. */
	readonly trail?: ReadonlyArray<GridCell>
	/** Squares the hint lights up (yellow dashes). */
	readonly guide?: ReadonlyArray<GridCell>
	/** Arrows the last hint shows on the squares, by "row,col". */
	readonly arrows?: ReadonlyMap<string, Direction> | undefined
	/** The square it bumped into (a rock) or tried to leave the grid at. */
	readonly bump?: GridCell | null
}

/** The grid: the character, its goal and the rocks, described in words for screen readers. */
const GridView = <M>(h: Html.H<M>, o: GridViewOptions) => {
	const { grid, at, trail = [], guide = [], arrows, bump } = o
	const character = grid.character ?? "rabbit"
	const goal = grid.goalPicture ?? "carrot"
	const rocks = grid.rocks ?? []
	const has = (list: ReadonlyArray<GridCell>, c: GridCell) => list.some((x) => sameCell(x, c))
	const desc = [
		`${grid.size} by ${grid.size} grid.`,
		`The ${wordFor(character)} is at ${human(at)}.`,
		`The ${wordFor(goal)} is at ${human(grid.goal)}.`,
		rocks.length ? `Rocks at ${rocks.map(human).join("; ")}.` : "",
	]
		.filter(Boolean)
		.join(" ")
	return h.div
		.class("sp-grid")
		.attrs({ role: "img", "aria-label": desc })
		.style({ "--grid": String(grid.size) })
		.children(
			Array.from({ length: grid.size * grid.size }, (_, i) => {
				const c = { row: Math.floor(i / grid.size), col: i % grid.size }
				const here = sameCell(c, at)
				const isGoal = sameCell(c, grid.goal)
				const rock = has(rocks, c)
				const arrow = arrows?.get(cellKey(c))
				return h.span
					.key(String(i))
					.class(
						"sp-grid-cell",
						rock && "rock",
						has(trail, c) && "trail",
						has(guide, c) && "guide",
						!!bump && sameCell(c, bump) && "bump",
					)
					.attr("aria-hidden", "true")
					.children(
						rock && PictureArt(h, "rock"),
						isGoal && !here && PictureArt(h, goal),
						!rock && !isGoal && !here && arrow && ArrowArt(h, arrow),
						here && h.span.class("sp-grid-character").children(PictureArt(h, character)),
					)
			}),
		)
}

/** The squares a list of arrows lights up, with the arrow to take from each. */
function arrowsOnPath(grid: ProgramGrid, moves: ReadonlyArray<Direction>): Map<string, Direction> {
	const out = new Map<string, Direction>()
	let at = grid.start
	const cells = [grid.start, ...pathCells(grid, [...moves])]
	moves.forEach((d, i) => {
		at = cells[i] ?? at
		out.set(cellKey(at), d)
	})
	return out
}

// ---------------------------------------------------------------- program

const END_LINE: Record<Exclude<RunResult["end"], "goal">, (who: string, goal: string) => string> = {
	rock: () => "Bump! A rock is in the way.",
	edge: (who) => `Oops! That arrow takes the ${who} off the grid.`,
	past: (who, goal) => `The ${who} went past the ${goal}.`,
	short: (who, goal) => `The ${who} stopped before the ${goal}.`,
}

const DirectionSchema = Schema.Literals(["up", "down", "left", "right"])
const BlockSchema = Schema.Struct({ dir: DirectionSchema, times: Schema.Finite })

const ProgramModel = Schema.Struct({
	blocks: Schema.Array(BlockSchema),
	/** How many times the next arrow repeats. */
	times: Schema.Finite,
	/** While a plan runs (and after), how many squares the character has moved; null before Go. */
	shown: Schema.NullOr(Schema.Finite),
	/** Each Go is a new run. */
	runs: Schema.Finite,
})
type ProgramModel = typeof ProgramModel.Type

const ProgramMessage = UiSchema.TaggedEnum({
	ClickedArrow: { dir: DirectionSchema },
	ClickedStep: { i: Schema.Finite },
	ClickedTakeBack: {},
	ClickedRepeat: { n: Schema.Finite },
	ClickedGo: {},
	/** The character moved one more square in run number `run`. */
	Moved: { run: Schema.Finite },
})
type ProgramMessage = typeof ProgramMessage.Type

const ARROW_KEYS: Record<string, Direction> = {
	ArrowUp: "up",
	ArrowDown: "down",
	ArrowLeft: "left",
	ArrowRight: "right",
}

/** Which block the `move`th square belongs to (counting repeats). */
function blockAt(blocks: ReadonlyArray<ProgramBlock>, move: number): number {
	let left = move
	for (let i = 0; i < blocks.length; i++) {
		left -= Math.max(1, blocks[i]!.times)
		if (left < 0) return i
	}
	return blocks.length - 1
}

const programOf = (props: TaskProps) => props.screen as Of<"program">
const resultOf = (props: TaskProps, model: ProgramModel) =>
	model.shown === null ? null : runProgram(programOf(props).grid, model.blocks)
const isRunning = (props: TaskProps, model: ProgramModel) => {
	const r = resultOf(props, model)
	return r !== null && model.shown! < r.path.length - 1
}

/** How a finished run went: the goal reached, or what stopped it, said as a hint. */
const report = (props: TaskProps, result: RunResult) => {
	const { grid } = programOf(props)
	const who = wordFor(grid.character ?? "rabbit")
	const goal = wordFor(grid.goalPicture ?? "carrot")
	return result.end === "goal"
		? solved(null, "produce_write", `The ${who} got to the ${goal}!`)
		: missed(undefined, END_LINE[result.end](who, goal))
}

export const ProgramTask = Html.component({
	name: "ProgramTask",
	props: TaskProps,
	model: ProgramModel,
	message: ProgramMessage,
	events: TaskEvents,
}).make({
	init: (): ProgramModel => ({ blocks: [], times: 1, shown: null, runs: 0 }),
	update: {
		ClickedArrow: ($, { dir }) => {
			const { props, model } = $
			const max = Math.max(1, programOf(props).maxSteps ?? 12)
			if (props.solved || isRunning(props, model)) return $.run(unlock())
			if (model.blocks.length >= max)
				return $.run(unlock()).emit(
					TaskEvents.Said({ text: "That's a long plan! Press Go to try it." }),
				)
			const times = model.times
			return $.evolve({ blocks: [...model.blocks, { dir, times }], shown: null, times: 1 })
				.run(unlock())
				.emit(
					TaskEvents.Said({
						text: times > 1 ? `${ARROW_WORD[dir]}, ${times} times` : ARROW_WORD[dir],
					}),
				)
		},
		ClickedStep: ($, { i }) =>
			$.props.solved || isRunning($.props, $.model)
				? $.model
				: $.evolve({ blocks: (b) => b.filter((_, j) => j !== i), shown: null }),
		ClickedTakeBack: ($) =>
			$.props.solved || isRunning($.props, $.model) || $.model.blocks.length === 0
				? $.model
				: $.evolve({ blocks: (b) => b.slice(0, -1), shown: null }),
		ClickedRepeat: ($, { n }) => {
			const again = $.model.times === n
			return $.evolve({ times: again ? 1 : n }).emit(
				TaskEvents.Said({ text: again ? "Once" : `Do the next arrow ${n} times` }),
			)
		},
		ClickedGo: ($) => {
			const { props, model } = $
			if (props.solved || isRunning(props, model)) return $.run(unlock())
			if (model.blocks.length === 0)
				return $.run(unlock()).emit(TaskEvents.Said({ text: "Tap an arrow first." }))
			const go = $.evolve({ shown: 0, runs: model.runs + 1 }).run(unlock())
			const result = runProgram(programOf(props).grid, model.blocks)
			return result.path.length <= 1 ? go.emit(report(props, result)) : go
		},
		Moved: ($, { run }) => {
			const { props, model } = $
			const result = resultOf(props, model)
			if (run !== model.runs || result === null || model.shown === null) return $.model
			const shown = model.shown + 1
			const moved = $.evolve({ shown }).run(...pop(props, shown))
			return shown >= result.path.length - 1 ? moved.emit(report(props, result)) : moved
		},
	},
	subscriptions: ({ model, props }) => [
		isRunning(props, model) &&
			Subscription.make("move", [model.runs, model.shown ?? 0, props.stepMs], ([run, , ms]) =>
				Stream.fromEffect(Effect.sleep(ms).pipe(Effect.as(ProgramMessage.Moved({ run })))),
			),
	],
	view: (h, model) => {
		const props = h.props
		const screen = programOf(props)
		const { grid } = screen
		const loops = !!screen.loops
		const { blocks, times } = model
		const way = shortestPath(grid) ?? []
		const result = resultOf(props, model)
		const running = isRunning(props, model)
		const at = result ? result.path[model.shown!]! : grid.start
		const done = result !== null && !running
		const failed = done && result.failedMove !== null ? result.failedBlock : null
		// The rock it bumped into, or (off the edge) the square it stopped on.
		const failedDir =
			done && result.failedMove !== null ? expandProgram(blocks)[result.failedMove] : undefined
		const bump = failedDir ? (result!.end === "rock" ? stepCell(at, failedDir) : at) : null
		// Hints: the first half of the way lit up (step 2), then the whole way with its arrows (step 3).
		const half = way.slice(0, Math.ceil(way.length / 2))
		const guide =
			!props.solved && props.hint >= 2 ? pathCells(grid, props.hint >= 3 ? way : half) : []
		const arrows = !props.solved && props.hint >= 3 ? arrowsOnPath(grid, way) : undefined
		// Help's last step also lights the next control to press: the next arrow of that way (its repeat
		// first, when it needs one), then Go; Take back when the plan has left the way. She still taps.
		const plan = toBlocks(way, loops)
		const onWay =
			blocks.length <= plan.length &&
			blocks.every((b, i) => b.dir === plan[i]!.dir && b.times === plan[i]!.times)
		const nextBlock = onWay ? plan[blocks.length] : undefined
		const lit: "arrow" | "repeat" | "go" | "back" | null =
			props.solved || running || props.hint < 3 || plan.length === 0
				? null
				: !onWay
					? "back"
					: !nextBlock
						? "go"
						: times !== nextBlock.times
							? "repeat"
							: "arrow"
		const litRepeat = lit === "repeat" ? (nextBlock!.times > 1 ? nextBlock!.times : times) : null
		return h.div
			.class("sp-program-task")
			.on(
				"keydown",
				({ key }): ProgramMessage | undefined => {
					const dir = ARROW_KEYS[key]
					if (dir) return ProgramMessage.ClickedArrow({ dir })
					if (key === "Backspace" || key === "Delete") return ProgramMessage.ClickedTakeBack()
					return undefined
				},
				{ preventDefault: true },
			)
			.children(
				GridView(h, {
					grid,
					at,
					trail: result ? result.path.slice(1, model.shown! + 1) : [],
					guide,
					arrows,
					bump,
				}),
				h.ol
					.class("sp-program")
					.attr("aria-label", "Your plan")
					.children(
						blocks.length === 0 &&
							h.li
								.key("empty")
								.class("sp-program-empty")
								.children("Tap the arrows to make a plan."),
						blocks.map((b, i) => {
							const label = `${ARROW_WORD[b.dir]}${b.times > 1 ? `, ${b.times} times` : ""}`
							const now = running && blockAt(blocks, model.shown!) === i
							return h.li.key(String(i)).children(
								h.button
									.class("sp-step", failed === i && "bug", now && "now")
									.attrs({
										type: "button",
										"aria-label": `Step ${i + 1}: ${label}.${props.solved ? "" : " Take it out"}`,
									})
									.disabled(props.solved || running)
									.on("click", ProgramMessage.ClickedStep({ i }))
									.children(
										ArrowArt(h, b.dir, label),
										b.times > 1 &&
											h.span
												.class("sp-step-times")
												.attr("aria-hidden", "true")
												.children(`×${b.times}`),
										Mark(h, { bug: failed === i }),
									),
							)
						}),
					),
				!props.solved &&
					h.div
						.class("sp-arrows")
						.attrs({ role: "group", "aria-label": "Arrows" })
						.children(
							DIRECTIONS.map((d) =>
								h.button
									.key(d)
									.class(
										"sp-choice sp-arrow-btn",
										`sp-arrow-${d}`,
										lit === "arrow" && nextBlock?.dir === d && "show-answer",
									)
									.attrs({
										type: "button",
										"aria-label": `Add ${ARROW_WORD[d]}${times > 1 ? `, ${times} times` : ""}`,
									})
									.disabled(running)
									.on("click", ProgramMessage.ClickedArrow({ dir: d }))
									.children(ArrowArt(h, d)),
							),
						),
				!props.solved &&
					loops &&
					h.div
						.class("sp-repeat")
						.attrs({ role: "group", "aria-label": "Repeat the next arrow" })
						.children(
							[2, 3].map((n) =>
								h.button
									.key(String(n))
									.class(
										"btn btn-soft sp-repeat-btn",
										times === n && "on",
										litRepeat === n && "show-answer",
									)
									.attrs({ type: "button", "aria-pressed": times === n ? "true" : "false" })
									.disabled(running)
									.on("click", ProgramMessage.ClickedRepeat({ n }))
									.children(`Repeat ×${n}`),
							),
						),
				!props.solved &&
					h.div.class("sp-program-actions").children(
						h.button
							.class("btn btn-soft sp-take-back", lit === "back" && "show-answer")
							.attr("type", "button")
							.disabled(running || blocks.length === 0)
							.on("click", ProgramMessage.ClickedTakeBack())
							.children("Take back"),
						h.button
							.class("btn btn-big sp-go", lit === "go" && "show-answer")
							.attr("type", "button")
							.disabled(running)
							.on("click", ProgramMessage.ClickedGo())
							.children("Go"),
					),
			)
	},
})

// ---------------------------------------------------------------- debug

const stepLabel = (s: DebugStep) => s.name ?? (s.arrow ? ARROW_WORD[s.arrow] : visualLabel(s))

const StepArt = <M>(h: Html.H<M>, s: DebugStep) =>
	s.arrow ? ArrowArt(h, s.arrow, stepLabel(s)) : Pic(h, s)

const DebugMessage = UiSchema.TaggedEnum({
	ClickedStep: { i: Schema.Finite },
})

/** Step 2 of the ladder: only the bug and one step she hasn't tried are left to choose from. */
const awayFrom = (props: TaskProps, wrong: ReadonlyArray<number>) => {
	const screen = props.screen as Of<"debug">
	const decoy = screen.steps.findIndex((_, i) => i !== screen.wrong && !wrong.includes(i))
	return (i: number) => !props.solved && props.hint >= 2 && i !== screen.wrong && i !== decoy
}

export const DebugTask = Html.component({
	name: "DebugTask",
	props: TaskProps,
	model: Schema.Struct({ wrong: Schema.Array(Schema.Finite) }),
	message: DebugMessage,
	events: TaskEvents,
}).make({
	init: () => ({ wrong: [] }),
	update: {
		ClickedStep: ($, { i }) => {
			const { props, model } = $
			const screen = props.screen as Of<"debug">
			if (props.solved || model.wrong.includes(i) || awayFrom(props, model.wrong)(i))
				return $.run(unlock())
			if (i === screen.wrong)
				return $.run(unlock(), ...pop(props, 1)).emit(
					solved(
						screen.steps.length,
						"recognize_choice",
						screen.fix ? `Now it's fixed: ${stepLabel(screen.fix)}.` : "You found it.",
					),
				)
			return $.evolve({ wrong: [...model.wrong, i] })
				.run(unlock())
				.emit(missed(stepLabel(screen.steps[i]!)))
		},
	},
	view: (h, model) => {
		const props = h.props
		const screen = props.screen as Of<"debug">
		const answer = screen.wrong
		const away = awayFrom(props, model.wrong)
		const steps =
			props.solved && screen.fix
				? screen.steps.map((s, i) => (i === answer ? screen.fix! : s))
				: screen.steps
		const arrows = screen.grid && steps.every((s) => s.arrow) ? steps.map((s) => s.arrow!) : null
		const run =
			screen.grid && arrows
				? runProgram(
						screen.grid,
						arrows.map((dir) => ({ dir, times: 1 })),
					)
				: null
		return h.div.class("sp-debug").children(
			screen.grid &&
				run &&
				GridView(h, { grid: screen.grid, at: run.path.at(-1)!, trail: run.path.slice(1) }),
			h.ol
				.class("sp-steps")
				.attr("aria-label", "The steps")
				.children(
					steps.map((s, i) => {
						const fixed = props.solved && i === answer
						const show = props.hint >= 3 && !props.solved && i === answer
						return h.li.key(String(i)).children(
							h.span
								.class("sp-step-n")
								.attr("aria-hidden", "true")
								.children(String(i + 1)),
							h.button
								.class(
									"sp-choice sp-step",
									(model.wrong.includes(i) || away(i)) && "dim",
									fixed && "right",
									show && "show-answer",
								)
								.attrs({
									type: "button",
									"aria-label": `Step ${i + 1}: ${stepLabel(s)}`,
									"aria-disabled": away(i) ? "true" : undefined,
								})
								.on("click", DebugMessage.ClickedStep({ i }))
								.children(StepArt(h, s), Mark(h, { on: fixed, hint: show })),
						)
					}),
				),
		)
	},
})

// ---------------------------------------------------------------- teach the robot

const robotLabel = (it: RobotItem) => it.name ?? visualLabel(it)

/** An example she taught, or a test the robot was shown the answer to. */
const TaughtSchema = Schema.Struct({
	from: Schema.Literals(["example", "test"]),
	i: Schema.Finite,
})

const RobotModel = Schema.Struct({
	/** [example, group] for each example put in its group. */
	placed: Schema.Array(Schema.Tuple([Schema.Finite, Schema.Finite])),
	selected: Schema.NullOr(Schema.Finite),
	taught: Schema.Array(TaughtSchema),
	test: Schema.Finite,
	/** "judge": is the robot right? "correct": show it where the thing goes. */
	stage: Schema.Literals(["judge", "correct"]),
	tried: Schema.Array(Schema.Literals(["yes", "no"])),
})
type RobotModel = typeof RobotModel.Type

const RobotMessage = UiSchema.TaggedEnum({
	ClickedExample: { i: Schema.Finite },
	ClickedGroup: { g: Schema.Finite },
	ClickedJudge: { says: Schema.Literals(["yes", "no"]) },
})

const robotOf = (props: TaskProps) => props.screen as Of<"teach-robot">

function robotState(props: TaskProps, model: RobotModel) {
	const screen = robotOf(props)
	const groups = screen.groups.slice(0, 2)
	const groupLabel = (g: number) => visualLabel(groups[g] ?? {})
	const taught = model.taught.map((t) =>
		t.from === "example" ? screen.examples[t.i]! : screen.tests[t.i]!,
	)
	const teaching = model.placed.length < screen.examples.length
	const left = screen.examples.map((_, i) => i).filter((i) => !model.placed.some(([e]) => e === i))
	const current = model.selected ?? left[0] ?? null
	const item = screen.tests[model.test]
	const guess = item ? robotGuess(taught, item).group : 0
	const right = item ? guess === item.group : false
	return { screen, groups, groupLabel, taught, teaching, left, current, item, guess, right }
}

export const TeachRobotTask = Html.component({
	name: "TeachRobotTask",
	props: TaskProps,
	model: RobotModel,
	message: RobotMessage,
	events: TaskEvents,
}).make({
	init: (): RobotModel => ({
		placed: [],
		selected: null,
		taught: [],
		test: 0,
		stage: "judge",
		tried: [],
	}),
	update: {
		ClickedExample: ($, { i }) =>
			$.evolve({ selected: i }).emit(
				TaskEvents.Said({ text: robotLabel(robotOf($.props).examples[i]!) }),
			),
		ClickedGroup: ($, { g }) => {
			const { props, model } = $
			const st = robotState(props, model)
			if (props.solved) return $.run(unlock())
			if (st.teaching) {
				// Teaching: put the chosen example in its group.
				const i = st.current
				if (i === null || model.placed.some(([e]) => e === i)) return $.run(unlock())
				const ex = st.screen.examples[i]!
				if (ex.group !== g) return $.run(unlock()).emit(missed(robotLabel(ex)))
				const taught = [...model.taught, { from: "example" as const, i }]
				const order = [...st.taught, ex]
				const first = st.screen.tests[0]
				const line =
					order.length >= st.screen.examples.length
						? first
							? `Thank you! I learned from your examples. Now I'll try. I think the ${robotLabel(first)} goes with ${st.groupLabel(robotGuess(order, first).group)}. Am I right?`
							: "Thank you!"
						: `${robotLabel(ex)}. ${st.groupLabel(g)}.`
				return $.evolve({ placed: [...model.placed, [i, g] as const], selected: null, taught })
					.run(unlock(), ...pop(props, order.length))
					.emit(TaskEvents.Stepped(), TaskEvents.Said({ text: line }))
			}
			// Correcting the robot: show it where the test thing goes.
			const item = st.item
			if (!item || model.stage !== "correct") return $.run(unlock())
			if (g !== item.group) return $.run(unlock()).emit(missed(st.groupLabel(g)))
			const known = [...st.taught, item]
			const again = robotGuess(known, item).group
			return nextTest(
				$.evolve({ taught: [...model.taught, { from: "test" as const, i: model.test }] }).run(
					unlock(),
				),
				props,
				model.test,
				`One more example helps! Now I know the ${robotLabel(item)} goes with ${st.groupLabel(again)}.`,
				known,
			)
		},
		ClickedJudge: ($, { says }) => {
			const { props, model } = $
			const st = robotState(props, model)
			const item = st.item
			if (props.solved || !item || model.stage !== "judge" || model.tried.includes(says))
				return $.run(unlock())
			if ((says === "yes") !== st.right)
				return $.evolve({ tried: [...model.tried, says] })
					.run(unlock())
					.emit(missed(undefined, `Look again at the ${robotLabel(item)}.`))
			const yes = $.run(unlock(), ...pop(props, 1))
			if (st.right)
				return nextTest(
					yes,
					props,
					model.test,
					"Yes! I learned that from your examples.",
					st.taught,
				)
			return yes.evolve({ stage: "correct" }).emit(
				TaskEvents.Stepped(),
				TaskEvents.Said({
					text: `Thank you for checking! Show me where the ${robotLabel(item)} goes.`,
				}),
			)
		},
	},
	view: (h, model) => {
		const props = h.props
		const st = robotState(props, model)
		const { item } = st
		const targetGroup = st.teaching
			? st.current !== null
				? st.screen.examples[st.current]!.group
				: null
			: model.stage === "correct"
				? (item?.group ?? null)
				: null
		const binsLive = st.teaching || model.stage === "correct"
		return h.div.class("sp-robot").children(
			h.div.class("sp-robot-head").children(
				h.span.class("sp-robot-pic").children(PictureArt(h, "robot")),
				!st.teaching &&
					item &&
					!props.solved &&
					h.p
						.key("ask")
						.class("sp-bubble")
						.attr("aria-live", "polite")
						.children(
							model.stage === "judge"
								? `I think the ${robotLabel(item)} goes with ${st.groupLabel(st.guess)}. Am I right?`
								: `Show me where the ${robotLabel(item)} goes.`,
						),
				props.solved &&
					h.p
						.key("done")
						.class("sp-bubble")
						.children("I learn from examples. More examples help me get better."),
			),
			st.teaching
				? h.div
						.key("tray")
						.class("sp-tray")
						.attrs({ role: "group", "aria-label": "Examples to teach the robot" })
						.children(
							st.left.map((i) => {
								const ex = st.screen.examples[i]!
								return h.button
									.key(String(i))
									.class("sp-choice", st.current === i && "selected")
									.attrs({
										type: "button",
										"aria-label": robotLabel(ex),
										"aria-pressed": st.current === i ? "true" : "false",
									})
									.on("click", RobotMessage.ClickedExample({ i }))
									.children(Pic(h, ex))
							}),
						)
				: item &&
						!props.solved &&
						h.div
							.key("test")
							.class("sp-robot-test")
							.children(
								h.span
									.class("sp-choice sp-robot-item")
									.attrs({ role: "img", "aria-label": robotLabel(item) })
									.children(Pic(h, item)),
								model.stage === "judge" &&
									h.div
										.class("sp-choices sp-judge")
										.attrs({ role: "group", "aria-label": "Is the robot right?" })
										.children(
											(["yes", "no"] as const).map((says) => {
												const show = props.hint >= 3 && (says === "yes") === st.right
												return h.button
													.key(says)
													.class(
														"sp-choice sp-judge-btn",
														model.tried.includes(says) && "dim",
														show && "show-answer",
													)
													.attrs({
														type: "button",
														"aria-label":
															says === "yes" ? "Yes, the robot is right" : "No, the robot is wrong",
													})
													.on("click", RobotMessage.ClickedJudge({ says }))
													.children(
														h.span
															.class("pic-emoji")
															.attr("aria-hidden", "true")
															.children(says === "yes" ? "👍" : "👎"),
														h.span
															.class("sp-judge-word")
															.attr("aria-hidden", "true")
															.children(says === "yes" ? "Right" : "Wrong"),
														Mark(h, { hint: show }),
													)
											}),
										),
							),
			h.div.class("sp-bins").children(
				st.groups.map((g, gi) => {
					const show = binsLive && !props.solved && props.hint >= 3 && targetGroup === gi
					const guide = binsLive && !props.solved && props.hint >= 2 && targetGroup === gi
					return h.button
						.key(String(gi))
						.class("sp-bin", show && "show-answer", guide && "guide")
						.attrs({
							type: "button",
							"data-bin": String(gi),
							"aria-label": binsLive ? `Put in ${st.groupLabel(gi)}` : st.groupLabel(gi),
							"aria-disabled": binsLive ? undefined : "true",
						})
						.on("click", RobotMessage.ClickedGroup({ g: gi }))
						.children(
							Pic(h, g),
							h.span.class("sp-bin-name").children(st.groupLabel(gi)),
							Mark(h, { hint: show }),
							h.span
								.class("sp-bin-items")
								.attr("aria-hidden", "true")
								.children(
									st.taught.map((it, ii) =>
										it.group === gi
											? h.span.key(String(ii)).children(Pic(h, { ...it, size: 0.5 }))
											: null,
									),
								),
						)
				}),
			),
		)
	},
})

/** On to the next test thing, or, after the last, the screen is solved. */
function nextTest<S extends NextStep>(
	step: S,
	props: TaskProps,
	test: number,
	lead: string,
	known: ReadonlyArray<RobotItem>,
): S {
	const screen = robotOf(props)
	const n = test + 1
	const moved = step.evolve({ stage: "judge", tried: [], test: n }) as S
	if (n >= screen.tests.length)
		return moved.emit(TaskEvents.Stepped(), solved(2, "apply_new_example", lead)) as S
	const t = screen.tests[n]!
	const groups = screen.groups.slice(0, 2)
	return moved.emit(
		TaskEvents.Stepped(),
		TaskEvents.Said({
			text: `${lead} Next one. I think the ${robotLabel(t)} goes with ${visualLabel(groups[robotGuess(known, t).group] ?? {})}. Am I right?`,
		}),
	) as S
}

interface NextStep {
	evolve(fields: Partial<RobotModel>): unknown
	emit(...events: ReadonlyArray<typeof TaskEvents.Type>): unknown
}
