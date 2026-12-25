/**
 * Math facts: twenty quick questions, about two minutes, and what the child knows by heart
 * (engine/facts.ts). Parent and child do it side by side, and no clock ever shows.
 */
import { LEVEL_NAMES, type LevelId } from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { Progress } from "@playhouse/uicontext/Progress"
import { color, corner, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Clock, Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { courseLesson } from "../../course/data"
import { fillText } from "../../course/personalize"
import {
	factOf,
	hasFacts,
	isKnown,
	knownIn,
	learned,
	learningNow,
	nextFact,
	openSets,
	quickMs,
	ROUND,
	setsFor,
	TAUGHT_IN,
	type FactSet,
	type FactsKept,
} from "../../engine/facts"
import { mathLevel, pastInMath } from "../../parent/mathpast"
import type { Family } from "../../parent/year"
import { Attempts, Facts, Log, Played, SaveFacts, Settings } from "../atoms"
import { sx } from "../sx"

export const FactsMessage = UiSchema.TaggedEnum({
	ClickedStart: {},
	/** The moment a question went up, or was answered. */
	Shown: { now: Schema.Finite },
	Answered: { now: Schema.Finite },
	Typed: { value: Schema.String },
	PressedKey: { key: Schema.String },
	Submitted: {},
	ClickedNext: {},
	ClickedStop: {},
})

/** Reads the clock for how long an answer took. */
export class ReadTime extends Command.Service<ReadTime>()("facts/ReadTime", {
	args: { at: Schema.Literals(["Shown", "Answered"]) },
	success: FactsMessage,
}) {
	static readonly layer = this.toLayer(({ at }) =>
		Effect.map(Clock.currentTimeMillis, (now) => FactsMessage[at]({ now })),
	)
}

const Asked = Schema.Struct({ id: Schema.String, right: Schema.Boolean, ms: Schema.Finite })
const Kept = Schema.Record(
	Schema.String,
	Schema.Struct({
		box: Schema.Finite,
		last: Schema.String,
		at: Schema.optional(Schema.Finite),
	}),
)
const Model = Schema.Struct({
	round: Schema.NullOr(
		Schema.Struct({
			/** What was known before the round, to say what is new at the end. */
			before: Kept,
			kept: Kept,
			asked: Schema.Array(Asked),
			/** The fact being asked; null once the round is over. */
			fact: Schema.NullOr(Schema.String),
			typed: Schema.String,
			since: Schema.NullOr(Schema.Finite),
			/** `checking` while the clock is read; `missed` while the right answer shows. */
			step: Schema.Literals(["asking", "checking", "missed"]),
		}),
	),
})

const AnswerRef = Html.ref("Facts.answer", "input")
const NextRef = Html.ref("Facts.next", "button")
const DoneRef = Html.ref("Facts.done", "h2")

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const

/** What was typed as a number: a minus sign of either kind, digits, and nothing else. */
const numberOf = (typed: string): number | null => {
	const text = typed.trim().replace("−", "-")
	return /^-?\d{1,6}$/.test(text) ? Number(text) : null
}

const styles = stylex.create({
	start: { marginBlock: space.xl },
	stop: { justifyContent: "center", marginBlockStart: space.lg },
	next: { marginBlockStart: space.xl },
	round: { maxWidth: 420, marginInline: "auto", textAlign: "center" },
	ask: {
		fontSize: "clamp(44px, 12vw, 72px)",
		fontWeight: weight.semibold,
		lineHeight: 1.2,
		marginBlock: space.xl,
		fontVariantNumeric: "tabular-nums",
	},
	answer: {
		width: "100%",
		boxSizing: "border-box",
		fontSize: 36,
		textAlign: "center",
		fontFamily: "inherit",
		fontVariantNumeric: "tabular-nums",
		color: color.fg,
		backgroundColor: color.panel,
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		borderRadius: corner.card,
		paddingBlock: space.md,
	},
	pad: {
		display: "grid",
		gridTemplateColumns: "repeat(3, 1fr)",
		gap: space.sm,
		marginBlock: space.lg,
	},
	key: { minHeight: 56, fontSize: 24 },
	told: { fontSize: font.lg, lineHeight: 1.5, marginBlock: space.lg },
	numbers: { display: "flex", flexWrap: "wrap", columnGap: 40, rowGap: 12, marginBlock: 16 },
	number: { fontSize: 26, fontWeight: weight.semibold, display: "block", lineHeight: 1.2 },
	sets: { listStyle: "none", padding: 0, margin: 0, display: "grid", maxWidth: "68ch" },
	set: {
		paddingBlock: space.lg,
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
	},
	setHead: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.md },
	setName: { fontWeight: weight.semibold },
	tip: { marginBlock: space.sm, lineHeight: 1.5 },
})

