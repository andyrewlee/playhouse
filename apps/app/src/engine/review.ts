/**
 * The daily Review game: one button for the parent, a few quick items for the child.
 *
 * Following docs/research/spacing-retrieval-mastery.md, a session is mostly spaced review of the
 * skills due today (most overdue first, then lowest box), with one or two new items, kept short:
 * 5 items at K1, 6 at K2, 8 at K3. Each item is one scored screen taken from a skill's own
 * lesson, so the child sees the same kind of task she learned it with. The game starts with the
 * item she knows best, puts new items after that warm-up, and ends on another well-known item,
 * so it begins and ends on success.
 *
 * Hidden review (after Math Academy's "fractional implicit
 * repetition"): a clean sitting of a harder lesson counts as part of a review of the lessons it
 * builds on, its prerequisites and the nearby earlier lessons of its unit that share a standard.
 * That pushes their next review a little later, so the game spends its few slots on what is truly
 * due. Hidden credit only delays a review: it never moves a box or a mastery state, so it can
 * never make a skill secure.
 *
 * reviewGame is a pure function: give it the attempt log, the lessons to draw from (in teaching
 * order) and today's date, and it returns the items. Logging each item's result against its own
 * skill_id is the caller's job.
 */
import { standaloneScreen, standsAlone } from "../course/alone"
import type { CourseLesson, LevelId, Screen } from "@playhouse/curriculum"
import {
	creditedDue,
	dueWithCredit,
	hiddenCredit,
	type ReviewLesson,
	type Taught,
} from "@playhouse/curriculum/reviews"
import { gameMisses, missedInGame, reviewState, type Attempt, type Seed } from "./mastery"
import { makeRng, seedFrom, shuffle, type Rng } from "./rng"

/**
 * Items in one review game by level (research: K1 3 to 5 prompts, K2 5 to 8, K3 8 to 12). Older children in the
 * grade levels hold a little more: 10 in Grades 1 and 2, 12 from Grade 3.
 */
export const REVIEW_GAME_SIZE: Record<LevelId, number> = {
	k1: 5,
	k2: 6,
	k3: 8,
	g1: 10,
	g2: 10,
	g3: 12,
	g4: 12,
	g5: 12,
	g6: 12,
	g7: 12,
	g8: 12,
}

/** New items in one game (about 80% review at K1, 70% at K2, 65 to 75% at K3 and the grade levels). */
export const REVIEW_GAME_NEW: Record<LevelId, number> = {
	k1: 1,
	k2: 2,
	k3: 2,
	g1: 3,
	g2: 3,
	g3: 3,
	g4: 4,
	g5: 4,
	g6: 4,
	g7: 4,
	g8: 4,
}

/** Quick screens: one tap or a short count, under half a minute. */
const QUICK = new Set<Screen["type"]>([
	"choose",
	"flash",
	"count",
	"equation",
	"pattern",
	"blend",
	"read-word",
	"number-line",
	"model",
	"next-word",
	"debug",
])
/** Longer scored screens, used when a skill has no quick one. */
const LONGER = new Set<Screen["type"]>([
	"sort",
	"order",
	"build",
	"build-word",
	"program",
	"teach-robot",
])

/** Screens that can be a review item: scored, and not about the child's own name. */
export function reviewScreen(s: Screen): boolean {
	if (
		s.type === "read-word" &&
		!(Array.isArray(s.options) && s.options.length > 0 && s.answer !== undefined)
	)
		return false
	if (!QUICK.has(s.type) && !LONGER.has(s.type)) return false
	// Name games depend on the name and its letters; they stay in their own lesson.
	return !/your name|child_name|name_letters|letter-first-initial|decoy-letter/i.test(
		JSON.stringify(s),
	)
}

export {
	buildsOn,
	creditedDue,
	dueWithCredit,
	HIDDEN_CREDIT,
	HIDDEN_NEAR,
	hiddenCredit,
	type BuildsOn,
	type HiddenCredit,
	type ReviewLesson,
} from "@playhouse/curriculum/reviews"

export interface ReviewItem {
	skill_id: string
	/** The lesson's title, for the parent. */
	title: string
	/** "review": due (or nearly due) spaced review. "new": a first try at a skill. */
	why: "review" | "new"
	/** Index of the screen in its lesson's screens. */
	screenIndex: number
	screen: Screen
	/** For a new item: the lesson's show or listen screen just before it, to meet the idea first. */
	intro?: Screen
	/** The skill's review box now (0 for new). */
	box: number
}

export interface ReviewGame {
	items: ReviewItem[]
	/** Skills reviewed in this game, in the order first played. */
	review: string[]
	/** Skills tried for the first time. */
	fresh: string[]
	/** Due skills that are in this game (most overdue first). */
	due: string[]
	/** Due skills that did not fit today; they come first tomorrow. */
	postponed: string[]
	/** Due skills with no screen to play: for the parent to check off screen. */
	offscreen: string[]
	/** Skills that would be due but were practised inside a harder lesson (hidden review). */
	credited: string[]
}

