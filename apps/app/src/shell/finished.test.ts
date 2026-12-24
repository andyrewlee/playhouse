/** Where "All done" leads: a lesson on today's list goes back to Today, to be ticked; any other to its own page. */
import { expect, test } from "bun:test"
import { COURSE } from "../course/data"
import { dayOf } from "../engine/mastery"
import { DEFAULT_SETTINGS } from "../engine/settings"
import { schoolDay } from "../parent/year"
import { withSetup } from "../state/setup"
import { openRoute, type Reads } from "./RoutePage"
import { AppRoute } from "./routes"

test("a lesson on today's list finishes on Today, another on its own page", () => {
	const reads: Reads = {
		settings: withSetup(DEFAULT_SETTINGS, { level: "g1" }),
		attempts: [],
		played: {},
		log: [],
		selfChecks: [],
		customLesson: null,
	}
	const { blocks } = schoolDay(reads, dayOf(new Date().toISOString())).plan
	const today = new Set(blocks.flatMap((b) => (b.kind === "step" ? [b.step.lessonId] : [])))
	const playable = [...COURSE.lessons.values()].filter(
		(l) => l.level === "g1" && (l.interactive?.screens.length ?? 0) > 0,
	)
	const finished = (id: string) => {
		const opened = openRoute(AppRoute.LessonPlay({ params: { id } }), reads, (_, make) => make())
		return opened.page.props as { back: string; finished?: string }
	}
	const on = playable.find((l) => today.has(l.id))!.id
	expect(finished(on)).toMatchObject({ back: `lesson/${on}`, finished: "today" })
	const off = playable.find((l) => !today.has(l.id))!.id
	expect(finished(off).finished).toBeUndefined()
})