type Round = NonNullable<(typeof Model.Type)["round"]>

/** Takes what was typed; the right answer is taken at once, so a quick child never has to press Check. */
function typedInto(round: Round, value: string): Round {
	const typed = value.replace(/[^\d−-]/g, "").slice(0, 7)
	const answer = round.fact ? factOf(round.fact)?.fact.answer : undefined
	return { ...round, typed, step: numberOf(typed) === answer ? "checking" : "asking" }
}

/** What a key of the pad makes of what was typed. */
const pressed = (typed: string, key: string): string =>
	key === "back"
		? typed.slice(0, -1)
		: key === "minus"
			? typed.startsWith("−")
				? typed.slice(1)
				: `−${typed}`
			: typed + key

/** The round at its next question; `fact` is null when it is over. */
const onward = (round: Round, level: LevelId, today: string, open: readonly FactSet[]): Round => ({
	...round,
	fact: nextFact(level, round.kept, round.asked, today, open)?.id ?? null,
	typed: "",
	since: null,
	step: "asking",
})

/** The grade's sets whose lessons the child's math is past, or that they have begun. */
const openFor = (reads: Family & { readonly facts: FactsKept }, today: string) =>
	openSets(mathLevel(reads.settings), reads.facts, pastInMath(reads, today))

export const FactsPageNoDeps = Html.component({
	name: "FactsPage",
	props: Schema.Struct({ today: Schema.String }),
	model: Model,
	message: FactsMessage,
	reads: { settings: Settings, facts: Facts, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => ({ round: null }),
	update: {
		ClickedStart: ($) => {
			const kept = $.reads.facts
			const level = mathLevel($.reads.settings)
			const fact = nextFact(level, kept, [], $.props.today, openFor($.reads, $.props.today))
			return $.evolve({
				round: {
					before: kept,
					kept,
					asked: [],
					fact: fact?.id ?? null,
					typed: "",
					since: null,
					step: "asking" as const,
				},
			}).run(
				ReadTime.make({ at: "Shown" }),
				HtmlCommand.focus(AnswerRef, () => Component.noop),
			)
		},
		Shown: ($, { now }) => {
			const { round } = $.model
			return round ? $.evolve({ round: { ...round, since: now } }) : $.model
		},
		Typed: ($, { value }) => {
			const { round } = $.model
			if (!round || round.step !== "asking") return $.model
			const next = typedInto(round, value)
			return next.step === "checking"
				? $.evolve({ round: next }).run(ReadTime.make({ at: "Answered" }))
				: $.evolve({ round: next })
		},
		PressedKey: ($, { key }) => {
			const { round } = $.model
			if (!round || round.step !== "asking") return $.model
			const next = typedInto(round, pressed(round.typed, key))
			return next.step === "checking"
				? $.evolve({ round: next }).run(ReadTime.make({ at: "Answered" }))
				: $.evolve({ round: next })
		},
		Submitted: ($) => {
			const { round } = $.model
			if (!round || round.step !== "asking" || numberOf(round.typed) === null) return $.model
			return $.evolve({ round: { ...round, step: "checking" as const } }).run(
				ReadTime.make({ at: "Answered" }),
			)
		},
		Answered: ($, { now }) => {
			const { round } = $.model
			const found = round?.fact ? factOf(round.fact) : undefined
			if (!round || !found || round.step !== "checking") return $.model
			const level = mathLevel($.reads.settings)
			const answer = {
				right: numberOf(round.typed) === found.fact.answer,
				ms: Math.max(0, now - (round.since ?? now)),
			}
			const next = {
				...round,
				kept: {
					...round.kept,
					[found.fact.id]: learned(
						round.kept[found.fact.id],
						answer,
						quickMs(level, found.fact),
						$.props.today,
					),
				},
				asked: [...round.asked, { id: found.fact.id, ...answer }],
			}
			if (!answer.right)
				return $.evolve({ round: { ...next, step: "missed" as const } }).run(
					HtmlCommand.focus(NextRef, () => Component.noop),
				)
			const on = onward(next, level, $.props.today, openFor($.reads, $.props.today))
			return on.fact
				? $.evolve({ round: on }).run(
						ReadTime.make({ at: "Shown" }),
						HtmlCommand.focus(AnswerRef, () => Component.noop),
					)
				: $.evolve({ round: on }).run(
						SaveFacts.set(on.kept),
						HtmlCommand.focus(DoneRef, () => Component.noop),
					)
		},
		ClickedNext: ($) => {
			const { round } = $.model
			if (!round) return $.model
			const level = mathLevel($.reads.settings)
			const on = onward(round, level, $.props.today, openFor($.reads, $.props.today))
			return on.fact
				? $.evolve({ round: on }).run(
						ReadTime.make({ at: "Shown" }),
						HtmlCommand.focus(AnswerRef, () => Component.noop),
					)
				: $.evolve({ round: on }).run(
						SaveFacts.set(on.kept),
						HtmlCommand.focus(DoneRef, () => Component.noop),
					)
		},
		ClickedStop: ($) => {
			const { round } = $.model
			return round && round.asked.length > 0
				? $.evolve({ round: null }).run(SaveFacts.set(round.kept))
				: $.evolve({ round: null })
		},
	},
	view: (h, model) => {
		const { settings, facts } = h.reads
		const level = mathLevel(settings)
		const name = settings.name.trim()
		const child = name || "your child"
		const page = sx(h.div, undefined, ps.page)
		const { round } = model
		const found = round?.fact ? factOf(round.fact) : undefined

		if (round && found) {
			const { fact, set } = found
			const missed = round.step === "missed"
			return page.children(
				sx(h.div, undefined, styles.round).children(
					Progress(h, {
						label: `Question ${Math.min(ROUND, round.asked.length + (missed ? 0 : 1))} of ${ROUND}`,
						value: round.asked.length,
						max: ROUND,
						showValue: false,
					}),
					sx(h.p, "fact-ask", styles.ask)
						.id("fact-ask")
						.children(
							missed && !fact.ask.includes("?")
								? `${fact.ask} = ${signedText(fact.answer)}`
								: missed
									? fact.ask.replace("?", String(fact.answer))
									: fact.ask,
						),
					missed
						? h.div
								.key("missed")
								.children(
									sx(h.p, undefined, styles.told)
										.attr("role", "status")
										.children("Say it out loud together. It comes back in a moment."),
									sx(h.p, undefined, ps.small, ps.muted).children(set.tip),
									Button(h, { tone: "primary", size: "lg", style: styles.next })
										.ref(NextRef)
										.on("click", FactsMessage.ClickedNext())
										.children("Next"),
								)
						: h.form
								.key("asking")
								.on("submit", FactsMessage.Submitted())
								.children(
									sx(h.input, undefined, styles.answer)
										.ref(AnswerRef)
										.attrs({
											type: "text",
											inputmode: "none",
											autocomplete: "off",
											"aria-label": "Answer",
											"aria-describedby": "fact-ask",
										})
										.value(round.typed)
										.on("input", ({ value }) => FactsMessage.Typed({ value })),
									sx(h.div, undefined, styles.pad).children(
										KEYS.map((key) =>
											Button(h, { size: "lg", style: styles.key })
												.key(key)
												.on("click", FactsMessage.PressedKey({ key }))
												.children(key),
										),
										set.grade >= 7
											? Button(h, { size: "lg", style: styles.key })
													.key("minus")
													.attr("aria-label", "Minus sign")
													.on("click", FactsMessage.PressedKey({ key: "minus" }))
													.children("−")
											: h.span.key("minus"),
										Button(h, { size: "lg", style: styles.key })
											.key("0")
											.on("click", FactsMessage.PressedKey({ key: "0" }))
											.children("0"),
										Button(h, { size: "lg", style: styles.key })
											.key("back")
											.attr("aria-label", "Rub out")
											.on("click", FactsMessage.PressedKey({ key: "back" }))
											.children("⌫"),
									),
									Button(h, { tone: "primary", size: "lg", type: "submit" }).children("Check"),
								),
					sx(h.div, undefined, ps.actions, styles.stop).children(
						Button(h, { tone: "neutral", emphasis: "ghost" })
							.on("click", FactsMessage.ClickedStop())
							.children("Stop here"),
					),
				),
			)
		}

		if (round) {
			const right = round.asked.filter((a) => a.right).length
			const fresh = Object.keys(round.kept).filter(
				(id) => isKnown(round.kept[id]) && !isKnown(round.before[id]),
			)
			const back = [...new Set(round.asked.filter((a) => !a.right).map((a) => a.id))]
			const names = (ids: readonly string[]) =>
				ids.flatMap((id) => {
					const f = factOf(id)?.fact
					return f
						? [
								f.ask.includes("?")
									? f.ask.replace("?", String(f.answer))
									: `${f.ask} = ${signedText(f.answer)}`,
							]
						: []
				})
			return page.children(
				h.h2.ref(DoneRef).attr("tabindex", "-1").children("That's today's math facts"),
				sx(h.div, undefined, styles.numbers).children(
					h.div
						.key("right")
						.children(
							sx(h.b, undefined, styles.number).children(`${right} of ${round.asked.length}`),
							"right",
						),
					h.div
						.key("known")
						.children(
							sx(h.b, undefined, styles.number).children(String(fresh.length)),
							"newly known by heart",
						),
				),
				back.length > 0
					? h.p
							.key("back")
							.children(
								h.b("Say these together today, at lunch or in the car: "),
								`${names(back).join(", ")}.`,
							)
					: null,
				sx(h.div, undefined, ps.actions).children(
					Button(h, { tone: "primary", emphasis: "soft" })
						.on("click", FactsMessage.ClickedStart())
						.children("Another round"),
					ButtonLink(h, "#/today", { tone: "neutral" }).children("Back to Today"),
				),
			)
		}

		const open = openFor(h.reads, h.props.today)
		const now = learningNow(open, facts)
		return page.children(
			sx(h.div, undefined, ps.header).children(
				PageHeader(h, {
					title: "Math facts",
					description: `Twenty questions, about two minutes, most days of the week. ${name || "Your child"} never sees a clock: Playhouse just brings back the ones that aren't quick yet.`,
				}),
			),
			hasFacts(level)
				? sx(h.div, undefined, ps.actions, styles.start).children(
						Button(h, { tone: "primary", size: "lg" })
							.on("click", FactsMessage.ClickedStart())
							.children("Start"),
					)
				: h.p.children(
						`Math facts start in Kindergarten. In ${LEVEL_NAMES[level]}, count real things together instead: steps, grapes, buttons.`,
					),
			hasFacts(level)
				? sx(h.h2, undefined, ps.sectionTitle).children(`${LEVEL_NAMES[level]} facts`)
				: null,
			hasFacts(level)
				? sx(h.p, undefined, ps.muted, styles.tip).children(
						open.length > 0
							? `Teach the trick first, then let the round make it quick. When ${child} is stuck, say the trick, not the answer.`
							: "Each set joins in after the lesson that teaches it. Until then, a round uses the facts from the grades before.",
					)
				: null,
			hasFacts(level)
				? sx(h.ul, undefined, styles.sets).children(
						setsFor(level).map((set) => {
							const known = knownIn(set, facts)
							return sx(h.li, undefined, styles.set)
								.key(set.id)
								.children(
									sx(h.div, undefined, styles.setHead).children(
										sx(h.span, undefined, styles.setName).children(set.name),
										known === set.facts.length
											? Badge(h, { tone: "success", pill: true }).children("Known by heart")
											: set.id === now?.id
												? Badge(h, { tone: "info", pill: true }).children("Learning now")
												: null,
										sx(h.span, undefined, ps.small, ps.muted).children(
											`${known} of ${set.facts.length} known`,
										),
									),
									sx(h.p, undefined, styles.tip).children(set.tip),
									open.includes(set)
										? null
										: sx(h.p, undefined, ps.small, ps.muted)
												.key("waits")
												.children(
													"Joins in after the lesson ",
													h.a
														.attr("href", `#/lesson/${encodeURIComponent(TAUGHT_IN[set.id]!)}`)
														.children(
															fillText(
																courseLesson(TAUGHT_IN[set.id]!)?.title ?? "that teaches it",
																name,
															),
														),
													".",
												),
								)
						}),
					)
				: null,
		)
	},
})

/** "−12", with a real minus sign. */
const signedText = (n: number) => (n < 0 ? `−${-n}` : String(n))

export const FactsPage = FactsPageNoDeps.pipe(Component.provide(ReadTime.layer))
