/** Cheerful little sounds made on the fly with WebAudio (no audio files, no network). */

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
	if (typeof window === "undefined") return null
	const Ctor =
		window.AudioContext ??
		(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
	if (!Ctor) return null
	ctx ??= new Ctor()
	if (ctx.state === "suspended") void ctx.resume()
	return ctx
}

function tone(
	freq: number,
	start: number,
	dur: number,
	vol = 0.18,
	type: OscillatorType = "sine",
): void {
	const a = audio()
	if (!a) return
	const t = a.currentTime + start
	const osc = a.createOscillator()
	const gain = a.createGain()
	osc.type = type
	osc.frequency.setValueAtTime(freq, t)
	gain.gain.setValueAtTime(0.0001, t)
	gain.gain.exponentialRampToValueAtTime(vol, t + 0.02)
	gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
	osc.connect(gain).connect(a.destination)
	osc.start(t)
	osc.stop(t + dur + 0.05)
}

/** A rising three-note chime for a right answer. */
export function playYay(): void {
	tone(523.25, 0, 0.18, 0.16, "triangle")
	tone(659.25, 0.1, 0.18, 0.16, "triangle")
	tone(783.99, 0.2, 0.32, 0.18, "triangle")
}

/** A short pop when counting objects. */
export function playPop(step = 0): void {
	tone(440 + step * 40, 0, 0.1, 0.1, "sine")
}

/** Call from a tap so mobile browsers allow audio. */
export function unlockAudio(): void {
	audio()
}
