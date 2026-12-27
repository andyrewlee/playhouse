/**
 * Every child's day on one card, for a family with more than one: what needs the grown-up, what each can do
 * alone, what they do together, and who to begin with. A tick for something shared goes in every child's
 * school record. The rest of Today is about the kid in use; the others' lessons open once they are, because
 * a lesson page is always the version of the kid in use.
 *
 * With one child, or signed out, it is nothing.
 */
import { kidLabel } from "../../account/kidLabel"
import { daysOffOf, LEVEL_NAMES, type LogEntry } from "@playhouse/curriculum"
import type { Kid } from "@playhouse/family/api"
import { Button } from "@playhouse/uicontext/Button"
import { Checkbox } from "@playhouse/uicontext/Checkbox"
import * as stylex from "@stylexjs/stylex"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import {
	Account,
	accountLayer,
	accountNow,
	switchKid,
	type AccountState,
} from "../../account/Account"
import { wordsFor } from "../../account/Client"
import { ps } from "../../components/parentStyles"
import { FAMILY } from "../../course/family"
import { COURSE } from "../../course/data"
import { everyone, linesOf, orderOf, type KidDay, type Line } from "../../parent/everyone"
import { duration, schoolDay } from "../../parent/year"
import { Attempts, Log, Played, Settings, ToggleLog } from "../atoms"
import { sx } from "../sx"
import { askDays, tickFor, titleIn } from "./kidDays"

const Days = Schema.Unknown as unknown as Schema.Codec<readonly KidDay[]>
const Ticks = Schema.Unknown as unknown as Schema.Codec<
	readonly { readonly kid: string; readonly entry: LogEntry }[]
>

export const EveryoneMessage = UiSchema.TaggedEnum({
	Loaded: { days: Days },
	NotLoaded: {},
	ClickedRetry: {},
	/** One line, for one child or for all who share it. */
	Ticked: { key: Schema.String, kids: Schema.Array(Schema.String), done: Schema.Boolean },
	Kept: {},
	NotKept: { ticks: Ticks, words: Schema.String },
	ClickedOpen: { kid: Schema.String },
	NotOpened: { words: Schema.String },
})
type EveryoneMessage = typeof EveryoneMessage.Type
type H = Html.H<EveryoneMessage>

export class LoadDays extends Command.Service<LoadDays>()("today/LoadDays", {
	args: { today: Schema.String },
	success: EveryoneMessage,
}) {
	static readonly layer = this.toLayer(({ today }) =>
		Effect.suspend(() => {
			const family = kidsOf(accountNow())
			return askDays(family?.kids.filter((k) => k.id !== family.inUse) ?? [], today)
		}).pipe(
			Effect.timeout("10 seconds"),
			Effect.map((days) => EveryoneMessage.Loaded({ days })),
			Effect.orElseSucceed(() => EveryoneMessage.NotLoaded()),
			Effect.provide(accountLayer),
		),
	)
}

export class KeepTicks extends Command.Service<KeepTicks>()("today/KeepTicks", {
	args: { ticks: Ticks },
	success: EveryoneMessage,
}) {
	static readonly layer = this.toLayer(({ ticks }) =>
		Effect.gen(function* () {
			yield* tickFor(ticks, DateTime.formatIso(yield* DateTime.now))
			return EveryoneMessage.Kept()
		}).pipe(
			Effect.catch((error) =>
				Effect.succeed(EveryoneMessage.NotKept({ ticks, words: wordsFor(error) })),
			),
			Effect.provide(accountLayer),
		),
	)
}

/** Takes up another kid's work, then starts the app again on their day. */
export class OpenDay extends Command.Service<OpenDay>()("today/OpenDay", {
	args: { kid: Schema.String },
	success: EveryoneMessage,
}) {
	static readonly layer = this.toLayer(({ kid }) =>
		switchKid(kid).pipe(
			Effect.as(EveryoneMessage.Kept()),
			Effect.catch((error) =>
				Effect.succeed(EveryoneMessage.NotOpened({ words: wordsFor(error) })),
			),
			Effect.provide(accountLayer),
		),
	)
}

