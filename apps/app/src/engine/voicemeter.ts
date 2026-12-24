/**
 * "Keep your voice on" blending meter (after Mentava).
 *
 * While the child stretches the sounds of a word together ("mmmaaannn"), a line rises and falls
 * with how loud their voice is, so they can see it stay on between the sounds. This file is the
 * pure part: the loudness of one slice of sound, and gap detection over a stream of those levels.
 * The microphone side is in engine/voicelevel.ts.
 *
 * Nothing here records, keeps or sends sound: each level is a single number, used for the picture
 * and then dropped. Nothing is scored: the meter never logs a result and never blocks the lesson.
 */
import type { Screen } from "@playhouse/curriculum"

// ---------------------------------------------------------------- which screens

/**
 * Screens where the child says a word's sounds smoothly together: every blend screen, and the
 * speaking or reading screens whose prompt asks for blending ("then slide", "sound by sound",
 * "blend the word", "stretch your word", "slowly like a snail"). Robot talk and "say it in two
 * parts" are left out on purpose: there the child is meant to stop between the sounds.
 */
export function isBlendPractice(s: Screen): boolean {
	if (s.type === "blend") return true
	if (s.type !== "say-aloud" && s.type !== "read-word") return false
	const say = s.say
	if (/\brobot|\bin two parts\b/i.test(say)) return false
	return (
		/\bblend\b/i.test(say) ||
		/\bthen slide\b|\bslide the sounds\b|\bsounds together\b/i.test(say) ||
		/\bsound by sound\b/i.test(say) ||
		/\bstretch (?:your |the |this |a )?(?:\w+ )?word\b/i.test(say) ||
		/\bslowly,? like a (?:snail|rubber band)\b/i.test(say)
	)
}

// ---------------------------------------------------------------- loudness of one slice

/** Root mean square of one slice of samples (-1 to 1): 0 is silence, a speaking voice is about 0.02 to 0.3. */
export function rms(samples: ArrayLike<number>): number {
	if (samples.length === 0) return 0
	let sum = 0
	for (let i = 0; i < samples.length; i++) {
		const x = samples[i]!
		sum += x * x
	}
	return Math.sqrt(sum / samples.length)
}

/** How tall to draw a level, 0 to 1. A square-root curve, so a quiet voice still shows. */
export function displayHeight(level: number, loud = 0.25): number {
	if (!(level > 0)) return 0
	return Math.min(1, Math.sqrt(level / loud))
}

// ---------------------------------------------------------------- gap detection

export interface MeterOptions {
	/** A level at or above this (and above the room's own hum) counts as voice. */
	onLevel: number
	/** Once on, the voice stays on until the level drops below this fraction of the "on" level (hysteresis). */
	offRatio: number
	/** The voice has to be counted on at this many times the room's quiet level, so a noisy room doesn't read as voice. */
	floorRatio: number
	/** Quiet shorter than this is a natural dip, not a gap (a stop sound like the c in cat closes briefly). */
	gapMs: number
	/** Quiet longer than this means the word has ended. */
	endMs: number
	/** A try shorter than this much voice (a cough, a tap on the table) is let go without a word. */
	minVoiceMs: number
	/** How fast the room's quiet level may rise, in ms for most of the way (it falls at once). */
	floorRiseMs: number
	/** Nobody blends one word for this long: a "voice" that never stops is the room, so it becomes the new quiet level. */
	maxTryMs: number
}

export const DEFAULT_METER: MeterOptions = {
	onLevel: 0.03,
	offRatio: 0.6,
	floorRatio: 2.5,
	gapMs: 150,
	endMs: 800,
	minVoiceMs: 250,
	floorRiseMs: 3000,
	maxTryMs: 10000,
}

/** listening: waiting for a voice. on: the voice is on. gap: it went quiet in the middle of a try. */
export type VoiceState = "listening" | "on" | "gap"

