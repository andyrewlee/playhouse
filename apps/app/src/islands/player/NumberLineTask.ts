/**
 * Number line screens: fill the missing numbers along a line, one at a time, from number choices.
 * A line that starts higher counts down, left to right as written; a step counts by 2s, 5s or 10s.
 * Each number found is said and written on the line; the last one finishes the screen.
 */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { digits, numberWord } from "../shared/Pic"
import { lineRowMax, type Of } from "./rules"
import { baseOf, ChoiceGrid, forward, numberItems, TaskEvents, TaskProps } from "./Task"

/** The numbers along the line, and the missing ones in order. */
export function lineNumbers(screen: Of<"number-line">) {
	const step = Math.max(1, Math.abs(screen.step ?? 1))
	const dir = screen.to < screen.from ? -1 : 1
	const nums = Array.from(
		{ length: Math.max(0, Math.floor(Math.abs(screen.to - screen.from) / step) + 1) },
		(_, i) => screen.from + dir * i * step,
	)
	const missing = nums.filter((n) => screen.missing.includes(n))
	return { step, dir, nums, missing }
}

/** The numbers to choose from: the screen's, else the missing ones and a neighbour or two. */
export function linePool(screen: Of<"number-line">): number[] {
	if (screen.options?.length) return [...screen.options]
	const { missing } = lineNumbers(screen)
	const set = new Set(missing)
	for (const m of missing) {
		if (set.size >= missing.length + 2) break
		if (!missing.includes(m + 1)) set.add(m + 1)
	}
	return [...set].sort((a, b) => a - b)
}

const NumberLineMessage = UiSchema.TaggedEnum({
	Grid: { event: TaskEvents },
})

export const NumberLineTask = Html.component({
	name: "NumberLineTask",
	props: TaskProps,
	model: Schema.Struct({ filled: Schema.Array(Schema.Finite) }),
	message: NumberLineMessage,
	events: TaskEvents,
}).make({
	init: () => ({ filled: [] }),
	update: {
		Grid: ($, { event }) => {
			if (event._tag !== "Solved") return $.emit(event)
			const { missing } = lineNumbers($.props.screen as Of<"number-line">)
			const target = missing[$.model.filled.length]
			if (target === undefined) return $.model
			const filled = [...$.model.filled, target]
			if (filled.length >= missing.length)
				return $.evolve({ filled }).emit({ ...event, promptType: "recognize_choice" })
			return $.evolve({ filled }).emit(
				TaskEvents.Said({ text: numberWord(target) }),
				TaskEvents.Stepped(),
			)
		},
	},
	view: (h, model) => {
		const props = h.props
		const screen = props.screen as Of<"number-line">
		const { step, dir, nums, missing } = lineNumbers(screen)
		const target = missing[model.filled.length]
		const opts = linePool(screen).filter((n) => !model.filled.includes(n) || !missing.includes(n))
		// A long line (0 to 20, or 4,000 to 5,000) is cramped on a phone: there it wraps into rows (see styles.css).
		const rowMax = lineRowMax(nums)
		const long = nums.length > rowMax
		const narrowCols = Math.ceil(nums.length / Math.ceil(nums.length / rowMax))
		const how =
			dir < 0
				? step > 1
					? `, counting down by ${step}s`
					: ", counting down"
				: step > 1
					? `, counting by ${step}s`
					: ""
		return h.div.children(
			h.ol
				.class("sp-line", long && "sp-line-long")
				.attr("aria-label", `Number line from ${screen.from} to ${screen.to}${how}`)
				.style({
					gridTemplateColumns: `repeat(${nums.length}, minmax(0, 1fr))`,
					"--narrow-cols": long ? String(narrowCols) : undefined,
				})
				.children(
					nums.map((n) => {
						const isMissing = missing.includes(n)
						const known = !isMissing || model.filled.includes(n)
						return h.li
							.key(String(n))
							.class("sp-tick", n === target && !props.solved && "now")
							.children(
								h.span
									.class("sp-tick-n", isMissing && !known && "sp-blank")
									.children(known ? digits(n) : "?"),
							)
					}),
				),
			target !== undefined &&
				!props.solved &&
				ChoiceGrid(h, {
					// A fresh set of choices for each missing number.
					key: `grid${model.filled.length}`,
					props: {
						...baseOf(props),
						items: numberItems(opts),
						correct: [opts.indexOf(target)],
						promptType: "recognize_choice",
					},
					onEmit: forward((event) => NumberLineMessage.Grid({ event })),
				}),
		)
	},
})
