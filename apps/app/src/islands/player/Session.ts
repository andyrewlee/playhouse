/**
 * One play of a lesson, behind a service: the clock it started on, the scored rows (the attempt
 * log, engine/mastery.ts), the screen time it used and what is saved when it ends. A Session is
 * built for each player as it mounts and closed when it unmounts, so a child who leaves mid-lesson
 * is recorded as "left" with the rows she earned. A reload or a phone that shuts the tab unmounts
 * nothing, so what there is so far is also saved whenever the page goes out of sight.
 *
 * What is saved goes through the app's atoms (state/atoms.ts), the same as everywhere else, and
 * only on this device: a lesson's rows and "played today", the Review game's rows back on the
 * lessons they came from, a warm-up's marks, and nothing for computing practice.
 */
import type { LevelId } from "@playhouse/curriculum"
import { Context, Effect, Layer, Schema } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Command } from "effect/ui"
import { elsewhere } from "../../account/Account"
import {
	dayOf,
	newId,
	practiceAttempt,
	type Attempt,
	type HintLevel,
	type PromptType,
	type ScoredBy,
} from "../../engine/mastery"
import { makeRng, seedFrom } from "../../engine/rng"
import { addUsed, limitReached } from "../../engine/screentime"
import { warmupResults, type WarmupItem } from "../../engine/warmup"
import { splitReviewRows } from "../../parent/review"
import { addAttemptsAtom, markPlayedAtom, saveWarmupAtom } from "../../state/atoms"

/** How a play ended: the done screen, a screen-time stop, or leaving early. */
export type FinishHow = "done" | "stopped" | "left"

/** Where a play's rows go when it ends. */
export const RecordTo = Schema.Union([
	/** A course lesson: its rows, and "played today" once it is done. */
	Schema.TaggedStruct("Lesson", { id: Schema.String }),
	/** The Review game: each row back on the lesson its screen came from, by screen index. */
	Schema.TaggedStruct("Review", { origins: Schema.Array(Schema.String) }),
	/** A unit's warm-up: skim or care for each lesson, by screen index; saved once it is done. */
	Schema.TaggedStruct("Warmup", { unitId: Schema.String, lessons: Schema.Array(Schema.String) }),
	/** Practice that keeps nothing (thinking like a computer). */
	Schema.TaggedStruct("Nothing", {}),
])
export type RecordTo = typeof RecordTo.Type

/** What the player knows about a row; the Session adds the ids, the time and the session. */
export const RowInput = Schema.Struct({
	promptType: Schema.Literals([
		"recognize_choice",
		"recall_say",
		"produce_write",
		"apply_new_example",
	]),
	numChoices: Schema.NullOr(Schema.Finite),
	result: Schema.Literals(["correct", "incorrect", "no_response"]),
	hint: Schema.Literals([0, 1, 2, 3]),
	scoredBy: Schema.Literals(["app_auto", "parent", "parent_observed"]),
	note: Schema.String,
	/** A question missed at first: what it asked, and what she chose. */
	asked: Schema.optionalKey(Schema.String),
	chose: Schema.optionalKey(Schema.Array(Schema.String)),
})
export type RowInput = typeof RowInput.Type

/** A screen, the page of its story, and what went wrong on it before, which a reload doesn't undo. */
export const PlaceAt = Schema.Struct({
	index: Schema.Finite,
	page: Schema.Finite,
	maxHint: Schema.Literals([0, 1, 2, 3]),
	chose: Schema.Array(Schema.String),
})
export type PlaceAt = typeof PlaceAt.Type

export interface SessionShape {
	/** Adds a scored row. */
	readonly log: (row: RowInput) => Effect.Effect<void>
	/** Adds a practice-only row (tracing on screen): exposure, never scored. */
	readonly logPractice: (note: string) => Effect.Effect<void>
	/** Milliseconds since the play started. */
	readonly elapsed: Effect.Effect<number>
	/** A number in [0, 1) for the "How do you know?" cards. */
	readonly roll: Effect.Effect<number>
	/** Where the child is now: kept with the rows whenever they are saved. */
	readonly reach: (at: PlaceAt) => Effect.Effect<void>
	/** Back to the first screen: the place is dropped, and a warm-up's answers with it. */
	readonly startOver: Effect.Effect<void>
	/** Ends the play once: adds its screen time and saves its rows. Later calls do nothing. */
	readonly finish: (how: FinishHow) => Effect.Effect<void>
}

export class Session extends Context.Service<Session, SessionShape>()("player/Session") {}

/** What a Session needs from the page it plays on. */
export interface SessionPlace {
	readonly skill: string
	readonly standard: string | null
	readonly level: LevelId
	readonly record: RecordTo
}

