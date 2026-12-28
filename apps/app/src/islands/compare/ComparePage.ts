/**
 * Compare with public school: twenty real questions from the national test, then how many your child got
 * right beside what public school students averaged on the same ones (engine/compare.ts). No answer is
 * marked until the end, as on the test, and the round can be left at any time.
 */
import { LEVEL_NAMES } from "@playhouse/curriculum"
import { Button, ButtonLink } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { PageHeader } from "@playhouse/uicontext/PageHeader"
import { Progress } from "@playhouse/uicontext/Progress"
import { SkeletonList } from "@playhouse/uicontext/Skeleton"
import { Table } from "@playhouse/uicontext/Table"
import { color, corner, font, space, weight } from "@playhouse/uicontext/tokens.stylex"
import * as stylex from "@stylexjs/stylex"
import { Data, DateTime, Effect, Schema } from "effect"
import { Command, Component, UiSchema, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import {
	COMPARE_NAMES,
	COMPARE_SUBJECTS,
	gradeFor,
	loadNational,
	pickRound,
	scoreOf,
	share,
	nextPractice,
	type CompareGrade,
	type CompareRound,
	type NationalQuestion,
} from "../../engine/compare"
import { practiceFor } from "../../engine/comparePractice"
import { AddRound, Rounds, Settings } from "../atoms"
import { ChoiceRow } from "../shared/ChoiceRow"
import { sx } from "../sx"

const Subject = Schema.Literals(COMPARE_SUBJECTS)
const Grade = Schema.Literals([4, 8])
const Questions = Schema.Array(Schema.Any)

export const CompareMessage = UiSchema.TaggedEnum({
	Loaded: { questions: Questions },
	Failed: {},
	ClickedRetry: {},
	PickedSubject: { value: Subject },
	PickedGrade: { value: Grade },
	ClickedStart: {},
	Started: { at: Schema.String },
	PickedChoice: { choice: Schema.NullOr(Schema.Finite) },
	ClickedBack: {},
	ClickedStop: {},
	ClickedRound: { at: Schema.NullOr(Schema.String) },
})

class NotLoaded extends Data.TaggedError("NotLoaded") {}

export class LoadNational extends Command.Service<LoadNational>()("compare/Load", {
	success: CompareMessage,
}) {
	static readonly layer = this.toLayer(() =>
		Effect.tryPromise({ try: loadNational, catch: () => new NotLoaded() }).pipe(
			Effect.map((questions) => CompareMessage.Loaded({ questions: [...questions] })),
			Effect.orElseSucceed(() => CompareMessage.Failed()),
		),
	)
}

/** The moment a round starts, which names it and mixes its questions. */
export class ReadClock extends Command.Service<ReadClock>()("compare/ReadClock", {
	success: CompareMessage,
}) {
	static readonly layer = this.toLayer(() =>
		Effect.map(DateTime.now, (now) => CompareMessage.Started({ at: DateTime.formatIso(now) })),
	)
}

const Model = Schema.Struct({
	questions: Schema.NullOr(Questions),
	failed: Schema.Boolean,
	subject: Subject,
	grade: Schema.NullOr(Grade),
	/** The round being taken. */
	taking: Schema.NullOr(
		Schema.Struct({
			at: Schema.String,
			ids: Schema.Array(Schema.String),
			picks: Schema.Array(Schema.NullOr(Schema.Finite)),
		}),
	),
	/** The finished round on show, by when it was taken. */
	showing: Schema.NullOr(Schema.String),
})

const AskRef = Html.ref("Compare.ask", "div")

const styles = stylex.create({
	choose: {
		display: "flex",
		flexWrap: "wrap",
		gap: space.lg,
		alignItems: "center",
		marginBlock: space.xl,
	},
	part: { fontSize: font.lg, lineHeight: 1.5, maxWidth: "62ch", marginBlock: space.md },
	/** The test's own drawings are black on white, so they keep a white sheet in the dark too. */
	picture: {
		display: "block",
		maxWidth: "100%",
		height: "auto",
		backgroundColor: "#fff",
		padding: space.md,
		borderRadius: corner.card,
		boxSizing: "border-box",
		marginBlock: space.md,
	},
	/** A picture of a whole screen keeps its words big enough to read: on a phone it scrolls sideways. */
	scroll: { overflowX: "auto" },
	wide: { minInlineSize: 560 },
	table: { borderCollapse: "collapse", fontSize: font.lg, marginBlock: space.lg },
	cell: {
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		paddingBlock: space.sm,
		paddingInline: space.xl,
		textAlign: "start",
	},
	headCell: { fontWeight: weight.semibold },
	choices: { display: "grid", gap: space.md, maxWidth: 620, marginBlock: space.xl },
	choice: {
		display: "grid",
		gridTemplateColumns: "28px minmax(0, 1fr)",
		alignItems: "baseline",
		textAlign: "start",
		paddingBlock: space.lg,
		paddingInline: space.xl,
		fontSize: font.lg,
		fontFamily: "inherit",
		color: color.fg,
		backgroundColor: { default: color.panel, ":hover": color.hover },
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: color.line,
		borderRadius: corner.card,
		cursor: "pointer",
	},
	/** Under a picture of the whole question: just the letters, in a row. */
	letters: { gridTemplateColumns: "repeat(5, minmax(48px, 72px))" },
	justLetter: { gridTemplateColumns: "1fr", textAlign: "center", paddingInline: 0 },
	letter: { color: color.muted, fontWeight: weight.semibold },
	row: { display: "flex", flexWrap: "wrap", gap: space.md, alignItems: "center" },
	scores: { display: "flex", flexWrap: "wrap", columnGap: 48, rowGap: 12, marginBlock: space.xl },
	number: { fontSize: "2rem", fontWeight: 600, display: "block", lineHeight: 1.2 },
	missed: {
		borderTopWidth: 1,
		borderTopStyle: "solid",
		borderTopColor: color.line,
		paddingBlock: space.lg,
	},
})

const LETTERS = "ABCDE"

type H = Html.H<typeof CompareMessage.Type>
type Content = View.Input<typeof CompareMessage.Type, unknown>

const when = (at: string) =>
	new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })

