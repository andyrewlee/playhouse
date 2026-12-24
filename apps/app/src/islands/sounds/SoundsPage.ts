/**
 * "Record the letter sounds" in Effect UI: speech synthesis can't say a pure /m/ or /p/, so the
 * grown-up records each sound once. Blend and build-word tiles, and letter-sound prompts, then
 * play the grown-up's own voice. Clips stay on this device (engine/clips.ts): never uploaded or
 * sent anywhere. The microphone is asked for only when Record is pressed, and let go straight after.
 *
 * Elm style: the Model is which sounds are recorded, which one is recording or being saved, and
 * what went wrong. Everything that touches the microphone, the audio or the device's storage is
 * behind the LetterClips service, which the page's Commands use: RecordSound (a stream: started,
 * saving, then saved or what went wrong), StopRecording, PlaySound and DeleteSound. A Subscription
 * hears every clip saved or deleted, here or anywhere else in the app.
 */
import * as stylex from "@stylexjs/stylex"
import { Context, Effect, Layer, Queue, Schema, Stream } from "effect"
import { Command, Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { Button } from "@playhouse/uicontext/Button"
import { Callout } from "@playhouse/uicontext/Callout"
import { Progress } from "@playhouse/uicontext/Progress"
import { ps } from "../../components/parentStyles"
import {
	deleteClip,
	loadClips,
	onClipsChanged,
	playClip,
	recordedIds,
	saveClip,
} from "../../engine/clips"
import {
	problemOf,
	startRecording,
	trimSilence,
	type RecordProblem,
	type Recording,
} from "../../engine/recorder"
import { LETTER_SOUNDS, type LetterSound, type SoundGroup } from "../../engine/sounds"
import { sx } from "../sx"

/** Longest clip: one sound, held for a moment. */
export const MAX_CLIP_MS = 2000

const GROUPS: { id: SoundGroup; title: string }[] = [
	{ id: "short-vowel", title: "Short vowels" },
	{ id: "consonant", title: "Consonants" },
	{ id: "long-vowel", title: "Long vowels" },
	{ id: "digraph", title: "Two letters, one sound" },
]

const Problem = Schema.Literals(["unsupported", "denied", "no-mic", "failed", "storage"])
type Problem = typeof Problem.Type

export const PROBLEMS: Record<Problem, string> = {
	unsupported:
		"This browser can't record sound. The lessons work just the same: you say the sounds, and the grown-up card on each screen shows which ones. Recording works in recent versions of Chrome, Edge, Firefox and Safari.",
	denied:
		"The microphone is switched off for this app. To record, allow the microphone for this site in your browser's settings, then press Record again. The lessons work just the same in the meantime.",
	"no-mic":
		"No microphone was found. Plug one in, or try on a phone or tablet. The lessons work just the same without recordings.",
	failed: "That recording didn't work. Please press Record and try again.",
	storage:
		"This browser can't keep recordings on this device (private windows sometimes can't). The lessons work just the same: you say the sounds.",
}

export const SoundsPageProps = Schema.Struct({
	/** What stops recording before anything is pressed: no recording, or no place to keep clips. */
	problem: Schema.NullOr(Schema.Literals(["unsupported", "storage"])),
})

export const SoundsPageModel = Schema.Struct({
	/** The ids of the sounds recorded on this device. */
	recorded: Schema.Array(Schema.String),
	/** The sound recording now. */
	recording: Schema.NullOr(Schema.String),
	/** The sound being trimmed and saved. */
	saving: Schema.NullOr(Schema.String),
	problem: Schema.NullOr(Problem),
})

type SoundsPageModel = typeof SoundsPageModel.Type

export const SoundsPageMessage = UiSchema.TaggedEnum({
	ClickedRecord: { id: Schema.String },
	ClickedPlay: { id: Schema.String },
	ClickedDelete: { id: Schema.String },
	ClickedBack: {},
	StartedRecording: { id: Schema.String },
	SavingClip: { id: Schema.String },
	SavedClip: { id: Schema.String },
	FailedRecording: { problem: Problem },
	ChangedRecorded: { ids: Schema.Array(Schema.String) },
})

type SoundsPageMessage = typeof SoundsPageMessage.Type

/** Events for the host: open another page of the app. */
export const SoundsPageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

// ---------------------------------------------------------------- the device's microphone and clips

/** A recording under way: its clip once it stops, or what went wrong. */
export interface ClipRecording {
	readonly done: Effect.Effect<Blob, RecordProblem>
}

export interface LetterClipsShape {
	/** Turns the microphone on and starts recording, for at most `maxMs`. */
	readonly record: (maxMs: number) => Effect.Effect<ClipRecording, RecordProblem>
	/** Stops the recording under way early, if there is one. */
	readonly stop: Effect.Effect<void>
	/** Cuts the quiet from each end of a clip. */
	readonly trim: (clip: Blob) => Effect.Effect<Blob>
	/** Keeps a clip on this device. */
	readonly save: (id: string, clip: Blob) => Effect.Effect<void, "storage">
	readonly play: (id: string) => Effect.Effect<void>
	readonly remove: (id: string) => Effect.Effect<void>
	/** The recorded ids now, and again after every clip saved or deleted. */
	readonly recorded: Stream.Stream<ReadonlyArray<string>>
}

/** The microphone, the audio and the clip store on this device. */
export class LetterClips extends Context.Service<LetterClips, LetterClipsShape>()(
	"sounds/LetterClips",
) {}

/**
 * LetterClips on this device: engine/recorder.ts records and trims, engine/clips.ts keeps and
 * plays. Tests may swap how recording starts and how the quiet is cut.
 */
export const letterClipsLayer = (
	options: {
		readonly record?: ((maxMs: number) => Promise<Recording>) | undefined
		readonly trim?: ((clip: Blob) => Promise<Blob>) | undefined
	} = {},
) =>
	Layer.sync(LetterClips, () => {
		const record = options.record ?? startRecording
		const trim = options.trim ?? trimSilence
		let stopCurrent: (() => void) | null = null
		const fromPromise = <A>(run: () => Promise<A>) =>
			Effect.tryPromise({ try: run, catch: (e) => problemOf(e) })
		return {
			record: (maxMs) =>
				fromPromise(() => record(maxMs)).pipe(
					Effect.map((rec) => {
						stopCurrent = rec.stop
						return {
							done: fromPromise(() => rec.done).pipe(
								Effect.ensuring(Effect.sync(() => (stopCurrent = null))),
							),
						}
					}),
				),
			stop: Effect.sync(() => stopCurrent?.()),
			trim: (clip) => Effect.promise(() => trim(clip)),
			save: (id, clip) =>
				Effect.tryPromise({ try: () => saveClip(id, clip), catch: () => "storage" as const }),
			play: (id) => Effect.sync(() => void playClip(id)),
			remove: (id) => Effect.promise(() => deleteClip(id)),
			recorded: Stream.callback<ReadonlyArray<string>>((queue) =>
				Effect.acquireRelease(
					Effect.sync(() => {
						const send = () => Queue.offerUnsafe(queue, [...recordedIds()])
						send()
						void loadClips()
						return onClipsChanged(send)
					}),
					(off) => Effect.sync(off),
				),
			),
		}
	})

// ---------------------------------------------------------------- Commands

/**
 * Records one sound and keeps it: says when the microphone is on, when the clip is being saved,
 * and then that it was saved (and plays it back) or what went wrong.
 */
export class RecordSound extends Command.Service<RecordSound>()("sounds/RecordSound", {
	args: { id: Schema.String },
	success: SoundsPageMessage,
	stream: true,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clips = yield* LetterClips
			const failed = (problem: Problem) =>
				Effect.succeed(Stream.make(SoundsPageMessage.FailedRecording({ problem })))
			/** Trim, keep and play back the clip: saved, or the device can't keep it. */
			const keep = (id: string, clip: Blob) =>
				clips.trim(clip).pipe(
					Effect.flatMap((trimmed) => clips.save(id, trimmed)),
					// Play it back straight away, so the grown-up hears how it came out.
					Effect.flatMap(() => clips.play(id)),
					Effect.match({
						onSuccess: () => SoundsPageMessage.SavedClip({ id }),
						onFailure: (problem) => SoundsPageMessage.FailedRecording({ problem }),
					}),
				)
			return ({ id }) =>
				Stream.unwrap(
					clips.record(MAX_CLIP_MS).pipe(
						Effect.map((rec) =>
							Stream.concat(
								Stream.make(SoundsPageMessage.StartedRecording({ id })),
								Stream.unwrap(
									rec.done.pipe(
										Effect.map((clip) =>
											Stream.concat(
												Stream.make(SoundsPageMessage.SavingClip({ id })),
												Stream.fromEffect(keep(id, clip)),
											),
										),
										Effect.catch(failed),
									),
								),
							),
						),
						Effect.catch(failed),
					),
				)
		}),
	)
}

