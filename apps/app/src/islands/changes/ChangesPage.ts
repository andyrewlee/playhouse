/**
 * Changes: everything made different for the kid in use, newest first, who made it, and the way
 * back. The course itself never changes, so any of it can be put back at any time.
 */
import { Change, type Change as ChangeValue } from "@playhouse/family/api"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { EmptyState } from "@playhouse/uicontext/EmptyState"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { color, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Account, accountLayer, accountNow, showUndone, showVersion } from "../../account/Account"
import { FamilyClient, wordsFor } from "../../account/Client"
import { ps } from "../../components/parentStyles"
import { beforeLesson } from "../../course/before"
import { fillText } from "../../course/personalize"
import { signInHref } from "../../shell/Sidebar"
import { Markdown } from "../shared/Markdown"
import { sx } from "../sx"

const BeforeSchema = Schema.Struct({ what: Schema.String, text: Schema.String })

export const ChangesMessage = UiSchema.TaggedEnum({
	Loaded: { changes: Schema.Array(Change) },
	Failed: { words: Schema.String },
	ClickedUndo: {},
	ClickedRevert: { id: Schema.String },
	ClickedRetry: {},
	ClickedBefore: { id: Schema.String },
	LoadedBefore: { id: Schema.String, before: Schema.NullOr(Schema.Array(BeforeSchema)) },
})
type ChangesMessage = typeof ChangesMessage.Type

export const ChangesEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

const answered = <E, R>(effect: Effect.Effect<ReadonlyArray<ChangeValue>, E, R>) =>
	effect.pipe(
		Effect.map((changes) => ChangesMessage.Loaded({ changes })),
		Effect.catch((error) => Effect.succeed(ChangesMessage.Failed({ words: wordsFor(error) }))),
	)

const kidArg = { kid: Schema.String }

export class LoadChanges extends Command.Service<LoadChanges>()("changes/Load", {
	success: ChangesMessage,
}) {
	static readonly layer = this.toLayer(() =>
		answered(
			Effect.gen(function* () {
				const account = accountNow()
				if (account._tag === "SignedOut" || account.device.kid === null) return []
				const client = yield* FamilyClient
				return yield* client.changes({ params: { kid: account.device.kid } })
			}),
		).pipe(Effect.provide(accountLayer)),
	)
}

/** Takes back the last change, then shows what it put back. */
export class Undo extends Command.Service<Undo>()("changes/Undo", {
	args: { ...kidArg, seen: Schema.String },
	success: ChangesMessage,
}) {
	static readonly layer = this.toLayer(({ kid, seen }) =>
		answered(
			Effect.flatMap(FamilyClient, (client) =>
				client.undo({ params: { kid }, query: { seen } }),
			).pipe(Effect.tap(() => showUndone)),
		).pipe(Effect.provide(accountLayer)),
	)
}

/** Puts one lesson, unit or level back as the course has it. */
export class Revert extends Command.Service<Revert>()("changes/Revert", {
	args: { ...kidArg, id: Schema.String },
	success: ChangesMessage,
}) {
	static readonly layer = this.toLayer(({ kid, id }) =>
		answered(
			Effect.flatMap(FamilyClient, (client) =>
				client.revert({ params: { kid }, payload: { id } }),
			).pipe(Effect.tap(() => showVersion)),
		).pipe(Effect.provide(accountLayer)),
	)
}

/** Reads what the course itself says where this lesson was changed. */
export class ReadBefore extends Command.Service<ReadBefore>()("changes/ReadBefore", {
	args: { id: Schema.String },
	success: ChangesMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.succeed(({ id }) =>
			Effect.tryPromise({ try: () => beforeLesson(id), catch: () => "unread" as const }).pipe(
				Effect.orElseSucceed(() => null),
				Effect.map((before) => ChangesMessage.LoadedBefore({ id, before })),
			),
		),
	)
}

