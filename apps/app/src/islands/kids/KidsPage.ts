/**
 * Kids: who the family is teaching. Each has a level, what they like and notes, which their agent
 * reads before it changes a lesson. A first name or nickname is all the app asks.
 */
import { kidLabel } from "../../account/kidLabel"
import { emailOf, KEEP_OUT, LEVEL_NAMES, LEVELS, type Kid, type Level } from "@playhouse/family/api"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, ButtonLabel, ButtonLink } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { ConfirmDialog, DialogBody } from "@playhouse/uicontext/Dialog"
import { EmptyState } from "@playhouse/uicontext/EmptyState"
import { FormField, Input, Select, Textarea } from "@playhouse/uicontext/FormControls"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { splitTags } from "@playhouse/uicontext/TagInput"
import { color, density, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
	Account,
	accountLayer,
	type AccountState,
	addKid,
	deleteAccount,
	removeKid,
	switchKid,
	updateKid,
} from "../../account/Account"
import { wordsFor } from "../../account/Client"
import { ps } from "../../components/parentStyles"
import { loadSettings } from "../../engine/settings"
import { signInHref } from "../../shell/Sidebar"
import { sx } from "../sx"

const Draft = Schema.Struct({
	/** The kid being changed, or null for a new one. */
	kid: Schema.NullOr(Schema.String),
	name: Schema.String,
	level: Schema.Literals(LEVELS),
	interests: Schema.Array(Schema.String),
	pending: Schema.String,
	notes: Schema.String,
})
type Draft = typeof Draft.Type

export const KidsMessage = UiSchema.TaggedEnum({
	ClickedAdd: {},
	ClickedEdit: { kid: Schema.String },
	ClickedCancel: {},
	ChangedName: { name: Schema.String },
	PickedLevel: { level: Schema.Literals(LEVELS) },
	TypedInterest: { text: Schema.String },
	AddedInterest: {},
	RemovedInterest: { index: Schema.Finite },
	ChangedNotes: { notes: Schema.String },
	Submitted: {},
	ClickedTeach: { kid: Schema.String },
	ClickedRemove: { kid: Schema.String },
	CancelledRemove: {},
	ConfirmedRemove: {},
	ClickedDelete: {},
	CancelledDelete: {},
	TypedConfirm: { email: Schema.String },
	ConfirmedDelete: {},
	Finished: {},
	Failed: { words: Schema.String },
})
type KidsMessage = typeof KidsMessage.Type
type H = Html.H<KidsMessage>

export const KidsEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

const answered = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
	effect.pipe(
		Effect.as(KidsMessage.Finished()),
		Effect.catch((error) => Effect.succeed(KidsMessage.Failed({ words: wordsFor(error) }))),
	)

export class SaveKid extends Command.Service<SaveKid>()("kids/Save", {
	args: { draft: Draft },
	success: KidsMessage,
}) {
	static readonly layer = this.toLayer(({ draft }) => {
		const { name, level, interests, notes } = draft
		return answered(
			draft.kid === null
				? addKid({ name: name.trim(), level, interests })
				: updateKid(draft.kid, { name: name.trim(), level, interests, notes }),
		).pipe(Effect.provide(accountLayer))
	})
}

/** Takes up another kid's work, then starts the app again on their day. */
export class TeachKid extends Command.Service<TeachKid>()("kids/Teach", {
	args: { kid: Schema.String },
	success: KidsMessage,
}) {
	static readonly layer = this.toLayer(({ kid }) =>
		answered(switchKid(kid)).pipe(Effect.provide(accountLayer)),
	)
}

export class RemoveKid extends Command.Service<RemoveKid>()("kids/Remove", {
	args: { kid: Schema.String },
	success: KidsMessage,
}) {
	static readonly layer = this.toLayer(({ kid }) =>
		answered(removeKid(kid)).pipe(Effect.provide(accountLayer)),
	)
}

export class DeleteAccount extends Command.Service<DeleteAccount>()("kids/DeleteAccount", {
	args: { confirm: Schema.String },
	success: KidsMessage,
}) {
	static readonly layer = this.toLayer(({ confirm }) =>
		answered(deleteAccount(confirm)).pipe(Effect.provide(accountLayer)),
	)
}