export interface ReviewOptions {
	level: LevelId
	/** Today (YYYY-MM-DD). */
	day: string
	/** Seeded starting states (see engine/seeds.ts). */
	seeds?: Readonly<Record<string, Seed>>
	/** Lessons the family ticked, which nobody has answered anything about yet. */
	taught?: Taught | undefined
	/** Override the number of items (clamped to 5 to 8). */
	size?: number
	/** Override the number of new items (0 to 2). */
	fresh?: number
	/** Random seed for picking screens; defaults to the day, so the game is stable for a day. */
	seed?: number
}

/** A listening choice needs its sound each time, including after the lesson is over.
 * Keep one scored screen and its original index so the result maps back to the right skill. */
export function reviewPrompt(
	lesson: Pick<CourseLesson, "interactive"> & Partial<Pick<CourseLesson, "strand">>,
	index: number,
): Screen | undefined {
	const screens = lesson.interactive?.screens
	const original = screens?.[index]
	if (!original || !reviewScreen(original)) return undefined
	// A teaching suggestion can name the answer before the child has tried.
	const { parentCard: _card, ...screen } = original
	if (screen.standalone !== undefined) return standaloneScreen(screen)
	if (screen.type !== "choose") return screen
	if (/you heard\.$/i.test(screen.say)) {
		const cue = screens?.[index - 1]
		return cue?.type === "listen" && cue.say
			? { ...screen, say: cue.say + " " + screen.say }
			: undefined
	}
	return standsAlone({ strand: lesson.strand ?? "literacy" }, screen.say, !!screen.look)
		? screen
		: undefined
}
function playable(lesson: ReviewLesson): number[] {
	const screens = lesson.interactive?.screens ?? []
	const ok = screens.map((_, i) => (reviewPrompt(lesson, i) ? i : -1)).filter((i) => i >= 0)
	const quick = ok.filter((i) => QUICK.has(screens[i]!.type))
	return quick.length ? quick : ok
}

/** The last show or listen screen before `index`: how the lesson introduces the idea. */
function introFor(lesson: ReviewLesson, index: number): Screen | undefined {
	const screens = lesson.interactive?.screens ?? []
	for (let i = index - 1; i >= 0; i--) {
		const s = screens[i]!
		if (s.type === "show" || s.type === "listen") return s
	}
	return undefined
}

/** Put the best-known first, new items after it, and the next best-known last; no skill twice in a row where avoidable. */
function arrange(review: ReviewItem[], fresh: ReviewItem[]): ReviewItem[] {
	const byBox = [...review].sort((a, b) => b.box - a.box)
	if (byBox.length === 0) return fresh
	const first = byBox[0]!
	const last = byBox.length > 1 ? byBox[1]! : undefined
	const middle = byBox.slice(last ? 2 : 1)
	const out = [first, ...fresh, ...middle, ...(last ? [last] : [])]
	for (let i = 1; i < out.length - 1; i++) {
		if (out[i]!.skill_id !== out[i - 1]!.skill_id) continue
		const j = out.findIndex(
			(x, k) => k > i && k < out.length - 1 && x.skill_id !== out[i - 1]!.skill_id,
		)
		if (j > 0) [out[i], out[j]] = [out[j]!, out[i]!]
	}
	return out
}

/**
 * Build today's review game from the attempt log.
 *
 * 1. Due skills (dueToday, with seeds), one item each, up to the review slots. Due skills with
 *    nothing to play go to `offscreen`; the rest that do not fit go to `postponed`.
 * 2. If slots are left, skills already met but not yet due (soonest due first), never one played
 *    today.
 * 3. If slots are still left, a second screen of a skill already in the game.
 * 4. One or two new skills: the first lessons in teaching order the child has not met (and not
 *    seeded), each with its first playable screen and the show or listen screen that introduces
 *    it. When there are none, review takes their places.
 *
 * With little history the game can be shorter than 5 items; it is never padded with repeats of
 * the same screen.
 */