/** Keeps where the child is in a lesson (place.ts). */
export interface PlaceKeeper {
	/** The place this play opened at. */
	readonly start: PlaceAt | null
	/** The session it was played in: both halves are one sitting, and count once. */
	readonly session: string | null
	/** A warm-up's answers before it. */
	readonly rows: ReadonlyArray<RowInput>
	readonly keep: (at: PlaceAt, session: string, rows: ReadonlyArray<RowInput>) => void
	readonly clear: () => void
}

/** Ways to watch or steer a Session from outside, for tests. */
export interface SessionOptions {
	/** Milliseconds clock; Date.now by default. */
	readonly clock?: (() => number) | undefined
	/** Called once with the rows when the play ends. */
	readonly onFinish?: ((rows: Attempt[], how: FinishHow) => void) | undefined
	/** Random numbers in [0, 1) for the "How do you know?" cards; seeded from the session by default. */
	readonly random?: (() => number) | undefined
}

/** Saves a finished play's rows where they belong. */
function save(
	registry: AtomRegistry.AtomRegistry,
	place: SessionPlace,
	rows: Attempt[],
	how: FinishHow,
): void {
	const day = dayOf(new Date().toISOString())
	const record = place.record
	switch (record._tag) {
		case "Lesson":
			registry.set(addAttemptsAtom, { rows, skill: record.id, level: place.level })
			if (how === "done") registry.set(markPlayedAtom, { id: record.id, day })
			return
		case "Review":
			for (const [skill, list] of splitReviewRows(rows, { origins: [...record.origins] }))
				registry.set(addAttemptsAtom, { rows: list, skill, level: place.level })
			return
		case "Warmup": {
			if (how !== "done") return
			const items = record.lessons.map((lessonId) => ({ lessonId }) as WarmupItem)
			registry.set(saveWarmupAtom, {
				unitId: record.unitId,
				record: { day, marks: warmupResults(items, rows) },
			})
			return
		}
		case "Nothing":
			return
	}
}

/** A scored row for the attempt log (engine/mastery.ts). */
function scoredRow(place: SessionPlace, session: string, ms: number, r: RowInput): Attempt {
	return {
		attempt_id: newId(),
		child_id: "c1",
		skill_id: place.skill,
		standard: place.standard,
		timestamp: new Date(ms).toISOString(),
		session_id: session,
		source: "app",
		prompt_type: r.promptType,
		num_choices: r.numChoices,
		result: r.result,
		hint_level: r.hint,
		scored_by: r.scoredBy,
		box_before: null,
		box_after: null,
		context: { before_nap_or_bed: false, child_state: null },
		note: r.note,
		evidence_ref: null,
		...(r.asked === undefined ? {} : { asked: r.asked }),
		...(r.chose === undefined ? {} : { chose: [...r.chose] }),
	}
}

/** A practice-only row: exposure, never scored. */
const practiceRow = (place: SessionPlace, session: string, ms: number, note: string): Attempt =>
	practiceAttempt({
		skill: place.skill,
		standard: place.standard,
		session,
		note,
		now: new Date(ms),
	})

