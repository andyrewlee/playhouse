/**
 * What every screen's task shares with the player: the props it is given (the level, the hint
 * step, whether the screen is solved, the sounds and letter cues) and the events it sends back.
 *
 * A task is a child component with its own state (the taps, the tiles placed, the cells filled);
 * the player keyed it by screen, so each screen starts fresh. It never scores itself: it tells the
 * player what happened, and the player moves the hint ladder, says the praise and logs the row.
 *
 *   Said      something to say aloud and show as the caption ("three", "the bee")
 *   Missed    a wrong try: one step up the hint ladder; `lead` replaces "That's <label>."
 *   Stepped   a right part (one letter, one item): the next part starts without help
 *   Solved    the whole screen is right; `note` is said before the praise, `after` after it
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import { ScreenSchema, VisualSchema } from "@playhouse/curriculum/schema"
import type { Visual } from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import type { Cues } from "../../engine/cues"
import { digits, Pic, TokenArt, visualLabel } from "../shared/Pic"
import { capChoices } from "./rules"
import { PlayCue, UnlockAudio } from "./Sounds"

export const PromptTypeSchema = Schema.Literals([
	"recognize_choice",
	"recall_say",
	"produce_write",
	"apply_new_example",
])

export const TaskEvents = UiSchema.TaggedEnum({
	Said: { text: Schema.String },
	Missed: { label: Schema.NullOr(Schema.String), lead: Schema.NullOr(Schema.String) },
	Stepped: {},
	Solved: {
		numChoices: Schema.NullOr(Schema.Finite),
		promptType: PromptTypeSchema,
		note: Schema.NullOr(Schema.String),
		after: Schema.NullOr(Schema.String),
	},
})
export type TaskEvent = typeof TaskEvents.Type

/** A wrong try, with what was tapped. */
export const missed = (label?: string, lead?: string) =>
	TaskEvents.Missed({ label: label ?? null, lead: lead ?? null })

/** A right answer. */
export const solved = (
	numChoices: number | null,
	promptType: typeof PromptTypeSchema.Type,
	note?: string,
) => TaskEvents.Solved({ numChoices, promptType, note: note ?? null, after: null })

/** The props every task gets from the player. */
export const TaskBase = {
	level: Schema.Literals(LEVEL_IDS),
	/** Most choices at once for the level. */
	max: Schema.Finite,
	/** Shuffles tiles the same way each time the screen is shown. */
	seed: Schema.Finite,
	/** The hint ladder's step: 0 none, 1 and 2 smaller questions, 3 the answer shown. */
	hint: Schema.Finite,
	solved: Schema.Boolean,
	/** Sound effects on. */
	sound: Schema.Boolean,
	/** Letter groups to highlight, with their strength (engine/cues.ts). */
	cues: Schema.Array(Schema.Tuple([Schema.String, Schema.Finite])),
	/** The sounds the grown-up has recorded (engine/clips.ts ids). */
	recorded: Schema.Array(Schema.String),
	/** Milliseconds per square when a program runs. */
	stepMs: Schema.Finite,
}

export const TaskBaseProps = Schema.Struct(TaskBase)
export type TaskBaseProps = typeof TaskBaseProps.Type

export const cuesOf = (props: { readonly cues: TaskBaseProps["cues"] }): Cues => new Map(props.cues)

/** The commands a right tap runs: unlock the audio, and a pop that rises with each one. */
export const pop = (props: { readonly sound: boolean }, step: number) =>
	props.sound ? [PlayCue.make({ cue: "pop", step })] : []
export const unlock = () => UnlockAudio.make()

/**
 * A shape on top of the colour, so feedback never relies on colour alone: a tick on a right
 * answer, a pointing finger on the answer the last hint shows, a "!" on a step that went wrong.
 */
export const Mark = <M>(
	h: Html.H<M>,
	m: { readonly on?: boolean; readonly hint?: boolean; readonly bug?: boolean },
) =>
	m.on
		? h.span.class("sp-mark").attr("aria-hidden", "true").children("✓")
		: m.hint
			? h.span.class("sp-mark sp-mark-hint").attr("aria-hidden", "true").children("👆")
			: m.bug
				? h.span.class("sp-mark sp-mark-bug").attr("aria-hidden", "true").children("!")
				: null

// ---------------------------------------------------------------- choices

/** One choice: a course Visual, a number or a pattern token. */
export const GridItem = Schema.Union([
	Schema.TaggedStruct("Visual", { v: VisualSchema }),
	Schema.TaggedStruct("Number", { n: Schema.Finite }),
	Schema.TaggedStruct("Token", { t: Schema.String }),
])
export type GridItem = typeof GridItem.Type

export const visualItems = (vs: ReadonlyArray<Visual>): GridItem[] =>
	vs.map((v) => ({ _tag: "Visual", v }) as GridItem)
export const numberItems = (ns: ReadonlyArray<number>): GridItem[] =>
	ns.map((n) => ({ _tag: "Number", n }))
export const tokenItems = (ts: ReadonlyArray<string>): GridItem[] =>
	ts.map((t) => ({ _tag: "Token", t }))

/** The name of a picture ("ice-cream"), not words or a sum to read ("14 - 6 = 8", "-4"). */
const PICTURE_NAME = /^[a-z]{2,}(?:[-_][a-z0-9]+)+$/

export const itemLabel = (it: GridItem): string =>
	it._tag === "Visual"
		? visualLabel(it.v as Visual)
		: it._tag === "Number"
			? digits(it.n)
			: PICTURE_NAME.test(it.t)
				? it.t.replace(/[-_]+/g, " ")
				: it.t

