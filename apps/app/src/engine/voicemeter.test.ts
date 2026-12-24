import { describe, expect, test } from "bun:test"
import type { Screen } from "@playhouse/curriculum"
import {
	DEFAULT_METER,
	describeState,
	describeTry,
	displayHeight,
	isBlendPractice,
	newMeter,
	onThreshold,
	rms,
	stepMeter,
	tries,
} from "./voicemeter"
import { canMeasure, openMicLevel, type AnalyserLike, type AudioEnv } from "./voicelevel"
import { RecordError } from "./recorder"

const FRAME = 50
/** `ms` of one level, as a stream of frames. */
const hold = (level: number, ms: number) =>
	Array.from({ length: Math.round(ms / FRAME) }, () => level)
const QUIET = 0.004
const VOICE = 0.12

describe("loudness of one slice", () => {
	test("rms", () => {
		expect(rms([])).toBe(0)
		expect(rms(new Float32Array(64))).toBe(0)
		expect(rms([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5)
		const sine = Array.from({ length: 1000 }, (_, i) => Math.sin((i / 1000) * Math.PI * 20))
		expect(rms(sine)).toBeCloseTo(Math.SQRT1_2, 2)
	})

	test("display height is 0 to 1, and a quiet voice still shows", () => {
		expect(displayHeight(0)).toBe(0)
		expect(displayHeight(Number.NaN)).toBe(0)
		expect(displayHeight(-1)).toBe(0)
		expect(displayHeight(5)).toBe(1)
		expect(displayHeight(0.03)).toBeGreaterThan(0.3)
	})
})

describe("gap detection", () => {
	test('one smooth "mmmaaannn" is one try with no gaps', () => {
		const t = tries([...hold(QUIET, 500), ...hold(VOICE, 1500), ...hold(QUIET, 1000)], FRAME)
		expect(t).toHaveLength(1)
		expect(t[0]!.gaps).toBe(0)
		expect(t[0]!.voicedMs).toBeGreaterThanOrEqual(1400)
	})

	test('"mmm... aaa... nnn" with the voice stopping between sounds counts two gaps', () => {
		const t = tries(
			[
				...hold(VOICE, 400),
				...hold(QUIET, 300),
				...hold(VOICE, 400),
				...hold(QUIET, 300),
				...hold(VOICE, 400),
				...hold(QUIET, 1000),
			],
			FRAME,
		)
		expect(t).toEqual([expect.objectContaining({ gaps: 2 })])
	})

	test("a short dip (a stop sound, a breath of quiet) is not a gap", () => {
		const t = tries(
			[...hold(VOICE, 400), ...hold(QUIET, 100), ...hold(VOICE, 400), ...hold(QUIET, 1000)],
			FRAME,
		)
		expect(t[0]!.gaps).toBe(0)
	})

	test("a softer stretch between louder sounds stays on (hysteresis)", () => {
		const soft = onThreshold(newMeter()) * 0.8 // under "on", over "off"
		const t = tries(
			[...hold(VOICE, 300), ...hold(soft, 600), ...hold(VOICE, 300), ...hold(QUIET, 1000)],
			FRAME,
		)
		expect(t[0]!.gaps).toBe(0)
	})

	test("a pause longer than the end time is two tries, not a gap", () => {
		const t = tries(
			[...hold(VOICE, 500), ...hold(QUIET, 1200), ...hold(VOICE, 500), ...hold(QUIET, 1200)],
			FRAME,
		)
		expect(t).toEqual([
			{ voicedMs: 500, gaps: 0 },
			{ voicedMs: 500, gaps: 0 },
		])
	})

	test("a cough or a tap on the table is let go without a word", () => {
		expect(tries([...hold(VOICE, 100), ...hold(QUIET, 1200)], FRAME)).toEqual([])
	})

	test("a hum in the room raises the bar, so it doesn't read as voice", () => {
		const hum = 0.02 // under the default "on" level, but a real voice should still be well above it
		let m = newMeter()
		// A quiet start, so the room's level is learned from below.
		for (const l of hold(0.001, 200)) m = stepMeter(m, l, FRAME).meter
		expect(m.state).toBe("listening")
		// The hum creeps up slowly (the floor learns it), never jumping on.
		for (let i = 1; i <= 40; i++) m = stepMeter(m, (hum * i) / 40, FRAME).meter
		for (const l of hold(hum, 4000)) m = stepMeter(m, l, FRAME).meter
		expect(m.floor).toBeGreaterThan(0.015)
		expect(onThreshold(m)).toBeGreaterThan(hum)
		expect(m.state).toBe("listening")
		// A real voice still gets through.
		m = stepMeter(m, 0.2, FRAME).meter
		expect(m.state).toBe("on")
	})

	test("a loud hum that never stops becomes the room's level, not an endless try", () => {
		let m = newMeter()
		for (const l of hold(0.08, DEFAULT_METER.maxTryMs + 200)) m = stepMeter(m, l, FRAME).meter
		expect(m.state).toBe("listening")
		expect(onThreshold(m)).toBeGreaterThan(0.08)
		expect(tries(hold(0.08, 12000), FRAME)).toEqual([])
	})

	test("states: listening, on, then gap after the gap time, then listening at the end", () => {
		let m = newMeter()
		expect(m.state).toBe("listening")
		m = stepMeter(m, VOICE, FRAME).meter
		expect(m.state).toBe("on")
		m = stepMeter(m, QUIET, 100).meter
		expect(m.state).toBe("on") // not yet a gap
		m = stepMeter(m, QUIET, 100).meter
		expect(m.state).toBe("gap")
		for (const l of hold(QUIET, DEFAULT_METER.endMs)) m = stepMeter(m, l, FRAME).meter
		expect(m.state).toBe("listening")
	})

	test("pure: the meter passed in is not changed, odd levels and slow frames are safe", () => {
		const m = newMeter()
		const copy = { ...m }
		stepMeter(m, VOICE, FRAME)
		expect(m).toEqual(copy)
		expect(stepMeter(m, Number.NaN, FRAME).meter.state).toBe("listening")
		expect(stepMeter(m, -3, FRAME).meter.state).toBe("listening")
		// A background tab's 5 second frame is not one long gap that ends the try.
		const on = stepMeter(stepMeter(m, VOICE, FRAME).meter, VOICE, FRAME).meter
		expect(stepMeter(on, QUIET, 5000).meter.state).toBe("gap")
	})
})

describe("which screens show the meter", () => {
	const sa = (say: string): Screen => ({ type: "say-aloud", say })
	const rw = (say: string): Screen => ({ type: "read-word", say, word: "cat" })

	test("every blend screen, and speaking or reading screens that ask for blending", () => {
		expect(
			isBlendPractice({
				type: "blend",
				say: "Put the sounds together.",
				parts: ["c", "a", "t"],
				options: [{ picture: "cat" }, { picture: "dog" }],
				answer: 0,
			}),
		).toBe(true)
		expect(isBlendPractice(rw("Read the word. Say each sound, then slide. Tap its picture."))).toBe(
			true,
		)
		expect(isBlendPractice(rw("Read the word sound by sound. Then tap its picture."))).toBe(true)
		expect(
			isBlendPractice(rw("Find the vowel first. Say it. Blend the word. Tap the picture.")),
		).toBe(true)
		expect(
			isBlendPractice(
				sa("Stretch your favorite word slowly, like a rubber band, so you can hear every sound."),
			),
		).toBe(true)
		expect(isBlendPractice(sa("Say 'fun' slowly like a snail. How many sounds?"))).toBe(true)
	})

	test("not where stopping between sounds is the point, nor anything else", () => {
		expect(
			isBlendPractice(sa("Be a robot! Say each sound in the word. Robot-talk the word 'map'.")),
		).toBe(false)
		expect(
			isBlendPractice(
				sa("Talk like Slow Snail. Say the first sound, then the ending. Say 'cat' in two parts."),
			),
		).toBe(false)
		expect(isBlendPractice(sa("Stretch this sentence: The cat sat. Where did the cat sit?"))).toBe(
			false,
		)
		expect(
			isBlendPractice(sa("Listen: 3 kids are on the slide and 2 more come. Tell the story back.")),
		).toBe(false)
		expect(isBlendPractice(sa("Say a word that rhymes with bed."))).toBe(false)
		expect(
			isBlendPractice({
				type: "choose",
				say: "Blend it?",
				options: [{ picture: "cat" }],
				answer: 0,
			}),
		).toBe(false)
	})
})

describe("words", () => {
	test("gentle, no score, no em dashes", () => {
		const all = [
			describeState("listening"),
			describeState("on"),
			describeState("gap"),
			describeTry({ voicedMs: 900, gaps: 0 }),
			describeTry({ voicedMs: 900, gaps: 3 }),
		]
		expect(describeState("on")).toBe("Voice on")
		expect(describeState("gap")).toBe("Little gap")
		for (const s of all) {
			expect(s).not.toMatch(/—|score|wrong|fail|\d/i)
		}
	})
})

// ---------------------------------------------------------------- the microphone side, with fakes

function fakeEnv(opts: { deny?: string; ctxThrows?: boolean; samples?: number[] } = {}) {
	const log: string[] = []
	const track = { stop: () => log.push("track.stop") }
	const stream = { getTracks: () => [track] } as unknown as MediaStream
	const analyser: AnalyserLike = {
		fftSize: 2048,
		getFloatTimeDomainData: (out) => {
			log.push("read")
			out.fill(0)
			;(opts.samples ?? []).forEach((v, i) => (out[i] = v))
		},
	}
	const env: AudioEnv = {
		getUserMedia: async (c) => {
			log.push(`getUserMedia ${JSON.stringify(c)}`)
			if (opts.deny) throw Object.assign(new Error("no"), { name: opts.deny })
			return stream
		},
		createContext: () => {
			if (opts.ctxThrows) throw new Error("no audio")
			return {
				state: "suspended",
				resume: async () => void log.push("resume"),
				close: async () => void log.push("ctx.close"),
				createAnalyser: () => analyser,
				createMediaStreamSource: () => ({
					connect: (n) => log.push(n === analyser ? "connect analyser" : "connect other"),
					disconnect: () => log.push("disconnect"),
				}),
			}
		},
	}
	return { env, log, analyser }
}

describe("the microphone level", () => {
	test("can't measure without getUserMedia and Web Audio", async () => {
		expect(canMeasure({})).toBe(false)
		expect(canMeasure(fakeEnv().env)).toBe(true)
		await expect(openMicLevel({})).rejects.toEqual(new RecordError("unsupported"))
	})

	test("a no from the browser, or no microphone, says so and leaves nothing on", async () => {
		const denied = fakeEnv({ deny: "NotAllowedError" })
		await expect(openMicLevel(denied.env)).rejects.toMatchObject({ problem: "denied" })
		const none = fakeEnv({ deny: "NotFoundError" })
		await expect(openMicLevel(none.env)).rejects.toMatchObject({ problem: "no-mic" })
	})

	test("Web Audio failing lets the microphone go", async () => {
		const f = fakeEnv({ ctxThrows: true })
		await expect(openMicLevel(f.env)).rejects.toMatchObject({ problem: "unsupported" })
		expect(f.log).toContain("track.stop")
	})

	test("measures loudness only, into the analyser only, and stop lets everything go once", async () => {
		const f = fakeEnv({ samples: [0.5, -0.5, 0.5, -0.5] })
		const src = await openMicLevel(f.env)
		expect(f.log).toContain("connect analyser")
		expect(f.log).not.toContain("connect other")
		expect(f.log).toContain("resume")
		expect(f.analyser.fftSize).toBe(1024)
		expect(src.read()).toBeCloseTo(Math.sqrt(1 / 1024), 5)
		src.stop()
		src.stop()
		expect(f.log.filter((l) => l === "track.stop")).toHaveLength(1)
		expect(f.log.filter((l) => l === "disconnect")).toHaveLength(1)
		await Promise.resolve()
		expect(f.log).toContain("ctx.close")
		const reads = f.log.filter((l) => l === "read").length
		expect(src.read()).toBe(0)
		expect(f.log.filter((l) => l === "read")).toHaveLength(reads)
	})
})
