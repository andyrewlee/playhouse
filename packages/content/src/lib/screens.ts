import { SHAPE_NAMES } from "@playhouse/art"
import {
	DIRECTIONS,
	equationProblem,
	equationResult,
	gridProblems,
	modelProblem,
	runProgram,
	seenOnly,
	toBlocks,
	type DebugStep,
	type Direction,
	type GridCell,
	type Model,
	type ProgramGrid,
	type RobotItem,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { list, obj, type Raw } from "./read"

const VISUAL_KEYS = [
	"picture",
	"letter",
	"numeral",
	"dots",
	"shape",
	"token",
	"text",
	"model",
] as const

function visualOk(v: unknown): v is Visual {
	if (!v || typeof v !== "object") return false
	return VISUAL_KEYS.some(
		(k) =>
			(v as Record<string, unknown>)[k] !== undefined && (v as Record<string, unknown>)[k] !== "",
	)
}

/** The most things to draw on one screen. The course's own have at most 23. */
const MOST_DRAWN = 100

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n)

const stepOk = (st: DebugStep): boolean =>
	st.arrow !== undefined ? DIRECTIONS.includes(st.arrow) : visualOk(st)

const SHAPES: ReadonlySet<string> = new Set(SHAPE_NAMES)

/** Math tools, dots and shapes anywhere on a screen (a picture, a choice, a bin) that can't be drawn. */
function toolProblems(value: unknown): string[] {
	if (value === null || typeof value !== "object") return []
	return Object.entries(value).flatMap(([key, inner]) => {
		if (key === "shape" && typeof inner === "string")
			return SHAPES.has(inner) ? [] : [`there is no drawing of the shape "${inner}"`]
		if (key === "dots" && inner !== undefined)
			return isInt(inner) && inner >= 0 && inner <= MOST_DRAWN
				? []
				: [`dots must be a whole number from 0 to ${MOST_DRAWN}`]
		if (key !== "model") return toolProblems(inner)
		const problem = modelProblem(inner as Model)
		return problem ? [`model ${(inner as Model).kind}: ${problem}`] : []
	})
}