/** What size a picture is among choices that differ only in size: "the small crayon". */
export function sizedLabel(items: ReadonlyArray<GridItem>, i: number): string {
	const label = itemLabel(items[i]!)
	const sizeOf = (it: GridItem) => (it._tag === "Visual" ? ((it.v as Visual).size ?? 1) : 1)
	const alike = items.filter((it) => it._tag === "Visual" && itemLabel(it) === label)
	const sizes = [...new Set(alike.map(sizeOf))].toSorted((a, b) => a - b)
	if (alike.length < 2 || sizes.length !== alike.length || sizes.length > 3) return label
	const at = sizes.indexOf(sizeOf(items[i]!))
	return `the ${at === 0 ? "small" : at === sizes.length - 1 ? "big" : "middle"} ${label}`
}

export const ItemArt = <M>(h: Html.H<M>, it: GridItem) =>
	it._tag === "Visual"
		? Pic(h, it.v as Visual)
		: it._tag === "Number"
			? h.span.class("pic-glyph").children(digits(it.n))
			: TokenArt(h, it.t)

const ChoiceGridMessage = UiSchema.TaggedEnum({
	Tapped: { i: Schema.Finite },
})

/**
 * Big picture choices, up to the level's limit (capChoices). A wrong tap is dimmed and climbs the
 * hint ladder; at step 2 only the answer and one other are left, at step 3 only the answer, with a
 * finger on it, and she taps it herself. With more than one answer ("tap all the red ones") each
 * right tap is ticked and says "Find another one."
 */
export const ChoiceGrid = Html.component({
	name: "ChoiceGrid",
	props: Schema.Struct({
		...TaskBase,
		items: Schema.Array(GridItem),
		correct: Schema.Array(Schema.Finite),
		promptType: PromptTypeSchema,
	}),
	model: Schema.Struct({ wrong: Schema.Array(Schema.Finite), found: Schema.Array(Schema.Finite) }),
	message: ChoiceGridMessage,
	events: TaskEvents,
}).make({
	init: () => ({ wrong: [], found: [] }),
	update: {
		Tapped: ($, { i }) => {
			const { props, model } = $
			if (props.solved || model.found.includes(i)) return $.run(unlock())
			const item = props.items[i]
			if (!item) return $.run(unlock())
			const label = sizedLabel(props.items, i)
			const need = props.correct.filter((c) => c < props.items.length)
			if (need.includes(i)) {
				const found = [...model.found, i]
				const step = $.evolve({ found }).run(unlock(), ...pop(props, found.length))
				if (found.length >= need.length)
					return step.emit(
						solved(
							capChoices(props.items.length, [...props.correct], props.max).length,
							props.promptType,
						),
					)
				return step.emit(
					TaskEvents.Said({ text: `${label}. Find another one.` }),
					TaskEvents.Stepped(),
				)
			}
			if (model.wrong.includes(i)) return $.run(unlock())
			return $.evolve({ wrong: [...model.wrong, i] })
				.run(unlock())
				.emit(missed(label))
		},
	},
	view: (h, model) => {
		const props = h.props
		const base = capChoices(props.items.length, [...props.correct], props.max)
		const need = props.correct.filter((c) => c < props.items.length)
		let visible = base
		if (props.hint >= 3 && !props.solved) visible = base.filter((i) => need.includes(i))
		else if (props.hint >= 2 && !props.solved) {
			const decoy = base.find((i) => !need.includes(i) && !model.wrong.includes(i))
			visible = base.filter((i) => need.includes(i) || i === decoy)
		}
		// Choices were just taken away, so the others moved: a pause (styles.css) keeps the second of two quick
		// taps on a wrong one from landing on the right one.
		const moved = props.hint >= 2 && !props.solved && `sp-moved-${Math.min(3, props.hint)}`
		return h.div.class("sp-choices", `sp-n${visible.length}`, moved).children(
			visible.map((i) => {
				const it = props.items[i]!
				const found = model.found.includes(i)
				const show = props.hint >= 3 && need.includes(i) && !found
				return h.button
					.key(String(i))
					.class(
						"sp-choice",
						model.wrong.includes(i) && "dim",
						found && "right",
						show && "show-answer",
					)
					.attrs({ type: "button", "aria-label": sizedLabel(props.items, i) })
					.on("click", ChoiceGridMessage.Tapped({ i }))
					.children(ItemArt(h, it), Mark(h, { on: found, hint: show }))
			}),
		)
	},
})

/** The events of a task, passed on as they are by a task that holds a ChoiceGrid. */
export const forward = <M>(wrap: (event: TaskEvent) => M) => ({
	Said: (e: TaskEvent) => wrap(e),
	Missed: (e: TaskEvent) => wrap(e),
	Stepped: (e: TaskEvent) => wrap(e),
	Solved: (e: TaskEvent) => wrap(e),
})

/** The shared props, picked from a task's own props, to pass on to a ChoiceGrid. */
export const baseOf = (p: TaskBaseProps): TaskBaseProps => ({
	level: p.level,
	max: p.max,
	seed: p.seed,
	hint: p.hint,
	solved: p.solved,
	sound: p.sound,
	cues: p.cues,
	recorded: p.recorded,
	stepMs: p.stepMs,
})

/** A task's props: the shared ones and its screen. */
export const TaskProps = Schema.Struct({ ...TaskBase, screen: ScreenSchema })
export type TaskProps = typeof TaskProps.Type
