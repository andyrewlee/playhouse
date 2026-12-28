/**
 * The app's pages, each as an Effect UI component and its props, worked out when the page opens.
 *
 * A page that shows what this device holds now (today's date, today's screen time, the recorded
 * sounds, the lessons met) reads it here, once, so its props stay put while it is open: a setting
 * saved meanwhile never restarts it. The app's router (shell/RoutePage.ts) opens these, and tests
 * mount the same ones, with their own clock or date where a page takes one.
 */
import type { PlaySpec, CourseLesson, LevelId, SubjectLevels } from "@playhouse/curriculum"
import { Effect, Layer } from "effect"
import { gradePassages } from "../course/passages"
import { readingOf } from "../course/reading"
import { personalize } from "../course/personalize"
import { recordedIds, canKeepClips } from "../engine/clips"
import type { Cues } from "../engine/cues"
import {
	choiceOf,
	loadReads,
	passages,
	readsOf,
	readsStories,
	seasonAt,
	suggestPassage,
	type FluencyRead,
} from "../engine/fluency"
import type { GameSpec } from "../engine/gradegames"
import { dayOf, type Attempt } from "../engine/mastery"
import type { Played } from "../engine/played"
import { canRecord, type Recording } from "../engine/recorder"
import { usedToday } from "../engine/screentime"
import type { Settings as AppSettings } from "../engine/settings"
import { speechAvailable } from "../engine/speech"
import type { LevelSource } from "../engine/voicelevel"
import { firstUnit } from "../parent/placement"
import { planOrder, touchedSet } from "../parent/plan"
import { questionsToAsk } from "../parent/questions"
import { englishShare, lessonShares } from "../parent/year"
import { setupOf } from "../state/setup"
import { KidHomePage } from "../islands/child/KidHomePage"
import { PlayPage } from "../islands/play/PlayPage"
import { type GameRef, LessonPlayerPage } from "../islands/child/LessonPlayerPage"
import { LessonPage } from "../islands/course/LessonPage"
import { NotFoundPage } from "../islands/course/NotFoundPage"
import {
	MinuteClock,
	OneMinuteReadPage,
	oneMinuteReadPage as oneMinuteReadWith,
} from "../islands/one-minute-read/OneMinuteReadPage"
import { placeFor } from "../islands/player/place"
import type { PlayerSettings } from "../islands/player/rules"
import { withDone } from "../islands/player/rules"
import {
	ScreenPlayerPage,
	screenPlayerPage,
	type ScreenPlayerOptions,
	type ScreenPlayerProps,
} from "../islands/player/ScreenPlayerPage"
import type { RecordTo } from "../islands/player/Session"
import type { Scheduler } from "../islands/player/VoiceMeter"
import { ProgressPage } from "../islands/progress/ProgressPage"
import { SettingsPage } from "../islands/settings/SettingsPage"
import { SetupPage } from "../islands/setup/SetupPage"
import { childCues } from "../islands/shared/Cued"
import {
	SoundsPage,
	letterClipsLayer,
	soundsPage as soundsWith,
} from "../islands/sounds/SoundsPage"
import { FactsPage } from "../islands/facts/FactsPage"
import { CrosswordPage } from "../islands/crossword/CrosswordPage"
import { FreshPage } from "../islands/fresh/FreshPage"
import { RecordsPage } from "../islands/records/RecordsPage"
import { TodayPage } from "../islands/today/TodayPage"
import { TogetherPage } from "../islands/together/TogetherPage"
import { WeeklyPage, type WeeklyKind } from "../islands/weekly/WeeklyPage"
import { YearPage } from "../islands/year/YearPage"

/** An Effect UI page (`Html.component(...).make(...)`, its Layers provided) and its props. */
export interface Page {
	readonly component: object
	readonly props: object
}

export const page = (component: object, props: object): Page => ({ component, props })

/** "Page not found": for the catch-all address and any level, unit or week that isn't there. */
export const notFoundPage = (): Page => page(NotFoundPage, {})

/** The date when the page opens, as the course pages take it. */
const todayOf = (now: Date = new Date()) => dayOf(now.toISOString())

/**
 * Today. The date and today's screen time are read once, when the page opens, so the page stays
 * mounted while the grown-up uses it.
 */
export const todayPage = (now: Date = new Date()): Page =>
	page(TodayPage, { now: now.toISOString(), screenMs: usedToday(now) })

/** The year's units by week, and the school records, as of `today`. */
export const yearPage = (today: string = todayOf()): Page => page(YearPage, { today })
export const factsPage = (today: string = todayOf()): Page => page(FactsPage, { today })
/**
 * Books, art and music for a level, as of `today`. The books to read come from the grade the child does
 * English in, and those beside science and history from that subject's.
 */
