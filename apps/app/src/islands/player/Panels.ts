/**
 * The grown-up's parts of the player:
 *
 * - QuestionsPanel: the lesson's "Questions to ask" (docs/socratic-teaching.md) behind a small
 *   "Questions for you" button in the top bar. It opens over the screen without leaving it and is
 *   not a dialog: the child can keep playing. It holds no links and no way out of the lesson, so
 *   Hand to child stays closed off; there (`hold`), opening it takes the same press and hold as the
 *   way out. Escape or Close puts it away and focus goes back to the button. It shows the lesson's
 *   questions only, never the answer to the screen on show.
 * - SelfCheckCard: the grown-up's look back after a lesson (engine/selfcheck.ts), three
 *   yes-or-not-this-time questions on the "All done" screen, saved on this device only.
 */
import { Effect, Queue, Schema, Stream } from "effect"
import { Mount, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { SELF_CHECK_QUESTIONS } from "../../engine/selfcheck"
import { AddSelfCheck } from "../atoms"
import { HoldButton } from "../shared/HoldButton"
import { Markdown } from "../shared/Markdown"
import { QuestionList } from "../shared/Questions"

export const PANEL_TITLE = "Questions for you"
const PANEL_ID = "sp-questions-panel"
const TITLE_ID = "sp-questions-title"

export const QuestionSchema = Schema.Struct({
	key: Schema.Literals(["warmup", "ask", "stuck", "right", "comeBack", "other"]),
	label: Schema.String,
	text: Schema.String,
})

const QuestionsMessage = UiSchema.TaggedEnum({
	ClickedToggle: {},
	ClickedClose: {},
	/** Focus is back on the button (close number `asked`): the panel can go. */
	Refocused: { asked: Schema.Finite },
	Noted: {},
})

const TitleRef = Html.ref("QuestionsPanel.title", "h2")

/**
 * Puts focus back on the panel's button each time `asked` goes up, before the panel goes away, so
 * focus is never dropped (the button may be a press-and-hold button, drawn by its own component).
 */
export const FocusToggle = Mount.makeStream(
	"player/FocusToggle",
	{ args: { asked: Schema.Finite } },
	(node: HTMLElement, _args, changes) =>
		Stream.callback<number>(
			Effect.fnUntraced(function* (queue) {
				yield* Stream.runForEach(changes, ({ asked }) =>
					Effect.sync(() => {
						node.querySelector<HTMLElement>(".sp-questions-toggle")?.focus()
						Queue.offerUnsafe(queue, asked)
					}),
				).pipe(Effect.forkScoped)
			}),
		),
)

export const QuestionsPanel = Html.component({
	name: "QuestionsPanel",
	props: Schema.Struct({ questions: Schema.Array(QuestionSchema), hold: Schema.Boolean }),
	model: Schema.Struct({ open: Schema.Boolean, asked: Schema.Finite }),
	message: QuestionsMessage,
}).make({
	init: () => ({ open: false, asked: 0 }),
	update: {
		ClickedToggle: ($) =>
			$.model.open
				? $.evolve({ asked: (n) => n + 1 })
				: $.evolve({ open: true }).run(HtmlCommand.focus(TitleRef, () => QuestionsMessage.Noted())),
		ClickedClose: ($) => ($.model.open ? $.evolve({ asked: (n) => n + 1 }) : $.model),
		Refocused: ($, { asked }) => (asked === $.model.asked ? $.evolve({ open: false }) : $.model),
		Noted: ($) => $.model,
	},
	view: (h, model) => {
		const { questions, hold } = h.props
		// The player leaves the panel out when the lesson has no questions.
		const open = model.open && questions.length > 0
		return h.span
			.class("sp-questions")
			.attr("data-adult", "")
			.children(
				h.span
					.class("sp-questions-toggle-wrap")
					.onMount(
						FocusToggle({ asked: model.asked }).pipe(
							Mount.map((asked) => QuestionsMessage.Refocused({ asked })),
						),
					)
					.children(
						hold
							? HoldButton(h, {
									label: PANEL_TITLE,
									look: "btn btn-soft sp-questions-toggle",
									icon: "💬",
									text: PANEL_TITLE,
									onHold: QuestionsMessage.ClickedToggle(),
									expanded: open,
									controls: open ? PANEL_ID : undefined,
								})
							: h.button
									.class("btn btn-soft sp-questions-toggle")
									.attrs({
										type: "button",
										"aria-expanded": open ? "true" : "false",
										"aria-controls": open ? PANEL_ID : undefined,
									})
									.on("click", QuestionsMessage.ClickedToggle())
									.children(h.span.attr("aria-hidden", "true").children("💬"), ` ${PANEL_TITLE}`),
					),
				open &&
					h.aside
						.class("sp-questions-panel")
						.attrs({ id: PANEL_ID, "aria-labelledby": TITLE_ID })
						.on(
							"keydown",
							({ key }) => (key === "Escape" ? QuestionsMessage.ClickedClose() : undefined),
							{ preventDefault: true },
						)
						.children(
							h.div
								.class("sp-questions-head")
								.children(
									h.h2.ref(TitleRef).attrs({ id: TITLE_ID, tabindex: "-1" }).children(PANEL_TITLE),
									h.button
										.class("btn btn-soft sp-questions-close")
										.attr("type", "button")
										.on("click", QuestionsMessage.ClickedClose())
										.children("Close"),
								),
							h.p
								.class("sp-questions-note")
								.children(
									"For grown-ups. Your child can keep playing. Ask one question at a time and wait.",
								),
							QuestionList(h, questions),
						),
			)
	},
})

// ---------------------------------------------------------------- the passage

export const READING_TITLE = "Read it again"
const READING_ID = "sp-reading-panel"
const READING_TITLE_ID = "sp-reading-title"

const ReadingRef = Html.ref("ReadingPanel.title", "h2")

/**
 * The passage the lesson's questions are about, for the child to look back at. It opens over the
 * screen the way "Questions for you" does and stays open from one screen to the next.
 */
export const ReadingPanel = Html.component({
	name: "ReadingPanel",
	props: Schema.Struct({ text: Schema.String }),
	model: Schema.Struct({ open: Schema.Boolean, asked: Schema.Finite }),
	message: QuestionsMessage,
}).make({
	init: () => ({ open: false, asked: 0 }),
	update: {
		ClickedToggle: ($) =>
			$.model.open
				? $.evolve({ asked: (n) => n + 1 })
				: $.evolve({ open: true }).run(
						HtmlCommand.focus(ReadingRef, () => QuestionsMessage.Noted()),
					),
		ClickedClose: ($) => ($.model.open ? $.evolve({ asked: (n) => n + 1 }) : $.model),
		Refocused: ($, { asked }) => (asked === $.model.asked ? $.evolve({ open: false }) : $.model),
		Noted: ($) => $.model,
	},
	view: (h, model) =>
		h.span.class("sp-questions").children(
			h.span
				.class("sp-questions-toggle-wrap")
				.onMount(
					FocusToggle({ asked: model.asked }).pipe(
						Mount.map((asked) => QuestionsMessage.Refocused({ asked })),
					),
				)
				.children(
					h.button
						.class("btn btn-soft sp-questions-toggle")
						.attrs({
							type: "button",
							"aria-expanded": model.open ? "true" : "false",
							"aria-controls": model.open ? READING_ID : undefined,
						})
						.on("click", QuestionsMessage.ClickedToggle())
						.children(h.span.attr("aria-hidden", "true").children("📖"), ` ${READING_TITLE}`),
				),
			model.open &&
				h.aside
					.class("sp-questions-panel sp-reading-panel")
					.attrs({ id: READING_ID, "aria-labelledby": READING_TITLE_ID })
					.on(
						"keydown",
						({ key }) => (key === "Escape" ? QuestionsMessage.ClickedClose() : undefined),
						{ preventDefault: true },
					)
					.children(
						h.div
							.class("sp-questions-head")
							.children(
								h.h2
									.ref(ReadingRef)
									.attrs({ id: READING_TITLE_ID, tabindex: "-1" })
									.children(READING_TITLE),
								h.button
									.class("btn btn-soft sp-questions-close")
									.attr("type", "button")
									.on("click", QuestionsMessage.ClickedClose())
									.children("Close"),
							),
						Markdown(h, h.props.text, 3),
					),
		),
})

// ---------------------------------------------------------------- the look back

const SelfAnswerSchema = Schema.Literals(["yes", "not-yet"])
const SelfKeySchema = Schema.Literals(["asked", "waited", "explained"])

const SelfCheckMessage = UiSchema.TaggedEnum({
	Answered: { key: SelfKeySchema, value: SelfAnswerSchema },
	ClickedSave: {},
	ClickedNotNow: {},
	Noted: {},
})

const DoneRef = Html.ref("SelfCheck.done", "p")

export const SelfCheckCard = Html.component({
	name: "SelfCheckCard",
	props: Schema.Struct({ lesson: Schema.String, day: Schema.String }),
	model: Schema.Struct({
		answers: Schema.Array(Schema.Tuple([SelfKeySchema, SelfAnswerSchema])),
		closed: Schema.NullOr(Schema.Literals(["saved", "skipped"])),
	}),
	message: SelfCheckMessage,
}).make({
	init: () => ({ answers: [], closed: null }),
	update: {
		Answered: ($, { key, value }) =>
			$.evolve({
				answers: (a) => [...a.filter(([k]) => k !== key), [key, value] as const],
			}),
		ClickedSave: ($) => {
			const focus = HtmlCommand.focus(DoneRef, () => SelfCheckMessage.Noted())
			if ($.model.answers.length === 0) return $.evolve({ closed: "skipped" }).run(focus)
			return $.evolve({ closed: "saved" }).run(
				AddSelfCheck.set({
					day: $.props.day,
					lesson: $.props.lesson,
					answers: Object.fromEntries($.model.answers),
				}),
				focus,
			)
		},
		ClickedNotNow: ($) =>
			$.evolve({ closed: "skipped" }).run(
				HtmlCommand.focus(DoneRef, () => SelfCheckMessage.Noted()),
			),
		Noted: ($) => $.model,
	},
	view: (h, model) => {
		const answers = new Map(model.answers)
		if (model.closed) {
			const tip = SELF_CHECK_QUESTIONS.find((q) => answers.get(q.key) === "not-yet")?.tip
			return h.p
				.ref(DoneRef)
				.class("adult-strip self-check-done")
				.attrs({ "data-adult": "", role: "status", tabindex: "-1" })
				.children(
					model.closed === "saved"
						? `Saved. ${tip ?? "Thank you for looking back."}`
						: "No problem. You can turn this card off in Settings.",
				)
		}
		return h.section
			.class("adult-strip self-check")
			.attrs({ "data-adult": "", "aria-labelledby": "self-check-title" })
			.children(
				h.h2
					.class("self-check-title")
					.attr("id", "self-check-title")
					.children("For grown-ups: a quick look back"),
				h.p.class("self-check-note").children("Just for you. Nothing is scored."),
				SELF_CHECK_QUESTIONS.map((q) =>
					h.fieldset
						.key(q.key)
						.class("self-check-q")
						.children(
							h.legend.children(q.question),
							(["yes", "not-yet"] as const).map((value) =>
								h.label.key(value).children(
									h.input
										.attrs({ type: "radio", name: `self-check-${q.key}` })
										.checked(answers.get(q.key) === value)
										.on("change", SelfCheckMessage.Answered({ key: q.key, value })),
									value === "yes" ? " Yes" : " Not this time",
								),
							),
						),
				),
				h.div
					.class("self-check-actions")
					.children(
						h.button
							.class("btn btn-soft")
							.attr("type", "button")
							.on("click", SelfCheckMessage.ClickedSave())
							.children("Save"),
						h.button
							.class("btn btn-soft")
							.attr("type", "button")
							.on("click", SelfCheckMessage.ClickedNotNow())
							.children("Not now"),
					),
			)
	},
})