/** "B. 45.06", or just "B" when the picture says the rest. */
const choiceName = (q: NationalQuestion, i: number): string =>
	q.whole ? LETTERS[i]! : `${LETTERS[i]}. ${(q.choices[i] ?? "").replace(/\.$/u, "")}`

/** A question's own words, tables and drawing. */
function drawAsk(h: H, q: NationalQuestion): Content {
	return q.ask.map((part, i) => {
		const key = `ask-${i}`
		if ("p" in part) return sx(h.p, undefined, styles.part).key(key).children(part.p)
		if ("img" in part)
			return sx(h.div, undefined, styles.scroll)
				.key(key)
				.children(
					sx(h.img, undefined, styles.picture, q.whole && part.w > 700 && styles.wide).attrs({
						src: `/national/${part.img}`,
						alt: part.alt,
						width: String(part.w),
						height: String(part.h),
					}),
				)
		const [head = [], ...rows] = part.table
		const row = (cells: ReadonlyArray<string>, n: number, top: boolean) =>
			h.tr
				.key(String(n))
				.children(
					cells.map((cell, c) =>
						top
							? sx(h.th, undefined, styles.cell, styles.headCell)
									.key(String(c))
									.attr("scope", "col")
									.children(cell)
							: sx(h.td, undefined, styles.cell).key(String(c)).children(cell),
					),
				)
		return sx(h.table, undefined, styles.table)
			.key(key)
			.children(
				h.thead.children(row(head, 0, true)),
				h.tbody.children(rows.map((cells, n) => row(cells, n + 1, false))),
			)
	})
}

