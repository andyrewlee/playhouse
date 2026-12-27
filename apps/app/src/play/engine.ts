/**
 * The engine under every moving game: one small world, stepped forward in time.
 *
 * It knows nothing of browsers, cameras or pictures. Each step takes how much time has passed and what
 * the players are doing (`Input`: hands, heroes and whole-body moves, from touch, keys or the camera)
 * and gives back what happened. Everything a game can be is a mix of three small tables here: where a
 * thing is at a moment (`placeAt`, one line for each path), who can reach it (`reach`), and what is
 * right just now (`offers`, one case for each aim). A test plays every mix to the end.
 *
 * The world is 1000 high and as wide as the screen's shape makes it.
 */
import {
	PATHS_FOR,
	reaches,
	type Aim,
	type Do,
	type Move,
	type Path,
	type Holder,
	type PlaySpec,
	type You,
} from "@playhouse/curriculum"
import { makeRng, shuffle, type Rng } from "../engine/rng"
import type { Visual } from "../engine/types"
import { amount, either, fewest, goodMove } from "./adding"
import {
	footOf,
	hintFor,
	indexOf,
	isAt,
	isFlat,
	isRound,
	marched,
	nameOf,
	placeOf,
	spotNear,
	startOf,
	stepped,
	stepsIn,
	type Spot,
} from "./board"
import { equationText, isSolved, stepsFrom, stepsLeft, type Equation } from "./solving"
import {
	inSentence,
	nameSize,
	spokenQuestion,
	wordSize,
	wordsOf,
	type Item,
	type Question,
} from "./questions"

export const HEIGHT = 1000

export interface Hand {
	readonly id: string
	readonly x: number
	readonly y: number
	/** World units a second. */
	readonly speed: number
	/** A finger or the mouse, or a hand the camera sees. */
	readonly by: "pointer" | "body"
	/** Just put down. */
	readonly tap: boolean
	/** Where it was at the last look: a fast hand gets what it went through. */
	readonly from?: { readonly x: number; readonly y: number } | undefined
	/** A body's hand: swung fast, by the body's own size. */
	readonly swipe?: boolean | undefined
	/** How long a body's hand has to stay on a thing to get it, when it may only be fidgeting. */
	readonly stay?: number | undefined
}

export interface Input {
	readonly hands: readonly Hand[]
	/** Where each player wants their hero, 0 to 1 across and down, and whether they are jumping. */
	readonly heroes: readonly {
		readonly player: number
		readonly x?: number | undefined
		readonly y?: number | undefined
		readonly jump?: boolean | undefined
		/** Sent by a finger or keys, which say when they are there; a body says it by staying. */
		readonly by?: "pointer" | undefined
	}[]
	/** Whole-body moves made just now. */
	readonly moves: readonly Move[]
	/** Somebody in front of the camera, marching on the spot or stopping. */
	readonly march?: March | undefined
}

export interface March {
	/** Steps made just now. */
	readonly steps: number
	/** Whether anybody is marching. */
	readonly on: boolean
	/** Everybody who marched has just stopped, and is quite still. */
	readonly froze: boolean
}
export const STILL: Input = { hands: [], heroes: [], moves: [] }

export interface Thing {
	readonly key: string
	readonly item: Item
	readonly slot: number
	x: number
	y: number
	r: number
	/** 0 to 1: how long it has been held, of how long it needs. */
	held: number
	/** Shown shaken: it was just got wrongly. */
	wrong: boolean
	/** Lit up: the last hint. */
	glow: boolean
	/** Picked up, on its way to a place. */
	carried: boolean
	/** When it came in, in game seconds. */
	born: number
	wrongUntil: number
	heldBy: string | null
	by: Hand["by"]
	/** How long the hand that carries it has been out of sight. */
	unheld: number
	/** The place it is over, and for how long. */
	over: { bin: number; seconds: number }
}

export interface Bin {
	readonly key: string
	readonly item: Item
	readonly x: number
	readonly y: number
	readonly w: number
	readonly h: number
}

export interface Hero {
	readonly player: number
	x: number
	y: number
	/** Up speed while in the air, else null. */
	air: number | null
	/** It has got something in this jump: whatever comes in its way after that wasn't jumped for. */
	spent?: boolean
	/** When it last went somewhere, and from where: a hero that hasn't moved didn't choose anything. */
	moved: number
	from: { readonly x: number; readonly y: number }
}

/** One answer of a whole-body question: the move that gives it. */
export interface Option {
	readonly key: string
	readonly item: Item
	readonly move: Move
	readonly right: boolean
	wrong: boolean
	glow: boolean
}

/** How a question is answered: its aim, and in a "sort" or an "every" what this way of playing makes of it. */
export type Asking = Exclude<Aim, "sort"> | "yes-no" | "carry" | "bring"

export type PlayEvent =
	/** `player` is whose turn it is, 0 or 1. */
	| {
			readonly t: "asked"
			readonly say: string
			readonly label: string
			readonly player: number
			readonly asking: Asking
	  }
	| {
			readonly t: "right"
			readonly label: string
			/** What to say: the count, the sum so far, or the thing's name. */
			readonly say: string
			readonly x: number
			readonly y: number
	  }
	| { readonly t: "wrong"; readonly label: string; readonly say: string }
	| { readonly t: "over"; readonly say: string }
	| {
			readonly t: "round"
			readonly first: boolean
			/** What went wrong on the way, if anything did. */
			readonly missed: Missed | null
			readonly player: number
			/** It could have gone wrong, and was asked for the first time. */
			readonly counts: boolean
	  }
	/** In a race the game itself has added its number. */
	| { readonly t: "theirs"; readonly say: string; readonly player: number }
	/** Somebody landed on the number: a player, or null for the game itself. */
	| { readonly t: "raced"; readonly by: number | null; readonly at: string }
	| { readonly t: "nudge"; readonly say: string }
	/** Marched on to the next one: what was said about the last is over. */
	| { readonly t: "passed" }
	| {
			readonly t: "done"
			readonly firsts: number
			readonly total: number
			/** Races each side got there first in: the first player's (with their partner), and the other's. */
			readonly races?: readonly [number, number] | undefined
	  }

/** A question that was got wrong before it was got right. */
export interface Missed {
	readonly borrowed?: Question["borrowed"]
	readonly asked: string
	/** The wrong answers, each once, the first time's among them when it was asked again. */
	readonly chose: readonly string[]
	/** It had been missed before, earlier in the game. */
	readonly again: boolean
	/** The right one had to be lit up. */
	readonly shown: boolean
}

type Phase = "ask" | "play" | "cheer" | "done"

/** One asking of a question. One that is missed the first time is asked again later in the game, once. */
interface Turn {
	readonly question: Question
	readonly again: boolean
	/** What was chosen wrongly the first time. */
	readonly chose: readonly string[]
}
/** How many of the player's other questions come before one that was missed; two players' turns lie between, too. */
const BETWEEN = { alone: 2, two: 1 } as const
const MOST_CHOSEN = 6

/**
 * A missed question as it is asked again: only the things that went wrong, when it was about several
 * one by one, and the choices in other places, so remembering where the right one was is no help.
 */
function askedAgain(q: Question, slipped: ReadonlySet<Item>): Question {
	switch (q.aim) {
		case "pick": {
			const n = q.choices.length
			const choices = q.choices.map((_, i) => q.choices[(i + 1) % n]!)
			return { ...q, choices, answer: (q.answer + n - 1) % n }
		}
		case "sort":
			return { ...q, items: q.items.filter((item) => slipped.has(item)) }
		case "every":
			return slipped.size === 0
				? q
				: {
						...q,
						fits: q.fits.filter((item) => slipped.has(item)),
						others: q.others.filter((item) => slipped.has(item)),
					}
		case "order":
		case "make":
		case "do":
		case "race":
		case "place":
		case "weigh":
		case "solve":
		case "pattern":
			return q
	}
}

interface Offer {
	readonly key: string
	readonly item: Item
	readonly right: boolean
}

const PACE = { slow: 0.65, steady: 1, fast: 1.5 } as const
const SIZE = { small: 0.78, medium: 1, big: 1.25 } as const
/** The smallest words a child can read as they move: about 15 pixels on a phone. */
const READABLE = 25
/** The stage of a tablet or a computer, in pixels from top to bottom. */
const USUAL_TALL = 600
/** Letters to read among the answers before things slow down for them, and how far they do. */
const EASY_LETTERS = 40
const SLOWEST = 0.5
const HERO_R = 78
/** How high the boxes are when they stand in one row, in two and in three. */
const BIN_ROWS = [180, 120, 90] as const
const BIN_GAP = 24
/** What the edge of a box and the room inside it take of its width, and the least its name can be, in pixels. */
const BIN_EDGES = 28
const BIN_READABLE = 15
/** What a hero needs around it to start on nothing, and for how long. */
const HERO_CLEAR = HERO_R + 20
const CLEAR_SECONDS = 12
/** How far above its line a hero stands. */
const ABOVE = HERO_R + 20
const GROUND = 850
const JUMP_UP = 1450
const GRAVITY = 3300
const ASK_SECONDS = 1.1
const CHEER_SECONDS = 1.5
const NUDGE_SECONDS = 14
/** The game itself takes this long over its turn in a race, once it has been told what was added. */
const THEIR_SECONDS = 1.8
/** How often it adds what is best, race after race. Near the end it always takes the number. */
const SHARP = [0.2, 0.5, 0.8] as const
/** Longer for a question with numbers to work out: this much for each digit after the first few. */
const DIGIT_SECONDS = 2
const EASY_DIGITS = 3
/** Somebody who should be marching and isn't may think they have frozen already. */
const MARCH_NUDGE_SECONDS = 7
/** The voice says this many letters a second, and before the first question also how to play. */
const SPOKEN_LETTERS = 12
const HOW_SECONDS = 8
/** How long a thing must be held for each thing done to it. */
const HOLD_SECONDS = 0.8
/** How long a body stays on a mark to say "here": long enough to pass one, or to stop and think. */
const HERE_SECONDS = 1.8
/** The same on the mark it happened to be on when the question came, when that is right. */
const LUCKY_SECONDS = 5
/** How long a hero that runs along a line by itself takes from one mark to the next. */
const RUN_SECONDS = 1.1
/** For a body's hand: long enough that one on its way elsewhere gets nothing. */
const BODY_TOUCH_SECONDS = 0.3
const LOST_HAND_SECONDS = 0.5
const PLACE_SECONDS = 0.3
const HERO_TOUCH_SECONDS = 0.2
const SLICE_SPEED = 900
/** How far a hero goes, of the screen's width, for it to have moved. */
const HERO_MOVED = 0.06
/** How far a body goes from where it was, of the same, before staying somewhere says "here". */
const BODY_MOVED = 0.07
/** How long after moving a hero still gets what is right, and what is wrong. */
const MOVED_SECONDS = { right: 12, wrong: 2 } as const
/** How long somebody marches past one thing before the next comes by. */
const PASS_SECONDS = 3.2
/**
 * Freezing is told a moment after it begins, and is decided a moment before. When the thing changed
 * within this time, it was the one before that they froze on.
 */
