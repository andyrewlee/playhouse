/**
 * The engine on a page: a mount on the game's stage that turns touch, keys, buttons and the camera
 * into what the engine understands, steps it once a frame, and moves the things the page has drawn.
 *
 * The page draws what is there (`Snap`, sent when it changes, a few times a minute); this moves it
 * (sixty times a second). They meet in the elements' names: `data-thing`, `data-hero`, `data-hand`
 * follow the engine, and `data-act`, `data-move` are pressed. The things are real buttons, so
 * a keyboard, a switch or a screen reader plays too: pressing one gets it, wherever it is. While the
 * page has `data-paused` on the stage, nothing moves and nothing counts.
 */
import type { Move, PlaySpec } from "@playhouse/curriculum"
import { Effect, Queue, Schema, Stream } from "effect"
import { Mount } from "effect/ui"
import type { Visual } from "../engine/types"
import { Bodies, type Fit } from "./bodies"
import type { CameraTrouble } from "./camera"
import type { Board, Spot } from "./board"
import { HEIGHT, NUDGES, Play, type Hand, type Input, type PlayEvent } from "./engine"
import { biggestGroup, type Question } from "./questions"

/** A picture for the page to draw; the engine passes it through. */
const Drawn = Schema.Unknown as unknown as Schema.Codec<Visual>
const Named = { key: Schema.String, label: Schema.String, visual: Drawn }

/** A place to go to, and where the marker is on it. */
export interface BoardNow {
	readonly board: Board
	readonly spot: Spot
	readonly width: number
	/** The marker was just said to be there, and it wasn't. */
	readonly wrong: boolean
	/** The last hint: the place itself. */
	readonly lit: Spot | null
	/** The question has been answered. */
	readonly done: boolean
	/** What moves the marker by a step, and what says it is there: for a body, with the move for each. */
	readonly steps: readonly { readonly key: string; readonly move: Move | null }[]
}
/** What has been put on a scale, and what it said when it was weighed. */
export interface ScaleNow {
	readonly said: "light" | "heavy" | "level" | null
	readonly has: string
}

/** What is on the stage, apart from where. */
export const Snap = Schema.Struct({
	index: Schema.Finite,
	total: Schema.Finite,
	/** Whose turn it is, 0 or 1, and the questions the players have got right together. */
	player: Schema.Finite,
	stars: Schema.Finite,
	/** Asked before in this game, and missed. */
	again: Schema.Boolean,
	say: Schema.String,
	/** What the voice says for it. */
	aloud: Schema.String,
	show: Schema.NullOr(Drawn),
	aim: Schema.String,
	/** How far along it is, in words, or "". */
	tally: Schema.String,
	got: Schema.Finite,
	need: Schema.Finite,
	things: Schema.Array(
		Schema.Struct({
			...Named,
			wrong: Schema.Boolean,
			glow: Schema.Boolean,
			picked: Schema.Boolean,
		}),
	),
	/** Each box's place and size, as shares of the stage. */
	bins: Schema.Array(
		Schema.Struct({
			...Named,
			left: Schema.Finite,
			top: Schema.Finite,
			width: Schema.Finite,
			height: Schema.Finite,
		}),
	),
	/** How big their names are, as a share of the stage's height. */
	binWords: Schema.Finite,
	options: Schema.Array(
		Schema.Struct({
			...Named,
			move: Schema.String,
			wrong: Schema.Boolean,
			glow: Schema.Boolean,
		}),
	),
	/** How many are in the biggest group there is to get; 0 or 1 when there are no groups. */
	most: Schema.Finite,
	heroes: Schema.Array(Schema.Finite),
	board: Schema.NullOr(Schema.Unknown as unknown as Schema.Codec<BoardNow>),
	scale: Schema.NullOr(Schema.Unknown as unknown as Schema.Codec<ScaleNow>),
})
export type Snap = typeof Snap.Type

