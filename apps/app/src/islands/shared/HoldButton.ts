/**
 * Press and hold for a moment, so little hands (and switch presses) don't leave child mode by
 * accident: the Effect UI hold-to-confirm button, used by the child pages and the lesson player
 * (islands/player). The hold works with a finger, a mouse,
 * or by holding Enter or Space; a short tap only shows "Press and hold" beside the button. Letting
 * go, sliding off, a cancelled pointer or moving focus away stops the hold.
 *
 *   HoldButton(h, { label: "Grown-ups", onHold: Msg.HeldGrownUps() })
 *   HoldButton(h, { key: "back", label: "Back to lessons", look: "btn btn-icon player-back",
 *     text: "←", onHold: Msg.HeldBack() })
 *
 * It is a small child component in the kit's manner: its Model is whether it is held and whether
 * the hint shows; the hold's time and the hint's two and a half seconds are Subscriptions keyed on
 * the press, so letting go ends them. When the time is up it emits `Held`, which `HoldButton`
 * hands to the caller as `onHold`. Name it with `key` when a view has more than one.
 *
 * Styling: the button keeps its named classes (`hold-btn` by default, or the
 * `look` given, plus `holding` while held), styled in styles.css: the fill that grows across it
 * runs for `--hold-ms`.
 */
import { Effect, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

/** How long a press must be held, in milliseconds. */
export const HOLD_MS = 1200

/** How long the "Press and hold" hint stays after a tap. */
export const HINT_MS = 2500

export const HoldButtonProps = Schema.Struct({
	/** What the button does; its accessible name is this, then "(press and hold)". */
	label: Schema.String,
	/** How long to hold. */
	ms: Schema.Finite,
	/** Its classes from styles.css: `hold-btn` (a dashed pill), or `btn btn-icon player-back` and the like. */
	look: Schema.String,
	/** What the button shows, when not its label: "←". */
	text: Schema.NullOr(Schema.String),
	/** A picture before the text, hidden from screen readers: "💬". */
	icon: Schema.NullOr(Schema.String),
	/** For a hold that opens a panel: whether it is open, read out by screen readers. */
	expanded: Schema.NullOr(Schema.Boolean),
	/** And the panel's id. */
	controls: Schema.NullOr(Schema.String),
})

export const HoldButtonModel = Schema.Struct({
	holding: Schema.Boolean,
	hint: Schema.Boolean,
	/** Counts presses, so each press times its own hold. */
	press: Schema.Finite,
	/** Counts hints, so each tap shows the hint for its own time. */
	hints: Schema.Finite,
})

export const HoldButtonMessage = UiSchema.TaggedEnum({
	PressedDown: {},
	/** Let go. A tap (let go on the button before the time is up) shows the hint; sliding off doesn't. */
	LetGo: { tap: Schema.Boolean },
	ReachedHoldTime: {},
	HidHint: {},
	/** A right press or long press asks for the menu; the button keeps it away. */
	AskedForMenu: {},
})

type HoldButtonMessage = typeof HoldButtonMessage.Type

export const HoldButtonEvents = UiSchema.TaggedEnum({
	Held: {},
})

const isPress = (key: string) => key === "Enter" || key === " "

export const HoldButtonComponent = Html.component({
	name: "HoldButton",
	props: HoldButtonProps,
	model: HoldButtonModel,
	message: HoldButtonMessage,
	events: HoldButtonEvents,
}).make({
	init: () => ({ holding: false, hint: false, press: 0, hints: 0 }),
	update: {
		PressedDown: ($) =>
			$.model.holding ? $.model : $.evolve({ holding: true, hint: false, press: (n) => n + 1 }),
		LetGo: ($, { tap }) => {
			if (!$.model.holding) return $.model
			return tap
				? $.evolve({ holding: false, hint: true, hints: (n) => n + 1 })
				: $.evolve({ holding: false })
		},
		ReachedHoldTime: ($) =>
			$.model.holding ? $.evolve({ holding: false }).emit(HoldButtonEvents.Held()) : $.model,
		HidHint: ($) => $.evolve({ hint: false }),
		AskedForMenu: ($) => $.model,
	},
	subscriptions: ({ model, props }) => [
		model.holding &&
			Subscription.make("hold", [model.press, props.ms], ([, ms]) =>
				Stream.fromEffect(Effect.sleep(ms).pipe(Effect.as(HoldButtonMessage.ReachedHoldTime()))),
			),
		model.hint &&
			Subscription.make("hint", model.hints, () =>
				Stream.fromEffect(Effect.sleep(HINT_MS).pipe(Effect.as(HoldButtonMessage.HidHint()))),
			),
	],
	view: (h, model) => {
		const p = h.props
		return h.span.class("hold-wrap").children(
			h.button
				.class(p.look, model.holding && "holding")
				.attrs({
					type: "button",
					"aria-label": `${p.label} (press and hold)`,
					"aria-expanded": p.expanded === null ? undefined : p.expanded ? "true" : "false",
					"aria-controls": p.controls ?? undefined,
				})
				.style({ "--hold-ms": `${p.ms}ms` })
				.on("pointerdown", HoldButtonMessage.PressedDown())
				.on("pointerup", HoldButtonMessage.LetGo({ tap: true }))
				.on("pointerleave", HoldButtonMessage.LetGo({ tap: false }))
				.on("pointercancel", HoldButtonMessage.LetGo({ tap: false }))
				.on("contextmenu", HoldButtonMessage.AskedForMenu(), { preventDefault: true })
				// Enter and Space hold too; a key held down repeats, which changes nothing.
				.on(
					"keydown",
					({ key }): HoldButtonMessage | undefined =>
						isPress(key) ? HoldButtonMessage.PressedDown() : undefined,
					{ preventDefault: true },
				)
				.on("keyup", ({ key }) =>
					isPress(key) ? HoldButtonMessage.LetGo({ tap: true }) : undefined,
				)
				.on("blur", HoldButtonMessage.LetGo({ tap: false }))
				.children(
					p.icon !== null && h.span.attr("aria-hidden", "true").children(p.icon),
					p.icon !== null && " ",
					p.text ?? p.label,
				),
			h.span
				.class("hold-hint")
				.attr("role", "status")
				.children(model.hint ? "Press and hold" : ""),
		)
	},
})

export interface HoldButtonOptions<M> {
	/** Names the button among others in the same view; needed for more than one. */
	readonly key?: string | undefined
	/** What the button does: "Grown-ups", "Back to lessons". */
	readonly label: string
	/** The message sent once the button has been held long enough. */
	readonly onHold: M
	/** How long to hold, in milliseconds; HOLD_MS by default. */
	readonly ms?: number | undefined
	/** Its classes from styles.css; `hold-btn` by default. */
	readonly look?: string | undefined
	/** What it shows, when not its label. */
	readonly text?: string | undefined
	/** A picture before the text, hidden from screen readers. */
	readonly icon?: string | undefined
	/** For a hold that opens a panel: whether it is open, and the panel's id. */
	readonly expanded?: boolean | undefined
	readonly controls?: string | undefined
}

/** A hold-to-confirm button in any component's view: `onHold` arrives once it has been held. */
export const HoldButton = <M>(h: Html.H<M>, options: HoldButtonOptions<M>) =>
	HoldButtonComponent(h, {
		...(options.key === undefined ? {} : { key: options.key }),
		props: {
			label: options.label,
			ms: options.ms ?? HOLD_MS,
			look: options.look ?? "hold-btn",
			text: options.text ?? null,
			icon: options.icon ?? null,
			expanded: options.expanded ?? null,
			controls: options.controls ?? null,
		},
		onEmit: { Held: () => options.onHold },
	})