const DECIDED_SECONDS = 1.1

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const words = (value: number) => String(Number(value.toFixed(3)))
const wrap = (v: number, size: number) => ((v % size) + size) % size
const number = (value: number, parts?: number): Item => ({
	visual: { t: "text", text: amount(value, parts) },
	label: amount(value, parts),
})
const YES: Item = { visual: { t: "text", text: "yes" }, label: "yes" }
const NO: Item = { visual: { t: "text", text: "no" }, label: "no" }
const PAST = "past"
/** What moves the marker of a place, and what says it is there. */
export const NUDGES = ["less", "more", "down", "up", "here"] as const
export type Nudge = (typeof NUDGES)[number]
const named = (label: string): Item => ({ visual: { t: "text", text: label }, label })
const NUDGE_WORDS: Readonly<Record<Nudge, readonly [line: string, flat: string]>> = {
	less: ["Back", "Left"],
	more: ["On", "Right"],
	down: ["Down", "Down"],
	up: ["Up", "Up"],
	here: ["Here!", "Here!"],
}
const isNudge = (key: string): key is Nudge => (NUDGES as readonly string[]).includes(key)
/** The thing that puts what was built on the scale. */
const WEIGH = "w"
const WEIGH_IT = named("Weigh it!")
/** The moves of a pattern, as things to get. */
const move = (sign: string, label: string): Item => ({ visual: { t: "text", text: sign }, label })
const MOVE_ITEMS: Readonly<Record<Move, Item>> = {
	left: move("⬅️", "left"),
	right: move("➡️", "right"),
	jump: move("⬆️", "jump"),
	squat: move("⬇️", "squat"),
	"hands-up": move("🙌", "hands up"),
	clap: move("👏", "clap"),
	march: move("👣", "march"),
	freeze: move("🧊", "freeze"),
}
/** How much of a pattern stays in sight. */
const PATTERN_SHOWN = 8
const NOT_THIS: Item = { visual: { t: "text", text: "👣" }, label: "Not this one" }

/** The moves that give the 2, 3 or 4 answers of a whole-body question, on foot and in a chair. */
const MOVES_FOR: Readonly<
	Record<"standing" | "seated", Readonly<Record<number, readonly Move[]>>>
> = {
	standing: {
		1: ["jump"],
		2: ["left", "right"],
		3: ["left", "jump", "right"],
		4: ["left", "jump", "hands-up", "right"],
	},
	seated: {
		1: ["hands-up"],
		2: ["left", "right"],
		3: ["left", "hands-up", "right"],
		4: ["left", "clap", "hands-up", "right"],
	},
}

export interface PlayOptions {
	readonly spec: Pick<PlaySpec, "you" | "do" | "things" | "look">
	readonly questions: readonly Question[]
	/** A second player's own questions: the two take turns, and fill one score together. */
	readonly second?: readonly Question[] | undefined
	/** The two race against each other: the second is a grown-up. Two kids race together against the game. */
	readonly versus?: boolean | undefined
	readonly seed: number
	readonly width?: number
	readonly tall?: number | undefined
	/** Slower, for "reduce motion" and the gentle pace. */
	readonly calm?: boolean
	/** In a chair: no answer needs a jump. */
	readonly seated?: boolean
}

export class Play {
	readonly you: You
	readonly does: Do
	readonly path: Path
	/** How many questions the game has, both players' together, not counting those asked again. */
	readonly total: number
	width: number
	time = 0
	phase: Phase = "ask"
	things: Thing[] = []
	bins: Bin[] = []
	/** How big the names on the boxes are, in the stage's own measure. */
	binWords = 0
	options: Option[] = []
	heroes: Hero[] = []
	/** Goes up each time what is on screen changes other than by moving. */
	version = 0
	/** The thing picked to go to a place, by keys or a tap. */
	selected: string | null = null
	/** Right without a miss, so far. */
	firsts = 0
	/** Whose turn it is. */
	player = 0
	/** Questions got right, however many tries they took: it only goes up, to `total`. */
	stars = 0

	private readonly rng: Rng
	/** How fast things go in this game, and in this question: slower when there is more to read. */
	private readonly usual: number
	private pace: number
	private readonly size: number
	private readonly most: number | undefined
	private events: PlayEvent[] = []
	private since = 0
	private askedAt = 0
	private quiet = 0
	/** What each player is still to be asked. */
	private readonly turns: Turn[][]
	private turn: Turn | undefined
	private begun = 0
	private misses = 0
	/** What was chosen wrongly, and the things it was chosen for, when a question has several. */
	private wrongs: string[] = []
	private slipped = new Set<Item>()
	/** Keys done with in this question. */
	private gone = new Set<string>()
	/** Wrong ones a hint has taken away. */
	private dropped = new Set<string>()
	private sum = 0
	private used = 0
	private count = 0
	/** Who adds in turn in a race, null for the game itself, and whose turn it is. */
	private readonly racers: readonly (number | null)[]
	private racer = 0
	private raceTurnAt = 0
	private readonly races: [number, number] = [0, 0]
	private readonly calm: boolean
	private cheers = CHEER_SECONDS
	private made = 0
	private slots = 1
	private waveSpent = false
	/** When this wave began, and the one before it. */
	private waveAt = { now: 0, before: 0 }
	/** Marching: what is here now and was before it, since when, how much of it was marched. */
	private here: { key: string; before: string | null; since: number; marched: number } | null = null
	/** When each last came by, so that all of them do. */
	private cameBy = new Map<string, number>()
	private readonly seated: boolean
	private readonly on: Holder
	/** How high the stage is on the screen, in its pixels: things are bigger on a low one. */
	private tall: number
	/** Where the marker of a place is, and how long a body has stayed there. */
	spot: Spot = [0, 0]
	private stayed = 0
	/** Where a body was when the question came (null for nowhere), and whether it has left there. */
	private entry: { readonly x: number; readonly y: number } | null | undefined
	private moved = false
	/** The last place that was wrong. */
	private refused = ""
	/** A hero that runs along the line by itself: which way, and since when it is on this mark. */
	private runs: { readonly way: 1 | -1; readonly at: number } | null = null
	/** What the scale said last: nothing until something is weighed. */
	weighed: "light" | "heavy" | "level" | null = null
	/** An equation as it is now. */
	private equation: Equation = { a: 1, b: 0, c: 0, d: 0 }

	constructor({
		spec,
		questions,
		second,
		seed,
		width = 1600,
		tall = USUAL_TALL,
		calm = false,
		seated = false,
		versus = false,
	}: PlayOptions) {
		this.calm = calm
		this.racers = second === undefined ? [0, null] : versus ? [0, 1] : [0, null, 1, null]
		this.seated = seated
		this.on = spec.look?.on ?? "card"
		this.tall = tall
		this.you = spec.you
		this.does = spec.do ?? "touch"
		this.path = spec.things?.path ?? PATHS_FOR[spec.you][0]!
		this.turns = (second === undefined ? [questions] : [questions, second]).map((all) =>
			all.map((question) => ({ question, again: false, chose: [] })),
		)
		this.total = questions.length + (second?.length ?? 0)
		this.width = width
		this.rng = makeRng(seed)
		this.usual = this.pace = PACE[spec.things?.speed ?? "steady"] * (calm ? 0.55 : 1)
		this.size = SIZE[spec.things?.size ?? "medium"]
		this.most = spec.things?.atOnce
		this.turn = this.take(0)
		if (this.turn === undefined) this.phase = "done"
		else this.begin()
	}

	get question(): Question | undefined {
		return this.turn?.question
	}

	/** The question as the voice says it. */
	get aloud(): string {
		return this.question === undefined ? "" : spokenQuestion(this.question)
	}

	/** Whether this question is being asked again, having been missed. */
	get again(): boolean {
		return this.turn?.again ?? false
	}

	/** How many of the game's own questions came before this one. */
	get index(): number {
		return Math.max(0, this.begun - 1)
	}

	/** The next question: `player`'s, or the other's when they have none left. */
	private take(player: number): Turn | undefined {
		const all = this.turns.length
		const who = (this.turns[player]?.length ?? 0) > 0 ? player : (player + 1) % all
		const turn = this.turns[who]!.shift()
		if (turn === undefined) return undefined
		// the next player's hero starts from where that player is
		if (who !== this.player) this.heroes = []
		this.player = who
		if (!turn.again) this.begun++
		return turn
	}

	/** True when heroes and bodies answer one thing at a time, where hands and pilots can carry. */
	private get serial(): boolean {
		return this.you === "slide" || this.you === "hop" || this.you === "body"
	}

	/** The question is a place to go to, and nothing comes or goes. */
	get placing(): boolean {
		return this.question?.aim === "place"
	}

	/** Marching while things come by one at a time, freezing to get one. */
	private get parade(): boolean {
		const aim = this.question?.aim
		return this.you === "body" && this.does === "march" && aim !== "do" && aim !== "place"
	}

	/** Asked of one thing at a time whether it fits, yes or no. */
	private get judging(): boolean {
		return this.you === "body" && !this.parade && this.question?.aim === "every"
	}

	private get asking(): Asking {
		const aim = this.question?.aim ?? "pick"
		if (aim === "sort") return this.serial ? "bring" : "carry"
		return this.judging ? "yes-no" : aim
	}

	/** Falling (or rising) together in lanes, one catch for each fall. */
	private get waves(): boolean {
		const aim = this.question?.aim
		return this.you === "slide" && (aim === "pick" || aim === "order" || aim === "sort")
	}