const styles = stylex.create({
	list: {
		display: "grid",
		gridTemplateColumns: "minmax(0, 1fr)",
		gap: space.lg,
		marginBlockStart: space.xl,
		listStyle: "none",
		padding: 0,
	},
	dayButton: {
		whiteSpace: "normal",
		overflowWrap: "anywhere",
		lineHeight: 1.35,
		height: "auto",
		minHeight: density.control,
		paddingBlock: space.sm,
	},
	kid: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: space.sm, minInlineSize: 0 },
	head: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.md },
	name: {
		margin: 0,
		fontSize: font.lg,
		fontWeight: weight.semibold,
		flexGrow: 1,
		overflowWrap: "anywhere",
		minInlineSize: 0,
	},
	about: { margin: 0, color: color.muted, fontSize: font.base, overflowWrap: "anywhere" },
	form: { display: "grid", gap: space.xl, marginBlockStart: space.xl },
	actions: { display: "flex", gap: space.md, justifyContent: "flex-end" },
	note: { marginBlockStart: space.xl },
	stays: { marginBlockStart: 0, marginBlockEnd: space.xl, color: color.muted, fontSize: font.sm },
	end: { display: "grid", justifyItems: "start", gap: space.md, marginBlockStart: space.xxl },
})

// Keep unfinished text in the draft so moving to another field never drops it.
const withInterests = (draft: Draft, text: string): Draft => {
	const interests = [...draft.interests]
	for (const tag of splitTags(text)) {
		if (!interests.some((existing) => existing.toLowerCase() === tag.toLowerCase()))
			interests.push(tag)
	}
	return { ...draft, interests, pending: "" }
}

const nothingOpen = {
	draft: null,
	removing: null,
	deleting: false,
	confirm: "",
	busy: false,
	failed: null,
}

/** A kid to add. What was picked before signing in is a good first guess for the first. */
const newKid = (account: Extract<AccountState, { _tag: "SignedIn" }>): Draft => {
	const first = account.device.kid === null
	const { name, current } = loadSettings()
	return {
		kid: null,
		name: first ? name : "",
		level: first ? current.level : "k3",
		interests: [],
		pending: "",
		notes: "",
	}
}

/** The open form. With no kids yet, the form to add one is the page. */
const draftOn = (draft: Draft | null, account: AccountState): Draft | null =>
	draft ??
	(account._tag === "SignedIn" && account.device.family.kids.length === 0 ? newKid(account) : null)

const isLevel = (value: string): value is Level => (LEVELS as ReadonlyArray<string>).includes(value)

