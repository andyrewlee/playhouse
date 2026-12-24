/**
 * Records one short sound from the microphone, for the grown-up's letter-sound clips. The
 * microphone is asked for only when the grown-up presses Record, and is let go straight after.
 * Nothing is uploaded: the clip goes to engine/clips.ts, on this device.
 */

export type RecordProblem = "unsupported" | "denied" | "no-mic" | "failed"

export class RecordError extends Error {
	constructor(readonly problem: RecordProblem) {
		super(problem)
	}
}

/** Whether this browser can record at all (it may still have no microphone, or say no). */
export function canRecord(): boolean {
	return (
		typeof navigator !== "undefined" &&
		typeof navigator.mediaDevices?.getUserMedia === "function" &&
		typeof MediaRecorder !== "undefined"
	)
}

/** What went wrong, from the browser's error. */
export function problemOf(e: unknown): RecordProblem {
	if (e instanceof RecordError) return e.problem
	const name = (e as { name?: string } | null)?.name ?? ""
	if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError")
		return "denied"
	if (
		name === "NotFoundError" ||
		name === "DevicesNotFoundError" ||
		name === "OverconstrainedError" ||
		name === "NotReadableError"
	)
		return "no-mic"
	if (name === "NotSupportedError" || name === "TypeError") return "unsupported"
	return "failed"
}

export interface Recording {
	/** Resolves with the clip once recording stops. */
	done: Promise<Blob>
	/** Stops early (it also stops by itself after `maxMs`). */
	stop: () => void
}

/**
 * Starts recording. Resolves once the microphone is on (so the page can say "Recording"), and
 * rejects with a RecordError when the browser can't record, the grown-up says no, or there is
 * no microphone.
 */
export async function startRecording(maxMs = 2000): Promise<Recording> {
	if (!canRecord()) throw new RecordError("unsupported")
	let stream: MediaStream
	try {
		stream = await navigator.mediaDevices.getUserMedia({
			audio: { echoCancellation: true, noiseSuppression: true },
		})
	} catch (e) {
		throw new RecordError(problemOf(e))
	}
	const release = () => stream.getTracks().forEach((t) => t.stop())
	let rec: MediaRecorder
	try {
		rec = new MediaRecorder(stream)
	} catch {
		release()
		throw new RecordError("unsupported")
	}
	const chunks: Blob[] = []
	let timer: ReturnType<typeof setTimeout> | undefined
	const done = new Promise<Blob>((resolve, reject) => {
		rec.ondataavailable = (e) => {
			if (e.data && e.data.size > 0) chunks.push(e.data)
		}
		rec.onstop = () => {
			clearTimeout(timer)
			release()
			resolve(new Blob(chunks, { type: rec.mimeType || chunks[0]?.type || "audio/webm" }))
		}
		rec.onerror = () => {
			clearTimeout(timer)
			release()
			reject(new RecordError("failed"))
		}
	})
	const stop = () => {
		if (rec.state !== "inactive") rec.stop()
	}
	try {
		rec.start()
	} catch {
		release()
		throw new RecordError("failed")
	}
	timer = setTimeout(stop, maxMs)
	return { done, stop }
}

// ---------------------------------------------------------------- trimming the silence

/**
 * The first and last sample louder than `threshold`, padded a little so the sound isn't clipped.
 * Returns null when it is all quiet.
 */
export function trimBounds(
	samples: Float32Array,
	sampleRate: number,
	threshold = 0.02,
	padMs = 40,
): { start: number; end: number } | null {
	let first = -1
	let last = -1
	for (let i = 0; i < samples.length; i++) {
		if (Math.abs(samples[i]!) >= threshold) {
			if (first < 0) first = i
			last = i
		}
	}
	if (first < 0) return null
	const pad = Math.round((sampleRate * padMs) / 1000)
	return { start: Math.max(0, first - pad), end: Math.min(samples.length, last + pad + 1) }
}

/** 16-bit mono WAV, which every browser plays. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
	const buf = new ArrayBuffer(44 + samples.length * 2)
	const v = new DataView(buf)
	const text = (at: number, s: string) => {
		for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i))
	}
	text(0, "RIFF")
	v.setUint32(4, 36 + samples.length * 2, true)
	text(8, "WAVE")
	text(12, "fmt ")
	v.setUint32(16, 16, true)
	v.setUint16(20, 1, true) // PCM
	v.setUint16(22, 1, true) // mono
	v.setUint32(24, sampleRate, true)
	v.setUint32(28, sampleRate * 2, true)
	v.setUint16(32, 2, true)
	v.setUint16(34, 16, true)
	text(36, "data")
	v.setUint32(40, samples.length * 2, true)
	for (let i = 0; i < samples.length; i++) {
		const x = Math.max(-1, Math.min(1, samples[i]!))
		v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true)
	}
	return new Blob([buf], { type: "audio/wav" })
}

/**
 * Cuts the quiet before and after the sound, so a tap plays it at once. Where the browser can't
 * decode the clip, or it is all quiet, the clip is kept as it was.
 */
export async function trimSilence(clip: Blob): Promise<Blob> {
	if (typeof window === "undefined" || typeof clip.arrayBuffer !== "function") return clip
	try {
		let audio: AudioBuffer
		if (typeof window.OfflineAudioContext === "function") {
			audio = await new window.OfflineAudioContext(1, 1, 44100).decodeAudioData(
				await clip.arrayBuffer(),
			)
		} else if (typeof window.AudioContext === "function") {
			const ctx = new window.AudioContext()
			audio = await ctx.decodeAudioData(await clip.arrayBuffer())
			void ctx.close()
		} else return clip
		const samples = audio.getChannelData(0)
		const b = trimBounds(samples, audio.sampleRate)
		if (!b) return clip
		return encodeWav(samples.slice(b.start, b.end), audio.sampleRate)
	} catch {
		return clip
	}
}
