/** Thin wrapper around the browser's built-in speech synthesis. Nothing leaves the device. */
import { hasClip, playClip, stopClip } from "./clips"
import { speakableSounds, splitByClips } from "./sounds"

let preferred: SpeechSynthesisVoice | null = null

function synth(): SpeechSynthesis | null {
	return typeof window !== "undefined" && "speechSynthesis" in window
		? window.speechSynthesis
		: null
}

export function speechAvailable(): boolean {
	return synth() !== null
}

function chooseVoice(lang: string): SpeechSynthesisVoice | null {
	const s = synth()
	if (!s) return null
	const voices = s.getVoices()
	if (!voices.length) return null
	const local = voices.filter((v) => v.localService)
	const pool = local.length ? local : voices
	const base = lang.split("-")[0] ?? "en"
	return (
		pool.find(
			(v) => v.lang === lang && /female|samantha|karen|moira|tessa|google us/i.test(v.name),
		) ??
		pool.find((v) => v.lang === lang) ??
		pool.find((v) => v.lang.startsWith(base)) ??
		null
	)
}

export interface SpeakOptions {
	rate?: number
	pitch?: number
	lang?: string
	onEnd?: (() => void) | undefined
}

/** Bumped by every new line and every stop, so a line made of several parts stops cleanly. */
let turn = 0

function utterance(s: SpeechSynthesis, text: string, opts: SpeakOptions, onEnd?: () => void): void {
	// "/a/" style sound notation is rewritten so speech doesn't read the slashes or add "uh".
	const u = new SpeechSynthesisUtterance(speakableSounds(text))
	const lang = opts.lang ?? "en-US"
	if (!preferred || !preferred.lang.startsWith(lang.split("-")[0] ?? "en"))
		preferred = chooseVoice(lang)
	if (preferred) u.voice = preferred
	u.lang = lang
	u.rate = opts.rate ?? 0.9
	u.pitch = opts.pitch ?? 1.1
	if (onEnd) {
		u.onend = () => onEnd()
		u.onerror = () => onEnd()
	}
	s.speak(u)
}

/**
 * Says a line. Where the grown-up has recorded a sound (engine/clips.ts), its clip plays in place
 * of the "/m/" token, between the spoken words. With no recordings it is one utterance, as always.
 */
export function speak(text: string, opts: SpeakOptions = {}): void {
	const s = synth()
	const mine = ++turn
	stopClip()
	s?.cancel()
	const parts = splitByClips(text, hasClip)
	if (parts.length === 1 && "text" in parts[0]!) {
		if (!s) opts.onEnd?.()
		else utterance(s, text, opts, opts.onEnd)
		return
	}
	const run = (i: number) => {
		if (mine !== turn) return
		const part = parts[i]
		if (!part) {
			opts.onEnd?.()
			return
		}
		if ("clip" in part) {
			if (!playClip(part.clip, () => run(i + 1))) run(i + 1)
		} else if (s) utterance(s, part.text, opts, () => run(i + 1))
		else run(i + 1)
	}
	run(0)
}

export function stopSpeaking(): void {
	turn++
	stopClip()
	synth()?.cancel()
}

// Some browsers load voices late.
if (typeof window !== "undefined" && "speechSynthesis" in window) {
	window.speechSynthesis.onvoiceschanged = () => {
		preferred = null
	}
}