export const KidsPageNoDeps = Html.component({
	name: "KidsPage",
	props: Schema.Struct({}),
	model: Schema.Struct({
		draft: Schema.NullOr(Draft),
		removing: Schema.NullOr(Schema.String),
		deleting: Schema.Boolean,
		/** What was typed to confirm it: the parent's own email. */
		confirm: Schema.String,
		busy: Schema.Boolean,
		failed: Schema.NullOr(Schema.String),
	}),
	message: KidsMessage,
	events: KidsEvents,
	reads: { account: Account },
}).make({
	init: () => nothingOpen,
	update: {
		ClickedAdd: ($) => {
			const { account } = $.reads
			return account._tag === "SignedIn"
				? { ...$.model, failed: null, draft: newKid(account) }
				: $.model
		},
		ClickedEdit: ($, { kid: id }) => {
			const { account } = $.reads
			const kid =
				account._tag === "SignedIn"
					? account.device.family.kids.find((k) => k.id === id)
					: undefined
			if (!kid) return $.model
			const { name, level, interests, notes } = kid
			return {
				...$.model,
				failed: null,
				draft: { kid: id, name, level, interests, pending: "", notes },
			}
		},
		ClickedCancel: ($) => ({ ...$.model, draft: null, failed: null }),
		ChangedName: ($, { name }) => {
			const draft = draftOn($.model.draft, $.reads.account)
			return draft ? { ...$.model, failed: null, draft: { ...draft, name } } : $.model
		},
		PickedLevel: ($, { level }) => {
			const draft = draftOn($.model.draft, $.reads.account)
			return draft ? { ...$.model, draft: { ...draft, level } } : $.model
		},
		TypedInterest: ($, { text }) => {
			const draft = draftOn($.model.draft, $.reads.account)
			if (!draft) return $.model
			const end = text.lastIndexOf(",") + 1
			const next = end ? withInterests(draft, text.slice(0, end)) : draft
			return { ...$.model, failed: null, draft: { ...next, pending: text.slice(end) } }
		},
		AddedInterest: ($) => {
			const draft = draftOn($.model.draft, $.reads.account)
			return draft
				? { ...$.model, failed: null, draft: withInterests(draft, draft.pending) }
				: $.model
		},
		RemovedInterest: ($, { index }) => {
			const draft = draftOn($.model.draft, $.reads.account)
			return draft
				? {
						...$.model,
						failed: null,
						draft: { ...draft, interests: draft.interests.filter((_, i) => i !== index) },
					}
				: $.model
		},
		ChangedNotes: ($, { notes }) => {
			const draft = draftOn($.model.draft, $.reads.account)
			return draft ? { ...$.model, draft: { ...draft, notes } } : $.model
		},
		Submitted: ($) => {
			const { busy } = $.model
			const draft = draftOn($.model.draft, $.reads.account)
			if (draft === null || busy) return $.model
			if (draft.name.trim() === "")
				return { ...$.model, failed: "Give them a name or nickname first." }
			const { interests } = withInterests(draft, draft.pending)
			if (interests.length > 20)
				return { ...$.model, failed: "Keep up to 20 interests. Remove one before adding another." }
			if (interests.some((tag) => tag.length > 60))
				return {
					...$.model,
					failed:
						"Keep each interest to 60 characters or fewer. Shorten the long entry or remove it.",
				}
			return $.set({ ...$.model, busy: true, failed: null }).run(
				SaveKid.make({ draft: { ...draft, interests } }),
			)
		},
		ClickedTeach: ($, { kid }) =>
			$.model.busy
				? $.model
				: $.set({ ...$.model, busy: true, failed: null }).run(TeachKid.make({ kid })),
		ClickedRemove: ($, { kid }) => ({ ...$.model, removing: kid, failed: null }),
		CancelledRemove: ($) => ({ ...$.model, removing: null }),
		ConfirmedRemove: ($) =>
			$.model.removing === null
				? $.model
				: $.set({ ...$.model, removing: null, busy: true }).run(
						RemoveKid.make({ kid: $.model.removing }),
					),
		ClickedDelete: ($) => ({ ...$.model, deleting: true, confirm: "", failed: null }),
		CancelledDelete: ($) => ({ ...$.model, deleting: false }),
		TypedConfirm: ($, { email }) => ({ ...$.model, confirm: email }),
		ConfirmedDelete: ($) =>
			$.set({ ...$.model, deleting: false, busy: true }).run(
				DeleteAccount.make({ confirm: $.model.confirm }),
			),
		Finished: () => nothingOpen,
		Failed: ($, { words }) => ({ ...$.model, busy: false, failed: words }),
	},
	view: (h, model) => {
		const { account } = h.reads
		if (account._tag === "SignedOut")
			return sx(h.div, undefined, ps.page).children(
				PageHeader(h, { title: "Kids" }),
				EmptyState(h, {
					title: "Sign in to add your kids",
					hint: "Each kid gets their own level, progress and version of the lessons, on every device you sign in on.",
					actions: account.reachable
						? ButtonLink(h, signInHref("kids"), { tone: "primary" }).children("Sign in")
						: undefined,
				}),
			)
		const { kids } = account.device.family
		const draft = draftOn(model.draft, account)
		// Opening a sibling's form or switching children would replace the current draft.
		const locked = model.busy || (draft !== null && kids.length > 0)
		const adding = draft !== null && draft.kid === null
		const removing = kids.find((k) => k.id === model.removing)
		const label = removing ? kidLabel(removing, kids) : ""
		return sx(h.div, undefined, ps.page).children(
			PageHeader(h, {
				title: "Kids",
				description:
					kids.length === 0
						? "Who are you teaching? This keeps their progress, on every device you sign in on."
						: "Their level, what they like and your notes. Your agent reads these before it changes a lesson.",
				actions:
					kids.length > 0 && !adding
						? Button(h, { tone: "primary" })
								.disabled(locked)
								.on("click", KidsMessage.ClickedAdd())
								.children("Add a kid")
						: undefined,
			}),
			draft === null &&
				model.failed !== null &&
				Callout(h, { tone: "danger", style: styles.note }, model.failed),
			adding && Form(h, draft, model.busy, kids.length > 0, model.failed),
			kids.length === 0
				? null
				: sx(h.ul, undefined, styles.list).children(
						kids.map((kid) =>
							h.li
								.key(kid.id)
								.children(
									model.draft?.kid === kid.id
										? Form(h, model.draft, model.busy, true, model.failed, kidLabel(kid, kids))
										: KidCard(h, kid, account.device.kid === kid.id, kidLabel(kid, kids), locked),
								),
						),
					),
			ConfirmDialog(h, {
				open: removing !== undefined,
				title: `Remove ${label}?`,
				description:
					"Their progress, their school records and every change made for them go too, on all your devices. Print their school records first if you may need them. This can't be undone.",
				confirmLabel: "Remove child",
				onCancel: KidsMessage.CancelledRemove(),
				onConfirm: KidsMessage.ConfirmedRemove(),
			}),
			sx(h.section, undefined, styles.end)
				.attr("aria-label", "Your account")
				.children(
					sx(h.p, undefined, styles.about).children(
						`Signed in as ${account.device.person}. Leaving Playhouse? You can delete everything it keeps about your family. `,
						h.a.attr("href", "#/help?at=help-data").children("What it keeps, in plain words"),
						".",
					),
					Button(h, { size: "sm", emphasis: "ghost" })
						.disabled(locked)
						.on("click", KidsMessage.ClickedDelete())
						.children("Delete my account"),
				),
			ConfirmDialog(h, {
				key: "delete-account",
				open: model.deleting,
				title: "Delete your account?",
				description:
					"Every child's progress, school records and changes go for good, with your own pictures, the letter sounds you recorded, your sign-in and your agents' access. Other devices signed in to it clear themselves the next time Playhouse is open there and online. Print each child's school records first if you may need them. This can't be undone.",
				confirmLabel: "Delete everything",
				confirmDisabled: emailOf(model.confirm) !== account.device.person,
				body: [
					DialogBody(h, [
						sx(h.p, undefined, styles.stays).children(
							"Two things stay. We keep the time you deleted it, filed under a code made from your email, so an old sign-in can't bring anything back. Cloudflare, which runs our servers and sends our email, can hold recovery copies and a record of the emails it sent you for about 30 days.",
						),
						FormField(
							h,
							{
								id: "delete-confirm",
								label: `To delete it all, type ${account.device.person}`,
							},
							(attrs) =>
								Input(h)
									.attrs({ ...attrs, type: "email", autocomplete: "off" })
									.value(model.confirm)
									.on("input", ({ value }) => KidsMessage.TypedConfirm({ email: value })),
						),
					]),
				],
				onCancel: KidsMessage.CancelledDelete(),
				onConfirm: KidsMessage.ConfirmedDelete(),
			}),
		)
	},
})

