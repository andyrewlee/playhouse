/**
 * The microphone side of the "keep your voice on" meter (engine/voicemeter.ts). It measures how
 * loud the sound is, live, with a Web Audio AnalyserNode, and nothing else: no recorder, nothing
 * kept, nothing sent, and the analyser is not connected to the speakers. The microphone is asked
 * for only when the grown-up taps to start, and `stop` lets it go at once.
 */
import { problemOf, RecordError } from "./recorder"
import { rms } from "./voicemeter"

/** A live loudness reading. `read` gives the level now (0 to about 0.5); `stop` turns the microphone off. */
export interface LevelSource {
	read: () => number
	stop: () => void
}

/** Just the parts of an AnalyserNode the meter uses (tests pass a fake). */
export interface AnalyserLike {
	fftSize: number
	getFloatTimeDomainData: (out: Float32Array<ArrayBuffer>) => void
}

interface ContextLike {
	state?: string
	resume?: () => Promise<void>
	close: () => Promise<void>
	createMediaStreamSource: (s: MediaStream) => {
		connect: (n: AnalyserLike) => unknown
		disconnect: () => void
	}
	createAnalyser: () => AnalyserLike
}

/** What the browser gives us; tests pass fakes. */
export interface AudioEnv {
	getUserMedia?: ((c: MediaStreamConstraints) => Promise<MediaStream>) | undefined
	createContext?: (() => ContextLike) | undefined
}

export function browserAudioEnv(): AudioEnv {
	if (typeof navigator === "undefined" || typeof window === "undefined") return {}
	const md = navigator.mediaDevices
	const w = window as unknown as {
		AudioContext?: new () => ContextLike
		webkitAudioContext?: new () => ContextLike
	}
	const Ctx = w.AudioContext ?? w.webkitAudioContext
	return {
		getUserMedia: typeof md?.getUserMedia === "function" ? (c) => md.getUserMedia(c) : undefined,
		createContext: Ctx ? () => new Ctx() : undefined,
	}
}

/** Whether this browser could show the meter at all (it may still have no microphone, or say no). */
export function canMeasure(env: AudioEnv = browserAudioEnv()): boolean {
	return typeof env.getUserMedia === "function" && typeof env.createContext === "function"
}

/**
 * Turns the microphone on and starts measuring. Rejects with a RecordError ("unsupported",
 * "denied", "no-mic" or "failed") and leaves the microphone off when it can't.
 */
export async function openMicLevel(env: AudioEnv = browserAudioEnv()): Promise<LevelSource> {
	if (!env.getUserMedia || !env.createContext) throw new RecordError("unsupported")
	let stream: MediaStream
	try {
		stream = await env.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
	} catch (e) {
		throw new RecordError(problemOf(e))
	}
	const release = () => stream.getTracks().forEach((t) => t.stop())
	let ctx: ContextLike
	let source: ReturnType<ContextLike["createMediaStreamSource"]>
	let analyser: AnalyserLike
	try {
		ctx = env.createContext()
		source = ctx.createMediaStreamSource(stream)
		analyser = ctx.createAnalyser()
		analyser.fftSize = 1024
		// Into the analyser only, never to the speakers, so the child doesn't hear an echo.
		source.connect(analyser)
		if (ctx.state === "suspended") await ctx.resume?.()
	} catch {
		release()
		throw new RecordError("unsupported")
	}
	const buf = new Float32Array(analyser.fftSize)
	let stopped = false
	return {
		read: () => {
			if (stopped) return 0
			analyser.getFloatTimeDomainData(buf)
			return rms(buf)
		},
		stop: () => {
			if (stopped) return
			stopped = true
			release()
			try {
				source.disconnect()
			} catch {
				// already disconnected
			}
			void ctx.close().catch(() => {})
		},
	}
}