/** A Session for one play, closed (as "left", unless it ended before) when the player unmounts. */
export const sessionLayer = (
	place: SessionPlace,
	options: SessionOptions = {},
	keeper: PlaceKeeper | null = null,
) =>
	Layer.effect(
		Session,
		Effect.gen(function* () {
			const registry = yield* AtomRegistry.AtomRegistry
			const clock = options.clock ?? Date.now
			let id = keeper?.session ?? newId()
			const start = clock()
			const warmup = place.record._tag === "Warmup"
			/** A warm-up's answers as the player gave them, to go on from after a reload. */
			const answers: RowInput[] = warmup ? [...(keeper?.rows ?? [])] : []
			const rows: Attempt[] = answers.map((r) => scoredRow(place, id, start, r))
			let at = keeper?.start ?? null
			let keptAt = at
			const roll = options.random ?? makeRng(seedFrom(id))
			let ended = false
			/** How many rows, and how much of the time, are saved already. */
			let kept = 0
			// Save on hide, but charge only time the child could see the lesson.
			let visibleSince: number | null =
				typeof document !== "undefined" && document.visibilityState === "hidden" ? null : start
			let spent = 0
			const elapsed = (now: number) =>
				spent + (visibleSince === null ? 0 : Math.max(0, now - visibleSince))
			let counted = 0
			const keep = (how: FinishHow) => {
				if (elsewhere()) return
				const ms = elapsed(clock())
				if (ms > counted) addUsed(ms - counted)
				counted = Math.max(ms, counted)
				// a warm-up is marked from all its rows at once, at its end
				save(registry, place, warmup ? rows : rows.slice(kept), how)
				kept = rows.length
				// in another tab another kid may be in use by now: the places are theirs
				if (keeper === null) return
				if (how === "done") keeper.clear()
				else if (at !== null && at !== keptAt) keeper.keep(at, id, answers)
				keptAt = at
			}
			const finish = (how: FinishHow) =>
				Effect.sync(() => {
					if (ended) return
					ended = true
					keep(how)
					options.onFinish?.(rows, how)
				})
			yield* Effect.addFinalizer(() => finish("left"))
			const goingAway = ({ type }: Event) => {
				// in another tab another kid may be in use by now: storage is theirs
				if (ended || elsewhere()) return
				if (document.visibilityState === "hidden") {
					spent = elapsed(clock())
					visibleSince = null
					keep("left")
				} else if (type === "pagehide") keep("left")
				else if (visibleSince === null) visibleSince = clock()
			}
			// the player's own tests mount it with no page around it
			if (typeof window !== "undefined")
				yield* Effect.acquireRelease(
					Effect.sync(() => {
						window.addEventListener("pagehide", goingAway)
						document.addEventListener("visibilitychange", goingAway)
					}),
					() =>
						Effect.sync(() => {
							window.removeEventListener("pagehide", goingAway)
							document.removeEventListener("visibilitychange", goingAway)
						}),
				)
			return {
				log: (r) =>
					Effect.sync(() => {
						rows.push(scoredRow(place, id, clock(), r))
						if (warmup) answers.push(r)
					}),
				logPractice: (note) =>
					Effect.sync(() => void rows.push(practiceRow(place, id, clock(), note))),
				elapsed: Effect.sync(() => elapsed(clock())),
				roll: Effect.sync(() => roll()),
				reach: (next) => Effect.sync(() => void (at = next)),
				startOver: Effect.sync(() => {
					at = keptAt = null
					id = newId()
					if (warmup) rows.length = answers.length = 0
					if (!elsewhere()) keeper?.clear()
				}),
				finish,
			}
		}),
	)

// ---------------------------------------------------------------- Commands

/** Adds a scored row for the screen just answered. */
export class LogRow extends Command.Service<LogRow>()("player/LogRow", { args: RowInput }) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return (row) => session.log(row)
		}),
	)
}

/** Adds a practice-only row (tracing). */
export class LogPractice extends Command.Service<LogPractice>()("player/LogPractice", {
	args: { note: Schema.String },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return ({ note }) => session.logPractice(note)
		}),
	)
}

/** Notes the screen the child has reached. */
export class ReachPlace extends Command.Service<ReachPlace>()("player/ReachPlace", {
	args: PlaceAt,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return (at) => session.reach(at)
		}),
	)
}

/** Drops the place: the child starts the lesson over. */
export class DropPlace extends Command.Service<DropPlace>()("player/DropPlace") {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return () => session.startOver
		}),
	)
}

/** Ends the play: its screen time is added and its rows saved (once). */
export class FinishPlay extends Command.Service<FinishPlay>()("player/FinishPlay", {
	args: { how: Schema.Literals(["done", "stopped", "left"]) },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return ({ how }) => session.finish(how)
		}),
	)
}

/** Which screen-time limit, if any, the play has reached (engine/screentime.ts). */
export const LimitSchema = Schema.NullOr(Schema.Literals(["lesson", "day"]))

/** Reads the clock when the child moves on: has this lesson, or today, used its screen time? */
export class CheckTime extends Command.Service<CheckTime>()("player/CheckTime", {
	args: { level: Schema.String, usedAtStart: Schema.Finite },
	success: LimitSchema,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return ({ level, usedAtStart }) =>
				session.elapsed.pipe(
					Effect.map((ms) => limitReached(level as LevelId, ms, usedAtStart + ms) ?? null),
				)
		}),
	)
}

/** A number in [0, 1), for deciding whether to show a "How do you know?" card. */
export class RollDice extends Command.Service<RollDice>()("player/RollDice", {
	success: Schema.Finite,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const session = yield* Session
			return () => session.roll
		}),
	)
}

/** The Session's Commands, over a Session. */
export const SessionCommands = Layer.mergeAll(
	LogRow.layer,
	LogPractice.layer,
	ReachPlace.layer,
	DropPlace.layer,
	FinishPlay.layer,
	CheckTime.layer,
	RollDice.layer,
)

/** Types the player passes through a row. */
export type { HintLevel, PromptType, ScoredBy }