export const ComparePageNoDeps = Html.component({
	name: "ComparePage",
	props: Schema.Struct({}),
	model: Model,
	message: CompareMessage,
	reads: { settings: Settings, rounds: Rounds },
}).make({
	init: ($) =>
		$.set({
			questions: null,
			failed: false,
			subject: "math" as const,
			grade: null,
			taking: null,
			showing: null,
		}).run(LoadNational.make({})),
	update: {
		Loaded: ($, { questions }) => $.evolve({ questions, failed: false }),
		Failed: ($) => $.evolve({ failed: true }),
		ClickedRetry: ($) => $.evolve({ failed: false }).run(LoadNational.make({})),
		PickedSubject: ($, { value }) => $.evolve({ subject: value }),
		PickedGrade: ($, { value }) => $.evolve({ grade: value }),
		ClickedStart: ($) => $.run(ReadClock.make({})),
		Started: ($, { at }) => {
			const grade = $.model.grade ?? gradeFor($.reads.settings.current.level) ?? 4
			const questions = pickRound(
				($.model.questions ?? []) as readonly NationalQuestion[],
				$.model.subject,
				grade as CompareGrade,
				$.reads.rounds,
				at,
			)
			return $.evolve({
				grade,
				showing: null,
				taking: { at, ids: questions.map((q) => q.id), picks: [] },
			})
		},
		PickedChoice: ($, { choice }) => {
			const { taking, subject, grade } = $.model
			if (!taking || taking.picks.length >= taking.ids.length) return $.model
			const picks = [...taking.picks, choice]
			if (picks.length < taking.ids.length)
				return $.evolve({ taking: { ...taking, picks } }).run(
					HtmlCommand.focus(AskRef, () => Component.noop),
				)
			const round: CompareRound = {
				at: taking.at,
				subject,
				grade: (grade ?? 4) as CompareGrade,
				picks: taking.ids.map((id, i) => ({ id, pick: picks[i] ?? null })),
			}
			return $.evolve({ taking: null, showing: taking.at }).run(AddRound.set(round))
		},
		ClickedBack: ($) => {
			const { taking } = $.model
			return taking
				? $.evolve({ taking: { ...taking, picks: taking.picks.slice(0, -1) } })
				: $.model
		},
		ClickedStop: ($) => $.evolve({ taking: null }),
		ClickedRound: ($, { at }) => $.evolve({ showing: at }),
	},
	view: (h, model) => {
		const { settings, rounds } = h.reads
		const name = settings.name?.trim() ?? ""
		const all = (model.questions ?? []) as readonly NationalQuestion[]
		const byId = new Map(all.map((q) => [q.id, q]))
		const level = settings.current.level
		const page = (...children: ReadonlyArray<Content>) =>
			sx(h.div, undefined, ps.page).children(...children)

		if (model.taking) {
			const { ids, picks } = model.taking
			const q = byId.get(ids[picks.length] ?? "")
			if (!q) return page(h.p("These questions couldn't be shown. Go back and start again."))
			const n = picks.length + 1
			return page(
				Progress(h, {
					label: `Question ${n} of ${ids.length}`,
					value: picks.length,
					max: ids.length,
					showValue: false,
				}),
				h.div.key(q.id).children(
					h.div
						.ref(AskRef)
						.attrs({ role: "group", "aria-label": `Question ${n}`, tabindex: "-1" })
						.children(drawAsk(h, q)),
					q.calculator
						? sx(h.p, undefined, ps.small, ps.muted).children("You may use a calculator.")
						: undefined,
					sx(h.div, undefined, styles.choices, q.whole && styles.letters)
						.attrs({ role: "group", "aria-label": "Answers" })
						.children(
							q.choices.map((c, i) =>
								sx(h.button, undefined, styles.choice, q.whole && styles.justLetter)
									.key(String(i))
									.attr("type", "button")
									.on("click", CompareMessage.PickedChoice({ choice: i }))
									.children(
										...(q.whole
											? [h.b(c)]
											: [
													sx(h.span, undefined, styles.letter).children(`${LETTERS[i]} `),
													h.span(c),
												]),
									),
							),
						),
				),
				sx(h.div, undefined, styles.row).children(
					Button(h, { tone: "neutral", emphasis: "soft" })
						.on("click", CompareMessage.PickedChoice({ choice: null }))
						.children("I don't know"),
					picks.length > 0
						? Button(h, { tone: "neutral", emphasis: "ghost" })
								.on("click", CompareMessage.ClickedBack())
								.children("Back")
						: undefined,
					Button(h, { tone: "neutral", emphasis: "ghost" })
						.on("click", CompareMessage.ClickedStop())
						.children("Stop without saving"),
				),
			)
		}

		const round = rounds.find((r) => r.at === model.showing)
		if (round && all.length > 0) {
			const score = scoreOf(round, all, rounds)
			const practice = practiceFor(round.grade, score)
			return page(
				sx(h.div, undefined, ps.header).children(
					PageHeader(h, {
						title: `${COMPARE_NAMES[round.subject]}, Grade ${round.grade} questions`,
						description: when(round.at),
						actions: Button(h, { tone: "neutral", emphasis: "soft" })
							.on("click", CompareMessage.ClickedRound({ at: null }))
							.children("All rounds"),
					}),
				),
				sx(h.div, undefined, styles.scores).children(
					h.div
						.key("child")
						.children(
							sx(h.b, undefined, styles.number).children(`${score.right} of ${score.of}`),
							name || "Your child",
						),
					h.div
						.key("public")
						.children(
							sx(h.b, undefined, styles.number).children(`${score.public} of ${score.of}`),
							"Public school students, on average",
						),
				),
				score.fresh.of < score.of
					? h.p(
							score.fresh.of === 0
								? "All these questions appeared in earlier rounds. Use this round for practice."
								: `On the ${score.fresh.of} questions new to this child, ${name || "your child"} got ${score.fresh.right} right. The public school average on those questions was ${score.fresh.public}. The other questions appeared in earlier rounds.`,
						)
					: undefined,
				score.of < round.picks.length
					? h.p(
							"Some questions are no longer available. The scores include only the questions shown here.",
						)
					: undefined,
				h.p(nextPractice(score, name)),
				sx(h.p, undefined, ps.small, ps.muted).children(
					"The average adds up the share of U.S. public school students who got each question right in its test year. This short round cannot tell you a child's national rank or overall grade level.",
				),
				practice.length > 0 &&
					sx(h.section, undefined, ps.card)
						.key("practice-" + round.at)
						.children(
							sx(h.h2, undefined, ps.sectionTitle).children("A question for tomorrow"),
							h.p(
								"Choose one topic and ask for an explanation before opening the help. These Playhouse examples sample one skill per topic and do not count toward the score.",
							),
							...practice.map(({ area, ask, lookFor, help }, index) =>
								sx(h.details, undefined, styles.missed)
									.key(area)
									.attrs({ open: index === 0 ? "" : undefined })
									.children(
										h.summary.children(area),
										h.p(ask),
										h.details.children(h.summary.children("Give a hint"), h.p(help)),
										h.details.children(h.summary.children("Check the reasoning"), h.p(lookFor)),
									),
							),
						),
				sx(h.h2, undefined, ps.sectionTitle).children("By topic"),
				Table(h, {
					label: "By topic",
					empty: "",
					density: "compact",
					rows: score.topics,
					rowKey: (t) => t.area,
					columns: [
						{ key: "topic", heading: "Topic", rowHeader: true, cell: (t) => t.area },
						{
							key: "child",
							heading: name || "Your child",
							numeric: true,
							cell: (t) => `${t.right} of ${t.of}`,
						},
						{
							key: "public",
							heading: "Public school",
							numeric: true,
							cell: (t) => `${t.public} of ${t.of}`,
						},
					],
				}),
				score.missed.length > 0
					? sx(h.h2, undefined, ps.sectionTitle).children("Talk these through")
					: undefined,
				score.missed.map(({ q, pick }) =>
					sx(h.article, undefined, styles.missed)
						.key(q.id)
						.children(
							sx(h.p, undefined, ps.small, ps.muted).children(q.area),
							drawAsk(h, q),
							h.p.children(
								h.b("Answer: "),
								`${choiceName(q, q.answer)}. `,
								pick === null ? "" : `${name || "Your child"} chose ${choiceName(q, pick)}.`,
							),
							sx(h.p, undefined, ps.small, ps.muted).children(
								`${share(q)}% of public school students got this right in ${q.year}.`,
							),
						),
				),
				source(h, round),
			)
		}

		const nearest = gradeFor(level)
		const grade = model.grade ?? nearest ?? 4
		return page(
			sx(h.div, undefined, ps.header).children(
				PageHeader(h, {
					title: "Compare with public school",
					description:
						"Try 20 released U.S. national assessment questions and compare answers with public school results from the years they were asked.",
				}),
			),
			nearest === null
				? Callout(h, { tone: "info", title: "This one can wait" }, [
						`The national test starts in Grade 4. For ${LEVEL_NAMES[level]}, the unit checks and the year-end check tell you what you need to know. Come back in Grade 3.`,
					])
				: undefined,
			model.failed
				? Callout(h, { tone: "warning", title: "The questions didn't load" }, [
						"Check the connection. ",
						Button(h, { tone: "neutral", emphasis: "soft", size: "sm" })
							.on("click", CompareMessage.ClickedRetry())
							.children("Try again"),
					])
				: model.questions === null
					? SkeletonList(h, { label: "Loading the questions" })
					: h.div.children(
							sx(h.div, undefined, styles.choose).children(
								ChoiceRow(h, {
									key: "subject",
									label: "Subject",
									value: model.subject,
									options: COMPARE_SUBJECTS.map((s) => ({ value: s, label: COMPARE_NAMES[s] })),
									onChange: (value) =>
										CompareMessage.PickedSubject({
											value: COMPARE_SUBJECTS.find((s) => s === value) ?? "math",
										}),
								}),
								ChoiceRow(h, {
									key: "grade",
									label: "Test",
									value: String(grade),
									options: [
										{ value: "4", label: "Grade 4 test" },
										{ value: "8", label: "Grade 8 test" },
									],
									onChange: (value) => CompareMessage.PickedGrade({ value: value === "8" ? 8 : 4 }),
								}),
								Button(h, { tone: "primary" })
									.on("click", CompareMessage.ClickedStart())
									.children("Start"),
							),
							h.p(
								"It takes about 25 minutes. Give your child paper and a quiet table, and let them work alone. You can read a question aloud if reading is the hard part. Nothing is marked until the end.",
							),
							sx(h.p, undefined, ps.next).children(
								`These questions are for Grade ${grade}. If your child hasn't finished Grade ${grade}, some topics may still be new. For reading, use the `,
								h.a.attr("href", "#/one-minute-read").children("one-minute read"),
								" and the unit checks.",
							),
						),
			rounds.length > 0
				? sx(h.h2, undefined, ps.sectionTitle).children("Earlier rounds")
				: undefined,
			rounds.length > 0 && all.length > 0
				? Table(h, {
						label: "Earlier rounds",
						empty: "",
						density: "compact",
						rows: [...rounds].reverse().map((r) => ({ r, score: scoreOf(r, all, rounds) })),
						rowKey: ({ r }) => r.at,
						columns: [
							{ key: "day", heading: "Day", nowrap: true, cell: ({ r }) => when(r.at) },
							{
								key: "what",
								heading: "Test",
								rowHeader: true,
								cell: ({ r }) => `${COMPARE_NAMES[r.subject]}, Grade ${r.grade}`,
							},
							{
								key: "child",
								heading: name || "Your child",
								numeric: true,
								cell: ({ score }) =>
									score.of === 0 ? "Unavailable" : `${score.right} of ${score.of}`,
							},
							{
								key: "public",
								heading: "Public school",
								numeric: true,
								cell: ({ score }) => (score.of === 0 ? "Unavailable" : String(score.public)),
							},
							{
								key: "fresh",
								heading: "New questions",
								numeric: true,
								cell: ({ score }) =>
									score.fresh.of === 0 ? "None" : `${score.fresh.right} of ${score.fresh.of} right`,
							},
							{
								key: "open",
								heading: "",
								cell: ({ r }) =>
									Button(h, { tone: "neutral", emphasis: "ghost", size: "sm" })
										.attr("aria-label", `Look at the round of ${when(r.at)}`)
										.on("click", CompareMessage.ClickedRound({ at: r.at }))
										.children("Look"),
							},
						],
					})
				: undefined,
			sx(h.p, undefined, ps.small, ps.muted, ps.next).children(
				ButtonLink(h, "#/help?at=help-compare", {
					tone: "neutral",
					emphasis: "ghost",
					size: "sm",
				}).children("How to read the result"),
			),
		)
	},
})

const NAEP: Readonly<Record<CompareRound["subject"], string>> = {
	math: "Mathematics",
	science: "Science",
	social: "Civics, Geography and U.S. History",
}

/** Where the questions come from, as their makers ask to be named. */
const source = (h: H, round: CompareRound): Content =>
	sx(h.p, undefined, ps.small, ps.muted).children(
		`Source: U.S. Department of Education, Institute of Education Sciences, National Center for Education Statistics, National Assessment of Educational Progress (NAEP), 1998 to 2024 ${NAEP[round.subject]} Assessments. The Department of Education doesn't endorse Playhouse.`,
	)

export const ComparePage = ComparePageNoDeps.pipe(
	Component.provide(LoadNational.layer),
	Component.provide(ReadClock.layer),
)