const TWO = "@media (min-width: 720px)"
const styles = stylex.create({
	card: { marginBottom: 20, padding: { default: 16, [TWO]: 24 } },
	head: { display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: 16 },
	title: { fontSize: "1.125rem", marginTop: 0, marginInline: 0, marginBottom: 8 },
	order: { marginTop: 0, marginInline: 0, marginBottom: 14, maxWidth: "68ch" },
	kids: {
		display: "grid",
		gridTemplateColumns: { default: "1fr", [TWO]: "repeat(auto-fit, minmax(260px, 1fr))" },
		gap: 20,
	},
	name: { fontSize: "0.9375rem", margin: 0 },
	part: { fontSize: "0.8125rem", fontWeight: 600, marginTop: 12, marginInline: 0, marginBottom: 4 },
	list: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 },
	line: { display: "flex", gap: 10, alignItems: "flex-start" },
	tick: { width: 22, height: 22 },
	done: { color: "var(--muted-foreground)" },
	open: { marginTop: 12 },
	below: { marginTop: 12, marginInline: 0, marginBottom: 0 },
	together: {
		marginTop: 18,
		paddingTop: 6,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: "var(--border)",
	},
	foot: { marginTop: 14, marginInline: 0, marginBottom: 0 },
})

/** The family's kids, when there is more than one, and which of them is in use. */
const kidsOf = (account: AccountState): { kids: readonly Kid[]; inUse: string } | null =>
	account._tag === "SignedIn" &&
	account.device.kid !== null &&
	account.device.family.kids.length > 1
		? { kids: account.device.family.kids, inUse: account.device.kid }
		: null

/** The other kids' days with these ticks laid over them. */
const withTicks = (
	days: readonly KidDay[],
	ticks: readonly { readonly kid: string; readonly entry: LogEntry }[],
	undo = false,
): readonly KidDay[] =>
	days.map((day) => ({
		...day,
		lines: day.lines.map((line) => {
			const tick = ticks.find(({ kid, entry }) => kid === day.id && entry.key === line.key)
			return tick ? { ...line, done: (tick.entry.off !== true) !== undo } : line
		}),
	}))