/** Stops the recording under way, which then saves what it has. */
export class StopRecording extends Command.Service<StopRecording>()("sounds/StopRecording") {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clips = yield* LetterClips
			return () => clips.stop
		}),
	)
}

export class PlaySound extends Command.Service<PlaySound>()("sounds/PlaySound", {
	args: { id: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clips = yield* LetterClips
			return ({ id }) => clips.play(id)
		}),
	)
}

export class DeleteSound extends Command.Service<DeleteSound>()("sounds/DeleteSound", {
	args: { id: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const clips = yield* LetterClips
			return ({ id }) => clips.remove(id)
		}),
	)
}

/** Every change to the recorded sounds, as a message. */
const recordedChanges = Stream.unwrap(
	Effect.gen(function* () {
		const clips = yield* LetterClips
		return clips.recorded.pipe(
			Stream.map((ids) => SoundsPageMessage.ChangedRecorded({ ids: [...ids] })),
		)
	}),
)

// ---------------------------------------------------------------- the page

const st = stylex.create({
	how: { listStyleType: "disc", paddingLeft: "1.5rem" },
	mt2: { marginTop: "0.5rem" },
	mt4: { marginTop: "1rem" },
	mt5: { marginTop: "1.25rem" },
	ml2: { marginLeft: "0.5rem" },
	list: { display: "grid", gap: "0.75rem", padding: 0, listStyle: "none" },
	row: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		justifyContent: "space-between",
		gap: "0.75rem",
	},
	text: { minWidth: 0, flexGrow: 1, flexShrink: 1, flexBasis: "15rem" },
	large: { fontSize: "1.125rem", lineHeight: "calc(1.75 / 1.125)" },
	bold: { fontWeight: 700 },
	buttons: { display: "flex", flexWrap: "wrap", gap: "0.5rem" },
})