export function reviewGame(
	attempts: Attempt[],
	lessons: ReviewLesson[],
	opts: ReviewOptions,
): ReviewGame {
	const { level, day } = opts
	const seeds = opts.seeds ?? {}
	const rng: Rng = makeRng(opts.seed ?? seedFrom(`review/${day}`))
	const size = Math.max(5, Math.min(8, Math.round(opts.size ?? REVIEW_GAME_SIZE[level])))
	const newCap = Math.max(0, Math.min(2, Math.round(opts.fresh ?? REVIEW_GAME_NEW[level])))
	const byId = new Map(lessons.map((l) => [l.id, l]))
	// A question missed in a game is asked before the lesson's others.
	const missedFirst = (l: ReviewLesson, screens: number[]): number[] => {
		const missed = new Set(gameMisses(attempts, l.id).map((a) => a.asked))
		const wasMissed = (i: number) => missed.has(l.interactive?.screens[i]?.say)
		return missed.size === 0
			? screens
			: [...screens.filter(wasMissed), ...screens.filter((i) => !wasMissed(i))]
	}
	const screensOf = new Map(lessons.map((l) => [l.id, missedFirst(l, shuffle(rng, playable(l)))]))
	const ids = lessons.map((l) => l.id)

	const used = new Map<string, number>()
	/** The skill's next unused screen as an item, or undefined if it has none left. */
	const itemFor = (id: string, box: number, why: ReviewItem["why"]): ReviewItem | undefined => {
		const lesson = byId.get(id)
		const n = used.get(id) ?? 0
		const pool = screensOf.get(id) ?? []
		// A first try uses the lesson's first playable screen, the one nearest its introduction.
		const index = why === "new" ? Math.min(...pool) : pool[n]
		if (!lesson || index === undefined || !Number.isFinite(index)) return undefined
		used.set(id, n + 1)
		const screen = reviewPrompt(lesson, index)!
		const intro =
			why === "new" && screen.say === lesson.interactive!.screens[index]!.say
				? introFor(lesson, index)
				: undefined
		return {
			skill_id: id,
			title: lesson.title,
			why,
			screenIndex: index,
			screen,
			...(intro ? { intro } : {}),
			box,
		}
	}
	const items: ReviewItem[] = []
	const take = (id: string, box: number): boolean => {
		const it = itemFor(id, box, "review")
		if (it) items.push(it)
		return !!it
	}

	// 4, done first so review can fill the places new items leave empty. Met means any logged
	// row, practice included, but not a game played before the lesson; a seeded skill is review, not new.
	const met = new Set(attempts.filter((a) => !missedInGame(a)).map((a) => a.skill_id))
	const fresh: ReviewItem[] = []
	for (const l of lessons) {
		if (fresh.length >= newCap) break
		if (met.has(l.id) || seeds[l.id] || opts.taught?.has(l.id)) continue
		const it = itemFor(l.id, 0, "new")
		if (it) fresh.push(it)
	}

	const slots = size - fresh.length

	// 1. Due today, less what hidden review already covered.
	const { due, credited } = dueWithCredit(
		attempts,
		lessons,
		level,
		day,
		Number.POSITIVE_INFINITY,
		seeds,
		opts.taught,
	)
	const credit = hiddenCredit(attempts, lessons)
	const offscreen = due
		.filter((d) => (screensOf.get(d.skill_id) ?? []).length === 0)
		.map((d) => d.skill_id)
	const dueWithScreens = due.filter((d) => !offscreen.includes(d.skill_id))
	const postponed: string[] = []
	for (const d of dueWithScreens) {
		if (items.length < slots) take(d.skill_id, d.box)
		else postponed.push(d.skill_id)
	}

	// 2. Met, not yet due, not played today: soonest due first, then lowest box.
	if (items.length < slots) {
		const dueIds = new Set([...due.map((d) => d.skill_id), ...credited])
		const upcoming = ids
			.filter((id) => !dueIds.has(id) && (screensOf.get(id) ?? []).length > 0)
			.map((id) => reviewState(attempts, id, level, seeds[id]))
			// A skill just practised inside a harder lesson doesn't fill a spare slot either.
			.filter(
				(st) =>
					st.due &&
					st.lastDay !== day &&
					creditedDue(st, credit.get(st.skill_id), level) === st.due,
			)
			.sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box)
		for (const st of upcoming) {
			if (items.length >= slots) break
			take(st.skill_id, st.box)
		}
	}

	// 3. A second screen of a skill already in the game.
	for (let added = true; items.length < slots && added;) {
		added = false
		// A copy: take() adds to items while this loops.
		for (const it of items.slice()) {
			if (items.length >= slots) break
			if ((used.get(it.skill_id) ?? 0) >= 2) continue
			if (take(it.skill_id, it.box)) added = true
		}
	}

	const ordered = arrange(items, fresh)
	const firstSeen = (why: ReviewItem["why"]) => [
		...new Set(ordered.filter((i) => i.why === why).map((i) => i.skill_id)),
	]
	const inGame = new Set(ordered.map((i) => i.skill_id))
	const dueInGame = dueWithScreens.map((d) => d.skill_id).filter((id) => inGame.has(id))
	return {
		items: ordered,
		review: firstSeen("review"),
		fresh: firstSeen("new"),
		due: dueInGame,
		postponed,
		offscreen,
		credited,
	}
}
