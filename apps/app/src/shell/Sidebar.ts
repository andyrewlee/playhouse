/**
 * The grown-up pages' sidebar: who Playhouse is teaching, four places, and a quiet way to hand the
 * device to the child. It fills the sidebar of uicontext's AppShell (shell/App.ts), which folds it
 * into a drawer on a phone. Child screens never show it.
 *
 * A new parent sees as little as possible: until the welcome has picked a level there is no kid or
 * level picker here (the page asks the one question), and the places are Today, Lessons, How to
 * teach, Progress and Settings. The other pages sit under those and show when one of them is open.
 * Searching the library lives on the Lessons page, beside its filters.
 */
import { kidLabel } from "../account/kidLabel"
import { LEVEL_NAMES, LEVELS, type Level } from "@playhouse/family/api"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { only } from "@playhouse/uicontext/Emit"
import { Select } from "@playhouse/uicontext/FormControls"
import { Nav, type NavSection } from "@playhouse/uicontext/Nav"
import { color, density, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { Account, accountLayer, signOut, switchKid, type AccountState } from "../account/Account"
import { wordsFor } from "../account/Client"
import { BrandMark, Icon } from "../components/Icon"
import { setupOf } from "../state/setup"
import { SetLevel, Settings } from "../islands/atoms"
import { sx } from "../islands/sx"

interface Place {
	readonly label: string
	readonly path: string
	/** The first parts of the addresses that belong to it. */
	readonly heads: ReadonlyArray<string>
	/** The place it sits under in the menu; the four top places have none. */
	readonly under?: string
}

/** The places a parent needs, and under each the pages that go with it. */
export const PLACES: ReadonlyArray<Place> = [
	{ label: "Today", path: "today", heads: ["today", "setup", "words", "mix", "book"] },
	{
		label: "Lessons",
		path: "library",
		heads: ["library", "lessons", "search", "lesson", "level", "unit", "practice", "free"],
	},
	{ label: "Games", path: "games", heads: ["games"], under: "library" },
	{ label: "Books, art and music", path: "together", heads: ["together"], under: "library" },
	{ label: "The year", path: "year", heads: ["year"], under: "library" },
	{ label: "How to teach", path: "help", heads: ["help"] },
	{
		label: "Progress",
		path: "progress",
		heads: ["progress", "check", "one-minute-read", "compare", "facts", "standards", "skill-map"],
	},
	{ label: "School records", path: "records", heads: ["records"], under: "progress" },
	{ label: "Settings", path: "settings", heads: ["settings", "sounds"] },
	{ label: "Kids", path: "kids", heads: ["kids"], under: "settings" },
	{ label: "Connect an AI assistant", path: "connect", heads: ["connect"], under: "settings" },
	{ label: "Changes", path: "changes", heads: ["changes"], under: "settings" },
]

/** Which place a path belongs to, by its first part. */
export const placeFor = (head: string): string | null =>
	PLACES.find((place) => place.heads.includes(head))?.path ?? null

/** Where "Skip to content" sends focus: the page, which the app draws with this ref. */
export const PageRef = Html.ref("Page", "div")

/** The sign-in page, which comes back to the place it was asked from. */
export const signInHref = (path = ""): string =>
	`/sign-in?then=${encodeURIComponent(`/${path ? `#/${path}` : ""}`)}`

const styles = stylex.create({
	/** Off screen until a keyboard user tabs to it. */
	skip: {
		position: "absolute",
		insetInlineStart: 8,
		insetBlockStart: { default: -60, ":focus": 8 },
		zIndex: 20,
	},
	frame: {
		display: "flex",
		flexDirection: "column",
		flexGrow: 1,
		gap: space.lg,
		paddingBlockEnd: space.lg,
	},
	top: { display: "grid", gap: space.xs, paddingInline: space.lg, paddingBlockStart: space.sm },
	teaching: {
		margin: 0,
		fontSize: font.meta,
		color: color.muted,
	},
	nav: { flexGrow: 1, paddingInline: space.sm },
	foot: { display: "grid", gap: space.md, paddingInline: space.lg },
	wide: { inlineSize: "100%" },
	account: {
		display: "flex",
		alignItems: "center",
		justifyContent: "space-between",
		gap: space.sm,
		minBlockSize: density.control,
		fontSize: font.meta,
		color: color.muted,
	},
	email: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minInlineSize: 0 },
	failed: { margin: 0, fontSize: font.meta, color: color.danger },
	brand: {
		display: "inline-flex",
		alignItems: "center",
		gap: space.md,
		paddingInlineStart: space.xs,
		color: color.fg,
		fontSize: font.base,
		fontWeight: weight.semibold,
		letterSpacing: "-0.01em",
		textDecorationLine: "none",
	},
})

/** The app's name, in the shell's sidebar header. */
export const Brand = <M>(h: Html.H<M>) =>
	sx(h.a, undefined, styles.brand)
		.attrs({ href: "#/", "aria-label": "Playhouse, home" })
		.children(BrandMark(h, 22), "Playhouse")

export const SidebarMessage = UiSchema.TaggedEnum({
	PickedLevel: { level: Schema.Literals(LEVELS) },
	PickedKid: { kid: Schema.String },
	ClickedChild: {},
	ClickedSkip: {},
	ClickedSignOut: {},
	Finished: {},
	Failed: { words: Schema.String },
})

/** Events for the app: open another page. */
export const SidebarEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

/** Takes up another kid's work, then starts the app again on it. */
export class SwitchKid extends Command.Service<SwitchKid>()("sidebar/SwitchKid", {
	args: { kid: Schema.String },
	success: SidebarMessage,
}) {
	static readonly layer = this.toLayer(({ kid }) =>
		switchKid(kid).pipe(
			Effect.as(SidebarMessage.Finished()),
			Effect.catch((error) => Effect.succeed(SidebarMessage.Failed({ words: wordsFor(error) }))),
			Effect.provide(accountLayer),
		),
	)
}