	/** How far along this question is, and how far it goes. */
	get progress(): { readonly got: number; readonly need: number } {
		const q = this.question
		switch (q?.aim) {
			case undefined:
				return { got: 0, need: 0 }
			case "pick":
				return { got: this.phase === "cheer" ? 1 : 0, need: 1 }
			case "every":
				return this.judging
					? { got: this.gone.size, need: q.fits.length + q.others.length }
					: { got: this.gone.size, need: q.fits.length }
			case "order":
			case "sort":
				return { got: this.gone.size, need: q.items.length }
			case "make":
				return { got: this.sum, need: q.target }
			case "do":
				return { got: this.count, need: q.times }
			case "race":
				return { got: this.sum - q.start, need: q.target - q.start }
			case "place":
				return { got: this.phase === "cheer" ? 1 : 0, need: 1 }
			case "weigh":
				// how much it should be is for the child to know
				return { got: this.weighed === "level" ? 1 : 0, need: 1 }
			case "solve":
				return { got: isSolved(this.equation) ? 1 : 0, need: 1 }
			case "pattern":
				return { got: this.count, need: q.times }
		}
	}

	/** How far along it is, in words, when there is more than one thing to get. */
	get tally(): string {
		const q = this.question
		if (q === undefined || q.aim === "race") return ""
		if (q.aim === "make") {
			const used = q.fewest !== undefined && this.used > 0 ? `, with ${this.used}` : ""
			return `${amount(this.sum, q.parts, q.base)} so far${used}`
		}
		if (q.aim === "weigh") return `${this.onScale} on the scale`
		if (q.aim === "solve")
			return this.used > 0 ? `${this.used} ${this.used === 1 ? "step" : "steps"} so far` : ""
		const { got, need } = this.progress
		return need > 1 ? `${got} of ${need}` : ""
	}

	/** What is on the scale: too much stays there to be seen until the next weight. */
	get onScale(): string {
		const q = this.question
		if (q?.aim !== "weigh") return ""
		return (this.weighed === "heavy" && this.wrongs.at(-1)) || amount(this.sum, q.parts)
	}

	/** Whose turn it is in a race: a player's, or null for the game's own. */
	private get adder(): number | null {
		return this.racers[this.racer] ?? null
	}

	/** In a race it is the game's own turn. */
	get theirTurn(): boolean {
		return this.question?.aim === "race" && this.adder === null
	}

	/** What to look at besides the things: the question's picture, or the one thing being placed. */
	get show(): Visual | undefined {
		const q = this.question
		if (q?.aim === "pick") return q.show
		if (q?.aim === "sort" && this.serial) return this.nextOf(q.items)?.visual
		if (q?.aim === "every" && this.judging) return this.judged(q)?.item.visual
		if (q?.aim === "do" && this.you === "body") return q.thing
		if (q?.aim === "race")
			return {
				t: "text",
				text: `${amount(this.sum, q.parts, q.base)} → ${amount(q.target, q.parts, q.base)}`,
			}
		if (q?.aim === "place" || q?.aim === "weigh" || q?.aim === "order") return q.show
		if (q?.aim === "solve") return { t: "text", text: equationText(this.equation) }
		if (q?.aim === "pattern") {
			// it is given twice, for a pattern is what comes again, and then what has been done
			const { unit } = q
			const all = Array.from(
				{ length: 2 * unit.length + this.count },
				(_, i) => wordsOf(MOVE_ITEMS[unit[i % unit.length]!].visual) ?? "",
			)
			const next = this.phase === "cheer" ? [] : ["❓"]
			return { t: "text", text: [...all.slice(-PATTERN_SHOWN), ...next].join(" ") }
		}
		return undefined
	}

	private nextOf<T>(items: readonly T[]): T | undefined {
		return items[this.gone.size]
	}

	/** For a body's yes or no: the thing being asked about. */
	private judged(
		q: Extract<Question, { aim: "every" }>,
	): { item: Item; fits: boolean } | undefined {
		const all = [
			...q.fits.map((item) => ({ item, fits: true })),
			...q.others.map((item) => ({ item, fits: false })),
		]
		return this.nextOf(this.order.map((i) => all[i]!))
	}
	private order: number[] = []

	/** Everything that could be got now, and whether it is right: looked up every frame, so kept until it changes. */
	private offers(): Offer[] {
		const q = this.question
		if (q?.aim !== "weigh" && q?.aim !== "solve") return this.offersNow()
		const at = `${this.begun} ${this.again} ${this.sum} ${this.used} ${equationText(this.equation)}`
		if (this.known?.at !== at) this.known = { at, offers: this.offersNow() }
		return this.known.offers
	}
	private known: { readonly at: string; readonly offers: Offer[] } | null = null
	private offersNow(): Offer[] {
		const q = this.question
		if (q === undefined) return []
		const kept = (offers: Offer[]) =>
			offers.filter((offer) => !this.gone.has(offer.key) && !this.dropped.has(offer.key))
		switch (q.aim) {
			case "pick":
				return kept(q.choices.map((item, i) => ({ key: `c${i}`, item, right: i === q.answer })))
			case "order": {
				const left = kept(
					q.items.map((item, i) => ({ key: `o${i}`, item, right: i === this.gone.size })),
				)
				return this.serial ? left.slice(0, 3) : left
			}
			case "every": {
				if (this.judging) {
					const now = this.judged(q)
					return now === undefined
						? []
						: [
								{ key: "yes", item: YES, right: now.fits },
								{ key: "no", item: NO, right: !now.fits },
							]
				}
				return kept([
					...q.fits.map((item, i) => ({ key: `f${i}`, item, right: true })),
					...q.others.map((item, i) => ({ key: `n${i}`, item, right: false })),
				])
			}
			case "sort": {
				if (!this.serial)
					return kept(q.items.map((item, i) => ({ key: `s${i}`, item, right: true })))
				const now = this.nextOf(q.items)
				return now === undefined
					? []
					: q.bins.map((item, i) => ({ key: `b${i}`, item, right: i === now.bin }))
			}
			case "make": {
				const rest = q.target - this.sum
				return q.values.map((value, i) => ({
					key: `v${i}`,
					item: this.added(value, q),
					right: this.signed
						? fewest(rest - value, q.values) < fewest(rest, q.values)
						: Math.abs(rest - value) < 1e-6 || (value < rest && reaches(rest - value, q.values)),
				}))
			}
			case "weigh": {
				const rest = Number((q.target - this.sum).toFixed(3))
				const adds = q.values.map((value, i) => ({
					key: `v${i}`,
					item: number(value, q.parts),
					right: Math.abs(rest - value) < 1e-6 || (value < rest && reaches(rest - value, q.values)),
				}))
				return [...adds, { key: WEIGH, item: WEIGH_IT, right: !adds.some(({ right }) => right) }]
			}
			case "solve": {
				const now = stepsLeft(this.equation)
				return stepsFrom(this.equation).map(({ name, to }) => ({
					key: name,
					item: named(name),
					right: stepsLeft(to) < now,
				}))
			}
			case "pattern":
				return [...new Set(q.unit)].map((each) => ({
					key: each,
					item: MOVE_ITEMS[each],
					right: each === q.unit[this.count % q.unit.length],
				}))
			case "place":
				return []
			case "race":
				return this.theirTurn
					? []
					: q.values
							.map((value, i) => ({
								key: `v${i}`,
								item: named(amount(value, q.parts, q.base)),
								right: true,
							}))
							.filter((_, i) => q.values[i]! <= q.target - this.sum + 1e-6)
			case "do":
				return [
					{
						key: "d",
						item: {
							visual: q.thing ?? number(q.from + q.by * this.count).visual,
							label: words(q.from + q.by * this.count),
						},
						right: true,
					},
				]
		}
	}

	/** True for those whose things come again and again. */
	private get endless(): boolean {
		const aim = this.question?.aim
		return aim === "make" || aim === "do" || aim === "weigh" || aim === "solve" || aim === "pattern"
	}

	/** Some of what is added takes away. */
	private get signed(): boolean {
		const q = this.question
		return q?.aim === "make" && q.values.some((value) => value < 0)
	}
	private added(value: number, q: Extract<Question, { aim: "make" }>): Item {
		const label = amount(value, q.parts, q.base)
		return named(this.signed && value > 0 ? `+${label}` : label)
	}

	private begin(): void {
		const q = this.question!
		this.phase = "ask"
		this.askedAt = this.time
		this.since = 0
		this.quiet = 0
		this.misses = 0
		this.wrongs = []
		this.slipped = new Set()
		this.gone = new Set()
		this.dropped = new Set()
		this.sum = q.aim === "race" ? q.start : 0
		this.used = 0
		this.count = 0
		this.cheers = CHEER_SECONDS
		this.weighed = null
		if (q.aim === "solve") this.equation = q
		if (q.aim === "place") {
			this.spot = startOf(q, this.rng(), this.you === "body")
			this.stayed = 0
			this.entry = undefined
			this.moved = false
			this.refused = ""
			this.runs = this.you === "hop" ? { way: 1, at: this.time } : null
			// the hero begins where the marker does
			this.heroes = []
		}
		if (q.aim === "race") {
			// two who race each other begin in turn; the game itself never begins
			this.racer =
				this.racers.length === 2 && this.racers[1] === null
					? 0
					: (this.index % 2) * (this.racers.length / 2)
			this.turnTo()
		}
		this.selected = null
		this.things = []
		this.bins = []
		this.options = []
		this.here = null
		this.cameBy = new Map()
		this.waveSpent = false
		if (q.aim === "every")
			this.order = shuffle(
				this.rng,
				Array.from({ length: q.fits.length + q.others.length }, (_, i) => i),
			)
		const letters = this.offers().map(({ item }) => wordsOf(item.visual)?.length ?? 0)
		const load = letters
			.toSorted((a, b) => b - a)
			.slice(0, 4)
			.reduce((a, b) => a + b, 0)
		this.pace = this.usual * clamp(EASY_LETTERS / Math.max(1, load), SLOWEST, 1)
		this.slots = this.lanesFor(this.slotsFor(q))
		if (q.aim === "sort" && !this.serial) this.layBins(q)
		this.fill()
		this.version++
		const say = `${this.again ? "Here's this one again. " : ""}${this.aloud}`
		this.ask(say, this.showLabel())
	}

	private ask(say: string, label: string): void {
		this.events.push({ t: "asked", say, label, player: this.player, asking: this.asking })
	}

	/** Words for the thing shown beside the question, when it isn't in the question's own words. */
	private showLabel(): string {
		const q = this.question
		if (q?.aim === "sort" && this.serial) return this.nextOf(q.items)?.label ?? ""
		if (q?.aim === "every" && this.judging) return this.judged(q)?.item.label ?? ""
		return ""
	}