/** One finished try: how long the voice was on, and how many times it stopped in the middle. */
export interface TrySummary {
	voicedMs: number
	gaps: number
}

export interface Meter {
	state: VoiceState
	/** The room's quiet level, learned while nobody speaks. */
	floor: number
	/** Quiet so far, in ms, since the voice last dropped. */
	quietMs: number
	/** In the current try. */
	voicedMs: number
	gaps: number
}

export function newMeter(): Meter {
	return { state: "listening", floor: 0, quietMs: 0, voicedMs: 0, gaps: 0 }
}

/** The level that counts as voice, given what the room sounds like. */
export function onThreshold(m: Meter, o: MeterOptions = DEFAULT_METER): number {
	return Math.max(o.onLevel, m.floor * o.floorRatio)
}

/**
 * Takes the next level, `dtMs` after the one before. Returns the new meter and, when a try just
 * ended (quiet for `endMs` after enough voice), what happened in it. Pure: the meter is not changed.
 */
export function stepMeter(
	m: Meter,
	level: number,
	dtMs: number,
	o: MeterOptions = DEFAULT_METER,
): { meter: Meter; ended?: TrySummary } {
	const dt = Math.max(0, Math.min(dtMs, 250)) // a slow frame (a tab in the background) is not a long gap
	const on = onThreshold(m, o)
	const off = on * o.offRatio
	const lvl = Number.isFinite(level) && level > 0 ? level : 0

	if (m.state === "listening") {
		// The room's quiet level: falls at once, rises slowly, and is learned only while nobody speaks.
		const floor = lvl < m.floor ? lvl : m.floor + (lvl - m.floor) * Math.min(1, dt / o.floorRiseMs)
		if (lvl >= on)
			return { meter: { state: "on", floor: m.floor, quietMs: 0, voicedMs: dt, gaps: 0 } }
		return { meter: { ...m, floor, quietMs: m.quietMs + dt } }
	}

	if (lvl >= (m.state === "on" ? off : on)) {
		// Voice (back) on. Coming back after a real gap counts it; a short dip doesn't.
		const gaps = m.state === "gap" ? m.gaps + 1 : m.gaps
		if (m.voicedMs + dt > o.maxTryMs) return { meter: { ...newMeter(), floor: lvl } }
		return { meter: { ...m, state: "on", quietMs: 0, voicedMs: m.voicedMs + dt, gaps } }
	}

	const quietMs = m.quietMs + dt
	if (quietMs >= o.endMs) {
		const done: Meter = { state: "listening", floor: m.floor, quietMs, voicedMs: 0, gaps: 0 }
		if (m.voicedMs < o.minVoiceMs) return { meter: done }
		return { meter: done, ended: { voicedMs: m.voicedMs, gaps: m.gaps } }
	}
	return { meter: { ...m, state: quietMs >= o.gapMs ? "gap" : "on", quietMs } }
}

/** Runs a whole stream of levels, evenly spaced, and returns every try in it (for tests and tuning). */
export function tries(
	levels: readonly number[],
	frameMs: number,
	o: MeterOptions = DEFAULT_METER,
): TrySummary[] {
	let m = newMeter()
	const out: TrySummary[] = []
	for (const l of levels) {
		const r = stepMeter(m, l, frameMs, o)
		m = r.meter
		if (r.ended) out.push(r.ended)
	}
	return out
}

// ---------------------------------------------------------------- words

/** What the meter shows right now, in words, for screen readers and as the caption under the line. */
export function describeState(s: VoiceState): string {
	if (s === "on") return "Voice on"
	if (s === "gap") return "Little gap"
	return "Listening"
}

/** A gentle line after a try. Never a score: it names what the line did and gives the cue. */
export function describeTry(t: TrySummary): string {
	if (t.gaps === 0) return "Your voice stayed on the whole way."
	return "Your voice took a little rest. Try again and keep it humming from sound to sound."
}
