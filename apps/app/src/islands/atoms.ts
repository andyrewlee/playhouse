/**
 * The app's Effect atoms (state/atoms.ts), shared with Effect UI components through UiAtom. The
 * shell (shell/App.ts) and every page read them from the one AtomRegistry the app is mounted with
 * (shell/host.ts), so a change made anywhere shows everywhere at once, and writes go through to
 * localStorage.
 */
import { UiAtom } from "effect/ui"
import {
	addRoundAtom,
	addSelfCheckAtom,
	attemptsAtom,
	clearProgressAtom,
	customLessonAtom,
	doneAtom,
	markDoneAtom,
	factsAtom,
	fluencyAtom,
	keepRunAtom,
	logAtom,
	logFailedAtom,
	progressFailedAtom,
	playedAtom,
	progressAtom,
	recordCheckAtom,
	recordLessonCheckAtom,
	retryRecordsAtom,
	roundsAtom,
	saveFactsAtom,
	selfChecksAtom,
	setLevelAtom,
	settingsAtom,
	toggleLogAtom,
	warmupsAtom,
} from "../state/atoms"

export const Settings = UiAtom.share(settingsAtom, { name: "Settings" })
export const Attempts = UiAtom.share(attemptsAtom, { name: "Attempts" })
export const Played = UiAtom.share(playedAtom, { name: "Played" })
export const LogFailed = UiAtom.share(logFailedAtom, { name: "LogFailed" })
export const RetryRecords = UiAtom.share(retryRecordsAtom, { name: "RetryRecords" })
export const ProgressFailed = UiAtom.share(progressFailedAtom, { name: "ProgressFailed" })
/** What was marked done each day (engine/log.ts). */
export const Log = UiAtom.share(logAtom, { name: "Log" })
/** Write-only: `ToggleLog.set({ day, key, minutes })` ticks a thing on its day, or takes the tick off. */
export const ToggleLog = UiAtom.share(toggleLogAtom, { name: "ToggleLog" })
/** The finished rounds of "Compare with public school" (engine/compare.ts). */
export const Rounds = UiAtom.share(roundsAtom, { name: "Rounds" })
export const AddRound = UiAtom.share(addRoundAtom, { name: "AddRound" })
/** The math facts a child has met and how well (engine/facts.ts). */
export const Facts = UiAtom.share(factsAtom, { name: "Facts" })
export const SaveFacts = UiAtom.share(saveFactsAtom, { name: "SaveFacts" })
export const ProgressNotes = UiAtom.share(progressAtom, { name: "ProgressNotes" })
export const Reads = UiAtom.share(fluencyAtom, { name: "Reads" })
/** The practice games played to the end (Settings clears them). */
export const Done = UiAtom.share(doneAtom, { name: "Done" })
/** The grown-up's look-backs after lessons (engine/selfcheck.ts). */
export const SelfChecks = UiAtom.share(selfChecksAtom, { name: "SelfChecks" })
/** Write-only: `SetLevel.set("k2")` runs setLevelAtom, which keeps the rest of the settings. */
export const SetLevel = UiAtom.share(setLevelAtom, { name: "SetLevel" })
export const Warmups = UiAtom.share(warmupsAtom, { name: "Warmups" })
/** Write-only: `RecordCheck.set({ place, item, status })` saves what was seen for a check item. */
export const RecordCheck = UiAtom.share(recordCheckAtom, { name: "RecordCheck" })
/** Write-only: `ClearProgress.set("k1")` clears that level's check notes. */
export const ClearProgress = UiAtom.share(clearProgressAtom, { name: "ClearProgress" })
/** The lesson built on the Free play page, for this visit: `CustomLesson.set(spec)` before playing it. */
export const CustomLesson = UiAtom.share(customLessonAtom, { name: "CustomLesson" })
/** Write-only: `MarkDone.set("k1/1/2/0")` counts a practice game played to the end. */
export const MarkDone = UiAtom.share(markDoneAtom, { name: "MarkDone" })
/** Write-only: `KeepRun.set(true)` for a moving game's question right the first time, `false` for a miss. */
export const KeepRun = UiAtom.share(keepRunAtom, { name: "KeepRun" })
/** Write-only: `RecordLessonCheck.set({ place, lesson, correct, total })` saves a quick check's score. */
export const RecordLessonCheck = UiAtom.share(recordLessonCheckAtom, { name: "RecordLessonCheck" })
/** Write-only: `AddSelfCheck.set({ day, lesson, answers })` saves a grown-up's look back. */
export const AddSelfCheck = UiAtom.share(addSelfCheckAtom, { name: "AddSelfCheck" })