	private slotsFor(q: Question): number {
		const all = this.offers().length
		if (this.you === "body") return all
		if (q.aim === "race") return this.raceSlots(all)
		if (q.aim === "pick") return this.you === "slide" ? Math.min(4, all) : all
		if (q.aim === "order") return all
		if (this.waves) return Math.min(4, all)
		if (q.aim === "place") return 0
		// everything these need is always there
		if (q.aim === "weigh" || q.aim === "pattern") return all
		const usual = { every: 5, sort: 4, make: Math.max(3, Math.min(5, all)), do: 3, solve: 4 }[q.aim]
		const most = this.most ?? usual
		return this.endless ? most : Math.min(most, all)
	}

	/** Fewer side by side, two at least, when the words on them would be too small to read. */
	private lanesFor(slots: number): number {
		if (this.question?.aim === "weigh") return slots
		const lanes = this.waves || (this.you !== "hop" && ["fall", "rise", "arc"].includes(this.path))
		if (!lanes || this.you === "body") return slots
		const smallest = Math.min(
			...this.offers().map(({ item }) => wordSize(wordsOf(item.visual) ?? "", this.on)),
		)
		let n = slots
		while (n > 2 && this.laneR(n) * smallest < READABLE) n--
		return n
	}

	/** How big a thing is when `n` come side by side. */
	private laneR(n: number): number {
		const share = this.waves || n <= 3 ? 0.42 : this.path === "arc" ? 0.62 : 0.7
		return Math.min(this.biggest, (share * this.width) / n)
	}

	/** The biggest a thing is: on a phone on its side the stage is low, so it takes more of it. */
	private get biggest(): number {
		return 150 * this.size * clamp(USUAL_TALL / this.tall, 1, 2)
	}

	private layBins(q: Extract<Question, { aim: "sort" }>): void {
		const n = q.bins.length
		const names = q.bins.flatMap(({ visual }) => wordsOf(visual) ?? [])
		const pixel = HEIGHT / this.tall
		const ways = BIN_ROWS.map((h, i) => {
			const columns = Math.ceil(n / (i + 1))
			const wide = this.width / columns - BIN_GAP - BIN_EDGES * pixel
			const size = Math.min(80, nameSize(names, Math.max(1, wide), h - 10 * pixel - 14))
			return { h, columns, rows: i + 1, size }
		}).filter(
			({ rows, columns }) =>
				rows === 1 ||
				(this.width < HEIGHT && Math.ceil(n / columns) === rows && (n > 4 || n % columns === 0)),
		)
		const { h, columns, rows, size } =
			ways.find((way) => way.size >= BIN_READABLE * pixel) ??
			ways.toSorted((a, b) => b.size - a.size)[0]!
		const w = this.width / columns
		this.binWords = size
		this.bins = q.bins.map((item, i) => ({
			key: `bin:${i}`,
			item,
			x: w * ((i % columns) + 0.5),
			y: 985 - h / 2 - (rows - 1 - Math.floor(i / columns)) * (h + 10),
			w: w - BIN_GAP,
			h,
		}))
	}

	/** Where the boxes begin: everything else stays above them. */
	private get binTop(): number {
		return Math.min(HEIGHT, ...this.bins.map((bin) => bin.y - bin.h / 2))
	}

	/** Puts what can be got on screen, in the free slots, always with something right among it. */
	private fill(): void {
		const offers = this.offers()
		if (this.theirTurn) {
			this.things = []
			this.options = []
			return
		}
		if (this.placing) {
			this.things = []
			this.options = this.nudges()
			return
		}
		if (this.parade) return this.march(offers)
		if (this.you === "body" && this.question?.aim === "pattern") {
			// each is done by doing it
			this.options = offers.map((offer) => ({
				...offer,
				move: this.countedBy(offer.key as Move),
				wrong: false,
				glow: this.misses >= 3 && this.shines(offer.key),
			}))
			return
		}
		if (this.you === "body") {
			const q = this.question
			const moves =
				q?.aim === "every"
					? (["hands-up", "squat"] as const)
					: q?.aim === "do"
						? [this.countedBy(q.move)]
						: MOVES_FOR[this.seated ? "seated" : "standing"][Math.min(4, offers.length)]!
			const some = this.some(offers, moves.length)
			// the next in order is always the first offered, so its move has to change
			const placed = q?.aim === "order" ? shuffle(this.rng, some) : some
			this.options = placed.map((offer, i) => ({
				...offer,
				move: moves[i]!,
				wrong: false,
				glow: this.misses >= 3 && this.shines(offer.key),
			}))
			return
		}
		if (this.waves) {
			if (this.things.length === 0) {
				const chosen = shuffle(this.rng, this.some(offers, this.slots))
				this.things = chosen.map((offer, slot) => this.thing(offer.key, offer, slot))
				this.waveAt = { now: this.time, before: this.waveAt.now }
			}
			return
		}
		const base = (key: string) => key.split("#")[0]!
		const byKey = new Map(offers.map((offer) => [offer.key, offer]))
		this.things = this.things.filter((thing) => byKey.has(base(thing.key)))
		const free = Array.from({ length: this.slots }, (_, i) => i).filter(
			(slot) => !this.things.some((thing) => thing.slot === slot),
		)
		for (const slot of this.awayFirst(shuffle(this.rng, free))) {
			const here = new Set(this.things.map((thing) => base(thing.key)))
			const hasRight = this.things.some((thing) => byKey.get(base(thing.key))?.right)
			const fresh = offers.filter((offer) => !here.has(offer.key))
			// two of the same step say nothing
			const again = this.endless && this.question?.aim !== "solve"
			const pool = fresh.length > 0 ? fresh : again ? offers : []
			const rights = pool.filter((offer) => offer.right)
			const from = !hasRight && rights.length > 0 ? rights : pool
			const offer = from[Math.floor(this.rng() * from.length)]
			if (offer === undefined) continue
			this.things.push(
				this.thing(this.endless ? `${offer.key}#${this.made++}` : offer.key, offer, slot),
			)
		}
		// a number that has just gone out of reach may have left nothing right on screen
		if (!this.things.some((thing) => byKey.get(base(thing.key))?.right)) {
			const right = offers.find((offer) => offer.right)
			const out = this.things[0]
			if (right !== undefined && out !== undefined)
				this.things[0] = this.thing(
					this.endless ? `${right.key}#${this.made++}` : right.key,
					right,
					out.slot,
				)
		}
		// for the keyboard and a screen reader they go by where they are, not by which was put there first
		this.things = this.things.toSorted((a, b) => a.slot - b.slot)
	}

	/** The moves that take the marker along, and the one that says it is there. */
	private nudges(): Option[] {
		const q = this.question
		if (q?.aim !== "place" || this.you !== "body") return []
		const flat = isFlat(q)
		const moves: Partial<Record<Nudge, Move>> =
			this.does === "march"
				? { more: "march", here: "freeze" }
				: flat
					? {
							less: "left",
							more: "right",
							down: "squat",
							up: this.seated ? "hands-up" : "jump",
							here: "clap",
						}
					: { less: "left", more: "right", here: "hands-up" }
		return NUDGES.flatMap((key) => {
			const by = moves[key]
			if (by === undefined) return []
			const item = named(NUDGE_WORDS[key][flat ? 1 : 0])
			return [{ key, item, move: by, right: key === this.nextNudge, wrong: false, glow: false }]
		})
	}

	/** The nearest place that is right. */
	get goal(): Spot | null {
		const q = this.question
		if (q?.aim !== "place") return null
		const [i, j] = this.spot
		const away = ([a, b]: Spot) => Math.abs(a - i) + Math.abs(b - j)
		return (
			q.at
				.map(([x, y]): Spot => [indexOf(q.x, x!), q.y ? indexOf(q.y, y!) : 0])
				.toSorted((a, b) => away(a) - away(b))[0] ?? null
		)
	}
	/** The step that goes towards it. */
	get nextNudge(): Nudge {
		const q = this.question
		const goal = this.goal
		if (q?.aim !== "place" || goal === null || isAt(q, this.spot)) return "here"
		if (this.does === "march") return "more"
		const [i, j] = this.spot
		if (goal[0] === i) return goal[1] > j ? "up" : "down"
		if (!isRound(q)) return goal[0] > i ? "more" : "less"
		const round = stepsIn(q.x)
		return (goal[0] - i + round) % round <= round / 2 ? "more" : "less"
	}

	/** Where the marker is on the stage. */
	get marker(): { readonly x: number; readonly y: number } | null {
		const q = this.question
		return q?.aim === "place" ? placeOf(q, this.spot, this.width) : null
	}
	/** The marker is where somebody just said it was, and it wasn't. */
	get isRefused(): boolean {
		return this.refused === this.spot.join()
	}
	/** The last hint: the place itself is lit up. */
	get lit(): boolean {
		return this.misses >= 3
	}
	/** How far along a body is with saying "here", 0 to 1. */
	get sure(): number {
		return this.moved ? Math.min(1, this.stayed / HERE_SECONDS) : 0
	}

	/** Moves the marker by a step, or says it is there. */
	nudge(key: Nudge): void {
		const q = this.question
		if (q?.aim !== "place" || this.phase !== "play") return
		if (key === "here") {
			this.isHere(q)
			return
		}
		// one that runs by itself waits for whoever would rather take it step by step
		this.runs = null
		const across = key === "less" ? -1 : key === "more" ? 1 : 0
		const up = key === "down" ? -1 : key === "up" ? 1 : 0
		this.goTo(this.does === "march" ? marched(q, this.spot) : stepped(q, this.spot, across, up))
		// the hero goes along
		const { x, y } = placeOf(q, this.spot, this.width)
		for (const hero of this.heroes) {
			if (this.you !== "slide" || q.on === "line") hero.x = x
			if (this.you === "steer" && q.on !== "line") hero.y = y
		}
	}

	private goTo(spot: Spot): void {
		if (spot[0] === this.spot[0] && spot[1] === this.spot[1]) return
		this.spot = spot
		this.stayed = 0
		this.refused = ""
		this.quiet = 0
		if (this.you === "body") this.options = this.nudges()
		this.version++
	}

