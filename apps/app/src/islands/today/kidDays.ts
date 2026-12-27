/**
 * The day of a kid who isn't the one in use, asked of the server for this page only: their work and their
 * version of the course are never stored here, where the kid in use has theirs (account/Device.ts).
 */
import {
	childOf,
	cleanLog,
	parseFamily,
	schoolDayOf,
	stepName,
	subjectLevelsOf,
	SUBJECTS_APART,
	type Block,
	type CourseLevel,
	type LogEntry,
	type SubjectApart,
} from "@playhouse/curriculum"
import type { Kid, StateKey } from "@playhouse/family/api"
import { Effect } from "effect"
import { FamilyClient } from "../../account/Client"
import { courseWith, type CourseIndex } from "../../course/data"
import { fillText } from "../../course/personalize"
import { dayOf } from "../../engine/mastery"
import { linesOf, type KidDay } from "../../parent/everyone"

/** What a line of the day is called, in the words of the course as that kid has it. */
export const titleIn =
	({ lessons, units }: Pick<CourseIndex, "lessons" | "units">, name: string) =>
	(b: Block): string =>
		b.kind === "step"
			? fillText(
					stepName(b.step, lessons.get(b.step.lessonId ?? ""), units.get(b.step.unitId)),
					name,
				)
			: b.kind === "practice"
				? b.practice.title
				: b.habit.title

type State = Readonly<Partial<Record<StateKey, unknown>>>

/** A kid's day, from what the server keeps of them and their own changes to the course. */
export function kidDay(
	kid: Pick<Kid, "id" | "name" | "level">,
	state: State,
	edits: unknown,
	today: string,
): KidDay {
	const read = parseFamily(JSON.stringify(edits ?? null))
	const course = courseWith(read.ok ? read.edits : null)
	const level = course.levels.get(kid.level)
	const { id, name } = kid
	if (!level) return { id, name, level: kid.level, lines: [] }
	const settings = state.settings as { setup?: { subjects?: unknown } } | undefined
	const chosen = subjectLevelsOf(kid.level, settings?.setup?.subjects)
	const apart: { -readonly [S in SubjectApart]?: CourseLevel } = {}
	for (const s of SUBJECTS_APART) {
		const other = course.levels.get(chosen[s] ?? "")
		if (other) apart[s] = other
	}
	const log = cleanLog(state.log)
	const child = {
		...childOf(kid.level, { ...state, log }, dayOf),
		apart,
		levels: course.course.levels,
	}
	const { plan } = schoolDayOf(level, child, today)
	return {
		id,
		name,
		level: kid.level,
		off: child.off?.[today],
		lines: linesOf(
			kid.level,
			plan.blocks,
			titleIn(course, name),
			log,
			today,
			read.ok ? read.edits : null,
		),
	}
}

/** Asks the server for the other kids' days. */
export const askDays = (kids: readonly Pick<Kid, "id" | "name" | "level">[], today: string) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		return yield* Effect.forEach(
			kids,
			(kid) =>
				Effect.all(
					[client.state({ params: { kid: kid.id } }), client.version({ params: { kid: kid.id } })],
					{ concurrency: 2 },
				).pipe(Effect.map(([state, version]) => kidDay(kid, state, version.edits, today))),
			{ concurrency: 4 },
		)
	})

/** Ticks things for kids who aren't in use, or takes the ticks off: the server joins them to each log. */
export const tickFor = (
	ticks: readonly { readonly kid: string; readonly entry: LogEntry }[],
	at: string,
) =>
	Effect.gen(function* () {
		const client = yield* FamilyClient
		yield* Effect.forEach(
			ticks,
			({ kid, entry }) =>
				client.putState({
					params: { kid, key: "log" },
					payload: { value: [JSON.parse(JSON.stringify({ ...entry, at }))] },
				}),
			{ discard: true },
		)
	})