/** Problems with one converted screen; an empty list means the app can show it. */
export function screenProblems(s: Screen): string[] {
	const p: string[] = toolProblems(s)
	if (typeof s.say !== "string") p.push("say is not a string")
	if (s.type !== "story" && s.type !== "done" && !s.say?.trim()) p.push("empty say")
	if (s.look !== undefined && !visualOk(s.look)) p.push("look is not a picture")
	const inRange = (a: unknown, len: number) => isInt(a) && a >= 0 && a < len
	switch (s.type) {
		case "show": {
			const list = Array.isArray(s.show) ? s.show : [s.show]
			if (!list.length || !list.every(visualOk)) p.push("show has no visual")
			break
		}
		case "listen":
			if (!s.word && !s.phoneme) p.push("listen needs a word or phoneme")
			break
		case "choose": {
			if (s.options.length < 2 || !s.options.every(visualOk))
				p.push("choose needs 2+ visual options")
			const answers = Array.isArray(s.answer) ? s.answer : [s.answer]
			if (!answers.length || !answers.every((a) => inRange(a, s.options.length)))
				p.push("choose answer out of range")
			break
		}
		case "count":
			if (!s.picture) p.push("count needs a picture")
			if (!isInt(s.count) || s.count < 0) p.push("count is not a whole number")
			else if (s.count > MOST_DRAWN) p.push(`count goes up to ${MOST_DRAWN}`)
			if (!s.options.length || !s.options.includes(s.answer))
				p.push("count answer not among options")
			break
		case "flash":
			if (!isInt(s.dots) || s.dots < 0 || s.dots > 10) p.push("flash dots must be 0-10")
			if (!s.options.length || !s.options.includes(s.answer))
				p.push("flash answer not among options")
			break
		case "sort":
			if (s.bins.length < 2 || !s.bins.every(visualOk)) p.push("sort needs 2+ bins")
			if (!s.items.length || !s.items.every((i) => visualOk(i) && inRange(i.bin, s.bins.length)))
				p.push("sort item without a valid bin")
			break
		case "build":
			if (!isInt(s.target) || s.target < 0) p.push("build target is not a whole number")
			else if (s.target > MOST_DRAWN) p.push(`build target goes up to ${MOST_DRAWN}`)
			if (!["ten-frame", "five-frame", "double-ten-frame", "plate"].includes(s.container))
				p.push("build container unknown")
			if (s.container === "five-frame" && s.target > 5) p.push("five-frame target over 5")
			if (s.container === "ten-frame" && s.target > 10) p.push("ten-frame target over 10")
			if (s.container === "double-ten-frame" && s.target > 20)
				p.push("double ten frame target over 20")
			if (
				s.firstPart !== undefined &&
				(!isInt(s.firstPart) || s.firstPart < 1 || s.firstPart >= s.target)
			)
				p.push("build firstPart must leave two parts")
			if (!s.item) p.push("build needs an item")
			break
		case "trace":
			if (!s.glyph || String(s.glyph).length !== 1) p.push("trace glyph must be one character")
			break
		case "order":
			if (s.items.length < 2 || !s.items.every(visualOk)) p.push("order needs 2+ items")
			break
		case "pattern":
			if (!s.sequence.length) p.push("pattern has no sequence")
			if (!inRange(s.answer, s.options.length)) p.push("pattern answer out of range")
			break
		case "blend":
			if (!s.parts.length) p.push("blend has no parts")
			if (!s.options.every(visualOk) || !inRange(s.answer, s.options.length))
				p.push("blend answer out of range")
			break
		case "equation": {
			const problem = equationProblem(s)
			if (problem) p.push(`equation ${s.a} ${s.op} ${s.b} ${problem}`)
			const result = equationResult(s)
			const value = s.unknown === "a" ? s.a : s.unknown === "b" ? s.b : result
			if (!problem && s.answer !== value) p.push("equation answer is not the missing number")
			if (!s.options.includes(s.answer)) p.push("equation answer not among options")
			break
		}
		case "number-line": {
			const step = s.step ?? 1
			const lo = Math.min(s.from, s.to),
				hi = Math.max(s.from, s.to)
			if (!isInt(step) || step < 1 || (hi - lo) % step !== 0)
				p.push("number-line step must divide the line")
			else if ((hi - lo) / step > MOST_DRAWN)
				p.push(`number-line has at most ${MOST_DRAWN} steps: use a larger step or a shorter line`)
			if (
				!s.missing.length ||
				!s.missing.every((m) => m >= lo && m <= hi && (m - s.from) % step === 0)
			)
				p.push("number-line missing number is not on the line")
			break
		}
		case "model": {
			const seen = seenOnly(s.model)
			if (seen) p.push(`model ${seen} can be shown but not set; use it in a choose screen`)
			if (s.model.kind === "array" && (s.model.rows > 10 || s.model.columns > 10))
				p.push("model array can be built up to 10 by 10")
			break
		}
		case "place":
			if (!s.items.length || !s.items.every(visualOk)) p.push("place needs items to drag")
			if (!s.spots.length || !s.spots.every((sp) => sp.empty || visualOk(sp)))
				p.push("place needs spots")
			if (s.answer.length !== s.items.length || !s.answer.every((a) => inRange(a, s.spots.length)))
				p.push("place answer does not give a spot for each item")
			break
		case "program":
			p.push(...gridProblems(s.grid).map((x) => `program ${x}`))
			if (s.maxSteps !== undefined && (!isInt(s.maxSteps) || s.maxSteps < 1))
				p.push("program maxSteps must be a whole number")
			break
		case "debug": {
			if (s.steps.length < 2 || !s.steps.every(stepOk))
				p.push("debug needs 2+ steps, each a picture or an arrow")
			if (!inRange(s.wrong, s.steps.length)) p.push("debug wrong is not a step")
			if (s.fix && !stepOk(s.fix)) p.push("debug fix is not a picture or an arrow")
			if (s.grid) {
				p.push(...gridProblems(s.grid).map((x) => `debug ${x}`))
				const arrows = s.steps.map((st) => st.arrow)
				if (!arrows.every((a): a is Direction => !!a))
					p.push("debug steps on a grid must all be arrows")
				else if (p.length === 0) {
					if (runProgram(s.grid, toBlocks(arrows)).end === "goal")
						p.push("debug steps already reach the goal, so no step is wrong")
					if (s.fix?.arrow) {
						const fixed = arrows.map((a, i) => (i === s.wrong ? s.fix!.arrow! : a))
						if (runProgram(s.grid, toBlocks(fixed)).end !== "goal")
							p.push("debug fix does not reach the goal")
					}
				}
			}
			break
		}
		case "teach-robot": {
			if (s.groups.length !== 2 || !s.groups.every(visualOk))
				p.push("teach-robot needs exactly 2 groups")
			const itemOk = (it: RobotItem) => visualOk(it) && inRange(it.group, 2)
			if (s.examples.length < 2 || !s.examples.every(itemOk))
				p.push("teach-robot needs 2+ examples, each with a group")
			if (!s.tests.length || !s.tests.every(itemOk))
				p.push("teach-robot needs tests, each with a group")
			if (
				!new Set(s.examples.map((e) => e.group)).has(0) ||
				!new Set(s.examples.map((e) => e.group)).has(1)
			)
				p.push("teach-robot examples must cover both groups")
			break
		}
		case "next-word":
			if (!s.words?.trim()) p.push("next-word needs words")
			if (s.options.length < 2 || !s.options.every(visualOk))
				p.push("next-word needs 2+ visual options")
			if (!inRange(s.answer, s.options.length)) p.push("next-word answer out of range")
			break
		case "story":
			if (!s.pages.length || !s.pages.every((pg) => typeof pg.say === "string" && pg.say.trim()))
				p.push("story needs pages with say")
			break
		default:
			break
	}
	return p
}

// ---------------------------------------------------------------- the computing screens, from source JSON

