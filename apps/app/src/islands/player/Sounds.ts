/**
 * The player's sounds: speech and sound effects through the child's Voice (islands/child), and the
 * grown-up's recorded letter sounds through LetterClips (islands/sounds). A recording is played on
 * the device only; nothing is uploaded.
 */
import { Effect, Layer, Schema, Stream } from "effect"
import { Command } from "effect/ui"
import { clipIdFor, soundTokens, withoutSoundTokens } from "../../engine/sounds"
import {
	PlayCue,
	SayLine,
	StopSpeaking,
	UnlockAudio,
	Voice,
	VoiceCommands,
} from "../child/LessonPlayerPage"
import { LetterClips, letterClipsLayer } from "../sounds/SoundsPage"

export { PlayCue, SayLine, StopSpeaking, UnlockAudio, Voice }

/** The recording for a sound or letter tile, when the grown-up has made one (engine/clips.ts). */
export const clipFor = (recorded: ReadonlyArray<string>, sound: string): string | undefined => {
	const id = clipIdFor(sound)
	return id && recorded.includes(id) ? id : undefined
}

/**
 * What speech says on a screen. On blend and build-word screens speech never voices separate
 * sounds; once the grown-up has recorded every sound in a line, the line plays their clips instead.
 */
export const voiced = (
	text: string,
	soundScreen: boolean,
	recorded: ReadonlyArray<string>,
): string => {
	if (!soundScreen) return text
	const tokens = soundTokens(text)
	return tokens.length > 0 && tokens.every((t) => clipFor(recorded, t))
		? text
		: withoutSoundTokens(text)
}

/** Plays the grown-up's recording of a sound, cutting off any speech. */
export class PlayClip extends Command.Service<PlayClip>()("player/PlayClip", {
	args: { id: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const voice = yield* Voice
			const clips = yield* LetterClips
			return ({ id }) => Effect.andThen(Effect.andThen(voice.unlock, voice.stop), clips.play(id))
		}),
	)
}

/** The recorded sounds now, and again after every change. */
export const recordedSounds = Stream.unwrap(
	Effect.gen(function* () {
		const clips = yield* LetterClips
		return clips.recorded
	}),
)

/** Stops speech when the player closes. */
export const hushOnClose = Stream.unwrap(
	Effect.gen(function* () {
		const voice = yield* Voice
		return Stream.never.pipe(Stream.ensuring(voice.stop))
	}),
)

/** The sound Commands with this device's voice and clips. */
export const PlayerSoundsLive = Layer.mergeAll(VoiceCommands, PlayClip.layer).pipe(
	Layer.provideMerge(Layer.mergeAll(Voice.layer, letterClipsLayer())),
)
