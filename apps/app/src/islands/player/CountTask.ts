/**
 * Count and flash screens. Count: touch each thing as you count it (each touch says the next
 * number and shows it on the thing), then choose how many. Flash: a dot card shows for a moment
 * and hides; "Show me again" brings it back; then choose how many she saw.
 */
import type { Screen } from "@playhouse/curriculum"
import { Effect, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { wordFor } from "../../course/emoji"
import { plural } from "../../course/plural"
import { DotCard, numberWord, PictureArt } from "../shared/Pic"
import { arrayColumns, DICE_CELLS, diceGroups, withAnswer, type Of } from "./rules"
import {
	baseOf,
	ChoiceGrid,
	forward,
	numberItems,
	pop,
	TaskEvents,
	TaskProps,
	unlock,
	type TaskEvent,
} from "./Task"

/** The number choices under a count or flash screen. */
const NumberChoices = <M>(
	h: Html.H<M>,
	props: TaskProps,
	options: ReadonlyArray<number>,
	answer: number,
	wrap: (e: TaskEvent) => M,
) => {
	const opts = withAnswer(options, answer)
	return ChoiceGrid(h, {
		key: "grid",
		props: {
			...baseOf(props),
			items: numberItems(opts),
			correct: [opts.indexOf(answer)],
			promptType: "recognize_choice",
		},
		onEmit: forward(wrap),
	})
}

// ---------------------------------------------------------------- count

const CountMessage = UiSchema.TaggedEnum({
	CountedItem: { i: Schema.Finite },
	Grid: { event: TaskEvents },
})
type CountMessage = typeof CountMessage.Type

export const CountTask = Html.component({
	name: "CountTask",
	props: TaskProps,
	model: Schema.Struct({ counted: Schema.Array(Schema.Finite) }),
	message: CountMessage,
	events: TaskEvents,
}).make({
	init: () => ({ counted: [] }),
	update: {
		CountedItem: ($, { i }) => {
			if ($.model.counted.includes(i)) return $.model
			const counted = [...$.model.counted, i]
			return $.evolve({ counted })
				.run(...pop($.props, counted.length))
				.emit(TaskEvents.Said({ text: numberWord(counted.length) }))
		},
		Grid: ($, { event }) => $.emit(event),
	},
	view: (h, model) => {
		const props = h.props
		const screen = props.screen as Of<"count">
		const arrangement = screen.arrangement ?? "line"
		const item = (i: number) => {
			const at = model.counted.indexOf(i)
			const on = at >= 0
			return h.button
				.key(String(i))
				.class("sp-count-item", on && "counted")
				.attrs({
					type: "button",
					"aria-label": on ? `counted ${at + 1}` : `count ${wordFor(screen.picture)}`,
				})
				.on("click", CountMessage.CountedItem({ i }))
				.children(
					PictureArt(h, screen.picture),
					on && h.span.class("sp-count-badge").children(String(at + 1)),
				)
		}
		const label = `${screen.count} ${plural(wordFor(screen.picture), screen.count)} to count`
		let things
		if (arrangement === "dice") {
			let first = 0
			things = h.div
				.class("sp-count sp-count-dice")
				.attrs({ role: "group", "aria-label": label })
				.children(
					diceGroups(screen.count).map((n, g) => {
						const start = first
						first += n
						const cells = DICE_CELLS[n] ?? []
						return h.div
							.key(String(g))
							.class("sp-die")
							.children(
								Array.from({ length: 9 }, (_, c) => {
									const k = cells.indexOf(c)
									return k < 0
										? h.span.key(`gap${c}`).class("sp-die-gap").attr("aria-hidden", "true")
										: item(start + k)
								}),
							)
					}),
				)
		} else if (arrangement === "ten-frame") {
			// Two rows of five, filled from the top left, with the empty boxes drawn; past ten, more frames.
			things = h.div
				.class("sp-frames")
				.attrs({ role: "group", "aria-label": label })
				.children(
					Array.from({ length: Math.ceil(screen.count / 10) }, (_, f) =>
						h.div
							.key(String(f))
							.class("sp-count-frame")
							.children(
								Array.from({ length: 10 }, (_, c) => {
									const i = f * 10 + c
									return h.span
										.key(`box${c}`)
										.class("sp-frame-box")
										.children(i < screen.count && item(i))
								}),
							),
					),
				)
		} else {
			const cols = screen.columns ?? arrayColumns(screen.count)
			things = h.div
				.class("sp-count", `sp-count-${arrangement}`)
				.attrs({ role: "group", "aria-label": label })
				.style(
					arrangement === "array"
						? { gridTemplateColumns: `repeat(${cols}, auto)`, "--cols": String(cols) }
						: {},
				)
				.children(Array.from({ length: screen.count }, (_, i) => item(i)))
		}
		return h.div.children(
			things,
			NumberChoices(h, props, screen.options, screen.answer, (event) =>
				CountMessage.Grid({ event }),
			),
		)
	},
})

// ---------------------------------------------------------------- flash

const FlashMessage = UiSchema.TaggedEnum({
	/** The card has been shown long enough for look number `round`. */
	Hid: { round: Schema.Finite },
	ClickedAgain: {},
	Grid: { event: TaskEvents },
})

/** How long a flash card shows: the screen's time, never under half a second. */
export const flashMs = (screen: Screen) =>
	Math.max(500, (screen.type === "flash" ? screen.flashMs : undefined) ?? 1500)

export const FlashTask = Html.component({
	name: "FlashTask",
	props: TaskProps,
	model: Schema.Struct({ shown: Schema.Boolean, round: Schema.Finite }),
	message: FlashMessage,
	events: TaskEvents,
}).make({
	init: () => ({ shown: true, round: 0 }),
	update: {
		Hid: ($, { round }) => (round === $.model.round ? $.evolve({ shown: false }) : $.model),
		ClickedAgain: ($) => $.evolve({ shown: true, round: (r) => r + 1 }).run(unlock()),
		Grid: ($, { event }) => $.emit(event),
	},
	subscriptions: ({ model, props }) => [
		model.shown &&
			Subscription.make("hide", [model.round, flashMs(props.screen as Screen)], ([round, ms]) =>
				Stream.fromEffect(Effect.sleep(ms).pipe(Effect.as(FlashMessage.Hid({ round })))),
			),
	],
	view: (h, model) => {
		const props = h.props
		const screen = props.screen as Of<"flash">
		const visible = model.shown || props.solved || props.hint >= 3
		return h.div.children(
			h.div
				.class("sp-show sp-flash")
				.children(
					visible
						? DotCard(h, screen.dots, screen.layout)
						: h.span.class("sp-hidden-card").attr("aria-label", "Dots hidden").children("?"),
				),
			!visible &&
				!props.solved &&
				h.button
					.class("btn btn-soft sp-again")
					.attr("type", "button")
					.on("click", FlashMessage.ClickedAgain())
					.children("Show me again"),
			NumberChoices(h, props, screen.options, screen.answer, (event) =>
				FlashMessage.Grid({ event }),
			),
		)
	},
})