function KidCard(h: H, kid: Kid, inUse: boolean, label: string, locked: boolean) {
	return sx(h.article, undefined, ps.card, styles.kid).children(
		sx(h.div, undefined, styles.head).children(
			sx(h.h2, undefined, styles.name).children(label),
			inUse && Badge(h, { tone: "accent" }).children("In use"),
			Button(h, { size: "sm" })
				.attr("aria-label", `Edit ${label}`)
				.disabled(locked)
				.on("click", KidsMessage.ClickedEdit({ kid: kid.id }))
				.children("Edit"),
			Button(h, { size: "sm", emphasis: "ghost" })
				.attr("aria-label", `Remove ${label}`)
				.disabled(locked)
				.on("click", KidsMessage.ClickedRemove({ kid: kid.id }))
				.children("Remove"),
		),
		sx(h.p, undefined, styles.about).children(
			label === kid.name ? LEVEL_NAMES[kid.level] : "",
			kid.changes > 0 ? ` · ${kid.changes} personalized` : "",
		),
		kid.interests.length > 0 &&
			sx(h.p, undefined, styles.about).children(`Likes ${kid.interests.join(", ")}`),
		kid.notes !== "" && sx(h.p, undefined, styles.about).children(kid.notes),
		sx(h.p, undefined, styles.about).children(
			inUse
				? locked
					? null
					: ButtonLink(h, "#/today", { tone: "primary", style: styles.dayButton }).children(
							`Go to ${label}'s day`,
						)
				: Button(h, { style: styles.dayButton })
						.disabled(locked)
						.on("click", KidsMessage.ClickedTeach({ kid: kid.id }))
						.children(`Teach ${label} now`),
		),
	)
}