export class SignOut extends Command.Service<SignOut>()("sidebar/SignOut", {
	success: SidebarMessage,
}) {
	static readonly layer = this.toLayer(() =>
		signOut.pipe(
			Effect.as(SidebarMessage.Finished()),
			Effect.catch((error) => Effect.succeed(SidebarMessage.Failed({ words: wordsFor(error) }))),
			Effect.provide(accountLayer),
		),
	)
}

const isLevel = (value: string): value is Level => (LEVELS as ReadonlyArray<string>).includes(value)

const sectionsFor = (account: AccountState, head: string): ReadonlyArray<NavSection> => {
	const kid =
		account._tag === "SignedIn"
			? account.device.family.kids.find((k) => k.id === account.device.kid)
			: undefined
	const changes = kid?.changes ?? 0
	// What an assistant changed: in the menu once there is something in it, or while it is open.
	const shown = PLACES.filter((p) => p.path !== "changes" || changes > 0 || head === "changes")
	return [
		{
			id: "places",
			items: shown.map((place) => ({
				id: place.path,
				label: place.label,
				href: `#/${place.path}`,
				...(place.under ? { parent: place.under } : {}),
				...(place.path === "changes" && changes > 0 ? { count: changes } : {}),
			})),
		},
	]
}

export const Sidebar = Html.component({
	name: "Sidebar",
	props: Schema.Struct({
		/** The address's first part, which picks the place that is lit. */
		head: Schema.String,
	}),
	model: Schema.Struct({
		switching: Schema.Boolean,
		failed: Schema.NullOr(Schema.String),
	}),
	message: SidebarMessage,
	events: SidebarEvents,
	reads: { settings: Settings, account: Account },
})
	.make({
		init: () => ({ switching: false, failed: null }),
		update: {
			PickedLevel: ($, { level }) => $.run(SetLevel.set(level)),
			PickedKid: ($, { kid }) =>
				$.set({ ...$.model, switching: true, failed: null }).run(SwitchKid.make({ kid })),
			ClickedChild: ($) => $.emit(SidebarEvents.RequestedPage({ path: "child" })),
			ClickedSkip: ($) => $.run(HtmlCommand.focus(PageRef, () => Component.noop)),
			ClickedSignOut: ($) =>
				$.set({ ...$.model, switching: true, failed: null }).run(SignOut.make({})),
			Finished: ($) => ({ ...$.model, switching: false }),
			Failed: ($, { words }) => ({ ...$.model, switching: false, failed: words }),
		},
		view: (h, model) => {
			const { account, settings } = h.reads
			const family = account._tag === "SignedIn" ? account.device.family : null
			const current = placeFor(h.props.head)
			// Until the welcome has picked a level, the page asks the one question; nothing competes with it.
			const started = setupOf(settings).done || (family !== null && family.kids.length > 0)
			return sx(h.div, undefined, styles.frame).children(
				ButtonLink(h, "#page", { style: styles.skip })
					.on("click", SidebarMessage.ClickedSkip(), { preventDefault: true })
					.children("Skip to content"),
				started &&
					sx(h.div, undefined, styles.top).children(
						sx(h.p, undefined, styles.teaching).attr("id", "teaching-label").children("Teaching"),
						family !== null && family.kids.length > 0
							? Select(h)
									.attrs({ "aria-labelledby": "teaching-label" })
									.value(account._tag === "SignedIn" ? (account.device.kid ?? "") : "")
									.disabled(model.switching)
									.on("change", ({ value }) => SidebarMessage.PickedKid({ kid: value }))
									.children(
										family.kids.map((kid) =>
											h.option
												.key(kid.id)
												.attrs({ value: kid.id })
												.children(kidLabel(kid, family.kids, true)),
										),
									)
							: Select(h)
									.attrs({ "aria-labelledby": "teaching-label" })
									.value(settings.current.level)
									.on("change", ({ value }) =>
										isLevel(value) ? SidebarMessage.PickedLevel({ level: value }) : undefined,
									)
									.children(
										LEVELS.map((level) =>
											h.option.key(level).attrs({ value: level }).children(LEVEL_NAMES[level]),
										),
									),
					),
				sx(h.div, undefined, styles.nav).children(
					Nav(h, {
						props: {
							label: "Main",
							current,
							// The open place shows what sits under it; the others stay one line each.
							expanded: current ? [current] : [],
							sections: sectionsFor(account, h.props.head),
						},
						// Every place is a link, so there is nothing to answer.
						onEmit: only({}),
					}),
				),
				sx(h.div, undefined, styles.foot).children(
					model.failed !== null &&
						sx(h.p, undefined, styles.failed).attr("role", "alert").children(model.failed),
					started &&
						Button(h, { style: styles.wide })
							.attr("data-place", "child")
							.on("click", SidebarMessage.ClickedChild())
							.children(Icon(h, "child", { size: 16 }), "Hand to child"),
					account._tag === "SignedIn"
						? sx(h.div, undefined, styles.account).children(
								sx(h.span, undefined, styles.email)
									.attr("title", account.device.person)
									.children(account.device.person),
								Button(h, { size: "sm", emphasis: "ghost" })
									.disabled(model.switching)
									.on("click", SidebarMessage.ClickedSignOut())
									.children("Sign out"),
							)
						: account.reachable &&
								ButtonLink(h, signInHref(account.was === null ? "kids" : ""), {
									style: styles.wide,
								}).children(account.was === null ? "Sign in" : "Sign in again"),
				),
			)
		},
	})
	.pipe(Component.provide(Layer.mergeAll(SwitchKid.layer, SignOut.layer)))