	/** Whoever plays says: this is the place. */
	private isHere(q: Extract<Question, { aim: "place" }>): void {
		const label = nameOf(q, this.spot)
		this.stayed = 0
		if (isAt(q, this.spot)) {
			this.right("here", label, label)
			return
		}
		this.refused = this.spot.join()
		// the next answer takes going somewhere again
		this.entry = undefined
		this.moved = false
		this.wrongs.push(label)
		this.miss("here", label, this.misses > 0 ? hintFor(q, this.spot) : "")
	}

	/** A finger, a body or a hero at a place: the marker goes along, and a body that stays says "here". */
	private follow(q: Extract<Question, { aim: "place" }>, dt: number, input: Input): void {
		if (this.you === "hop") {
			this.runOn(q)
			if (input.heroes.some((hero) => hero.jump)) this.isHere(q)
			return
		}
		const at = (x: number, y: number) => spotNear(q, this.spot, x, y, this.width)
		const wants: { spot: Spot; body: boolean; x: number; y: number }[] = []
		if (this.you === "hands")
			for (const hand of input.hands) {
				const spot = at(hand.x, hand.y)
				if (spot !== null) wants.push({ spot, body: hand.by === "body", x: hand.x, y: hand.y })
			}
		else
			for (const { x, y, by } of input.heroes) {
				if (x === undefined) continue
				const line = q.on === "line"
				const most = stepsIn(q.x) - (isRound(q) ? 1 : 0)
				const spot =
					this.you === "slide" && !line
						? ([Math.round(clamp(x, 0, 1) * most), 0] as const)
						: at(clamp(x, 0, 1) * this.width, line ? placeOf(q, [0, 0], 1).y : (y ?? 0.5) * HEIGHT)
				if (spot !== null)
					wants.push({
						spot,
						body: by !== "pointer",
						x: x * this.width,
						y: line || this.you === "slide" ? 0 : (y ?? 0.5) * HEIGHT,
					})
			}
		// a finger says more than a body in front of the camera
		const want = wants.find(({ body }) => !body) ?? wants[0]
		// a hand that comes from somewhere else has chosen; somebody who just stands there hasn't yet
		if (this.entry === undefined && (want !== undefined || this.you === "hands"))
			this.entry = want ? { x: want.x, y: want.y } : null
		if (want === undefined) {
			this.stayed = Math.max(0, this.stayed - dt * 2)
			return
		}
		this.goTo(want.spot)
		if (!want.body || this.isRefused) return
		// nobody stands quite still, and on a line of many marks a sway is a mark or two
		const from = this.entry
		if (!from || Math.hypot(want.x - from.x, want.y - from.y) > this.width * BODY_MOVED)
			this.moved = true
		this.stayed += dt
		if (
			this.stayed >= HERE_SECONDS &&
			(this.moved || (this.stayed >= LUCKY_SECONDS && isAt(q, this.spot)))
		)
			this.isHere(q)
	}

	/** A hero that runs along the line by itself, there and back, for somebody who jumps to say "here". */
	private runOn(q: Extract<Question, { aim: "place" }>): void {
		if (this.runs === null || this.time - this.runs.at < RUN_SECONDS / this.usual) return
		const on = stepped(q, this.spot, this.runs.way, 0)
		const turns = on[0] === this.spot[0]
		const way = turns ? (this.runs.way === 1 ? -1 : 1) : this.runs.way
		const { quiet } = this
		this.goTo(turns ? stepped(q, this.spot, way, 0) : on)
		// it goes by itself: nobody has done anything
		this.quiet = quiet
		this.runs = { way, at: this.time }
	}

	/** The move that counts one, in a "do". */
	private countedBy(move: Move): Move {
		if (this.does === "march") return "march"
		return this.seated && move === "jump" ? "hands-up" : move
	}

	/** What is here now, to freeze on or march past. */
	private march(offers: readonly Offer[]): void {
		let now = offers.find((offer) => offer.key === this.here?.key)
		if (now === undefined) {
			now = this.nextBy(offers)
			if (now === undefined) return
			this.arrive(now.key, null)
		}
		const lit = this.misses >= 3
		this.options = [
			{ ...now, move: "freeze", wrong: false, glow: lit && now.right },
			{
				key: PAST,
				item: NOT_THIS,
				move: "march",
				right: !now.right,
				wrong: false,
				glow: lit && !now.right,
			},
		]
	}

	/** The one that hasn't come by for longest. */
	private nextBy(offers: readonly Offer[]): Offer | undefined {
		const when = (offer: Offer) => this.cameBy.get(offer.key) ?? -1
		const others = offers.filter((offer) => offer.key !== this.here?.key)
		const long = Math.min(...others.map(when))
		const next = others.filter((offer) => when(offer) === long)
		return next[Math.floor(this.rng() * next.length)] ?? offers[0]
	}

	private arrive(key: string, before: string | null): void {
		this.here = { key, before, since: this.time, marched: 0 }
		this.cameBy.set(key, this.time)
	}

	/** Marched past what is here: the next one comes by. */
	private goBy(): void {
		const offers = this.offers()
		const next = this.nextBy(offers)
		if (next === undefined) return
		this.quiet = 0
		this.arrive(next.key, this.here?.key ?? null)
		this.events.push({ t: "passed" })
		this.march(offers)
		this.version++
	}

	/** Somebody marching or stopping, in front of the camera. */
	private marching(dt: number, { steps, on, froze }: March): void {
		if (this.placing) {
			// whoever stops where they began hasn't gone anywhere yet
			if (steps > 0) {
				this.moved = true
				this.nudge("more")
			} else if (froze && this.moved && !this.isRefused) this.nudge("here")
			return
		}
		const has = (move: Move) => this.options.find((option) => option.move === move)
		if (!this.parade) {
			const step = has("march")
			if (step && steps > 0) this.get(step.key)
			else if (froze) this.move("freeze")
			return
		}
		if (this.here === null) return
		if (froze) {
			const { key, before, since } = this.here
			const late = before !== null && this.time - since < DECIDED_SECONDS
			if (late && this.offers().some((offer) => offer.key === before)) {
				this.arrive(before, key)
				this.march(this.offers())
				this.version++
			}
			this.get(this.here.key)
		} else if (on) {
			this.here.marched += dt
			if (this.here.marched >= PASS_SECONDS / this.pace) this.goBy()
		}
	}

	/** Up to `most` of the offers, one that is right always among them, in their own order. */
	private some(offers: readonly Offer[], most: number): Offer[] {
		if (offers.length <= most) return [...offers]
		const right = offers.find((offer) => offer.right)
		const rest = shuffle(
			this.rng,
			offers.filter((offer) => offer !== right),
		).slice(0, most - (right === undefined ? 0 : 1))
		const kept = new Set([right, ...rest])
		return offers.filter((offer) => kept.has(offer))
	}

	private thing(key: string, offer: Offer, slot: number): Thing {
		return {
			key,
			item: offer.item,
			slot,
			x: -999,
			y: -999,
			r: 1,
			held: 0,
			wrong: false,
			glow: this.misses >= 3 && this.shines(offer.key),
			carried: false,
			born: this.time,
			wrongUntil: 0,
			heldBy: null,
			by: "body",
			unheld: 0,
			over: { bin: -1, seconds: 0 },
		}
	}

	/** Where a thing is now, and how big: a line for each path. */
	private placeAt(thing: Pick<Thing, "slot" | "born">): { x: number; y: number; r: number } {
		const { width: w, slots: n } = this
		const { slot } = thing
		const age = this.time - thing.born
		const bottom = this.bins.length > 0 ? this.binTop - 25 : 970
		const top = 30
		const most = this.biggest
		if (this.you === "hop") {
			const speed = 300 * this.pace
			const r = Math.min(most, 105)
			const gap = Math.max(speed * 1.7, r * 3)
			const loop = Math.max(gap * n, w + 4 * r)
			// all by one clock, so one that comes in later keeps its distance from the others
			const gone = speed * (this.time - this.askedAt)
			return { x: wrap(w + r + gap * slot - gone + 2 * r, loop) - 2 * r, y: GROUND - 345, r }
		}
		if (this.waves) {
			const r = this.laneR(n)
			const y = -r + 190 * this.pace * age
			return { x: (w * (slot + 0.5)) / n, y: this.path === "rise" ? HEIGHT - y : y, r }
		}
		switch (this.path) {
			case "still":
			case "wander":
			case "come": {
				// a stage taller than it is wide has room at its foot for a hero to start in
				const foot = this.you === "steer" && bottom > 800 && w < HEIGHT && n <= 4 ? 800 : bottom
				const { columns, cw, ch } = this.grid(w, foot - top)
				const r = Math.min(most, 0.42 * Math.min(cw, ch))
				const x = cw * ((slot % columns) + 0.5)
				const y = top + ch * (Math.floor(slot / columns) + 0.5)
				if (this.path === "still") return { x, y, r }
				if (this.path === "come") {
					const seconds = 3.8 / this.pace
					const p = wrap(age / seconds + slot / n, 1)
					return { x, y, r: r * (0.3 + 0.8 * Math.sin(Math.PI * p)) }
				}
				const room = { x: Math.max(0, cw / 2 - r), y: Math.max(0, ch / 2 - r) }
				const turn = 0.75 * this.pace * this.time + slot * 1.9
				return {
					x: x + room.x * Math.sin(turn),
					y: y + room.y * Math.sin(turn * 1.3 + slot),
					r,
				}
			}
			case "fall":
			case "rise": {
				const r = this.laneR(n)
				const loop = bottom + 2 * r
				const y = wrap(165 * this.pace * age + (slot % 2 ? loop / 2 : 0) + slot * 37, loop) - r
				const x = clamp((w * (slot + 0.5)) / n, r, w - r)
				return { x, y: this.path === "rise" ? bottom - y : y, r }
			}
			case "cross": {
				const row = (bottom - top) / n
				const r = Math.min(most, 0.45 * row)
				const loop = w + 2 * r
				const x = wrap(190 * this.pace * age + slot * 0.37 * loop, loop) - r
				return { x: slot % 2 ? w - x : x, y: top + row * (slot + 0.5), r }
			}
			case "arc": {
				const r = this.laneR(n)
				const p = wrap(age / (3.6 / this.pace) + slot / n + 0.1, 1)
				const lean = (slot % 2 ? -1 : 1) * 0.35 * (w / n) * (p - 0.5)
				return {
					x: clamp((w * (slot + 0.5)) / n + lean, r, w - r),
					y: bottom + r - 4 * p * (1 - p) * (bottom - top - r + 60),
					r,
				}
			}
			case "orbit": {
				const half = (bottom - top) / 2
				const share = 0.9 * Math.sin(Math.PI / Math.max(3, n))
				const r = Math.min(most, (share * Math.min(half, w / 2)) / (1 + share))
				const ry = Math.min(half, w / 2) - r
				const rx = Math.min(w / 2 - r, ry * 1.5)
				const turn = (190 * this.pace * this.time) / Math.max(ry, 200) + (2 * Math.PI * slot) / n
				return { x: w / 2 + rx * Math.cos(turn), y: top + half + ry * Math.sin(turn), r }
			}
		}
	}

