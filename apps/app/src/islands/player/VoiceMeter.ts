/**
 * "Keep your voice on" meter on blending screens. Off unless the
 * grown-up turns it on in Settings; even then the microphone is asked for only when they tap
 * "Show my voice". A line rises and falls with the child's voice, and a little chick stays up while
 * the voice is on and lands gently when it stops. Loudness only, live: nothing is recorded, kept or
 * sent, nothing is scored, and the lesson goes on the same with or without it.
 *
 * The microphone is held by a Subscription that runs only while the meter starts or is on, so it is
 * let go when the screen ends (the component goes), when the page is hidden, or on Stop: closing
 * the stream's scope stops the readings and the microphone, even one the browser is still asking for.
 * The microphone itself comes from the MicLevel service (tests give a fake).
 */
import * as stylex from "@stylexjs/stylex"
import { Cause, Context, Effect, Layer, Option, Queue, Schema, Stream } from "effect"
import { Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { problemOf, type RecordProblem } from "../../engine/recorder"
import { openMicLevel, type LevelSource } from "../../engine/voicelevel"
import {
	DEFAULT_METER,
	describeState,
	describeTry,
	displayHeight,
	newMeter,
	stepMeter,
	type Meter,
	type MeterOptions,
} from "../../engine/voicemeter"
import { sx } from "../sx"

/** How many readings the line shows (about two and a half seconds at the default rate). */
export const HISTORY = 48

/** Calls `fn` about every 50 ms until the returned function is called. */
export type Scheduler = (fn: () => void) => () => void
const everyFrame: Scheduler = (fn) => {
	const id = setInterval(fn, 50)
	return () => clearInterval(id)
}

/** Words for the grown-up when the meter can't start. The lesson always works without it. */
export const METER_PROBLEMS: Record<RecordProblem, string> = {
	unsupported: "This browser can't show the voice line. Blending works just the same without it.",
	denied:
		"The microphone is off for this app, so the voice line can't show. That's fine: listen for your child's voice staying on. To use it, allow the microphone for this site in the browser's settings, then try again.",
	"no-mic": "No microphone was found. The lesson works just the same without the voice line.",
	failed: "The voice line didn't start. You can try again, or carry on without it.",
}

/** Where the loudness comes from: the browser's microphone, or a fake in tests. */
export class MicLevel extends Context.Service<
	MicLevel,
	{
		readonly open: () => Promise<LevelSource>
		readonly schedule: Scheduler
		readonly clock: () => number
		readonly options: MeterOptions
	}
>()("player/MicLevel") {}

export const micLevelLayer = (
	options: {
		open?: (() => Promise<LevelSource>) | undefined
		schedule?: Scheduler | undefined
		clock?: (() => number) | undefined
		options?: MeterOptions | undefined
	} = {},
) =>
	Layer.succeed(MicLevel, {
		open: options.open ?? (() => openMicLevel()),
		schedule: options.schedule ?? everyFrame,
		clock: options.clock ?? (() => performance.now()),
		options: options.options ?? DEFAULT_METER,
	})

const ProblemSchema = Schema.Literals(["unsupported", "denied", "no-mic", "failed"])
const StateSchema = Schema.Literals(["listening", "on", "gap"])

const VoiceMeterMessage = UiSchema.TaggedEnum({
	ClickedStart: {},
	ClickedStop: {},
	Opened: {},
	Measured: { heights: Schema.Array(Schema.Finite), state: StateSchema, lastTry: Schema.String },
	Failed: { problem: ProblemSchema },
	PageHidden: {},
})
type VoiceMeterMessage = typeof VoiceMeterMessage.Type

/** The microphone, once the browser gives it; one that comes after the screen ended is let go. */
const openSource = (open: () => Promise<LevelSource>) =>
	Effect.callback<LevelSource, RecordProblem>((resume) => {
		// A browser that throws at once is handled as one that refuses.
		new Promise<LevelSource>((ok) => ok(open())).then(
			(src) => resume(Effect.succeed(src)),
			(e: unknown) => resume(Effect.fail(problemOf(e))),
		)
	})

/** The meter's readings while the microphone is open, then nothing; a failure becomes a message. */
const listen = Effect.gen(function* () {
	const mic = yield* MicLevel
	const src = yield* Effect.acquireRelease(openSource(mic.open), (s) => Effect.sync(() => s.stop()))
	const readings = Stream.callback<VoiceMeterMessage>((queue) =>
		Effect.acquireRelease(
			Effect.sync(() => {
				let meter: Meter = newMeter()
				let last = mic.clock()
				let heights: number[] = []
				let lastTry = ""
				return mic.schedule(() => {
					const now = mic.clock()
					const level = src.read()
					const r = stepMeter(meter, level, now - last, mic.options)
					last = now
					meter = r.meter
					if (r.ended) lastTry = describeTry(r.ended)
					heights = [...heights, displayHeight(level)].slice(-HISTORY)
					Queue.offerUnsafe(
						queue,
						VoiceMeterMessage.Measured({ heights, state: meter.state, lastTry }),
					)
				})
			}),
			(cancel) => Effect.sync(cancel),
		),
	)
	return Stream.concat(Stream.make(VoiceMeterMessage.Opened()), readings)
}).pipe(
	Stream.unwrap,
	Stream.catchCause((cause) =>
		Stream.make(
			VoiceMeterMessage.Failed({
				problem: Option.getOrElse(Cause.findErrorOption(cause), () => "failed" as const),
			}),
		),
	),
)

const hidden = () =>
	Stream.fromEventListener(document, "visibilitychange").pipe(
		Stream.filter(() => document.visibilityState === "hidden"),
		Stream.map(() => VoiceMeterMessage.PageHidden()),
	)

const styles = stylex.create({
	box: {
		marginInline: "auto",
		marginBlock: 8,
		width: "100%",
		maxWidth: 520,
		borderRadius: 16,
		borderWidth: 1,
		borderStyle: "dashed",
		borderColor: "var(--border)",
		backgroundColor: "rgb(255 255 255 / 0.8)",
		padding: 8,
	},
	stage: { position: "relative", height: 96, width: "100%" },
	svg: { height: "100%", width: "100%" },
	chick: { position: "absolute", right: 8, fontSize: 30, lineHeight: 1 },
	state: { textAlign: "center", fontSize: 16, margin: 0 },
	try: { textAlign: "center", fontSize: 14, color: "var(--muted-foreground, #6b6256)", margin: 0 },
	strip: { marginTop: 4 },
})

const VoiceMeterModel = Schema.Struct({
	phase: Schema.Literals(["idle", "starting", "on", "problem"]),
	problem: Schema.NullOr(ProblemSchema),
	heights: Schema.Array(Schema.Finite),
	state: StateSchema,
	lastTry: Schema.String,
	/** Counts starts, so each start opens the microphone afresh. */
	attempt: Schema.Finite,
})

export const VoiceMeter = Html.component({
	name: "VoiceMeter",
	props: Schema.Struct({ reduceMotion: Schema.Boolean }),
	model: VoiceMeterModel,
	message: VoiceMeterMessage,
}).make({
	init: () => ({
		phase: "idle" as const,
		problem: null,
		heights: [],
		state: "listening" as const,
		lastTry: "",
		attempt: 0,
	}),
	update: {
		ClickedStart: ($) =>
			$.model.phase === "starting" || $.model.phase === "on"
				? $.model
				: $.evolve({ phase: "starting", problem: null, attempt: (n) => n + 1 }),
		ClickedStop: ($) => $.evolve({ phase: "idle" }),
		Opened: ($) =>
			$.model.phase === "starting"
				? $.evolve({ phase: "on", heights: [], state: "listening", lastTry: "" })
				: $.model,
		Measured: ($, { heights, state, lastTry }) =>
			$.model.phase === "on" ? $.evolve({ heights, state, lastTry }) : $.model,
		Failed: ($, { problem }) =>
			$.model.phase === "starting" || $.model.phase === "on"
				? $.evolve({ phase: "problem", problem })
				: $.model,
		PageHidden: ($) => ($.model.phase === "on" ? $.evolve({ phase: "idle" }) : $.model),
	},
	subscriptions: ({ model }) =>
		model.phase === "starting" || model.phase === "on"
			? [
					Subscription.make("mic", model.attempt, () => listen),
					Subscription.make("hidden", model.attempt, hidden),
				]
			: [],
	view: (h, model) => {
		const { reduceMotion } = h.props
		if (model.phase === "on") {
			const heights = model.heights
			const points = heights
				.map((y, i) => `${((i + HISTORY - heights.length) / (HISTORY - 1)) * 100},${38 - y * 34}`)
				.join(" ")
			const up = model.state !== "listening" ? (heights.at(-1) ?? 0) : 0
			// Up while the voice is on, resting on the ground otherwise. With reduce motion it doesn't move.
			const chickY = reduceMotion ? 0 : model.state === "on" ? Math.max(0.25, up) : 0
			return sx(h.div, "voice-meter", styles.box)
				.attrs({ "data-testid": "voice-meter", "data-state": model.state })
				.children(
					sx(h.div, undefined, styles.stage)
						.attr("aria-hidden", "true")
						.children(
							sx(h.svg, undefined, styles.svg)
								.attrs({ viewBox: "0 0 100 40", preserveAspectRatio: "none" })
								.children(
									h.line.attrs({
										x1: "0",
										y1: "38",
										x2: "100",
										y2: "38",
										stroke: "#c9b9a6",
										"stroke-width": "0.8",
									}),
									heights.length > 1 &&
										h.polyline.attrs({
											points,
											fill: "none",
											stroke: "#6a8fd8",
											"stroke-width": "1.6",
											"stroke-linejoin": "round",
											"stroke-linecap": "round",
											"vector-effect": "non-scaling-stroke",
										}),
								),
							sx(h.span, undefined, styles.chick)
								.style({
									bottom: `${4 + chickY * 70}%`,
									transition: reduceMotion ? "none" : "bottom 180ms ease-out",
								})
								.children(model.state === "on" ? "🐥" : "🐣"),
						),
					sx(h.p, undefined, styles.state)
						.attrs({ role: "status", "aria-live": "polite", "data-testid": "voice-state" })
						.children(describeState(model.state)),
					model.lastTry !== "" &&
						sx(h.p, undefined, styles.try).attr("data-testid", "voice-try").children(model.lastTry),
					sx(h.p, "adult-strip", styles.strip)
						.attr("data-adult", "")
						.children(
							'For grown-ups: say "keep your voice on" and stretch the sounds together with your child. The line only shows loudness; you are the judge. ',
							h.button
								.class("btn btn-soft")
								.attr("type", "button")
								.on("click", VoiceMeterMessage.ClickedStop())
								.children("Stop the voice line"),
						),
				)
		}
		const problem = model.phase === "problem" ? model.problem : null
		return h.aside
			.class("adult-strip sp-why voice-meter-start")
			.attrs({ "data-adult": "", "aria-label": "For grown-ups: show your child's voice" })
			.children(
				problem !== null
					? h.span.attr("role", "status").children(`For grown-ups: ${METER_PROBLEMS[problem]}`)
					: h.span.children(
							"For grown-ups: show your child's voice as a moving line while they stretch the sounds together, so they can see it stay on. The microphone only measures how loud it is, live. Nothing is recorded, kept or sent.",
						),
				(problem === null || problem === "failed" || problem === "denied") &&
					h.button
						.class("btn btn-soft")
						.attr("type", "button")
						.disabled(model.phase === "starting")
						.on("click", VoiceMeterMessage.ClickedStart())
						.children(
							model.phase === "starting"
								? "Starting…"
								: problem !== null
									? "Try again"
									: "Show my voice",
						),
			)
	},
})