export const SoundsPageNoDeps = Html.component({
	name: "SoundsPage",
	props: SoundsPageProps,
	model: SoundsPageModel,
	message: SoundsPageMessage,
	events: SoundsPageEvents,
}).make({
	init: ($) => ({ recorded: [], recording: null, saving: null, problem: $.props.problem }),
	update: {
		ClickedRecord: ($, { id }) => {
			const { recording, saving } = $.model
			if (recording === id) return $.run(StopRecording.make({}))
			if (recording !== null || saving !== null) return $.model
			return $.set({ ...$.model, problem: null }).run(RecordSound.make({ id }))
		},
		ClickedPlay: ($, { id }) => $.run(PlaySound.make({ id })),
		ClickedDelete: ($, { id }) => $.run(DeleteSound.make({ id })),
		ClickedBack: ($) => $.emit(SoundsPageEvents.RequestedPage({ path: "settings" })),
		StartedRecording: ($, { id }) => $.set({ ...$.model, recording: id }),
		SavingClip: ($, { id }) => $.set({ ...$.model, recording: null, saving: id }),
		SavedClip: ($) => $.set({ ...$.model, saving: null }),
		FailedRecording: ($, { problem }) =>
			$.set({ ...$.model, recording: null, saving: null, problem }),
		ChangedRecorded: ($, { ids }) => $.set({ ...$.model, recorded: ids }),
	},
	subscriptions: () => [Subscription.make("recorded", recordedChanges)],
	view: (h, model) => {
		const recorded = new Set(model.recorded)
		const count = LETTER_SOUNDS.filter((s) => recorded.has(s.id)).length
		return sx(h.div, undefined, ps.page).children(
			h.h1("Record the letter sounds"),
			h.p(
				`The app's voice can't say a pure letter sound: it says "puh" for /p/. Your voice can. Record each sound once, and the lessons play your recording when your child taps a sound or hears a letter-sound question.`,
			),
			sx(h.div, undefined, ps.card).children(
				h.p(h.b("How to say them")),
				sx(h.ul, undefined, st.how).children(
					h.li("Say just the sound, not the letter's name."),
					h.li("Hold the stretchy sounds, like mmm and sss."),
					h.li(`Keep the quick sounds tiny: /p/ is a puff of air, not "puh".`),
					h.li("Each recording stops by itself after 2 seconds. Press Stop to end it sooner."),
				),
				sx(h.p, undefined, st.mt2, ps.small, ps.muted).children(
					"Recordings stay on this device. They are never uploaded or sent anywhere. The microphone is used only while you record.",
				),
			),
			Progress(h, {
				key: "recorded",
				label: `${count} of ${LETTER_SOUNDS.length} recorded`,
				showValue: false,
				value: count,
				max: LETTER_SOUNDS.length,
				valueText: `${count} of ${LETTER_SOUNDS.length}`,
				style: st.mt5,
			}),
			model.problem !== null &&
				Callout(
					h,
					{ tone: model.problem === "failed" ? "warning" : "info", style: st.mt4 },
					PROBLEMS[model.problem],
				).attr("data-testid", "sounds-problem"),
			GROUPS.map((g) =>
				h.section
					.key(g.id)
					.attr("aria-labelledby", `sounds-${g.id}`)
					.children(
						h.h2.id(`sounds-${g.id}`).children(g.title),
						sx(h.ul, undefined, st.list).children(
							LETTER_SOUNDS.filter((s) => s.group === g.id).map((s) =>
								SoundRow(h, s, model, recorded.has(s.id)),
							),
						),
					),
			),
			sx(h.div, undefined, ps.actions).children(
				Button(h, { tone: "primary" })
					.on("click", SoundsPageMessage.ClickedBack())
					.children("Back to Settings"),
			),
		)
	},
})