	/** The columns that give each slot the most room. */
	private grid(w: number, h: number): { columns: number; cw: number; ch: number } {
		let best = { columns: 1, cw: w, ch: h / this.slots }
		for (let columns = 1; columns <= this.slots; columns++) {
			const cw = w / columns
			const ch = h / Math.ceil(this.slots / columns)
			if (Math.min(cw, ch) > Math.min(best.cw, best.ch)) best = { columns, cw, ch }
		}
		return best
	}

	/** Moves the game on by `dt` seconds. */
	step(dt: number, input: Input = STILL): PlayEvent[] {
		if (this.phase === "done") return this.flush()
		// a page that was away for a while goes on from where it was
		const seconds = Math.min(dt, 0.1)
		this.time += seconds
		this.since += seconds
		this.quiet += seconds
		this.moveThings()
		this.moveHeroes(seconds, input)
		if (this.phase === "ask" && this.since >= ASK_SECONDS) this.phase = "play"
		else if (this.phase === "cheer") {
			if (this.since >= this.cheers) this.next()
		} else if (this.phase === "play" && this.theirTurn) {
			if (this.since >= THEIR_SECONDS) this.addTheirs()
		} else if (this.phase === "play") {
			const q = this.question
			if (q?.aim === "place" && this.you !== "body") this.follow(q, seconds, input)
			else if (this.you === "body") {
				for (const move of input.moves) this.move(move)
				// a move may have been the last one needed
				if (input.march && this.phase === "play") this.marching(seconds, input.march)
			} else if (this.you === "hands") this.reachHands(seconds, input.hands)
			else this.reachHeroes(seconds)
			// never while the question is still being said
			const said = this.aloud.length / SPOKEN_LETTERS + (this.index === 0 ? HOW_SECONDS : 0)
			const digits = this.aloud.match(/\d/g)?.length ?? 0
			const work = DIGIT_SECONDS * Math.max(0, digits - EASY_DIGITS)
			if (this.quiet > said + (this.parade ? MARCH_NUDGE_SECONDS : NUDGE_SECONDS + work)) {
				this.quiet = 0
				const say = this.reminder
				this.events.push({ t: "nudge", say: this.parade ? `March along! ${say}` : say })
			}
		}
		return this.flush()
	}

	/** What is said to somebody who hasn't done anything for a while. */
	private get reminder(): string {
		const q = this.question
		if (q?.aim === "solve") return `Now it's ${equationText(this.equation)}. Get x alone.`
		if (q?.aim !== "race") return this.aloud
		const adds = either(this.offers().map(({ item }) => item.label))
		const does = q.base === undefined ? "Add" : "Multiply by"
		return `It's at ${amount(this.sum, q.parts, q.base)}. ${does} ${adds}.`
	}

	private flush(): PlayEvent[] {
		const out = this.events
		this.events = []
		return out
	}

	private moveThings(): void {
		for (const thing of this.things) {
			if (!thing.carried) Object.assign(thing, this.placeAt(thing))
			if (thing.wrong && this.time >= thing.wrongUntil) {
				thing.wrong = false
				this.version++
			}
		}
		for (const option of this.options)
			if (option.wrong && this.quiet > 0.9) {
				option.wrong = false
				this.version++
			}
		const lead = this.waves ? this.things[0] : undefined
		const past = lead && (this.path === "rise" ? lead.y < -lead.r : lead.y > HEIGHT + lead.r)
		if (this.phase !== "cheer" && this.waves && (past || this.things.length === 0)) {
			this.things = []
			this.waveSpent = false
			this.fill()
			for (const thing of this.things) Object.assign(thing, this.placeAt(thing))
			this.version++
		}
	}

	/** The player's hero. A new one starts where its player already is, so getting there is no move. */
	private hero(player: number, want?: { x?: number | undefined; y?: number | undefined }): Hero {
		const had = this.heroes.find((hero) => hero.player === player)
		if (had) return had
		const x =
			this.you === "hop"
				? this.width * (0.24 + 0.12 * player)
				: clamp(want?.x ?? this.between, 0, 1) * this.width
		const q = this.question
		if (q?.aim === "place") {
			const at = placeOf(q, this.spot, this.width)
			// on a line it stands on it; a slider under a dial goes along the foot
			const y =
				q.on === "line" || this.you === "hop"
					? at.y - ABOVE
					: this.you === "slide"
						? footOf(this.width) - HERO_R
						: at.y
			const made: Hero = { player, x: at.x, y, air: null, moved: -Infinity, from: { x: at.x, y } }
			this.heroes.push(made)
			this.version++
			return made
		}
		const usual =
			this.you === "hop"
				? GROUND
				: this.you === "slide"
					? this.path === "rise"
						? 170
						: 860
					: this.bins.length > 0
						? this.binTop - 155
						: 860
		const y = this.you === "steer" && want?.y !== undefined ? clamp(want.y, 0, 1) * HEIGHT : usual
		const at = this.you === "steer" && want?.x === undefined ? this.clearOf(x, y) : { x, y }
		const hero: Hero = { player, ...at, air: null, moved: -Infinity, from: at }
		this.heroes.push(hero)
		this.version++
		return hero
	}

	/** Where a runner starts: in the middle, or between two lanes when one comes down there, so it hides none. */
	private get between(): number {
		const n = this.slots
		return this.waves && n > 1 && n % 2 === 1 ? (n - 1) / 2 / n : 0.5
	}

	/**
	 * A place to start that is on nothing: whatever it starts on would look chosen. Things that wander about
	 * are kept clear of wherever they get to in the first seconds.
	 */
	private clearOf(x: number, y: number): { x: number; y: number } {
		const now = this.time
		const ways = this.things.flatMap((thing) =>
			Array.from({ length: this.path === "wander" ? CLEAR_SECONDS * 2 : 1 }, (_, i) => {
				this.time = now + i / 2
				return this.path === "wander" ? this.placeAt(thing) : thing
			}),
		)
		this.time = now
		const room = (at: { x: number; y: number }) =>
			Math.min(...ways.map((thing) => Math.hypot(thing.x - at.x, thing.y - at.y) - thing.r))
		const most = this.bins.length > 0 ? this.binTop - 155 : HEIGHT - HERO_R
		let best = { x, y }
		for (let i = 0; i <= 8; i++)
			for (let j = 0; j <= 8 && room(best) < HERO_CLEAR; j++) {
				const at = {
					x: HERO_R + ((this.width - 2 * HERO_R) * i) / 8,
					y: most - ((most - HERO_R) * j) / 8,
				}
				if (room(at) > room(best)) best = at
			}
		return best
	}

	private moveHeroes(dt: number, input: Input): void {
		if (this.you === "hands" || this.you === "body") return
		if (this.placing && this.you === "hop") {
			// it runs along by itself
			const { x, y } = this.marker!
			const hero = this.hero(0)
			hero.x += (x - hero.x) * Math.min(1, 9 * dt)
			hero.y += (y - ABOVE - hero.y) * Math.min(1, 9 * dt)
			return
		}
		const along =
			this.you === "slide" || (this.question?.aim === "place" && this.question.on === "line")
		for (const want of input.heroes) {
			const hero = this.hero(want.player, want)
			if (this.you === "hop") {
				if (want.jump && hero.air === null) {
					hero.air = JUMP_UP
					hero.spent = false
				}
			} else {
				const to = {
					x: want.x === undefined ? hero.x : clamp(want.x, 0, 1) * this.width,
					y: want.y === undefined || along ? hero.y : clamp(want.y, 0, 1) * HEIGHT,
				}
				const away = Math.hypot(to.x - hero.x, to.y - hero.y)
				const go = Math.min(away, (this.you === "slide" ? 1900 : 1100) * dt)
				if (away > 0.5) {
					hero.x += ((to.x - hero.x) / away) * go
					hero.y += ((to.y - hero.y) / away) * go
				}
			}
			if (Math.hypot(hero.x - hero.from.x, hero.y - hero.from.y) > this.width * HERO_MOVED) {
				hero.moved = this.time
				hero.from = { x: hero.x, y: hero.y }
			}
		}
		this.hero(0)
		for (const hero of this.heroes) {
			// on a line it goes no further than the last mark
			const q = this.question
			const edge =
				q?.aim === "place" && q.on === "line" ? placeOf(q, [0, 0], this.width).x : HERO_R * 0.6
			hero.x = clamp(hero.x, edge, this.width - edge)
			if (hero.air === null) continue
			hero.y -= hero.air * dt
			hero.air -= GRAVITY * dt
			if (hero.y >= GROUND) {
				hero.y = GROUND
				hero.air = null
			}
		}
	}

	/** The thing nearest to a place, or to the way there from `from`. */
	private at(x: number, y: number, extra = 0, from = { x, y }): Thing | undefined {
		const [dx, dy] = [x - from.x, y - from.y]
		const long = dx * dx + dy * dy
		let best: Thing | undefined
		let near = Infinity
		for (const thing of this.things) {
			if (thing.wrong || thing.carried) continue
			// one that is still far away can't be reached yet
			if (this.path === "come" && this.you === "hands" && thing.r < 45) continue
			const along =
				long === 0 ? 1 : clamp(((thing.x - from.x) * dx + (thing.y - from.y) * dy) / long, 0, 1)
			const away = Math.hypot(thing.x - from.x - along * dx, thing.y - from.y - along * dy)
			if (away <= thing.r + extra && away < near) {
				best = thing
				near = away
			}
		}
		return best
	}

	private binAt(x: number, y: number): number {
		const from = (bin: Bin) => Math.abs(y - bin.y)
		const near = this.bins
			.filter((bin) => Math.abs(x - bin.x) <= bin.w / 2 && from(bin) <= bin.h / 2 + 30)
			.toSorted((a, b) => from(a) - from(b))[0]
		return near ? this.bins.indexOf(near) : -1
	}

