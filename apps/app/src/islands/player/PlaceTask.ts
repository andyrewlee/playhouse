/**
 * Sort and place screens: move things from the tray to where they belong. Three ways, so every
 * child can do it: drag with a finger or the mouse (the DragItem mount), tap the thing then tap
 * its bin or spot, or Tab to them and press Enter. A wrong bin or spot sends the thing gently back
 * to the tray and climbs the hint ladder.
 */
import type { PlaceItem, PlaceSpot, Visual } from "@playhouse/curriculum"
import { Effect, Schema, Stream } from "effect"
import { Mount, Subscription, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { Pic, PictureArt, visualLabel } from "../shared/Pic"
import { DRAG_SLOP, DragItem, type DragReport } from "./Mounts"
import type { Of } from "./rules"
import { Mark, missed, pop, solved, TaskEvents, TaskProps, unlock } from "./Task"

/** How long a thing dropped in the wrong place takes to drift back. */
export const DRIFT_MS = 450

const Placed = Schema.Array(Schema.Tuple([Schema.Finite, Schema.Finite]))

const MoveModel = Schema.Struct({
	/** [thing, bin or spot] for each thing put where it belongs. */
	placed: Placed,
	selected: Schema.NullOr(Schema.Finite),
	/** The thing drifting back after a wrong drop, and which drift it is. */
	bounce: Schema.NullOr(Schema.Finite),
	bounces: Schema.Finite,
	/** The thing being dragged, and how far. */
	drag: Schema.NullOr(Schema.Struct({ item: Schema.Finite, dx: Schema.Finite, dy: Schema.Finite })),
	/** A drag just ended on this thing: the click that follows it is not a tap. */
	dragged: Schema.NullOr(Schema.Finite),
})
type MoveModel = typeof MoveModel.Type

const MoveMessage = UiSchema.TaggedEnum({
	ClickedItem: { i: Schema.Finite },
	ClickedTarget: { target: Schema.Finite },
	Pressed: { i: Schema.Finite },
	Dragged: { i: Schema.Finite, dx: Schema.Finite, dy: Schema.Finite },
	Dropped: { i: Schema.Finite, target: Schema.NullOr(Schema.Finite), moved: Schema.Boolean },
	LetGo: { i: Schema.Finite },
	Settled: { bounces: Schema.Finite },
})
type MoveMessage = typeof MoveMessage.Type

const freshMove: MoveModel = {
	placed: [],
	selected: null,
	bounce: null,
	bounces: 0,
	drag: null,
	dragged: null,
}

const placedAt = (model: MoveModel, item: number) => model.placed.find(([i]) => i === item)?.[1]
const left = (model: MoveModel, count: number) =>
	Array.from({ length: count }, (_, i) => i).filter((i) => placedAt(model, i) === undefined)
const currentOf = (model: MoveModel, count: number) =>
	model.selected ?? left(model, count)[0] ?? null

/** Reports from a thing's drag, as this task's messages. */
const dragMessages = (i: number) => (r: DragReport) =>
	r._tag === "Pressed"
		? MoveMessage.Pressed({ i })
		: r._tag === "Moved"
			? MoveMessage.Dragged({ i, dx: r.dx, dy: r.dy })
			: r._tag === "Dropped"
				? MoveMessage.Dropped({ i, target: r.target, moved: r.moved })
				: MoveMessage.LetGo({ i })

/** What a sort or place does with a drop: right where it belongs, or back to the tray. */
interface Mover {
	readonly count: (props: TaskProps) => number
	readonly belongs: (props: TaskProps, item: number) => number
	readonly targets: (props: TaskProps) => number
	readonly itemName: (props: TaskProps, item: number) => string
	readonly wrongName: (props: TaskProps, item: number, target: number) => string
}

type MoveH = Html.H<MoveMessage>
type MoveView = (h: MoveH, model: MoveModel, props: TaskProps) => View.Content<MoveMessage, any>

/** A drop's outcome: where the Model goes and what the player hears. */
function dropped(m: Mover, props: TaskProps, model: MoveModel, item: number, target: number) {
	if (props.solved || placedAt(model, item) !== undefined) return null
	if (m.belongs(props, item) === target) {
		const placed = [...model.placed, [item, target] as const]
		return {
			model: { ...model, placed, selected: null },
			pops: pop(props, placed.length),
			event:
				placed.length >= m.count(props)
					? solved(m.targets(props), "recognize_choice")
					: TaskEvents.Stepped(),
		}
	}
	return {
		model: { ...model, bounce: item, bounces: model.bounces + 1 },
		pops: [],
		event: missed(m.wrongName(props, item, target)),
	}
}

/** A sort or place task: the same moves, drawn by `view`. */
const moveTask = <const Name extends string>(name: Name, m: Mover, view: MoveView) =>
	Html.component({
		name,
		props: TaskProps,
		model: MoveModel,
		message: MoveMessage,
		events: TaskEvents,
	}).make({
		init: () => freshMove,
		update: {
			ClickedItem: ($, { i }) => {
				if ($.model.dragged === i) return $.evolve({ dragged: null })
				return $.evolve({ selected: i }).emit(TaskEvents.Said({ text: m.itemName($.props, i) }))
			},
			ClickedTarget: ($, { target }) => {
				const current = currentOf($.model, m.count($.props))
				if (current === null) return $.model
				const r = dropped(m, $.props, $.model, current, target)
				return r
					? $.set(r.model)
							.run(unlock(), ...r.pops)
							.emit(r.event)
					: $.run(unlock())
			},
			Pressed: ($) => $.evolve({ dragged: null }).run(unlock()),
			Dragged: ($, { i, dx, dy }) => $.evolve({ selected: i, drag: { item: i, dx, dy } }),
			Dropped: ($, { i, target, moved }) => {
				const after = { ...$.model, drag: null, dragged: moved ? i : null }
				const r = target === null ? null : dropped(m, $.props, after, i, target)
				return r
					? $.set(r.model)
							.run(unlock(), ...r.pops)
							.emit(r.event)
					: $.set(after)
			},
			LetGo: ($) => $.evolve({ drag: null }),
			Settled: ($, { bounces }) =>
				bounces === $.model.bounces ? $.evolve({ bounce: null }) : $.model,
		},
		subscriptions: ({ model }) => [
			model.bounce !== null &&
				Subscription.make("drift", model.bounces, (bounces) =>
					Stream.fromEffect(
						Effect.sleep(DRIFT_MS).pipe(Effect.as(MoveMessage.Settled({ bounces }))),
					),
				),
		],
		view: (h, model) => view(h, model, h.props),
	})

// ---------------------------------------------------------------- sort

const sortMover: Mover = {
	count: (p) => (p.screen as Of<"sort">).items.length,
	belongs: (p, i) => (p.screen as Of<"sort">).items[i]!.bin,
	targets: (p) => (p.screen as Of<"sort">).bins.length,
	itemName: (p, i) => visualLabel((p.screen as Of<"sort">).items[i]!),
	wrongName: (p, i) => visualLabel((p.screen as Of<"sort">).items[i]!),
}

export const SortTask = moveTask("SortTask", sortMover, (h, model, props) => {
	const screen = props.screen as Of<"sort">
	const current = currentOf(model, screen.items.length)
	const togo = left(model, screen.items.length).length
	// Sentences to sort: a phone shows one card at a time, so the boxes stay in sight (see styles.css).
	const oneByOne = screen.items.some((it) => visualLabel(it).length > 24)
	return h.div.class("sp-sort").children(
		oneByOne && togo > 1 && h.p.key("togo").class("sp-togo").children(`${togo} cards to go`),
		h.div
			.key("tray")
			.class("sp-tray", oneByOne && "sp-tray-one")
			.attrs({ role: "group", "aria-label": "Things to sort" })
			.children(
				left(model, screen.items.length).map((i) => {
					const it = screen.items[i]!
					return h.button
						.key(String(i))
						.class("sp-choice", current === i && "selected", model.bounce === i && "drift-back")
						.attrs({
							type: "button",
							"aria-label": visualLabel(it),
							"aria-pressed": current === i ? "true" : "false",
						})
						.on("click", MoveMessage.ClickedItem({ i }))
						.onMount(
							DragItem({ attr: "data-bin", slop: 0, follow: false }).pipe(
								Mount.map(dragMessages(i)),
							),
						)
						.children(Pic(h, it))
				}),
			),
		h.div
			.key("bins")
			.class("sp-bins")
			.children(
				screen.bins.map((b, bi) => {
					const show = props.hint >= 3 && current !== null && screen.items[current]?.bin === bi
					return h.button
						.key(String(bi))
						.class("sp-bin", show && "show-answer")
						.attrs({
							type: "button",
							"data-bin": String(bi),
							"aria-label": `Put in ${visualLabel(b)}`,
						})
						.on("click", MoveMessage.ClickedTarget({ target: bi }))
						.children(
							Pic(h, b),
							Mark(h, { hint: show }),
							h.span
								.class("sp-bin-items")
								.attr("aria-hidden", "true")
								.children(
									screen.items.map((it, ii) =>
										placedAt(model, ii) === bi
											? h.span.key(String(ii)).children(Pic(h, { ...it, size: 0.5 }))
											: null,
									),
								),
						)
				}),
			),
	)
})

// ---------------------------------------------------------------- place

const placeName = (v: PlaceItem) => v.name ?? visualLabel(v)

/** A spot's picture: copies of the picture when it has dots ("the two clouds"), otherwise the visual itself. */
const SpotArt = <M>(h: Html.H<M>, v: Visual) =>
	v.picture && v.dots
		? h.span
				.class("sp-spot-group")
				.children(
					Array.from({ length: Math.min(v.dots, 10) }, (_, i) =>
						h.span.key(String(i)).children(PictureArt(h, v.picture!)),
					),
				)
		: Pic(h, v)

/** "Put it on the flower", "Put it next to the flower", "Put it in the gap". */
export const spotLabel = (sp: PlaceSpot) => {
	const n = placeName(sp)
	return /^(next to|in front of|between|under|on|in|beside)\b/.test(n)
		? `Put it ${n}`
		: `Put it ${sp.empty ? "in" : "on"} ${n}`
}

const hasLook = (v: Visual) =>
	Object.entries(v).some(([k, x]) => k !== "name" && k !== "empty" && x !== undefined)

const placeMover: Mover = {
	count: (p) => (p.screen as Of<"place">).items.length,
	belongs: (p, i) => (p.screen as Of<"place">).answer[i]!,
	targets: (p) => (p.screen as Of<"place">).spots.length,
	itemName: (p, i) => placeName((p.screen as Of<"place">).items[i]!),
	wrongName: (p, _i, spot) => placeName((p.screen as Of<"place">).spots[spot]!),
}

export const PlaceTask = moveTask("PlaceTask", placeMover, (h, model, props) => {
	const screen = props.screen as Of<"place">
	const current = currentOf(model, screen.items.length)
	return h.div.class("sp-place").children(
		h.div
			.class("sp-tray")
			.attrs({ role: "group", "aria-label": "Things to move" })
			.children(
				left(model, screen.items.length).map((i) => {
					const it = screen.items[i]!
					const drag = model.drag?.item === i ? model.drag : null
					return h.button
						.key(String(i))
						.class(
							"sp-choice sp-drag",
							current === i && "selected",
							model.bounce === i && "drift-back",
							drag && "dragging",
						)
						.style({ transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined })
						.attrs({
							type: "button",
							"aria-label": placeName(it),
							"aria-pressed": current === i ? "true" : "false",
						})
						.on("click", MoveMessage.ClickedItem({ i }))
						.onMount(
							DragItem({ attr: "data-spot", slop: DRAG_SLOP, follow: true }).pipe(
								Mount.map(dragMessages(i)),
							),
						)
						.children(Pic(h, it))
				}),
			),
		h.div.class("sp-spots", `sp-spots-${screen.layout ?? "row"}`).children(
			screen.spots.map((sp, si) => {
				const answerFor = current !== null && screen.answer[current] === si
				const here = screen.items.map((_, ii) => ii).filter((ii) => placedAt(model, ii) === si)
				const show = props.hint >= 3 && answerFor && !props.solved
				return h.button
					.key(String(si))
					.class(
						"sp-spot",
						sp.empty && "sp-spot-empty",
						here.length > 0 && "filled",
						props.hint >= 2 && answerFor && !props.solved && "guide",
						show && "show-answer",
					)
					.attrs({ type: "button", "data-spot": String(si), "aria-label": spotLabel(sp) })
					.on("click", MoveMessage.ClickedTarget({ target: si }))
					.children(
						sp.empty && here.length === 0
							? hasLook(sp)
								? h.span.class("sp-spot-guide").attr("aria-hidden", "true").children(SpotArt(h, sp))
								: null
							: sp.empty
								? null
								: SpotArt(h, sp),
						here.map((ii) =>
							h.span.key(`p${ii}`).class("sp-spot-placed").children(Pic(h, screen.items[ii]!)),
						),
						Mark(h, { hint: show }),
					)
			}),
		),
	)
})