const styles = stylex.create({
	before: {
		flexBasis: "100%",
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
		paddingBlockStart: space.md,
		overflowWrap: "anywhere",
	},
	part: { fontSize: font.base, fontWeight: weight.semibold, marginBlock: space.md },
	list: {
		display: "grid",
		gap: space.md,
		marginBlockStart: space.xl,
		listStyle: "none",
		padding: 0,
	},
	row: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.lg },
	words: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minInlineSize: 0, display: "grid", gap: 2 },
	title: {
		fontSize: font.base,
		fontWeight: weight.semibold,
		color: color.fg,
		textDecorationLine: { default: "none", ":hover": "underline" },
		textUnderlineOffset: "0.2em",
		overflowWrap: "anywhere",
	},
	name: { fontSize: font.base, fontWeight: weight.semibold, overflowWrap: "anywhere" },
	what: { fontSize: font.base, overflowWrap: "anywhere" },
	meta: { fontSize: font.meta, color: color.muted },
	note: { marginBlockStart: space.xl },
})

/** Where to see what was changed. A picture has no page of its own. */
const hrefFor = ({ kind, id }: ChangeValue) =>
	kind === "picture" ? null : kind === "kid" ? "#/kids" : `#/${kind}/${encodeURIComponent(id)}`
const BADGES = { lesson: null, unit: "Unit", level: "Level", kid: "Child", picture: "Picture" }