export const togetherPage = (
	level: LevelId,
	{ english = level, world = level }: SubjectLevels = {},
	today: string = todayOf(),
): Page => page(TogetherPage, { today, level, english, world })
/** Word work, the math mix or the week's book talk. */
export const weeklyPage = (kind: WeeklyKind, level: LevelId, today: string = todayOf()): Page =>
	page(WeeklyPage, { today, level, kind })
export const recordsPage = (today: string = todayOf()): Page => page(RecordsPage, { today })

/** Hand to child's home: the date and today's screen time, read once, so the tiles stay put. */
export const kidHomePage = (now: Date = new Date()): Page =>
	page(KidHomePage, { now: now.toISOString(), screenMs: usedToday(now) })

export const progressPage = (today: string = todayOf(), level?: LevelId): Page =>
	page(ProgressPage, { today, ...(level && { level }) })

/** A lesson's page (the teacher's edition), as of `today`. */
export const lessonPage = (id: string, today: string = todayOf()): Page =>
	page(LessonPage, { id, today })

/** More problems for a math lesson's skill; `seed` picks the first set. */
export const freshPage = (id: string, seed: number = (Date.now() % 100000) + 1): Page =>
	page(FreshPage, { id, seed })

/** A crossword from a unit's own words; `seed` picks the first puzzle. */
export const crosswordPage = (id: string, seed: number = (Date.now() % 100000) + 1): Page =>
	page(CrosswordPage, { id, seed })

/**
 * Setup starts from the settings as they are when it opens (the child's age, the level and its
 * starting unit), so saving doesn't start the page over before it moves on to Today.
 */
export const setupPage = (settings: AppSettings, today: string = todayOf()): Page => {
	const level = settings.current.level
	const prev = setupOf(settings)
	return page(SetupPage, {
		today,
		age: prev.age ?? null,
		level,
		unitId: prev.starts[level] ?? firstUnit(level),
	})
}

/** Settings: today's date, whether the pages are dark, and whether the browser has a voice, as it opens. */
export const settingsPage = (options: { today?: string | undefined } = {}): Page =>
	page(SettingsPage, {
		today: options.today ?? todayOf(),
		dark: typeof document !== "undefined" && document.documentElement.classList.contains("dark"),
		speech: speechAvailable(),
	})

/**
 * Record the letter sounds: whether this browser can record and keep clips, read when it opens.
 * Tests may swap how recording starts and how the quiet is cut.
 */
export const soundsPage = (
	options: {
		record?: ((maxMs: number) => Promise<Recording>) | undefined
		trim?: ((clip: Blob) => Promise<Blob>) | undefined
	} = {},
): Page =>
	page(
		options.record || options.trim
			? soundsWith(letterClipsLayer({ record: options.record, trim: options.trim }))
			: SoundsPage,
		{
			problem: !canRecord() ? "unsupported" : !canKeepClips() ? "storage" : null,
		},
	)

/**
 * The weekly one-minute read in the grade the child reads in. Up to Kindergarten, from its books, with
 * the latest one the child has met suggested. From Grade 1, from the grade's reading passages, without
 * the one read last time. `start` is the lesson or unit the child began the grade at, and `wordDays`
 * the days of Word work done. Tests may run the
 * minute on their own clock.
 */
export const oneMinuteReadPage = (
	attempts: ReadonlyArray<Attempt>,
	played: Played,
	options: {
		clock?: (() => number) | undefined
		tickMs?: number | undefined
		level?: LevelId | undefined
		reads?: ReadonlyArray<FluencyRead> | undefined
		completed?: ReadonlySet<string> | undefined
		start?: string | undefined
		wordDays?: number | undefined
	} = {},
): Page => {
	const { clock, level = "k3", reads = loadReads(), completed, start, wordDays = 0 } = options
	const plan = planOrder(level)
	const met =
		completed ??
		touchedSet(
			attempts.filter((a) => a.source !== "app"),
			played,
		)
	const pick = () => {
		if (level === "k3") {
			const list = passages(plan)
			return { list, suggestedId: suggestPassage(list, met)?.lessonId ?? null, season: null }
		}
		const season = seasonAt(englishShare(level, met, start))
		// These load when the page opens.
		if (readsStories(level)) return { list: [], suggestedId: null, season }
		const shares = lessonShares(level)
		const share = (p: { readonly lessonId: string }) => shares.get(p.lessonId) ?? 1
		const all = gradePassages(plan).sort((a, b) => share(a) - share(b))
		const began = englishShare(level, new Set(), start)
		const from = Math.max(
			0,
			all.findIndex((p) => share(p) >= began),
		)
		return { ...choiceOf(all, met, readsOf(reads, level), from), season }
	}
	return page(
		clock
			? oneMinuteReadWith(
					Layer.succeed(MinuteClock, { now: Effect.sync(clock), tickMs: options.tickMs ?? 250 }),
				)
			: OneMinuteReadPage,
		{ level, wordDays, ...pick() },
	)
}