type Base = {
	say: string
	phoneme?: string
	hints?: string[]
	praise?: string
	parentCard?: string
}

/** The four computing screen types, written the same way in every level's source (see docs/screen-types.md). */
export const COMPUTING_TYPES = ["program", "debug", "teach-robot", "next-word"] as const

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "")
/** A key in camelCase or snake_case ("goalPicture" or "goal_picture"). */
const pick = (r: Raw, key: string): unknown =>
	r[key] ?? r[key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)]

/** A visual from source JSON: an object with picture, letter, numeral, dots, shape, token, text, or a bare picture key. */
export function sourceVisual(v: unknown): Visual {
	if (typeof v === "string") return { picture: v }
	if (typeof v === "number") return { numeral: v }
	const r = obj(v)
	const out: Visual = {}
	if (text(r.picture)) out.picture = text(r.picture)
	if (text(r.letter)) out.letter = text(r.letter)
	if (typeof r.numeral === "number" || text(r.numeral))
		out.numeral = typeof r.numeral === "number" ? r.numeral : text(r.numeral)
	if (typeof r.dots === "number") out.dots = r.dots
	if (text(r.shape)) out.shape = text(r.shape)
	if (text(r.token)) out.token = text(r.token)
	if (text(r.text)) out.text = text(r.text)
	else if (text(r.label)) out.text = text(r.label)
	if (typeof r.size === "number") out.size = r.size
	if (typeof r.rotate === "number") out.rotate = r.rotate
	return out
}

/** A square: {row, col} or [row, col]. */
function cell(v: unknown): GridCell {
	if (Array.isArray(v)) return { row: Number(v[0]), col: Number(v[1]) }
	const r = obj(v)
	return { row: Number(r.row), col: Number(r.col) }
}

function grid(v: unknown): ProgramGrid {
	const r = obj(v)
	const g: ProgramGrid = { size: Number(r.size), start: cell(r.start), goal: cell(r.goal) }
	const rocks = list(r.rocks).map(cell)
	if (rocks.length) g.rocks = rocks
	if (text(r.character)) g.character = text(r.character)
	if (text(pick(r, "goalPicture"))) g.goalPicture = text(pick(r, "goalPicture"))
	return g
}

const isDirection = (v: unknown): v is Direction =>
	typeof v === "string" && (DIRECTIONS as readonly string[]).includes(v)

/** A debug step: "up" and the like are arrows, other strings are picture keys, objects are visuals (with arrow or name). */
function debugStep(v: unknown): DebugStep {
	if (isDirection(v)) return { arrow: v }
	const r = obj(v)
	const st: DebugStep = sourceVisual(v)
	if (r.arrow !== undefined) st.arrow = r.arrow as Direction
	if (text(r.name)) st.name = text(r.name)
	return st
}

function robotItem(v: unknown): RobotItem {
	const r = obj(v)
	const it: RobotItem = { ...sourceVisual(v), group: Number(r.group) }
	const looks = list(r.looks).map(text).filter(Boolean)
	if (looks.length) it.looks = looks
	if (text(r.name)) it.name = text(r.name)
	return it
}

/** An answer given as an index or as the picture key of one option. */
function answerIndex(a: unknown, options: Visual[]): number {
	if (typeof a === "number") return a
	const key = text(a).toLowerCase()
	return options.findIndex((o) => o.picture?.toLowerCase() === key || o.text?.toLowerCase() === key)
}

/**
 * Convert a computing screen from any level's source JSON (program, debug, teach-robot, next-word),
 * given the importer's own reading of the shared fields (say, hints, praise, parent card). Returns
 * null for any other type. Pass the result through screenProblems before keeping it.
 */
export function computingScreen(raw: unknown, shared: Base): Screen | null {
	const r = obj(raw)
	// Every level may write the spoken line as "say" on these screens.
	const base: Base = shared.say ? shared : { ...shared, say: text(r.say) }
	switch (text(r.type)) {
		case "program": {
			const s: Screen = { ...base, type: "program", grid: grid(r.grid) }
			if (r.loops === true) s.loops = true
			if (typeof pick(r, "maxSteps") === "number") s.maxSteps = pick(r, "maxSteps") as number
			return s
		}
		case "debug": {
			const s: Screen = {
				...base,
				type: "debug",
				steps: list(r.steps).map(debugStep),
				wrong: Number(r.wrong),
			}
			if (r.fix !== undefined) s.fix = debugStep(r.fix)
			if (r.grid !== undefined) s.grid = grid(r.grid)
			return s
		}
		case "teach-robot":
			return {
				...base,
				type: "teach-robot",
				groups: list(r.groups).map(sourceVisual),
				examples: list(r.examples).map(robotItem),
				tests: list(r.tests).map(robotItem),
			}
		case "next-word": {
			const options = list(r.options).map(sourceVisual)
			const s: Screen = {
				...base,
				type: "next-word",
				words: text(r.words),
				options,
				answer: answerIndex(r.answer, options),
			}
			if (text(r.robot)) s.robot = text(r.robot)
			return s
		}
		default:
			return null
	}
}
