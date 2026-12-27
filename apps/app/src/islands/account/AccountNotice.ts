/**
 * What a grown-up has to know about the account, above any of their pages: work done here before
 * signing in that needs a name on it, or an account that can't be reached just now. Mostly nothing.
 */
import { kidLabel } from "../../account/kidLabel"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { space } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Account, accountLayer, giveAside, leaveAside } from "../../account/Account"
import { asideFor, thingsIn } from "../../account/Aside"
import { wordsFor } from "../../account/Client"
import { courseLesson } from "../../course/data"
import { LogFailed, ProgressFailed, RetryRecords } from "../atoms"
import { sx } from "../sx"

export const AccountNoticeMessage = UiSchema.TaggedEnum({
	PickedKid: { kid: Schema.String },
	ClickedLeave: {},
	ClickedRetry: {},
	ClickedKeep: {},
	ClickedRemove: {},
	Settled: {},
	Failed: { words: Schema.String },
})
type AccountNoticeMessage = typeof AccountNoticeMessage.Type

export class GiveWork extends Command.Service<GiveWork>()("account/GiveWork", {
	args: { kid: Schema.String },
	success: AccountNoticeMessage,
}) {
	static readonly layer = this.toLayer(({ kid }) =>
		giveAside(kid).pipe(
			Effect.as(AccountNoticeMessage.Settled()),
			Effect.catch((error) =>
				Effect.succeed(AccountNoticeMessage.Failed({ words: wordsFor(error) })),
			),
			Effect.provide(accountLayer),
		),
	)
}

export class RemoveWork extends Command.Service<RemoveWork>()("account/RemoveWork", {
	success: AccountNoticeMessage,
}) {
	static readonly layer = this.toLayer(() =>
		leaveAside.pipe(Effect.as(AccountNoticeMessage.Settled())),
	)
}

const styles = stylex.create({
	notice: { marginBlockEnd: space.xl },
	actions: { display: "flex", flexWrap: "wrap", gap: space.md, marginBlockStart: space.md },
})

/** "Equal groups, What a ratio is and 2 more things" */
export const namesOf = (keys: readonly string[]): string => {
	const titles = [...new Set(keys.flatMap((key) => courseLesson(key)?.title ?? []))]
	const shown = titles.slice(0, 3)
	const more = titles.length - shown.length
	if (shown.length === 0) return "Some practice"
	if (more > 0) return `${shown.join(", ")} and ${more} more`
	return shown.length === 1 ? shown[0]! : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`
}

export const AccountNoticeNoDeps = Html.component({
	name: "AccountNotice",
	props: Schema.Struct({}),
	model: Schema.Struct({
		busy: Schema.Boolean,
		/** "Leave it out" was pressed, and has to be meant. */
		leaving: Schema.Boolean,
		failed: Schema.NullOr(Schema.String),
	}),
	message: AccountNoticeMessage,
	reads: { account: Account, logFailed: LogFailed, progressFailed: ProgressFailed },
}).make({
	init: () => ({ busy: false, leaving: false, failed: null }),
	update: {
		PickedKid: ($, { kid }) =>
			$.model.busy
				? $.model
				: $.set({ ...$.model, busy: true, failed: null }).run(GiveWork.make({ kid })),
		ClickedRetry: ($) => $.run(RetryRecords.set(undefined)),
		ClickedLeave: ($) => ({ ...$.model, leaving: true }),
		ClickedKeep: ($) => ({ ...$.model, leaving: false }),
		ClickedRemove: ($) => $.set({ ...$.model, busy: true }).run(RemoveWork.make()),
		Settled: () => ({ busy: false, leaving: false, failed: null }),
		Failed: ($, { words }) => ({ ...$.model, busy: false, failed: words }),
	},
	view: (h, model) => {
		const { account, logFailed, progressFailed } = h.reads
		if (logFailed || progressFailed) {
			return h.div.attr("role", "alert").children(
				Callout(
					h,
					{ tone: "warning", title: "This device couldn't save your work", style: styles.notice },
					[
						logFailed ? "The latest changes to your school log are only in this tab. " : "",
						progressFailed ? "Your latest check notes are only in this tab. " : "",
						"Keep this tab open. Check that your browser allows storage and has space, then try again.",
						sx(h.div, undefined, styles.actions)
							.key("retry")
							.children(
								Button(h, { size: "sm" })
									.on("click", AccountNoticeMessage.ClickedRetry())
									.children("Try saving again"),
							),
					],
				),
			)
		}
		if (account._tag === "SignedOut")
			return h.div.children(
				account.away === true &&
					Callout(
						h,
						{
							tone: "warning",
							title: "Playhouse can't be reached right now",
							style: styles.notice,
						},
						"If your family has an account, its records are safe and come back with the connection. What you do here until then is kept on this device.",
					),
			)
		const aside = asideFor(account.device.person)
		const { kids } = account.device.family
		if (aside === null || kids.length === 0) return h.div.children()
		const chosen = kids.find((k) => k.id === aside.destination)
		const pending = aside.destination !== undefined
		const button = (words: string, message: AccountNoticeMessage) =>
			Button(h, { size: "sm" }).disabled(model.busy).on("click", message).children(words)
		return h.div.children(
			Callout(
				h,
				{
					tone: "info",
					title: pending ? "Finish saving work" : "Whose work is this?",
					style: styles.notice,
				},
				[
					pending
						? chosen
							? `You chose ${kidLabel(chosen, kids)}. Some work may already be saved. Retry for the same child, or remove only the copy waiting on this device.`
							: "The child you chose is no longer on this account. This work cannot be assigned to another child."
						: `${namesOf(thingsIn(aside))}: done on this device before you signed in. Pick a child to put it in their records.`,
					sx(h.span, undefined, styles.actions)
						.key("actions")
						.children(
							...(model.leaving
								? [
										button(
											pending ? "Remove waiting copy" : "Remove it for good",
											AccountNoticeMessage.ClickedRemove(),
										),
										button("Keep it", AccountNoticeMessage.ClickedKeep()),
									]
								: [
										...kids
											.filter((k) => !pending || k.id === aside.destination)
											.map((kid) =>
												button(
													kidLabel(kid, kids),
													AccountNoticeMessage.PickedKid({ kid: kid.id }),
												),
											),
										button(
											pending ? "Discard waiting copy" : "Leave it out",
											AccountNoticeMessage.ClickedLeave(),
										),
									]),
						),
					model.failed !== null && h.span.attr("role", "alert").children(model.failed),
				],
			),
		)
	},
})

export const AccountNotice = AccountNoticeNoDeps.pipe(
	Component.provide(Layer.mergeAll(GiveWork.layer, RemoveWork.layer)),
)
