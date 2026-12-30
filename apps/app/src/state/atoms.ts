/**
 * App state as Effect atoms (effect/reactivity), read and written by the Effect UI shell and pages
 * through one AtomRegistry (islands/atoms.ts shares them as UiAtoms).
 * Every atom is backed by this browser's localStorage through the pure engine functions, so the
 * saved shapes (and the progress.local.json export) are unchanged. Nothing leaves the device.
 */
import {
	stampSettings,
	type CheckItem,
	type LessonSpec,
	type LevelId,
	type LogEntry,
} from "@playhouse/curriculum"
import { mergeWork } from "@playhouse/family/work"
import type { StateKey } from "@playhouse/family/api"
import { Atom } from "effect/reactivity"
import { loadAttempts, saveAttempts, stampBoxes, type Attempt } from "../engine/mastery"
import { loadFacts, saveFacts, type FactsKept } from "../engine/facts"
import { addRound, loadRounds, type CompareRound } from "../engine/compare"
import { loadLog, writeLog } from "../engine/log"
import { loadPlayed, markPlayed, type Played } from "../engine/played"
import {
	clearProgress,
	emptyProgress,
	loadProgress,
	recordCheck,
	recordLessonCheck,
	saveProgress,
	type CheckPlace,
	type Progress,
	type Status,
} from "../engine/progress"
import { keepRun } from "../engine/run"
import { addUsed, usedToday } from "../engine/screentime"
import {
	DEFAULT_SETTINGS,
	loadDone,
	loadSettings,
	markDone,
	saveSettings,
	type Settings,
} from "../engine/settings"
import { loadWarmups, saveWarmup, type WarmupRecord } from "../engine/warmup"
import { addSelfCheck, loadSelfChecks, saveSelfChecks, type SelfCheck } from "../engine/selfcheck"
import { loadReads, saveReads, type FluencyRead } from "../engine/fluency"
import { levelSeeds } from "../parent/plan"

/** A state atom that loads once per registry and writes through to localStorage. */
function persisted<A>(load: () => A, save: (a: A) => void): Atom.Writable<A, A> {
	return Atom.keepAlive(
		Atom.writable(
			() => load(),
			(ctx, value: A) => {
				save(value)
				ctx.setSelf(value)
			},
		),
	)
}

/** A write-only action atom: writing it runs `run` against the registry. */
function action<W>(run: (ctx: Atom.WriteContext<void>, value: W) => void): Atom.Writable<void, W> {
	return Atom.writable(() => undefined, run)
}

// ---- settings

/** Every change made in the app notes its time, so an agent's and another device's are kept beside it. */
export const settingsAtom: Atom.Writable<Settings> = Atom.keepAlive(
	Atom.writable(
		() => loadSettings(),
		(ctx, value: Settings) => {
			const next = stampSettings(ctx.get(settingsAtom), value, Date.now())
			saveSettings(next)
			ctx.setSelf(next)
		},
	),
)

export const setLevelAtom = action<LevelId>((ctx, level) => {
	const s = ctx.get(settingsAtom)
	ctx.set(settingsAtom, { ...s, current: { ...s.current, level } })
})

// ---- practice games played (keyed "k1/1/2/0")

export const doneAtom = persisted<Record<string, number>>(loadDone, () => {})

export const markDoneAtom = action<string>((ctx, key) => ctx.set(doneAtom, markDone(key)))

/** One more question of a moving game right, or missed (engine/run.ts). */
export const keepRunAtom = action<boolean>((ctx, right) => ctx.set(doneAtom, keepRun(right)))

// ---- course lessons played to the end

export const playedAtom = persisted<Played>(loadPlayed, () => {})

export const markPlayedAtom = action<{ id: string; day: string }>((ctx, { id, day }) =>
	ctx.set(playedAtom, markPlayed(id, day)),
)

// ---- the school log: what was marked done each day (engine/log.ts)

const pendingLog = Atom.keepAlive(Atom.make<LogEntry[] | null>(null))
export const logAtom = Atom.keepAlive(
	Atom.writable(
		(get) => loadLog(get(pendingLog)),
		(ctx, value: LogEntry[]) => ctx.setSelf(value),
	),
)
export const logFailedAtom = Atom.make((get) => get(pendingLog) !== null)

function writeSchoolLog(ctx: Atom.WriteContext<void>, entry?: LogEntry) {
	const next = writeLog(ctx.get(pendingLog), ctx.get(logAtom), entry)
	ctx.set(pendingLog, next.pending)
	ctx.set(logAtom, next.visible)
}

export const toggleLogAtom = action<LogEntry>(writeSchoolLog)
const pendingProgress = Atom.keepAlive(Atom.make<Progress | null>(null))
export const progressFailedAtom = Atom.make((get) => get(pendingProgress) !== null)

// ---- rounds of "Compare with public school" (engine/compare.ts)