/** Something that happened, for the page to say or show. */
export type StageReport =
	| { readonly _tag: "Drew"; readonly snap: Snap }
	| { readonly _tag: "Happened"; readonly event: PlayEvent }
	/** With the camera: whether anybody is in the picture. */
	| { readonly _tag: "Saw"; readonly anybody: boolean }
	/** Before a camera game: how well the players can be seen. */
	| { readonly _tag: "Fitted"; readonly fit: Fit }
	/** The check is over, and the game begins. */
	| { readonly _tag: "Began" }
	/** The camera didn't start, or stopped. A game already going carries on by touch. */
	| { readonly _tag: "Trouble"; readonly trouble: CameraTrouble; readonly playing: boolean }
	/** Escape or P was pressed, or the page was left for another. */
	| { readonly _tag: "AskedPause"; readonly by: "key" | "leaving" }

function boardOf(play: Play): BoardNow | null {
	const { question } = play
	if (question?.aim !== "place") return null
	const flat = question.y !== undefined
	const usual = flat ? NUDGES : NUDGES.filter((key) => key !== "up" && key !== "down")
	return {
		board: question,
		spot: play.spot,
		width: play.width,
		wrong: play.isRefused,
		lit: play.lit ? play.goal : null,
		done: play.phase === "cheer",
		steps:
			play.you === "body"
				? play.options.map(({ key, move }) => ({ key, move }))
				: usual.map((key) => ({ key, move: null })),
	}
}

export const snapOf = (play: Play): Snap => {
	const { got, need } = play.progress
	return {
		index: play.index,
		total: play.total,
		player: play.player,
		stars: play.stars,
		again: play.again,
		say: play.question?.say ?? "",
		aloud: play.aloud,
		show: play.show ?? null,
		aim: play.question?.aim ?? "pick",
		tally: play.tally,
		got,
		need,
		things: play.things.map((thing) => ({
			key: thing.key,
			label: thing.item.label,
			visual: thing.item.visual,
			wrong: thing.wrong,
			glow: thing.glow,
			picked: thing.key === play.selected,
		})),
		bins: play.bins.map((bin) => ({
			key: bin.key,
			label: bin.item.label,
			visual: bin.item.visual,
			left: (bin.x - bin.w / 2) / play.width,
			top: (bin.y - bin.h / 2) / HEIGHT,
			width: bin.w / play.width,
			height: bin.h / HEIGHT,
		})),
		binWords: play.binWords / HEIGHT,
		options: play.options.map((option) => ({
			key: option.key,
			label: option.item.label,
			visual: option.item.visual,
			move: option.move,
			wrong: option.wrong,
			glow: option.glow,
		})),
		most: play.question ? biggestGroup(play.question) : 0,
		heroes: play.heroes.map((hero) => hero.player),
		board: boardOf(play),
		scale: play.question?.aim === "weigh" ? { said: play.weighed, has: play.onScale } : null,
	}
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
}
/** The moves a key stands for: the first of them that the question has. */
const KEY_MOVES: Readonly<Record<string, readonly Move[]>> = {
	ArrowLeft: ["left"],
	ArrowRight: ["right"],
	ArrowUp: ["jump", "hands-up", "march"],
	ArrowDown: ["squat", "clap", "freeze"],
}
/** At a place: the arrows move the marker, and Enter or the space bar says it is there. */
const STEP_KEYS: Readonly<Record<string, string>> = {
	ArrowLeft: "less",
	ArrowRight: "more",
	ArrowUp: "up",
	ArrowDown: "down",
	Enter: "here",
	" ": "here",
}
/** A look this old says nothing about where anybody is now. */
const STALE_SECONDS = 0.6
/** How long a place in front of the camera must be good, or not, before the check says so. */
const SURE_SECONDS = 0.7
const RAISED_SECONDS = 0.6
const TELL_AGAIN_SECONDS = 9
/** A game played by touch goes on this long after a touch, whoever the camera sees. */
const TOUCHED_SECONDS = 20