	private reachHands(dt: number, hands: readonly Hand[]): void {
		const touched = new Set<string>()
		for (const thing of this.things)
			if (thing.carried) {
				const held = hands.some((hand) => hand.id === thing.heldBy)
				thing.unheld = held ? 0 : thing.unheld + dt
				// a finger lifts at once; a hand the camera loses for a moment still has it
				if (!held && (thing.by === "pointer" || thing.unheld > LOST_HAND_SECONDS)) {
					// put down on a box that has another above it, which it was carried over
					if (thing.by === "pointer" && thing.over.bin >= 0) this.place(thing, thing.over.bin)
					else this.letGo(thing)
				}
			}
		for (const hand of hands) {
			const carried = this.things.find((thing) => thing.heldBy === hand.id && thing.carried)
			if (carried) {
				carried.x = hand.x
				carried.y = hand.y
				this.over(carried, this.binAt(hand.x, hand.y), dt)
				continue
			}
			if (hand.tap && this.selected !== null) {
				const bin = this.binAt(hand.x, hand.y)
				const chosen = this.things.find((thing) => thing.key === this.selected)
				if (bin >= 0 && chosen) {
					this.place(chosen, bin)
					continue
				}
			}
			const swipe = hand.by === "body" ? hand.swipe === true : hand.speed >= SLICE_SPEED
			const slicing = this.does === "slice" && this.bins.length === 0
			const from = slicing && swipe ? hand.from : undefined
			const thing = this.at(hand.x, hand.y, hand.by === "body" ? 25 : 14, from)
			if (thing === undefined) continue
			// in a race everything counts, so a hand still up from the last turn has to mean it
			const stay = Math.max(
				hand.stay ?? BODY_TOUCH_SECONDS,
				this.question?.aim === "race" ? HOLD_SECONDS : 0,
			)
			if (this.bins.length > 0) {
				if (hand.by === "pointer" ? hand.tap : this.holding(thing, dt, stay, touched))
					this.pickUp(thing, hand.id, hand.by)
				continue
			}
			if (this.does === "slice") {
				if (swipe || hand.tap) this.get(thing.key)
			} else if (this.does === "hold") {
				if (this.holding(thing, dt, Math.max(HOLD_SECONDS, hand.stay ?? 0), touched))
					this.get(thing.key)
			} else if (hand.by === "pointer") {
				if (hand.tap) this.get(thing.key)
			} else if (this.holding(thing, dt, stay, touched)) this.get(thing.key)
		}
		this.release(dt, touched)
	}

	private holding(thing: Thing, dt: number, seconds: number, touched: Set<string>): boolean {
		if (!touched.has(thing.key)) thing.held = Math.min(1, thing.held + dt / seconds)
		touched.add(thing.key)
		return thing.held >= 1
	}

	private release(dt: number, touched: ReadonlySet<string>): void {
		for (const thing of this.things)
			if (!touched.has(thing.key)) thing.held = Math.max(0, thing.held - dt * 3)
	}

	private reachHeroes(dt: number): void {
		const touched = new Set<string>()
		for (const hero of this.heroes) {
			const id = `hero${hero.player}`
			const carried = this.things.find((thing) => thing.heldBy === id)
			if (carried) {
				carried.x = hero.x
				carried.y = hero.y - HERO_R
				this.over(carried, this.binAt(hero.x, hero.y), dt)
				continue
			}
			const extra = HERO_R * (this.you === "hop" ? 0.75 : 0.5)
			const thing = this.at(hero.x, hero.y, extra)
			if (thing === undefined) continue
			if (this.you !== "hop" && !this.chose(hero, thing)) continue
			if (this.you === "steer") {
				const seconds = this.does === "hold" ? HOLD_SECONDS : HERO_TOUCH_SECONDS
				if (!this.holding(thing, dt, seconds, touched)) continue
				if (this.bins.length > 0) this.pickUp(thing, id)
				else this.get(thing.key)
			} else if (this.you === "hop") {
				if (hero.air !== null && !hero.spent) {
					hero.spent = true
					this.get(thing.key)
				}
			} else {
				if (this.waves && this.waveSpent) continue
				this.waveSpent = true
				this.get(thing.key)
			}
		}
		this.release(dt, touched)
	}

	/**
	 * Whether a hero is at a thing because it went there. One that stays where it is gets nothing wrong.
	 * It may wait a while for what is right, but not for ever, or standing still would win every game.
	 */
	private chose(hero: Hero, thing: Thing): boolean {
		if (this.question?.aim === "race") return hero.moved >= this.raceTurnAt
		const right = this.isRight(thing.key)
		if (this.waves)
			return (
				(right && this.things.length === 1) ||
				hero.moved >= (right ? this.waveAt.before : this.waveAt.now)
			)
		const { right: long, wrong: short } = MOVED_SECONDS
		return this.time - hero.moved < (right ? long / Math.min(1, this.pace) : short)
	}

	private move(move: Move): void {
		const option = this.options.find((each) => each.move === move)
		if (option && this.quiet > 0.35) this.get(option.key)
	}

	private pickUp(thing: Thing, by: string, kind: Hand["by"] = "body"): void {
		thing.by = kind
		thing.unheld = 0
		thing.over = { bin: -1, seconds: 0 }
		thing.carried = true
		thing.heldBy = by
		thing.held = 0
		this.selected = thing.key
		this.quiet = 0
		this.version++
	}

	/**
	 * Carried over a place, or none. A body may be on its way to another, so it has to stay a moment. A
	 * finger puts it there at once, or when it lifts if the boxes are in rows and one is in the way.
	 */
	private over(thing: Thing, bin: number, dt: number): void {
		thing.over = { bin, seconds: thing.over.bin === bin ? thing.over.seconds + dt : 0 }
		const inRows = this.bins.some((each) => each.y !== this.bins[0]!.y)
		const placed = thing.by === "pointer" ? !inRows : thing.over.seconds >= PLACE_SECONDS
		if (bin >= 0 && placed) this.place(thing, bin)
	}

	/** Put down short of a place: it goes back to its path, still the one picked. */
	private letGo(thing: Thing): void {
		thing.carried = false
		thing.heldBy = null
		this.version++
	}

	/** Whether getting this now would be right. */
	isRight(key: string): boolean {
		const base = key.split("#")[0]
		return this.offers().find((offer) => offer.key === base)?.right ?? false
	}

	/** What a hint lights up: of several weights that still fit the biggest, so nobody loads 7,000 ones. */
	private shines(key: string): boolean {
		const q = this.question
		if (q?.aim !== "weigh" || !this.isRight(key)) return this.isRight(key)
		const value = (each: string) => q.values[Number(each.slice(1))] ?? 0
		const fits = this.offers().filter((offer) => offer.right)
		return value(key.split("#")[0]!) === Math.max(...fits.map((offer) => value(offer.key)))
	}

	/** Where a thing goes, for "sort". */
	binOf(key: string): number {
		const q = this.question
		return q?.aim === "sort" ? (q.items[Number(key.slice(1))]?.bin ?? -1) : -1
	}

	/** What the keyboard, a switch or a screen reader does: gets a thing, or picks it and then its place. */
	act(key: string): void {
		if (this.phase !== "play" || this.theirTurn) return
		if (this.placing) {
			if (isNudge(key)) this.nudge(key)
			return
		}
		if (key.startsWith("bin:")) {
			const chosen = this.things.find((thing) => thing.key === this.selected)
			if (chosen) this.place(chosen, Number(key.slice(4)))
			return
		}
		if (this.bins.length > 0) {
			if (!this.things.some((thing) => thing.key === key)) return
			this.selected = key
			this.quiet = 0
			this.version++
			return
		}
		this.get(key)
	}

	private place(thing: Thing, bin: number): void {
		const q = this.question
		if (q?.aim !== "sort") return
		this.letGo(thing)
		this.selected = null
		if (this.binOf(thing.key) === bin) this.right(thing.key, thing.item.label, thing.item.label)
		else {
			this.slip(q.items[Number(thing.key.slice(1))], q.bins[bin]?.label ?? "")
			this.miss(thing.key, thing.item.label, `Not ${inSentence(q.bins[bin]?.label ?? "there")}.`)
		}
	}

	private get(key: string): void {
		const q = this.question
		if (this.placing) {
			if (isNudge(key)) this.nudge(key)
			return
		}
		const base = key.split("#")[0]!
		if (base === PAST && this.parade) {
			this.goBy()
			return
		}
		const offer = this.offers().find((each) => each.key === base)
		if (q === undefined || offer === undefined) return
		if (q.aim === "race") {
			this.add(q, Number(base.slice(1)), key)
			return
		}
		if (q.aim === "weigh") {
			this.weigh(q, base, key)
			return
		}
		if (q.aim === "solve") {
			this.solve(q, base, key)
			return
		}
		if (q.aim === "pattern" && offer.right) {
			this.count++
			this.right(key, offer.item.label, offer.item.label)
			return
		}
		const told = (value: number) =>
			q.aim === "make" ? amount(value, q.parts, q.base) : amount(value)
		if (q.aim === "make") {
			const value = q.values[Number(base.slice(1))]!
			const total = this.sum + value
			if (!this.signed && total > q.target + 1e-6) {
				this.wrongs.push(told(total))
				this.miss(
					key,
					offer.item.label,
					`${told(this.sum)} ${q.base === undefined ? "and" : "times"} ${told(value)} is more than ${told(q.target)}.`,
				)
				return
			}
			this.sum = Number(total.toFixed(3))
			if (!this.signed && total < q.target - 1e-6 && !reaches(q.target - total, q.values)) {
				this.sum = 0
				this.used = 0
				this.misses++
				this.wrongs.push(told(total))
				this.events.push({
					t: "over",
					say: `${told(total)}. Nothing here makes the rest. Start again from zero.`,
				})
				this.after(key)
				return
			}
			this.used++
			const made = Math.abs(total - q.target) < 1e-6 && q.fewest !== undefined
			this.right(
				key,
				offer.item.label,
				made ? `${told(total)}. ${this.fewestWords(q.fewest!)}` : told(total),
			)
			return
		}
		if (!offer.right) {
			const { label } = offer.item
			if (q.aim === "sort" || (q.aim === "every" && this.judging)) {
				// what was wrong is where it was put, or the yes or no it was given
				const item = q.aim === "sort" ? this.nextOf(q.items) : this.judged(q)?.item
				this.slip(item, label)
				this.miss(
					key,
					item?.label ?? label,
					q.aim === "sort" ? `Not ${inSentence(label)}.` : "Look again.",
				)
				return
			}
			this.wrongs.push(label)
			this.miss(key, label, "")
			return
		}
		if (q.aim === "do") {
			const said = words(q.from + q.by * this.count)
			this.count++
			this.right(key, said, said)
			return
		}
		this.right(key, offer.item.label, offer.item.label)
	}