export const roundsAtom = persisted<CompareRound[]>(loadRounds, () => {})
export const addRoundAtom = action<CompareRound>((ctx, round) =>
	ctx.set(roundsAtom, addRound(round)),
)

// ---- math facts known by heart (engine/facts.ts)

export const factsAtom = persisted<FactsKept>(loadFacts, () => {})
export const saveFactsAtom = action<FactsKept>((ctx, facts) => ctx.set(factsAtom, saveFacts(facts)))

// ---- mastery and spacing: the attempt log

export const attemptsAtom = persisted<Attempt[]>(loadAttempts, saveAttempts)

/** Adds one session's scored responses, stamped with the skill's review box before and after. */
export const addAttemptsAtom = action<{ rows: Attempt[]; skill: string; level: LevelId }>(
	(ctx, { rows, skill, level }) => {
		if (rows.length === 0) return
		const all = ctx.get(attemptsAtom)
		ctx.set(attemptsAtom, [
			...all,
			...stampBoxes(all, rows, skill, level, levelSeeds(level, all)[skill]),
		])
	},
)

// ---- unit warm-ups (diagnostic only: kept apart from the attempt log, engine/warmup.ts)

export const warmupsAtom = persisted<Record<string, WarmupRecord>>(loadWarmups, () => {})

export const saveWarmupAtom = action<{ unitId: string; record: WarmupRecord }>(
	(ctx, { unitId, record }) => ctx.set(warmupsAtom, saveWarmup(unitId, record)),
)

// ---- the grown-up's look back after a lesson (engine/selfcheck.ts)

export const selfChecksAtom = persisted<SelfCheck[]>(loadSelfChecks, saveSelfChecks)

export const addSelfCheckAtom = action<SelfCheck>((ctx, entry) =>
	ctx.set(selfChecksAtom, addSelfCheck(ctx.get(selfChecksAtom), entry)),
)

// ---- progress notes (progress.local.json)

// A second tab can save a correction or clear its notes before the storage event
// reaches this tab. Start each edit from storage, plus any unsaved work here.
function latestProgress(pending: Progress | null): Progress {
	const saved = loadProgress()
	return pending ? (mergeWork("progress", saved, pending) as Progress) : saved
}

export const progressAtom = Atom.keepAlive(
	Atom.writable(
		(get) => latestProgress(get(pendingProgress)),
		(ctx, value: Progress) => {
			const saved = saveProgress(value)
			ctx.set(pendingProgress, saved ? null : value)
			// Keep the score for this visit, including for export and a retry.
			ctx.setSelf(value)
		},
	),
)

export const retryRecordsAtom = action<void>((ctx) => {
	if (ctx.get(pendingLog)) writeSchoolLog(ctx)
	const pending = ctx.get(pendingProgress)
	if (pending) ctx.set(progressAtom, latestProgress(pending))
})

export const recordCheckAtom = action<{ place: CheckPlace; item: CheckItem; status: Status }>(
	(ctx, { place, item, status }) =>
		ctx.set(
			progressAtom,
			recordCheck(
				latestProgress(ctx.get(pendingProgress)),
				place,
				item,
				status,
				undefined,
				new Date().toISOString(),
			),
		),
)

export const recordLessonCheckAtom = action<{
	place: CheckPlace
	lesson: { key: string; title: string; standards: string[] }
	correct: number
	total: number
}>((ctx, { place, lesson, correct, total }) =>
	ctx.set(
		progressAtom,
		recordLessonCheck(
			latestProgress(ctx.get(pendingProgress)),
			place,
			lesson,
			correct,
			total,
			undefined,
			new Date().toISOString(),
		),
	),
)

export const clearProgressAtom = action<LevelId>((ctx, level) => {
	ctx.set(progressAtom, emptyProgress(level))
	clearProgress() // forget the saved copy too, as before: nothing is left on the device
})

// ---- the weekly one-minute read (engine/fluency.ts)

export const fluencyAtom = persisted<FluencyRead[]>(loadReads, saveReads)

/** The atom that shows each part of a kid's work, for when another device has added to it. */
export const WORK_ATOMS = {
	settings: settingsAtom,
	attempts: attemptsAtom,
	played: playedAtom,
	done: doneAtom,
	progress: progressAtom,
	warmup: warmupsAtom,
	selfcheck: selfChecksAtom,
	fluency: fluencyAtom,
	log: logAtom,
	compare: roundsAtom,
	facts: factsAtom,
} as const satisfies Record<StateKey, Atom.Atom<unknown>>

// ---- screen time (today's minutes on screen; the caps are in engine/screentime)

export const screenTimeAtom = Atom.keepAlive(
	Atom.writable(
		() => usedToday(),
		(ctx, addMs: number) => ctx.setSelf(addUsed(addMs)),
	),
)

// ---- a free-play lesson built on the Free play page (this visit only)

export const customLessonAtom = Atom.keepAlive(Atom.make<LessonSpec | null>(null))

export { DEFAULT_SETTINGS }