export const Stage = Mount.makeStream(
	"play/Stage",
	{
		args: {
			spec: Schema.Unknown as unknown as Schema.Codec<PlaySpec>,
			questions: Schema.Unknown as unknown as Schema.Codec<readonly Question[]>,
			/** The second player's questions, when two take turns. */
			second: Schema.NullOr(Schema.Unknown as unknown as Schema.Codec<readonly Question[]>),
			/** The second player is a grown-up, to race against. */
			versus: Schema.Boolean,
			seed: Schema.Finite,
			calm: Schema.Boolean,
			camera: Schema.Boolean,
			/** Played in a chair. */
			seated: Schema.Boolean,
			/** With the camera: the players have been checked already, in the game before. */
			checked: Schema.Boolean,
		},
	},
	(node: HTMLElement, { spec, questions, second, versus, seed, calm, camera, seated, checked }) =>
		Stream.callback<StageReport>(
			Effect.fnUntraced(function* (queue) {
				const send = (report: StageReport) => {
					Queue.offerUnsafe(queue, report)
				}
				const wide = () => {
					const box = node.getBoundingClientRect()
					return box.height > 0 ? Math.max(420, (HEIGHT * box.width) / box.height) : 1600
				}
				const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
				const play = new Play({
					spec,
					questions,
					second: second ?? undefined,
					versus,
					seed,
					width: wide(),
					tall: node.clientHeight || undefined,
					calm: calm || still,
					seated,
				})

				// ---- touch, mouse and keys
				type Finger = Hand & { at: number; done: boolean }
				const fingers = new Map<number, Finger>()
				const keys = new Set<string>()
				let aimed: { x: number; y: number } | null = null
				let jump = false
				let moves: Move[] = []
				const point = (e: PointerEvent) => {
					const box = node.getBoundingClientRect()
					return {
						x: ((e.clientX - box.left) / box.width) * play.width,
						y: ((e.clientY - box.top) / box.height) * HEIGHT,
					}
				}
				const named = (e: Event, name: string) =>
					(e.target as Element | null)?.closest?.(`[${name}]`)?.getAttribute(name) ?? null
				const press = (e: Event): boolean => {
					const step = named(e, "data-step")
					if (step !== null) {
						// the marker goes from where it is, not from where a finger was
						aimed = null
						play.act(step)
						return true
					}
					const move = named(e, "data-move")
					if (move === null) return false
					if (play.you === "hop") jump = true
					else moves.push(move as Move)
					return true
				}
				const paused = () => node.dataset["paused"] !== undefined
				const down = (e: PointerEvent) => {
					if (e.button > 0) return
					touched = performance.now() / 1000
					// a finger from the question before is no place in this one
					aimed = null
					// the button that skips the check, and those of the pause, are the page's to press
					if (!began || paused() || press(e)) return
					const at = point(e)
					aimed = at
					if (play.you === "hop") jump = true
					fingers.set(e.pointerId, {
						id: `p${e.pointerId}`,
						...at,
						speed: 0,
						by: "pointer",
						tap: true,
						at: e.timeStamp,
						done: false,
					})
					try {
						node.setPointerCapture?.(e.pointerId)
					} catch {
						// A synthetic pointer can't be captured; the game still works.
					}
				}
				const move = (e: PointerEvent) => {
					const at = point(e)
					// at a place, the way to the button is no way to go
					const hovers = e.pointerType === "mouse" && !play.placing
					if (hovers || fingers.has(e.pointerId)) aimed = at
					const had = fingers.get(e.pointerId)
					if (!had) return
					const ms = Math.max(4, e.timeStamp - had.at)
					fingers.set(e.pointerId, {
						...had,
						...at,
						speed: (Math.hypot(at.x - had.x, at.y - had.y) / ms) * 1000,
						at: e.timeStamp,
					})
				}
				// kept for one more frame, so a tap shorter than a frame still counts
				const up = (e: PointerEvent) => {
					const had = fingers.get(e.pointerId)
					if (had) had.done = true
				}
				/** Pressed without a pointer: a keyboard, a switch or a screen reader. */
				const click = (e: MouseEvent) => {
					const skipped = named(e, "data-begin") !== null
					if (skipped || e.detail === 0) touched = performance.now() / 1000
					if (skipped) return begin()
					if (e.detail !== 0 || paused()) return
					const key = named(e, "data-act")
					if (key !== null) play.act(key)
					else press(e)
				}
				/** The arrows go from thing to thing, and to the places once one is picked. */
				const choose = (step: number) => {
					const all = [...node.querySelectorAll<HTMLElement>("[data-act]")].filter(
						(el) => (el.dataset["act"]?.startsWith("bin:") ?? false) === (play.selected !== null),
					)
					const at = all.indexOf(document.activeElement as HTMLElement)
					const next = at < 0 ? (step > 0 ? 0 : all.length - 1) : at + step + all.length
					all[next % all.length]?.focus({ preventScroll: true })
				}
				const keydown = (e: KeyboardEvent) => {
					const typed = (e.target as Element | null)?.closest?.("input, textarea, select")
					if (!began || typed || e.metaKey || e.ctrlKey || e.altKey) return
					if (e.key === "Escape" || e.key === "p" || e.key === "P") {
						if (!e.repeat) send({ _tag: "AskedPause", by: "key" })
						return
					}
					if (paused()) return
					const onButton = (e.target as Element | null)?.closest?.("button") != null
					if (play.placing && play.you !== "body") {
						const step = STEP_KEYS[e.key]
						if (step === undefined || (onButton && (e.key === " " || e.key === "Enter"))) return
						// held down, it goes on, but nobody says "here" twice at once
						if (!(e.repeat && step === "here"))
							play.act(play.you === "hop" && e.key === "ArrowUp" ? "here" : step)
						aimed = null
						touched = performance.now() / 1000
						e.preventDefault()
						return
					}
					const jumps = e.key === "ArrowUp" || (e.key === " " && !onButton)
					if (play.you === "hop" && jumps) jump = true
					else if (play.you === "body" && e.key in KEY_MOVES && !e.repeat)
						moves.push(
							KEY_MOVES[e.key]!.find((each) =>
								play.options.some((option) => option.move === each),
							) ?? KEY_MOVES[e.key]![0]!,
						)
					else if ((play.you === "slide" || play.you === "steer") && e.key in ARROWS)
						keys.add(e.key)
					else if (play.you === "hands" && e.key in ARROWS)
						choose(ARROWS[e.key]![0] + ARROWS[e.key]![1])
					else return
					touched = performance.now() / 1000
					e.preventDefault()
				}
				const keyup = (e: KeyboardEvent) => {
					keys.delete(e.key)
				}

				// ---- the camera
				const leave = yield* Effect.abortSignal
				const bodies = new Bodies({ you: play.you, seated, two: second !== null })
				let seen: Input | null = null
				let seenAt = 0
				let anybody: boolean | null = null
				/** The camera stopped in the middle of a game, which goes on by touch. */
				let blind = false
				let touched = -Infinity
				let over = false

				// ---- the check before a camera game: can everybody be seen, and is somebody ready?
				let began = !camera
				let fit: Fit | null = null
				let told = 0
				let next: { fit: Fit; since: number } = { fit: "nobody", since: 0 }
				const begin = () => {
					if (began) return
					began = true
					bodies.settle()
					send({ _tag: "Began" })
				}
				const check = (time: number) => {
					if (bodies.fit !== next.fit) next = { fit: bodies.fit, since: time }
					const sure = time - next.since > SURE_SECONDS
					if (checked ? sure && next.fit === "good" : bodies.raised > RAISED_SECONDS) return begin()
					if (sure && (next.fit !== fit || time - told > TELL_AGAIN_SECONDS)) {
						fit = next.fit
						told = time
						send({ _tag: "Fitted", fit })
					}
				}
				const saw = (now: boolean) => {
					if (now === anybody) return
					anybody = now
					send({ _tag: "Saw", anybody: now })
				}
				const watch = async () => {
					const video = node.querySelector<HTMLVideoElement>("video[data-camera]")
					if (!video) throw new Error("none")
					const { openCamera } = await import("./camera")
					const opened = await openCamera(video, leave)
					while (!over) {
						const poses = await opened.next()
						const time = performance.now() / 1000
						bodies.turn = play.player
						const input = bodies.read(poses, time, play.width, opened.aspect())
						const waiting = seen?.moves ?? []
						const jumped = new Set(seen?.heroes.filter((h) => h.jump).map((h) => h.player))
						// a move made since the last frame isn't lost to a newer look
						seen = {
							hands: input.hands,
							moves: [...waiting, ...input.moves],
							heroes: input.heroes.map((h) => (jumped.has(h.player) ? { ...h, jump: true } : h)),
							march: input.march && {
								on: input.march.on,
								steps: input.march.steps + (seen?.march?.steps ?? 0),
								froze: input.march.froze || (seen?.march?.froze ?? false),
							},
						}
						seenAt = time
						saw(bodies.players > 0)
						if (!began) check(time)
					}
				}

				const left = () => {
					if (began && !over && document.visibilityState === "hidden")
						send({ _tag: "AskedPause", by: "leaving" })
				}

				// ---- the screen stays on: nobody touches it in a camera game
				let awake: WakeLockSentinel | null = null
				const stayAwake = () => {
					if (!camera || over || document.visibilityState === "hidden") return
					const lock = (navigator as { wakeLock?: WakeLock }).wakeLock
					lock
						?.request("screen")
						.then((held) => {
							if (over) return held.release()
							awake = held
							return undefined
						})
						// it is only a kindness: a device that says no plays the same
						.catch(() => {})
				}

				// ---- the frames
				const inputNow = (dt: number): Input => {
					const heroes: Input["heroes"][number][] = [...(seen?.heroes ?? [])]
					if (play.you === "hop") {
						if (jump) heroes.push({ player: 0, jump: true })
					} else if (keys.size > 0) {
						const hero = play.heroes[0]
						const from = hero ?? { x: play.width / 2, y: HEIGHT / 2 }
						let [x, y] = [from.x, from.y]
						for (const key of keys) {
							x += ARROWS[key]![0] * 1000 * Math.max(dt, 0.016)
							y += ARROWS[key]![1] * 1000 * Math.max(dt, 0.016)
						}
						heroes.push({ player: 0, x: x / play.width, y: y / HEIGHT })
						aimed = null
					} else if (aimed && (play.you === "slide" || play.you === "steer"))
						heroes.push({
							player: 0,
							x: aimed.x / play.width,
							y: aimed.y / HEIGHT,
							by: "pointer",
						})
					const input: Input = {
						hands: [...(seen?.hands ?? []), ...fingers.values()],
						heroes,
						moves: [...(seen?.moves ?? []), ...moves],
						march: seen?.march,
					}
					jump = false
					moves = []
					if (seen)
						seen = {
							...seen,
							moves: [],
							heroes: seen.heroes.map((h) => ({ ...h, jump: false })),
							march: seen.march && { ...seen.march, steps: 0, froze: false },
						}
					for (const [id, finger] of fingers) {
						if (finger.done) fingers.delete(id)
						else fingers.set(id, { ...finger, tap: false, speed: finger.speed * 0.6 })
					}
					return input
				}
				let drawn = -1
				const place = (hands: readonly Hand[]) => {
					const scale = node.clientHeight / HEIGHT
					const put = (el: HTMLElement, x: number, y: number) => {
						el.style.transform = `translate(${(x * scale).toFixed(1)}px, ${(y * scale).toFixed(1)}px) translate(-50%, -50%)`
						el.style.visibility = "visible"
					}
					for (const el of node.querySelectorAll<HTMLElement>("[data-thing]")) {
						const thing = play.things.find((each) => each.key === el.dataset["thing"])
						if (!thing) continue
						put(el, thing.x, thing.y)
						el.style.setProperty("--r", `${(thing.r * scale).toFixed(1)}px`)
						el.style.setProperty("--held", thing.held.toFixed(2))
					}
					for (const el of node.querySelectorAll<HTMLElement>("[data-sure]"))
						el.style.setProperty("--sure", play.sure.toFixed(2))
					for (const el of node.querySelectorAll<HTMLElement>("[data-hero]")) {
						const hero = play.heroes.find((each) => String(each.player) === el.dataset["hero"])
						if (!hero) continue
						// all of it stays on the stage, and at a place it stands where its mark is
						const half = el.clientWidth / 2 / scale
						const inside = Math.max(half, Math.min(play.width - half, hero.x))
						put(el, play.placing ? hero.x : inside, hero.y)
					}
					const showing = hands.filter((hand) => hand.by === "body")
					node.querySelectorAll<HTMLElement>("[data-hand]").forEach((el, i) => {
						const hand = showing[i]
						if (hand) put(el, hand.x, hand.y)
						else el.style.visibility = "hidden"
					})
				}
				// The button that was pressed may be gone: the one that started the game, or an answer.
				// The game itself has the keyboard then, one Tab from the first thing to press.
				let inGame = true
				const keepFocus = () => {
					const active = document.activeElement
					if (active !== null && active !== document.body) inGame = node.contains(active)
					else if (inGame) node.focus({ preventScroll: true })
				}
				let before = performance.now()
				let frame = 0
				const tick = (now: number) => {
					frame = requestAnimationFrame(tick)
					keepFocus()
					const dt = Math.max(0, (now - before) / 1000)
					before = now
					if (paused()) {
						// what was done meanwhile was not for the game
						fingers.clear()
						keys.clear()
						moves = []
						jump = false
						seen = null
						return
					}
					const time = now / 1000
					if (camera && seen !== null && time - seenAt > STALE_SECONDS) {
						// the camera has stopped sending: nobody's hands are still where they were
						seen = null
						saw(false)
						place([])
					}
					// with the camera, the game waits until somebody is there to play it
					if (!began || (camera && !blind && !anybody && time - touched > TOUCHED_SECONDS)) return
					play.resize(wide(), node.clientHeight || undefined)
					const input = inputNow(dt)
					for (const event of play.step(dt, input)) send({ _tag: "Happened", event })
					if (play.version !== drawn) {
						drawn = play.version
						send({ _tag: "Drew", snap: snapOf(play) })
					}
					place(input.hands)
				}

				yield* Effect.acquireRelease(
					Effect.sync(() => {
						node.addEventListener("pointerdown", down)
						node.addEventListener("pointermove", move)
						node.addEventListener("pointerup", up)
						node.addEventListener("pointercancel", up)
						node.addEventListener("click", click)
						window.addEventListener("keydown", keydown)
						window.addEventListener("keyup", keyup)
						frame = requestAnimationFrame(tick)
						document.addEventListener("visibilitychange", stayAwake)
						document.addEventListener("visibilitychange", left)
						stayAwake()
						if (camera)
							watch().catch((cause: unknown) => {
								if (over) return
								const word = cause instanceof Error ? cause.message : ""
								blind = true
								seen = null
								place([])
								send({
									_tag: "Trouble",
									trouble: word === "no" || word === "none" ? word : "slow",
									playing: began,
								})
							})
					}),
					() =>
						Effect.sync(() => {
							over = true
							cancelAnimationFrame(frame)
							document.removeEventListener("visibilitychange", stayAwake)
							document.removeEventListener("visibilitychange", left)
							void awake?.release().catch(() => {})
							node.removeEventListener("pointerdown", down)
							node.removeEventListener("pointermove", move)
							node.removeEventListener("pointerup", up)
							node.removeEventListener("pointercancel", up)
							node.removeEventListener("click", click)
							window.removeEventListener("keydown", keydown)
							window.removeEventListener("keyup", keyup)
						}),
				)
			}),
		),
)
