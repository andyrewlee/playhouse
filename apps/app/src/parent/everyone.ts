/**
 * The day of every child in a family at once: what needs the grown-up, what each child can do without
 * them, and what they all do together. One grown-up can only teach one child at a time, so that is what
 * decides the order. Pure functions over each child's own day (year.ts in @playhouse/curriculum).
 */
import {
	gradeOfLevel,
	habitKind,
	isElementary,
	levelOfId,
	minutesOf,
	type Block,
	type FamilyEdits,
	type LogEntry,
	type LevelId,
} from "@playhouse/curriculum"
import { duration } from "./year"

/** One thing on a child's list. */
export interface Line {
	readonly key: string
	readonly title: string
	readonly minutes: number
	readonly done: boolean
	/** The child can do it without the grown-up, who starts them off and looks at it afterward. */
	readonly alone: boolean
	/** Separate a customized lesson or mismatched weekly assignments, without changing log keys. */
	readonly individual?: boolean
	readonly priorDays?: number
}

export interface KidDay {
	readonly id: string
	readonly name: string
	readonly level: LevelId
	/** What the day is taken off for: nothing is due. */
	readonly off?: string | undefined
	readonly lines: readonly Line[]
}

/**
 * What a child can do without the grown-up beside them. From Grade 3 it is what the guides say: the last
 * day of a lesson, their own reading, most of their writing and practice. The first day of a lesson, the
 * middle day of a science or history lesson, word work and the checks need the grown-up. In Grades 1 and 2
 * it is the practice games, which speak, and writing. Before that it is only play.
 *
 * A lesson from a lower grade goes by that grade: a Grade 1 lesson is written for a grown-up to teach, whoever
 * does it. Word lessons beside a child's English are for one who can't read alone yet.
 */
export function onTheirOwn(level: LevelId, b: Block): boolean {
	const grade = gradeOfLevel(level) ?? 0
	if (b.kind === "step")
		return (
			grade >= 3 &&
			(gradeOfLevel(levelOfId(b.step.unitId) ?? level) ?? 0) >= 3 &&
			b.track.id !== "phonics" &&
			b.step.lessonId !== undefined &&
			b.step.sessions > 1 &&
			b.step.session === b.step.sessions
		)
	if (b.kind === "practice") return grade >= 3
	switch (habitKind(b.habit.id)) {
		case "make":
			return true
		case "practice":
		case "write":
			return isElementary(level)
		case "mix":
		case "own-reading":
			return grade >= 3
		default:
			return false
	}
}

export const linesOf = (
	level: LevelId,
	blocks: readonly Block[],
	titleOf: (b: Block) => string,
	log: readonly LogEntry[],
	today: string,
	edits: FamilyEdits | null,
): Line[] =>
	blocks.map((b) => ({
		key: b.key,
		title: titleOf(b),
		minutes: minutesOf(b),
		done: b.done,
		alone: onTheirOwn(level, b),
		...(b.kind === "step" &&
		edits &&
		(edits.units[b.step.unitId] || (b.step.lessonId && edits.lessons[b.step.lessonId]))
			? { individual: true }
			: {}),
		...(/^(words|book):/.test(b.key)
			? {
					priorDays: new Set(log.filter((e) => e.key === b.key && e.day < today).map((e) => e.day))
						.size,
				}
			: {}),
	}))

/** Everybody's own, even when two children have the same line: practice, writing and their own reading. */
const EACH_THEIR_OWN = /^(practice|mix|write|letters|own-reading)\b/

/** One thing for more than one child, ticked for all of them at once. */
export interface Shared {
	readonly key: string
	readonly title: string
	/** The longest any of them needs. */
	readonly minutes: number
	readonly kids: readonly string[]
	readonly done: boolean
}

export interface Everyone {
	readonly kids: readonly (KidDay & { readonly withYou: Line[]; readonly own: Line[] })[]
	readonly together: readonly Shared[]
	/** Minutes of teaching, one child after another, and of what is done together. */
	readonly teaching: number
	readonly sharing: number
}

