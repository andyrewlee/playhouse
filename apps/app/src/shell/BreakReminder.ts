/**
 * After a set number of minutes of practice games, suggest a wiggle break (WHO screen-time
 * guidance), in Effect UI. The course screen players keep their own screen-time limits, so the app
 * makes this active only for the practice games.
 *
 * The clock is a Subscription: while active it says the time at once and then every 15 seconds.
 * The first reading starts the count; the time it started is kept while the child is elsewhere, so
 * only "All done" starts it over, and "5 more minutes" moves it so the next reminder comes five
 * minutes on.
 */
import { Clock, Effect, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { speak } from "../engine/speech"

const TICK_MS = 15_000

export const BreakReminderMessage = UiSchema.TaggedEnum({
	/** The time now, in milliseconds. */
	Ticked: { at: Schema.Finite },
	ClickedDone: {},
	ClickedMore: {},
	/** The time "5 more minutes" was pressed. */
	Snoozed: { at: Schema.Finite },
})

/** Events for the app: open another page. */
export const BreakReminderEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

const DoneRef = Html.ref("BreakDone", "button")

const Say = Command.make("SayBreak", { args: { name: Schema.String } }, ({ name }) =>
	Effect.sync(() => {
		speak(
			`Great learning${name ? `, ${name}` : ""}! Time for a wiggle break. Can you jump like a frog?`,
		)
		return Component.noop
	}),
)

const ReadClock = Command.make("ReadBreakClock", {}, () =>
	Effect.map(Clock.currentTimeMillis, (at) => BreakReminderMessage.Snoozed({ at })),
)

/** The time at once, then every 15 seconds. */
const clock = Stream.tick(TICK_MS).pipe(
	Stream.mapEffect(() =>
		Effect.map(Clock.currentTimeMillis, (at) => BreakReminderMessage.Ticked({ at })),
	),
)

export const BreakReminder = Html.component({
	name: "BreakReminder",
	props: Schema.Struct({
		minutes: Schema.Finite,
		active: Schema.Boolean,
		name: Schema.String,
		/** Where "All done" goes. */
		home: Schema.String,
	}),
	model: Schema.Struct({ started: Schema.NullOr(Schema.Finite), show: Schema.Boolean }),
	message: BreakReminderMessage,
	events: BreakReminderEvents,
}).make({
	init: () => ({ started: null, show: false }),
	update: {
		Ticked: ($, { at }) => {
			const started = $.model.started ?? at
			if ($.model.show || at - started < $.props.minutes * 60_000) return { ...$.model, started }
			return $.set({ started, show: true })
				.run(Say.make({ name: $.props.name }))
				.run(HtmlCommand.focus(DoneRef, () => Component.noop))
		},
		ClickedDone: ($) =>
			$.set({ started: null, show: false }).emit(
				BreakReminderEvents.RequestedPage({ path: $.props.home }),
			),
		ClickedMore: ($) => $.set({ ...$.model, show: false }).run(ReadClock.make({})),
		Snoozed: ($, { at }) => ({
			...$.model,
			started: at - Math.max(0, $.props.minutes - 5) * 60_000,
		}),
	},
	subscriptions: ({ props }) => [
		props.active && props.minutes > 0 && Subscription.make("clock", props.minutes, () => clock),
	],
	view: (h, model) => {
		if (!model.show) return h.text("")
		return h.div
			.class("overlay")
			.attrs({ role: "dialog", "aria-modal": "true", "aria-labelledby": "break-title" })
			.children(
				h.div
					.class("overlay-card")
					.children(
						h.div.class("calm-mark").attr("aria-hidden", "true").children("🐸"),
						h.h2.attr("id", "break-title").children("Wiggle break!"),
						h.p(
							`That's ${h.props.minutes} minutes of screen learning. Time to move, stretch, or read a book together.`,
						),
						h.div
							.class("celebrate-actions")
							.children(
								h.button
									.ref(DoneRef)
									.class("btn btn-big")
									.attr("type", "button")
									.on("click", BreakReminderMessage.ClickedDone())
									.children("All done for now"),
								h.button
									.class("btn btn-soft")
									.attr("type", "button")
									.on("click", BreakReminderMessage.ClickedMore())
									.children("5 more minutes (grown-up)"),
							),
					),
			)
	},
})
