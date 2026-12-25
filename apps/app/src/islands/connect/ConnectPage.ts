/**
 * Connect an AI assistant: the address to give Claude Code or another agent, what to ask it for, and the
 * agents already connected. An agent signs in through the door and the parent says yes on
 * /connect; it appears here a few seconds later.
 */
import type { Agent } from "@playhouse/family/api"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { CodeBlock } from "@playhouse/uicontext/CodeBlock"
import { CopyButton } from "@playhouse/uicontext/CopyButton"
import { ConfirmDialog } from "@playhouse/uicontext/Dialog"
import { EmptyState } from "@playhouse/uicontext/EmptyState"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { color, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Account, accountLayer, checkFamily, disconnectAgent } from "../../account/Account"
import { wordsFor } from "../../account/Client"
import { ps } from "../../components/parentStyles"
import { signInHref } from "../../shell/Sidebar"
import { sx } from "../sx"

export const ConnectMessage = UiSchema.TaggedEnum({
	ClickedDisconnect: { agent: Schema.String },
	CancelledDisconnect: {},
	ConfirmedDisconnect: {},
	Finished: {},
	Failed: { words: Schema.String },
})
type ConnectMessage = typeof ConnectMessage.Type
type H = Html.H<ConnectMessage>

export const ConnectEvents = UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } })

const answered = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
	effect.pipe(
		Effect.as(ConnectMessage.Finished()),
		Effect.catch((error) => Effect.succeed(ConnectMessage.Failed({ words: wordsFor(error) }))),
	)

/** Looks for agents connected since the app last asked. */
export class CheckAgents extends Command.Service<CheckAgents>()("connect/Check", {
	success: ConnectMessage,
}) {
	static readonly layer = this.toLayer(() =>
		answered(checkFamily).pipe(Effect.provide(accountLayer)),
	)
}

export class Disconnect extends Command.Service<Disconnect>()("connect/Disconnect", {
	args: { agent: Schema.String },
	success: ConnectMessage,
}) {
	static readonly layer = this.toLayer(({ agent }) =>
		answered(disconnectAgent(agent)).pipe(Effect.provide(accountLayer)),
	)
}

const styles = stylex.create({
	steps: { display: "grid", gap: space.xxl, marginBlockStart: space.xxl },
	step: { display: "grid", gap: space.md },
	title: { margin: 0, fontSize: font.lg, fontWeight: weight.semibold },
	text: { margin: 0, color: color.muted, fontSize: font.base, lineHeight: 1.5 },
	asks: { display: "grid", gap: space.md, listStyle: "none", padding: 0, margin: 0 },
	ask: {
		display: "flex",
		alignItems: "center",
		justifyContent: "space-between",
		gap: space.lg,
		paddingBlock: space.md,
	},
	agent: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.lg },
	words: { display: "grid", gap: 2, flexGrow: 1 },
	name: { fontSize: font.base, fontWeight: weight.semibold },
	meta: { fontSize: font.meta, color: color.muted },
	note: { marginBlockStart: space.xl },
})

const day = (at: string) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" })

/** The same address, as each agent wants it. */
const commands = (mcp: string) => [
	{
		label: "Claude Code",
		code: `claude mcp add --transport http playhouse ${mcp}`,
		language: "sh",
	},
	{ label: "Codex", code: `codex mcp add playhouse --url ${mcp}`, language: "sh" },
	{
		label: "Cursor",
		code: JSON.stringify({ mcpServers: { playhouse: { url: mcp } } }, null, 2),
		language: "json",
	},
	{ label: "Other agents", code: mcp, language: "text" },
]

const asksFor = (name: string) => [
	`Make ${name}'s next math lesson about dinosaurs.`,
	`${name} finds this week's lessons too easy. Make them harder, with fewer hints.`,
	`Use my drawing of our dog instead of the cat in ${name}'s counting games.`,
	`What has ${name} found hard lately? Make a worksheet to practice it.`,
]