const total = (lines: readonly { readonly minutes: number }[]): number =>
	lines.reduce((n, l) => n + l.minutes, 0)

/** Every child's day as one: a line two of them have is done once, together. */
export function everyone(days: readonly KidDay[]): Everyone {
	const here = days.filter((d) => d.off === undefined)
	const byKey = new Map<string, { kid: KidDay; line: Line }[]>()
	for (const kid of here)
		for (const line of kid.lines)
			if (!line.individual && !EACH_THEIR_OWN.test(line.key))
				byKey.set(line.key, [...(byKey.get(line.key) ?? []), { kid, line }])
	const together = [...byKey]
		.filter(
			([, has]) =>
				has.length > 1 && has.every(({ line }) => line.priorDays === has[0]!.line.priorDays),
		)
		.map(([key, has]): Shared => {
			// the oldest child's name for it: "Move", not "Play outside"
			const oldest = has.reduce((a, b) =>
				(gradeOfLevel(b.kid.level) ?? 0) > (gradeOfLevel(a.kid.level) ?? 0) ? b : a,
			)
			return {
				key,
				title: oldest.line.title,
				minutes: Math.max(...has.map(({ line }) => line.minutes)),
				kids: has.map(({ kid }) => kid.id),
				done: has.every(({ line }) => line.done),
			}
		})
	const shared = new Set(together.map((t) => t.key))
	const kids = days.map((kid) => {
		const mine =
			kid.off === undefined ? kid.lines.filter((l) => l.individual || !shared.has(l.key)) : []
		return { ...kid, withYou: mine.filter((l) => !l.alone), own: mine.filter((l) => l.alone) }
	})
	return {
		kids,
		together,
		teaching: total(kids.flatMap((k) => k.withYou)),
		sharing: total(together),
	}
}

const and = (names: readonly string[]): string =>
	names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

/** More minutes of teaching than one grown-up should plan for. */
const LONG_DAY = 180

/**
 * Who to begin with, in a sentence or two. The child with the least to do alone can't wait, so they are
 * taught first, while the others do their own lists.
 */
export function orderOf({ kids, teaching }: Everyone): string[] {
	const here = kids.filter((k) => k.off === undefined && k.lines.length > 0)
	const taught = here.filter((k) => k.withYou.some((l) => !l.done))
	if (here.length < 2 || taught.length === 0) return []
	const [first] = [...taught].sort((a, b) => total(a.own) - total(b.own))
	const rest = here.filter((k) => k !== first)
	const busy = rest.filter((k) => k.own.some((l) => !l.done))
	const turns = rest.filter((k) => taught.includes(k))
	const small = !isElementary(first!.level)
	return [
		`Teach ${first!.name} first.`,
		...busy.map(
			(k) =>
				`Once you've started ${k.name} off, there is ${duration(total(k.own.filter((l) => !l.done)))} of work for them to do alone.`,
		),
		...(turns.length === 0
			? []
			: [
					small
						? `Then teach ${and(turns.map((k) => k.name))} while ${first!.name} plays near you. Change over after each lesson: a young child can't wait long.`
						: `Then teach ${and(turns.map((k) => k.name))} while ${first!.name} works alone${total(first!.own) < total(turns.flatMap((k) => k.withYou)) ? ", then plays" : ""}.`,
				]),
		...(teaching > LONG_DAY
			? [
					"That is a lot of teaching for one day: science, history or a unit check can wait until tomorrow.",
				]
			: []),
		// from Grade 3 there is enough to do alone to fill a morning
		...(here.every((k) => (gradeOfLevel(k.level) ?? 0) >= 3)
			? [
					"Busy until noon? Let the lists on their own come first, with a grown-up within reach, and teach when you're free.",
				]
			: []),
	]
}