/** One sound: its label, keyword and tip, and Record (or Stop), Play and Delete. */
function SoundRow(
	h: Html.H<SoundsPageMessage>,
	s: LetterSound,
	model: SoundsPageModel,
	has: boolean,
) {
	const now = model.recording === s.id
	const busy = model.recording !== null || model.saving !== null
	const blocked = model.problem === "unsupported" || model.problem === "storage"
	return sx(h.li, undefined, ps.card, st.row)
		.key(s.id)
		.attr("data-sound", s.id)
		.children(
			sx(h.div, undefined, st.text).children(
				sx(h.p, undefined, ps.m0, st.large).children(
					h.b(s.label),
					` as in ${s.keyword}`,
					has && sx(h.span, undefined, st.ml2, ps.small, ps.muted).children("Recorded"),
				),
				sx(h.p, undefined, ps.m0, ps.small, ps.muted).children(s.tip),
				now &&
					sx(h.p, undefined, ps.m0, st.bold)
						.attr("role", "status")
						.children(`Recording. Say ${s.label} now.`),
			),
			sx(h.div, undefined, st.buttons).children(
				Button(h, {
					size: "sm",
					tone: "primary",
					emphasis: !now && has ? "soft" : "solid",
				})
					.key("record")
					.attr(
						"aria-label",
						now
							? `Stop recording ${s.label}`
							: has
								? `Record ${s.label} again`
								: `Record ${s.label}`,
					)
					.disabled(blocked || (busy && !now) || model.saving !== null)
					.on("click", SoundsPageMessage.ClickedRecord({ id: s.id }))
					.children(now ? "Stop" : has ? "Re-record" : "Record"),
				has &&
					Button(h, { size: "sm", tone: "primary", emphasis: "soft" })
						.key("play")
						.attr("aria-label", `Play ${s.label}`)
						.on("click", SoundsPageMessage.ClickedPlay({ id: s.id }))
						.children("Play"),
				has &&
					Button(h, { size: "sm", tone: "danger" })
						.key("delete")
						.attr("aria-label", `Delete ${s.label}`)
						.disabled(busy)
						.on("click", SoundsPageMessage.ClickedDelete({ id: s.id }))
						.children("Delete"),
			),
		)
}

/** The page on this device's microphone and clip store; the host provides nothing else. */
export const soundsPage = (clips: Layer.Layer<LetterClips> = letterClipsLayer()) =>
	SoundsPageNoDeps.pipe(
		Component.provide(
			Layer.mergeAll(
				RecordSound.layer,
				StopRecording.layer,
				PlaySound.layer,
				DeleteSound.layer,
			).pipe(Layer.provideMerge(clips)),
		),
	)

export const SoundsPage = soundsPage()