export const ConnectPageNoDeps = Html.component({
	name: "ConnectPage",
	props: Schema.Struct({}),
	model: Schema.Struct({
		ending: Schema.NullOr(Schema.String),
		failed: Schema.NullOr(Schema.String),
	}),
	message: ConnectMessage,
	events: ConnectEvents,
	reads: { account: Account },
}).make({
	init: ($) => $.set({ ending: null, failed: null }).run(CheckAgents.make({})),
	update: {
		ClickedDisconnect: ($, { agent }) => ({ ending: agent, failed: null }),
		CancelledDisconnect: ($) => ({ ...$.model, ending: null }),
		ConfirmedDisconnect: ($) =>
			$.model.ending === null
				? $.model
				: $.set({ ending: null, failed: null }).run(Disconnect.make({ agent: $.model.ending })),
		Finished: ($) => $.model,
		Failed: ($, { words }) => ({ ...$.model, failed: words }),
	},
	view: (h, model) => {
		const { account } = h.reads
		const header = PageHeader(h, {
			title: "Connect an AI assistant",
			description:
				"Optional. An AI assistant (also called an agent), such as Claude Code, can change the pictures, the difficulty and the subject of any lesson to fit your kid.",
		})
		if (account._tag === "SignedOut")
			return sx(h.div, undefined, ps.page).children(
				header,
				EmptyState(h, {
					title: "Sign in to connect an agent",
					hint: "Your agent only ever changes your own family's version of a lesson, and you can put anything back.",
					actions: account.reachable
						? ButtonLink(h, signInHref("connect"), { tone: "primary" }).children("Sign in")
						: undefined,
				}),
			)
		const { family, mcp, kid: inUse } = account.device
		const kid = family.kids.find((k) => k.id === inUse)
		const ending = family.agents.find((a) => a.id === model.ending)
		return sx(h.div, undefined, ps.page).children(
			header,
			model.failed !== null && Callout(h, { tone: "danger", style: styles.note }, model.failed),
			kid === undefined &&
				Callout(
					h,
					{ tone: "warning", style: styles.note, href: "#/kids", linkLabel: "Add a kid" },
					"Add a kid first, so your agent knows who it is making things for.",
				),
			sx(h.div, undefined, styles.steps).children(
				sx(h.section, undefined, styles.step)
					.attr("aria-labelledby", "connect-add")
					.children(
						sx(h.h2, undefined, styles.title).id("connect-add").children("1. Add Playhouse"),
						CodeBlock(h, { props: { tabs: commands(mcp) } }),
						sx(h.p, undefined, styles.text).children(
							"In Claude Code, run /mcp next and choose playhouse to sign in. Your browser opens, and you say whether the agent may make changes or only look.",
						),
					),
				sx(h.section, undefined, styles.step)
					.attr("aria-labelledby", "connect-ask")
					.children(
						sx(h.h2, undefined, styles.title).id("connect-ask").children("2. Ask for something"),
						sx(h.ul, undefined, styles.asks).children(
							asksFor(kid?.name ?? "my kid").map((text) =>
								sx(h.li, undefined, ps.card, styles.ask)
									.key(text)
									.children(
										h.span.children(text),
										CopyButton(h, { key: text, props: { value: text, label: "Copy" } }),
									),
							),
						),
					),
				sx(h.section, undefined, styles.step)
					.attr("aria-labelledby", "connect-agents")
					.children(
						sx(h.h2, undefined, styles.title).id("connect-agents").children("Connected agents"),
						family.agents.length === 0
							? EmptyState(h, {
									title: "No agents yet",
									hint: "An agent shows here once it has signed in.",
									density: "compact",
								})
							: sx(h.ul, undefined, styles.asks).children(
									family.agents.map((agent) => AgentRow(h, agent)),
								),
					),
			),
			ConfirmDialog(h, {
				open: ending !== undefined,
				title: `Disconnect ${ending?.client ?? ""}?`,
				description:
					"It can't see or change anything from now on. What it already changed stays until you put it back.",
				confirmLabel: "Disconnect",
				onCancel: ConnectMessage.CancelledDisconnect(),
				onConfirm: ConnectMessage.ConfirmedDisconnect(),
			}),
		)
	},
})

function AgentRow(h: H, agent: Agent) {
	return sx(h.li, undefined, ps.card, styles.agent)
		.key(agent.id)
		.children(
			sx(h.div, undefined, styles.words).children(
				sx(h.span, undefined, styles.name).children(agent.client),
				sx(h.span, undefined, styles.meta).children(
					`Connected ${day(agent.connectedAt)}${agent.lastUsedAt ? ` · Last used ${day(agent.lastUsedAt)}` : ""}`,
				),
			),
			Badge(h, { tone: agent.mayWrite ? "accent" : "neutral" }).children(
				agent.mayWrite ? "Can make changes" : "Can only look",
			),
			Button(h, { size: "sm" })
				.attr("aria-label", `Disconnect ${agent.client}`)
				.on("click", ConnectMessage.ClickedDisconnect({ agent: agent.id }))
				.children("Disconnect"),
		)
}

export const ConnectPage = ConnectPageNoDeps.pipe(
	Component.provide(Layer.mergeAll(CheckAgents.layer, Disconnect.layer)),
)