export const EveryoneTodayNoDeps = Html.component({
	name: "EveryoneToday",
	props: Schema.Struct({
		today: Schema.String,
		/** The kid in use has only just begun, so their list under the card is a short one. */
		firstWeek: Schema.Boolean,
	}),
	model: Schema.Struct({
		/** The other kids' days, once the server has said. */
		days: Schema.NullOr(Days),
		away: Schema.Boolean,
		/** Ticks on their way to the server: nobody changes kid until they are there. */
		sending: Schema.Finite,
		failed: Schema.NullOr(Schema.String),
	}),
	message: EveryoneMessage,
	reads: { account: Account, settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: ($) =>
		$.set({ days: null, away: false, sending: 0, failed: null }).run(
			LoadDays.make({ today: $.props.today }),
		),
	update: {
		Loaded: ($, { days }) => ({ ...$.model, days, away: false }),
		NotLoaded: ($) => ({ ...$.model, away: true }),
		ClickedRetry: ($) =>
			$.set({ ...$.model, away: false }).run(LoadDays.make({ today: $.props.today })),
		Ticked: ($, { key, kids, done }) => {
			const { today } = $.props
			const family = kidsOf($.reads.account)
			if (family === null || $.model.days === null) return $.model
			const mine = kids.includes(family.inUse)
				? dayInUse(family, $.reads, today).lines.find((l) => l.key === key && l.done !== done)
				: undefined
			const ticks = $.model.days.flatMap((day) =>
				day.lines.flatMap((line) =>
					kids.includes(day.id) && line.key === key && line.done !== done
						? [
								{
									kid: day.id,
									entry: {
										day: today,
										key,
										minutes: line.minutes,
										...(done ? {} : { off: true as const }),
									},
								},
							]
						: [],
				),
			)
			const next = $.set({
				...$.model,
				days: withTicks($.model.days, ticks),
				sending: $.model.sending + (ticks.length > 0 ? 1 : 0),
				failed: null,
			})
			const own = mine ? next.run(ToggleLog.set({ day: today, key, minutes: mine.minutes })) : next
			return ticks.length > 0 ? own.run(KeepTicks.make({ ticks })) : own
		},
		Kept: ($) => ({ ...$.model, sending: Math.max(0, $.model.sending - 1) }),
		NotKept: ($, { ticks, words }) => ({
			...$.model,
			days: $.model.days && withTicks($.model.days, ticks, true),
			sending: Math.max(0, $.model.sending - 1),
			failed: words,
		}),
		ClickedOpen: ($, { kid }) =>
			$.model.sending > 0
				? $.model
				: $.set({ ...$.model, sending: 1, failed: null }).run(OpenDay.make({ kid })),
		NotOpened: ($, { words }) => ({ ...$.model, sending: 0, failed: words }),
	},
	view: (h, model) => {
		const family = kidsOf(h.reads.account)
		if (family === null) return h.div.children()
		const { today } = h.props
		const card = sx(h.section, "everyone-today", ps.card, styles.card).attr(
			"aria-labelledby",
			"everyone-title",
		)
		const title = sx(h.h2, undefined, styles.title)
			.id("everyone-title")
			.children("Everyone's day at once")
		if (model.days === null)
			return card.children(
				title,
				model.away
					? [
							h.p
								.key("away")
								.children("The other lists couldn't be reached. Check your connection."),
							Button(h, { size: "sm" })
								.key("again")
								.on("click", EveryoneMessage.ClickedRetry())
								.children("Try again"),
						]
					: sx(h.p, undefined, ps.muted).children("Getting everyone's list..."),
			)
		const mine = dayInUse(family, h.reads, today)
		const found = new Map([...model.days, mine].map((d) => [d.id, d]))
		const all = everyone(
			family.kids.flatMap((k) => {
				const day = found.get(k.id)
				return day ? [{ ...day, name: kidLabel(k, family.kids) }] : []
			}),
		)
		const names = new Map(all.kids.map((k) => [k.id, k.name]))
		const steps = orderOf(all)
		return card.children(
			sx(h.div, undefined, styles.head).children(
				title,
				sx(h.p, undefined, ps.small, ps.muted, ps.m0).children(
					all.teaching > 0
						? `You teach for about ${duration(all.teaching)}. Together: ${duration(all.sharing)}.`
						: `No one to teach alone today. Together: ${duration(all.sharing)}.`,
				),
			),
			h.props.firstWeek &&
				sx(h.p, undefined, styles.order)
					.key("first-week")
					.children(
						"This is a full day. In your first week, each child's first lessons and one read-aloud for all are enough.",
					),
			steps.length > 0 && sx(h.p, undefined, styles.order).key("order").children(steps.join(" ")),
			sx(h.div, undefined, styles.kids).children(
				all.kids.map((kid) =>
					h.div.key(kid.id).children(
						sx(h.h3, undefined, styles.name).children(
							kid.name,
							family.kids.find((k) => k.id === kid.id)?.name === kid.name &&
								sx(h.span, undefined, ps.small, ps.muted).children(` ${LEVEL_NAMES[kid.level]}`),
						),
						kid.off !== undefined &&
							sx(h.p, undefined, ps.muted).key("off").children(`A day off: ${kid.off}`),
						// the list of the kid in use is right under this card, with its lessons to open
						kid.id === family.inUse && kid.off === undefined && Below(h, kid),
						kid.id !== family.inUse && Part(h, "With you", kid.id, kid.name, kid.withYou),
						kid.id !== family.inUse && Part(h, "On their own", kid.id, kid.name, kid.own),
						kid.id !== family.inUse &&
							Button(h, { size: "sm", style: styles.open })
								.key("open")
								.disabled(model.sending > 0)
								.on("click", EveryoneMessage.ClickedOpen({ kid: kid.id }))
								.children(`Open ${kid.name}'s day`),
					),
				),
			),
			all.together.length > 0 &&
				sx(h.div, undefined, styles.together)
					.key("together")
					.children(
						sx(h.h3, undefined, styles.part).children("Together"),
						sx(h.ul, undefined, styles.list).children(
							all.together.map((t) =>
								Row(
									h,
									t,
									t.kids.length === all.kids.length
										? "everyone"
										: t.kids.map((id) => names.get(id)).join(" and "),
									t.kids,
								),
							),
						),
						sx(h.p, undefined, ps.small, ps.muted, styles.foot).children(
							"One tick here goes in each child's school record.",
						),
					),
			model.failed !== null && h.p.key("failed").attr("role", "alert").children(model.failed),
			sx(h.p, undefined, ps.small, ps.muted, styles.foot).children(
				h.props.firstWeek
					? null
					: "Too much for one day? Keep each child's math and reading and one read-aloud for all, and let the rest wait. ",
				h.a.attr("href", "#/help?at=help-more").children("Teaching two or three at once"),
			),
		)
	},
})

/** The kid in use, from what is on this device. */
function dayInUse(
	{ kids, inUse }: { kids: readonly Kid[]; inUse: string },
	{ settings, attempts, played, log }: Parameters<typeof schoolDay>[0],
	today: string,
): KidDay {
	const name = kids.find((k) => k.id === inUse)?.name ?? settings.name
	const { level } = settings.current
	const { plan } = schoolDay({ settings, attempts, played, log }, today)
	return {
		id: inUse,
		name,
		level,
		off: daysOffOf(settings)[today],
		lines: linesOf(level, plan.blocks, titleIn(COURSE, name), log, today, FAMILY),
	}
}

/** How long the kid in use needs, in place of a second copy of their list. */
function Below(h: H, { withYou, own }: { withYou: readonly Line[]; own: readonly Line[] }) {
	const minutes = (lines: readonly Line[]) => duration(lines.reduce((n, l) => n + l.minutes, 0))
	return sx(h.p, undefined, styles.below)
		.key("below")
		.children(
			[
				withYou.length > 0 && `With you: ${minutes(withYou)}.`,
				own.length > 0 && `On their own: ${minutes(own)}.`,
				"The list is under this card.",
			]
				.filter(Boolean)
				.join(" "),
		)
}

function Part(h: H, title: string, kid: string, name: string, lines: readonly Line[]) {
	if (lines.length === 0) return null
	return h.div
		.key(title)
		.children(
			sx(h.h4, undefined, styles.part).children(
				`${title} · ${duration(lines.reduce((n, l) => n + l.minutes, 0))}`,
			),
			sx(h.ul, undefined, styles.list).children(lines.map((l) => Row(h, l, name, [kid]))),
		)
}

function Row(
	h: H,
	{ key, title, minutes, done }: Pick<Line, "key" | "title" | "minutes" | "done">,
	who: string,
	kids: readonly string[],
) {
	return sx(h.li, undefined, styles.line)
		.key(key)
		.children(
			Checkbox(h, {
				key: `tick ${kids.join(" ")} ${key}`,
				checked: done,
				ariaLabel: `Done, ${who}: ${title}`,
				onToggle: () => EveryoneMessage.Ticked({ key, kids, done: !done }),
				style: styles.tick,
			}),
			h.span.children(
				sx(h.span, undefined, done && styles.done).children(title),
				sx(h.span, undefined, ps.small, ps.muted).children(` ${minutes} min`),
			),
		)
}

export const EveryoneToday = EveryoneTodayNoDeps.pipe(
	Component.provide(Layer.mergeAll(LoadDays.layer, KeepTicks.layer, OpenDay.layer)),
)