/** A practice game in the game player, with the voice and pace from the settings. */
export const gamePage = (
	game: GameRef,
	settings: AppSettings,
	options: { mode?: "play" | "check" | undefined; seed: number; back: string },
): Page =>
	page(LessonPlayerPage, {
		game,
		mode: options.mode ?? "play",
		seed: options.seed,
		back: options.back,
		name: settings.name,
		rate: settings.rate,
		pace: settings.pace,
		sound: settings.sound,
	})

/** A moving game (curriculum play.ts), with the voice and pace from the settings. */
export const movingPage = (
	spec: PlaySpec,
	settings: AppSettings,
	options: { lesson: string | null; seed: number; back: string; done?: string | undefined },
): Page =>
	page(PlayPage, {
		spec,
		lesson: options.lesson,
		seed: options.seed,
		back: options.back,
		name: settings.name,
		rate: settings.rate,
		pace: settings.pace,
		sound: settings.sound,
		done: options.done ?? null,
	})

/** A lesson made on the Free play page, as the game player takes it. */
export const freeGame = (spec: GameSpec): GameRef => ({ _tag: "Free", spec: spec as never })

// ---------------------------------------------------------------- the lesson player

export interface PlayerOptions extends ScreenPlayerOptions {
	lesson: CourseLesson
	level: LevelId
	settings: PlayerSettings
	/** Where "All done" and the way out go. */
	back?: string | undefined
	/** Where "All done" goes when it isn't `back`. */
	finished?: string | undefined
	/** Where the rows are saved when the play ends; nothing is saved by default. */
	record?: RecordTo | undefined
	mode?: "lesson" | "warmup" | undefined
	/** Milliseconds per square when a program runs (tests make it short). */
	stepMs?: number | undefined
	/** Handed to the child (Hand to child): opening "Questions for you" takes a press and hold too. */
	handedToChild?: boolean | undefined
	/** The "All done" screen offers the grown-up a quick look back (engine/selfcheck.ts). */
	selfCheck?: boolean | undefined
	/** Letter group cues to use instead of the child's record on this device (tests). */
	cues?: Cues | undefined
	/** Opens the microphone level for the voice line (tests pass a fake analyser). */
	openMic?: (() => Promise<LevelSource>) | undefined
	/** Runs the voice line's readings (tests turn the frames by hand). */
	schedule?: Scheduler | undefined
}

/**
 * The player's props for a lesson and the settings, as they are when it opens: the personalised
 * screens, the grown-up's questions, the letter cues, today's screen time and the recorded sounds.
 */
export function playerProps(p: PlayerOptions): ScreenPlayerProps {
	const { lesson: raw, settings } = p
	const mode = p.mode ?? "lesson"
	const warmup = mode === "warmup"
	const lesson = personalize(raw, settings.name, "child")
	const cues =
		settings.letterCues === false ? new Map<string, number>() : (p.cues ?? childCues(raw.id))
	const kept = p.record?._tag === "Lesson" || p.record?._tag === "Warmup"
	return {
		lessonId: lesson.id,
		skill: lesson.id,
		standard: lesson.standards[0] ?? null,
		level: p.level,
		screens: withDone(lesson.interactive?.screens ?? [], lesson) as ScreenPlayerProps["screens"],
		parentIntro: lesson.interactive?.parentIntro ?? null,
		name: settings.name,
		rate: settings.rate,
		sound: settings.sound,
		reduceMotion: settings.reduceMotion === true,
		askWhy: settings.askWhy !== false,
		voiceMeter: settings.voiceMeter === true,
		mode,
		stepMs: p.stepMs ?? 450,
		handedToChild: p.handedToChild === true,
		// The lesson's "Questions to ask", worded for the grown-up. None in the warm-up, which doesn't teach.
		questions: warmup || settings.questions === false ? [] : questionsToAsk(raw, settings.name),
		reading: warmup ? null : readingOf(lesson),
		cues: [...cues],
		recorded: [...recordedIds()],
		usedAtStart: usedToday(),
		selfCheck: p.selfCheck ? { lesson: raw.id, day: dayOf(new Date().toISOString()) } : null,
		record: p.record ?? { _tag: "Nothing" },
		...(kept ? { place: placeFor(raw.id, raw.interactive?.screens ?? []) } : {}),
		back: p.back ?? "",
		...(p.finished === undefined ? {} : { finished: p.finished }),
	}
}

/** The lesson player for a lesson, its props worked out now. Its way out asks for `back`. */
export const playerPage = (p: PlayerOptions): Page => {
	const steered =
		p.clock !== undefined ||
		p.onFinish !== undefined ||
		p.random !== undefined ||
		p.openMic !== undefined ||
		p.schedule !== undefined
	return page(
		steered
			? screenPlayerPage({
					clock: p.clock,
					onFinish: p.onFinish,
					random: p.random,
					openMic: p.openMic,
					schedule: p.schedule,
				})
			: ScreenPlayerPage,
		playerProps(p),
	)
}