function Form(
	h: H,
	draft: Draft,
	busy: boolean,
	canCancel: boolean,
	failed: string | null,
	label?: string,
) {
	return sx(h.form, undefined, ps.card, styles.form)
		.attr("aria-label", draft.kid === null ? "Add a kid" : `Edit ${label}`)
		.on("submit", KidsMessage.Submitted())
		.children(
			label && sx(h.h2, undefined, styles.name).children(`Edit ${label}`),
			FormField(
				h,
				{
					id: "kid-name",
					label: "Name or nickname",
					description:
						"Said in lessons. Leave out last names and birthdays: Playhouse doesn't need them.",
				},
				(attrs) =>
					Input(h)
						.attrs({ ...attrs, maxlength: "40", autocomplete: "off" })
						.disabled(busy)
						.value(draft.name)
						.on("input", ({ value }) => KidsMessage.ChangedName({ name: value })),
			),
			FormField(
				h,
				{
					id: "kid-interest",
					label: "What they like",
					description:
						"Use Enter or a comma between interests. Save includes the last one. Up to 20 interests, 60 characters each.",
				},
				(attrs) =>
					Input(h)
						.attrs({ ...attrs, list: "interest-ideas", autocomplete: "off" })
						.disabled(busy)
						.value(draft.pending)
						.on("input", ({ value }) => KidsMessage.TypedInterest({ text: value }))
						.on(
							"keydown",
							({ key, composing }) =>
								key === "Enter" && !composing ? KidsMessage.AddedInterest() : undefined,
							{ preventDefault: true },
						),
			),
			h.datalist
				.id("interest-ideas")
				.children(
					["dinosaurs", "trains", "horses", "space", "soccer", "baking", "bugs"].map((t) =>
						h.option.key(t).attr("value", t),
					),
				),
			draft.interests.length > 0 &&
				sx(h.div, undefined, styles.head)
					.attrs({ role: "group", "aria-label": "Interests" })
					.children(
						draft.interests.map((tag, index) =>
							Button(h, { size: "sm", style: styles.dayButton })
								.key(String(index))
								.disabled(busy)
								.attr("aria-label", `Remove interest ${tag}`)
								.on("click", KidsMessage.RemovedInterest({ index }))
								.children(`${tag} ×`),
						),
					),
			FormField(h, { id: "kid-level", label: "Level" }, (attrs) =>
				Select(h)
					.attrs(attrs)
					.disabled(busy)
					.value(draft.level)
					.on("change", ({ value }) =>
						isLevel(value) ? KidsMessage.PickedLevel({ level: value }) : undefined,
					)
					.children(
						LEVELS.map((level) =>
							h.option.key(level).attr("value", level).children(LEVEL_NAMES[level]),
						),
					),
			),
			draft.kid !== null &&
				FormField(
					h,
					{
						id: "kid-notes",
						label: "Notes for your agent",
						description: `What's easy, what's hard, how they like to work. ${KEEP_OUT}`,
					},
					(attrs) =>
						Textarea(h)
							.attrs({ ...attrs, rows: "3", maxlength: "2000" })
							.disabled(busy)
							.value(draft.notes)
							.on("input", ({ value }) => KidsMessage.ChangedNotes({ notes: value })),
				),
			failed !== null && Callout(h, { tone: "danger", style: styles.note }, failed),
			canCancel &&
				sx(h.p, undefined, styles.about).children(
					"Save or cancel before working on another child.",
				),
			sx(h.div, undefined, styles.actions).children(
				canCancel &&
					Button(h, {}).disabled(busy).on("click", KidsMessage.ClickedCancel()).children("Cancel"),
				Button(h, { tone: "primary", type: "submit" })
					.disabled(busy)
					.children(ButtonLabel(h, busy, draft.kid === null ? "Add kid" : "Save", "Saving…")),
			),
		)
}

export const KidsPage = KidsPageNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(SaveKid.layer, TeachKid.layer, RemoveKid.layer, DeleteAccount.layer),
	),
)