	/** Puts a weight on, or weighs what is there. Only the scale says that it is too much or too little. */
	private weigh(q: Extract<Question, { aim: "weigh" }>, base: string, key: string): void {
		if (base !== WEIGH) {
			this.sum = Number((this.sum + q.values[Number(base.slice(1))]!).toFixed(3))
			this.used++
			this.weighed = null
			const label = amount(this.sum, q.parts)
			this.right(key, label, label)
			return
		}
		if (this.used === 0) {
			this.quiet = 0
			this.events.push({ t: "nudge", say: "Put something on it first." })
			return
		}
		const label = amount(this.sum, q.parts)
		const off = this.sum - q.target
		if (Math.abs(off) < 1e-6) {
			this.weighed = "level"
			this.right(key, label, `${label}. It balances!`)
			return
		}
		this.wrongs.push(label)
		this.weighed = off > 0 ? "heavy" : "light"
		if (off > 0) {
			this.sum = 0
			this.used = 0
		}
		this.miss(key, label, off > 0 ? "Too heavy. Start again." : "Too light. Add some more.")
		if (this.you === "body") this.fill()
	}

	/** Does the same to both sides. Whatever was true stays true, so nothing here is a miss. */
	private solve(q: Extract<Question, { aim: "solve" }>, name: string, key: string): void {
		const step = stepsFrom(this.equation).find((each) => each.name === name)
		if (step === undefined) return
		this.equation = step.to
		this.used++
		const now = equationText(step.to)
		this.right(key, name, isSolved(step.to) ? `${now}. ${this.fewestWords(q.fewest)}` : now)
	}

	/** How many it took, beside how few it can: something to go for, and never a miss. */
	private fewestWords(least: number): string {
		return this.used <= least
			? `You used ${this.used}. Nobody can do it with fewer!`
			: `You used ${this.used}. It can be done with ${least}.`
	}

	/** One turn of a race: the number goes up, and it is the next one's turn, or somebody is there. */
	private add(q: Extract<Question, { aim: "race" }>, i: number, key: string): void {
		const by = this.adder
		const value = q.values[i]!
		const label = amount(value, q.parts, q.base)
		const [sign, does] = q.base === undefined ? ["+", "add"] : ["×", "multiply by"]
		this.sum = Number((this.sum + value).toFixed(3))
		const at = amount(this.sum, q.parts, q.base)
		const over = this.sum >= q.target - 1e-6
		if (by !== null) {
			const thing = this.things.find((each) => each.key === key)
			const place = { x: thing?.x ?? this.width / 2, y: thing?.y ?? HEIGHT / 2 }
			this.events.push({ t: "right", label: `${sign}${label}`, say: "", ...place })
		}
		this.things = []
		this.options = []
		this.since = 0
		this.quiet = 0
		this.version++
		if (over) {
			this.phase = "cheer"
			this.cheers = 2 * CHEER_SECONDS
			this.races[by === null || (by === 1 && this.racers.length === 2) ? 1 : 0]++
			this.firsts++
			this.stars++
			this.events.push({ t: "raced", by, at })
			this.events.push({
				t: "round",
				first: true,
				missed: null,
				player: this.player,
				counts: false,
			})
			return
		}
		this.racer = (this.racer + 1) % this.racers.length
		this.turnTo()
		if (this.theirTurn) {
			this.events.push({ t: "nudge", say: `That's ${at}.` })
			return
		}
		this.fill()
		this.moveThings()
		if (by === null)
			this.events.push({
				t: "theirs",
				say: `I ${does} ${label}. That's ${at}.`,
				player: this.player,
			})
		else this.ask(`That's ${at}.`, "")
	}

	/** In a race one place more than there are numbers: where the hero is stays empty. */
	private raceSlots(offers: number): number {
		return Math.max(1, offers + (this.you === "steer" || this.you === "slide" ? 1 : 0))
	}

	/** In a race a number never comes in where the hero already is: going to one is choosing it. */
	private awayFirst(slots: readonly number[]): readonly number[] {
		const hero = this.heroes.find(({ player }) => player === this.player)
		if (this.question?.aim !== "race" || hero === undefined) return slots
		const away = (slot: number) => {
			const { x, y } = this.placeAt({ slot, born: this.time })
			return Math.hypot(x - hero.x, y - hero.y)
		}
		return slots.toSorted((a, b) => away(b) - away(a))
	}

	/** The turn in a race goes to whoever is next. */
	private turnTo(): void {
		const who = this.adder
		this.raceTurnAt = this.time
		this.here = null
		this.slots = this.raceSlots(this.offers().length)
		if (who === null || who === this.player) return
		this.player = who
		this.heroes = []
	}

	/** The game itself adds: what is best now and then, more often in each race. */
	private addTheirs(): void {
		const q = this.question
		if (q?.aim !== "race") return
		const left = Number((q.target - this.sum).toFixed(3))
		const fit = q.values.filter((value) => value <= left + 1e-6)
		const last = fit.find((value) => Math.abs(value - left) < 1e-6)
		const sharp = SHARP[Math.min(this.index, SHARP.length - 1)]! * (this.calm ? 0.5 : 1)
		const best = this.rng() < sharp ? goodMove(left, q.values) : null
		const value = last ?? best ?? fit[Math.floor(this.rng() * fit.length)]!
		this.add(q, q.values.indexOf(value), "")
	}

	private right(key: string, label: string, say: string): void {
		const thing = this.things.find((each) => each.key === key)
		this.events.push({
			t: "right",
			label,
			say,
			x: thing?.x ?? this.marker?.x ?? this.width / 2,
			y: thing?.y ?? this.marker?.y ?? HEIGHT / 2,
		})
		const q = this.question!
		// the next right thing may come where the hero is, and staying for it is choosing it
		for (const hero of this.heroes)
			if (hero.moved > 0) hero.moved = Math.max(hero.moved, this.time - MOVED_SECONDS.wrong)
		if (this.judging) this.gone.add(`j${this.gone.size}`)
		else if (q.aim === "sort" && this.serial) this.gone.add(`s${this.gone.size}`)
		else if (!this.endless) this.gone.add(key)
		const { got, need } = this.progress
		const complete =
			q.aim === "pick" ||
			q.aim === "place" ||
			(this.signed ? Math.abs(got - need) < 1e-6 : got >= need - 1e-6)
		if (complete) this.phase = "cheer"
		this.after(key)
		if (!complete) {
			const label = this.showLabel()
			if (label !== "") this.ask("", label)
			return
		}
		this.since = 0
		const first = this.misses === 0
		if (say.length > SPOKEN_LETTERS) this.cheers = 2 * CHEER_SECONDS
		const { again, chose } = this.turn!
		if (first && !again) this.firsts++
		if (!again) this.stars++
		const missed: Missed | null = first
			? null
			: {
					asked: q.say,
					...(q.borrowed && { borrowed: q.borrowed }),
					chose: [...new Set([...chose, ...this.wrongs])].slice(0, MOST_CHOSEN),
					again,
					shown: this.misses >= 3,
				}
		if (missed && !again)
			this.turns[this.player]!.splice(this.turns.length > 1 ? BETWEEN.two : BETWEEN.alone, 0, {
				question: askedAgain(q, this.slipped),
				again: true,
				chose: missed.chose,
			})
		// counting along and solving can't go wrong, so they say nothing about a run
		const counts = !again && q.aim !== "do" && q.aim !== "solve"
		this.events.push({ t: "round", first, missed, player: this.player, counts })
	}

	/** One of a question's several things was given a wrong answer. */
	private slip(item: Item | undefined, answer: string): void {
		if (item === undefined) return
		this.slipped.add(item)
		this.wrongs.push(`${item.label}: ${answer}`)
	}

	/** Takes what was got off the screen and puts out what comes next. */
	private after(key: string): void {
		this.quiet = 0
		this.things = this.waves ? [] : this.things.filter((thing) => thing.key !== key)
		if (this.waves) this.waveSpent = false
		// each question of a "do" shows the number it is up to
		if (this.question?.aim === "do" && this.question.thing === undefined) {
			const now = this.offers()[0]!.item
			this.things = this.things.map((thing) => ({ ...thing, item: now }))
		}
		if (this.phase !== "cheer") this.fill()
		else this.options = []
		this.moveThings()
		this.version++
	}

	/** The hint ladder: say it again, then fewer to choose from, then light up what is right. */
	private miss(key: string, label: string, say: string): void {
		this.misses++
		this.quiet = 0
		const q = this.question!
		const thing = this.things.find((each) => each.key === key)
		if (thing) {
			thing.wrong = true
			thing.wrongUntil = this.time + 1.2
			thing.held = 0
		}
		if (this.misses === 2 && (q.aim === "pick" || (q.aim === "every" && !this.judging))) {
			const wrong = this.offers().filter((offer) => !offer.right)
			for (const offer of wrong.slice(0, Math.floor(wrong.length / 2))) this.dropped.add(offer.key)
			this.things = this.things.filter((each) => !this.dropped.has(each.key))
			if (!this.waves) this.fill()
		}
		for (const option of this.options) if (option.key === key) option.wrong = true
		if (this.misses >= 3) {
			for (const each of this.things) each.glow = this.bins.length === 0 && this.shines(each.key)
			for (const option of this.options) option.glow = this.shines(option.key)
		}
		this.version++
		this.events.push({ t: "wrong", label, say })
	}

	private next(): void {
		const next = this.take((this.player + 1) % this.turns.length)
		if (next !== undefined) {
			this.turn = next
			this.begin()
			this.moveThings()
			return
		}
		this.phase = "done"
		this.things = []
		this.options = []
		this.version++
		const raced = this.races[0] + this.races[1] > 0
		this.events.push({
			t: "done",
			firsts: this.firsts,
			total: this.total,
			...(raced && { races: this.races }),
		})
	}

	/** The screen changed shape. */
	resize(width: number, tall = this.tall): void {
		this.tall = tall
		if (Math.abs(width - this.width) < 1) return
		for (const hero of this.heroes) hero.x *= width / this.width
		this.width = width
		if (this.question?.aim === "sort" && !this.serial) this.layBins(this.question)
		this.version++
	}
}
