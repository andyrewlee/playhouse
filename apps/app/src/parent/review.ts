/**
 * The 1-tap Review game, parent side. The engine (engine/review.ts) chooses the items: the skills
 * due today by review box, with seeds, plus one or two new ones, 5 to 8 in all. Here they become
 * one short lesson that the lesson player (islands/player) can play, and each scored row is put
 * back on the lesson its screen came from, so the review schedule moves just as if the lesson had
 * been reviewed on its own.
 */
import type { CourseLesson, LevelId, Screen } from "@playhouse/curriculum"
import { courseLesson } from "../course/data"
import { dayOf, missedInGame, type Attempt, type Seed } from "../engine/mastery"
import type { Played } from "../engine/played"
import type { Taught } from "@playhouse/curriculum/reviews"
import { reviewGame as chooseItems, type ReviewGame as ReviewPlan } from "../engine/review"
import { levelSeeds, planOrder, REVIEW_NOTE } from "./plan"

export interface ReviewGame {
	lesson: CourseLesson
	/** The lesson id each screen came from, by screen index. */
	origins: string[]
	/** What the engine chose: due, new, postponed and off-screen skills. */
	plan: ReviewPlan
}

export interface ReviewGameOptions {
	/** Lessons to draw from, in teaching order (default: the level's plan order). */
	lessons?: CourseLesson[]
	/** Seeded starting states (default: levelSeeds for the level and day). */
	seeds?: Readonly<Record<string, Seed>>
	/** Lessons the family finished by ticking them (parent/year.ts), for the ones with no answer yet. */
	taught?: Taught
	/** Random seed for picking screens (default: the day, so the game is stable for a day). */
	seed?: number
}

/**
 * Whether the child has reviewed on a day: rows from the app on a lesson that wasn't itself played then.
 * A moving game isn't a review.
 */
export const reviewedOn = (attempts: readonly Attempt[], played: Played, day: string): boolean =>
	attempts.some(
		(a) =>
			a.source === "app" &&
			!missedInGame(a) &&
			dayOf(a.timestamp) === day &&
			played[a.skill_id]?.last !== day,
	)

/**
 * Today's Review game for `level`, or null when no lesson with a screen to play is due (then the
 * parent reviews off screen, or there is nothing to review). New items come with the show or
 * listen screen that introduces them.
 */
export function reviewGame(
	attempts: Attempt[],
	level: LevelId,
	day: string,
	opts: ReviewGameOptions = {},
): ReviewGame | null {
	const lessons = opts.lessons ?? planOrder(level)
	const seeds = opts.seeds ?? levelSeeds(level, attempts, day)
	const plan = chooseItems(attempts, lessons, {
		level,
		day,
		seeds,
		taught: opts.taught,
		...(opts.seed === undefined ? {} : { seed: opts.seed }),
	})
	if (plan.due.length === 0) return null
	const byId = new Map(lessons.map((l) => [l.id, l]))
	const first = byId.get(plan.items[0]!.skill_id)!
	const screens: Screen[] = []
	const origins: string[] = []
	for (const item of plan.items) {
		for (const s of item.intro ? [item.intro, item.screen] : [item.screen]) {
			screens.push(s)
			origins.push(item.skill_id)
		}
	}
	screens.push({
		type: "done",
		say: "All done! Great remembering.",
		offscreen: "Tell a grown-up one thing you remembered.",
	})
	const lesson: CourseLesson = {
		...first,
		id: `review-${level}`,
		title: "Review game",
		standards: [],
		prek: [],
		review: [],
		prerequisites: [],
		checks: [],
		teacherEdition: [],
		interactive: {
			screens,
			parentIntro:
				"A few quick screens from the lessons due for review today, and one or two new things to try.",
		},
	}
	return { lesson, origins, plan }
}

/** The Review game's rows, grouped back onto the lessons their screens came from. */
export function splitReviewRows(
	rows: Attempt[],
	game: Pick<ReviewGame, "origins">,
	find: (id: string) => CourseLesson | undefined = courseLesson,
): Map<string, Attempt[]> {
	const out = new Map<string, Attempt[]>()
	for (const r of rows) {
		const n = /screen (\d+)/.exec(r.note)
		const origin = n ? game.origins[Number(n[1]) - 1] : undefined
		if (!origin) continue
		const row: Attempt = {
			...r,
			skill_id: origin,
			standard: find(origin)?.standards[0] ?? null,
			note: `${REVIEW_NOTE}: ${r.note}`,
		}
		out.set(origin, [...(out.get(origin) ?? []), row])
	}
	return out
}
