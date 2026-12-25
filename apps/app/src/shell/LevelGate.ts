/**
 * Holds a page back until the levels it needs have loaded their part of the course (prose, screens
 * and checks; course/parts.ts), in Effect UI. Already-loaded levels show the page at once, with no
 * flash. If a part can't be loaded (offline before that level was ever opened online, say), the
 * gate says so with a way to retry.
 *
 * The page is the `page` slot, placed only once every level is ready, so nothing in it runs before
 * its part has arrived. The store is plain state outside Effect UI: a Subscription follows its
 * changes (the Model is its version, so the view runs again) and starts loading whenever the set of
 * missing levels changes. A failure waits for Try again.
 */
import { Button } from "@playhouse/uicontext/Button"
import { Effect, Queue, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { PARTS, type LevelParts } from "../course/parts"
import { ps } from "../components/parentStyles"
import { sx } from "../islands/sx"

export const LevelGateMessage = UiSchema.TaggedEnum({
	ChangedParts: { version: Schema.Finite },
	ClickedTryAgain: {},
})

/** The gate over a store of level parts: the app's (`LevelGate`), or a test's own. */
export const levelGate = (store: LevelParts) => {
	const missingOf = (levels: ReadonlyArray<string>) => levels.filter((l) => !store.isReady(l))

	const Load = Command.make(
		"LoadLevelParts",
		{ args: { levels: Schema.Array(Schema.String) } },
		({ levels }) =>
			Effect.sync(() => {
				void store.load([...levels])
				return Component.noop
			}),
	)

	/** The store's version on every change; on start, loads the missing levels unless one failed. */
	const changes = (key: string) =>
		Stream.callback<typeof LevelGateMessage.Type>((queue) =>
			Effect.acquireRelease(
				Effect.sync(() => {
					const tell = () =>
						Queue.offerUnsafe(queue, LevelGateMessage.ChangedParts({ version: store.snapshot() }))
					const off = store.subscribe(tell)
					const missing = key ? key.split(",") : []
					// A level can arrive after the view found it missing and before anyone listened here.
					if (missing.some((l) => store.isReady(l) || store.failure(l) !== undefined)) tell()
					if (missing.length > 0 && missing.every((l) => store.failure(l) === undefined))
						void store.load(missing)
					return off
				}),
				(off) => Effect.sync(off),
			),
		)

	return Html.component({
		name: "LevelGate",
		props: Schema.Struct({ levels: Schema.Array(Schema.String) }),
		model: Schema.Finite,
		message: LevelGateMessage,
		slots: ["page"],
	}).make({
		init: () => 0,
		update: {
			ChangedParts: (_, { version }) => version,
			ClickedTryAgain: ($) => $.run(Load.make({ levels: missingOf($.props.levels) })),
		},
		// Keyed by the missing levels: loading starts again only when that set changes.
		subscriptions: ({ props }) => [
			Subscription.make("parts", missingOf(props.levels).join(","), changes),
		],
		view: (h) => {
			const missing = missingOf(h.props.levels)
			if (missing.length === 0) return h.slots.page
			if (missing.some((l) => store.failure(l) !== undefined))
				return sx(h.div, undefined, ps.page)
					.attr("role", "alert")
					.children(
						h.h1("This page didn't load"),
						h.p(
							"Part of the lessons couldn't be loaded. Check the internet connection, then try again.",
						),
						Button(h, { tone: "primary" })
							.on("click", LevelGateMessage.ClickedTryAgain())
							.children("Try again"),
					)
			return sx(h.div, undefined, ps.page)
				.attrs({ role: "status", "aria-live": "polite" })
				.children(h.p("Getting the lessons ready..."))
		},
	})
}

/** The app's gate, over the app's one store. */
export const LevelGate = levelGate(PARTS)