export const ChangesPageNoDeps = Html.component({
	name: "ChangesPage",
	props: Schema.Struct({}),
	model: Schema.Struct({
		changes: Schema.NullOr(Schema.Array(Change)),
		busy: Schema.Boolean,
		failed: Schema.NullOr(Schema.String),
		/** The lesson whose own words are open, and those words once read; null when they can't be. */
		open: Schema.NullOr(Schema.String),
		before: Schema.NullOr(Schema.Array(BeforeSchema)),
		/** They are still being read. */
		reading: Schema.Boolean,
	}),
	message: ChangesMessage,
	events: ChangesEvents,
	reads: { account: Account },
}).make({
	init: ($) =>
		$.set({
			changes: null,
			busy: false,
			failed: null,
			open: null,
			before: [],
			reading: false,
		}).run(LoadChanges.make({})),
	update: {
		Loaded: (_, { changes }) => ({
			changes,
			busy: false,
			failed: null,
			open: null,
			before: [],
			reading: false,
		}),
		Failed: ($, { words }) => ({ ...$.model, busy: false, failed: words }),
		ClickedBefore: ($, { id }) =>
			$.model.open === id
				? $.set({ ...$.model, open: null })
				: $.set({ ...$.model, open: id, before: [], reading: true }).run(ReadBefore.make({ id })),
		LoadedBefore: ($, { id, before }) =>
			$.model.open === id ? $.set({ ...$.model, before, reading: false }) : $.model,
		ClickedRetry: ($) => $.set({ ...$.model, failed: null }).run(LoadChanges.make({})),
		ClickedUndo: ($) => {
			const { account } = $.reads
			const seen = $.model.changes?.[0]?.at
			return account._tag === "SignedIn" &&
				account.device.kid !== null &&
				seen !== undefined &&
				!$.model.busy
				? $.set({ ...$.model, busy: true }).run(Undo.make({ kid: account.device.kid, seen }))
				: $.model
		},
		ClickedRevert: ($, { id }) => {
			const { account } = $.reads
			return account._tag === "SignedIn" && account.device.kid !== null && !$.model.busy
				? $.set({ ...$.model, busy: true }).run(Revert.make({ kid: account.device.kid, id }))
				: $.model
		},
	},
	view: (h, model) => {
		const { account } = h.reads
		const kid =
			account._tag === "SignedIn"
				? account.device.family.kids.find((k) => k.id === account.device.kid)
				: undefined
		if (!kid)
			return sx(h.div, undefined, ps.page).children(
				PageHeader(h, { title: "Changes" }),
				EmptyState(h, {
					title: "Nothing is personalized yet",
					hint: "Sign in, add a kid and connect your agent. What it changes for them is listed here, and you can put any of it back.",
					actions:
						account._tag === "SignedIn"
							? ButtonLink(h, "#/kids", { tone: "primary" }).children("Add a kid")
							: account.reachable
								? ButtonLink(h, signInHref("changes"), { tone: "primary" }).children("Sign in")
								: undefined,
				}),
			)
		const changes = model.changes
		return sx(h.div, undefined, ps.page).children(
			PageHeader(h, {
				title: "Changes",
				description: `What was changed for ${kid.name}, newest first. The course itself never changes, so you can put any lesson back as it was. Undo also puts back notes, what they like, their level and pictures, for 30 days.`,
				actions:
					changes !== null && changes.length > 0
						? Button(h, {})
								.disabled(model.busy)
								.on("click", ChangesMessage.ClickedUndo())
								.children("Undo last change")
						: undefined,
			}),
			model.failed !== null &&
				Callout(h, { tone: "danger", style: styles.note }, [
					model.failed,
					" ",
					Button(h, { size: "sm" })
						.on("click", ChangesMessage.ClickedRetry())
						// with the list on the page it is what was pressed that failed, and this doesn't press it again
						.children(changes === null ? "Try again" : "Show the newest changes"),
				]),
			changes === null
				? model.failed === null &&
						SkeletonList(h, { label: "Loading changes", shape: "rows", count: 4 })
				: changes.length === 0
					? EmptyState(h, {
							title: `Nothing is personalized for ${kid.name} yet`,
							hint: `Ask your agent for something, such as “Make ${kid.name}'s next math lesson about dinosaurs.”`,
							actions: ButtonLink(h, "#/connect", { tone: "primary" }).children(
								"Connect an AI assistant",
							),
						})
					: sx(h.ul, undefined, styles.list).children(
							changes.map((change, i) =>
								sx(h.li, undefined, ps.card, styles.row)
									.key(`${change.at}:${i}`)
									.children(
										sx(h.div, undefined, styles.words).children(
											hrefFor(change) === null
												? sx(h.span, undefined, styles.name).children(change.title)
												: sx(h.a, undefined, styles.title)
														.attr("href", hrefFor(change) ?? "")
														.children(change.title),
											sx(h.span, undefined, styles.what).children(change.summary),
											sx(h.span, undefined, styles.meta).children(
												[
													change.by,
													new Date(change.at).toLocaleString(undefined, {
														dateStyle: "medium",
														timeStyle: "short",
													}),
												]
													.filter(Boolean)
													.join(" · "),
											),
										),
										BADGES[change.kind] !== null &&
											Badge(h, {}).children(BADGES[change.kind] ?? ""),
										change.stands &&
											change.kind === "lesson" &&
											Button(h, { size: "sm", emphasis: "ghost" })
												.attrs({
													"aria-expanded": model.open === change.id ? "true" : "false",
													"aria-label": `What the course says in ${change.title}`,
												})
												.on("click", ChangesMessage.ClickedBefore({ id: change.id }))
												.children(
													model.open === change.id
														? "Hide what it said"
														: "See what it said before",
												),
										change.stands &&
											Button(h, { size: "sm" })
												.attr("aria-label", `Put all of ${change.title} back as the course has it`)
												.disabled(model.busy)
												.on("click", ChangesMessage.ClickedRevert({ id: change.id }))
												.children(`Put the whole ${change.kind} back`),
										change.stands &&
											model.open === change.id &&
											sx(h.div, undefined, styles.before).children(
												model.reading
													? "Reading..."
													: model.before === null
														? "The course's own words can't be read now. Try again when you're online."
														: model.before.length === 0
															? "None of the course's own words were replaced here."
															: model.before.flatMap((each, n) => [
																	sx(h.h3, undefined, styles.part)
																		.key(`what-${n}`)
																		.children(each.what),
																	h.div
																		.key(`text-${n}`)
																		.children(Markdown(h, fillText(each.text, kid.name), 4)),
																]),
											),
									),
							),
						),
		)
	},
})

export const ChangesPage = ChangesPageNoDeps.pipe(
	Component.provide(Layer.mergeAll(ReadBefore.layer, LoadChanges.layer, Undo.layer, Revert.layer)),
)
