/**
 * What the Library page lists: the course's lessons, games, activities, worksheets and checks, by
 * grade, subject and words or standard. Pure: the page draws what `listing` returns.
 */
import {
	editSections,
	type CourseLesson,
	type CourseUnit,
	type LevelId,
} from "@playhouse/curriculum"
import type { LibraryActivity, LibraryIndex } from "@playhouse/content/library"
import { kidPagesHref } from "../account/Account"
import { searchLessons } from "../parent/search"
import { COURSE, repoHref } from "./data"
import { FAMILY } from "./family"
import { activityAnchor, lessonPath } from "./paths"

export const KINDS = ["lessons", "games", "activities", "worksheets", "checks"] as const
export type Kind = (typeof KINDS)[number]
export const KIND_LABEL: Readonly<Record<Kind, string>> = {
	lessons: "Lessons",
	games: "Games",
	activities: "Activities",
	worksheets: "Worksheets",
	checks: "Checks",
}

export const SUBJECTS = ["math", "literacy", "science", "history", "world"] as const
export type Subject = (typeof SUBJECTS)[number]
export const SUBJECT_LABEL: Readonly<Record<Subject, string>> = {
	math: "Math",
	literacy: "Reading and writing",
	science: "Science",
	history: "History and social studies",
	world: "Computing",
}

/** What a game screen has the child do, as a grown-up would say it. */
const GAME_LABEL: Readonly<Record<string, string>> = {
	choose: "Pick the answer",
	sort: "Sort",
	equation: "Fill in the equation",
	order: "Put in order",
	"read-word": "Read the word",
	"say-aloud": "Say it aloud",
	count: "Count",
	"build-word": "Build a word",
	"number-line": "Number line",
	model: "Math tools",
	trace: "Trace",
	blend: "Blend sounds",
	build: "Build",
	draw: "Draw",
	debug: "Find the bug",
	place: "Place it",
	flash: "Quick look",
	"next-word": "Next word",
	program: "Give the steps",
	pattern: "Patterns",
	"teach-robot": "Teach a robot",
}
export const gameLabel = (type: string): string => GAME_LABEL[type] ?? type.replaceAll("-", " ")

export interface Ask {
	readonly q: string
	readonly grade: LevelId | null
	readonly subject: Subject | null
	readonly kind: Kind
}

export interface Item {
	readonly id: string
	readonly title: string
	/** Where it opens: a page of the app, or a file. */
	readonly href: string
	readonly file: boolean
	/** A few words under the title. */
	readonly note: string
	readonly standards: ReadonlyArray<string>
	/** The lesson it belongs to, or null for a unit's own. */
	readonly lesson: string | null
}

export interface Group {
	readonly unit: CourseUnit
	readonly items: ReadonlyArray<Item>
}

const minutes = (n: number | null) => (n === null ? "" : `${n} min`)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`

const lessonItem = (lesson: CourseLesson, kind: Kind, index: LibraryIndex): Item | null => {
	const extra = index.lessons[lesson.id]
	const page = `#/${lessonPath(lesson.id)}`
	const base = {
		id: `${kind}:${lesson.id}`,
		title: lesson.title,
		file: false,
		standards: [...lesson.standards, ...(lesson.prek ?? [])],
		lesson: lesson.id,
	}
	switch (kind) {
		case "lessons":
			return { ...base, href: page, note: minutes(lesson.durationMin) }
		case "games":
			return extra && extra.games.length > 0
				? {
						...base,
						href: `${page}/play`,
						note: extra.games.map(gameLabel).join(", "),
					}
				: null
		case "worksheets":
			if (lesson.pages?.length) {
				const mine = kidPagesHref(lesson.id)
				if (mine !== null) return { ...base, href: mine, file: true, note: "PDF to print" }
			}
			return extra?.worksheet
				? { ...base, href: repoHref(extra.worksheet), file: true, note: "PDF to print" }
				: null
		case "checks":
			return extra && extra.checks > 0
				? { ...base, href: `${page}?at=checks-title`, note: plural(extra.checks, "question") }
				: null
		case "activities":
			return null
	}
}

/** Keep the same order as the unit page, even when a family removes or adds a section. */
export function familyActivities(
	activities: readonly LibraryActivity[],
	edits?: Record<string, string | null>,
): readonly LibraryActivity[] {
	if (!edits) return activities
	const sections = activities.map(({ title, minutes }) => ({
		heading: title,
		markdown: "",
		minutes,
	}))
	return editSections(sections, edits).map((section) => ({
		title: section.heading,
		minutes: "minutes" in section && typeof section.minutes === "number" ? section.minutes : null,
	}))
}

const unitItems = (unit: CourseUnit, kind: Kind, index: LibraryIndex): ReadonlyArray<Item> => {
	const extra = index.units[unit.id]
	const page = `#/unit/${encodeURIComponent(unit.id)}`
	const base = { file: false, standards: [], lesson: null }
	if (kind === "activities")
		return familyActivities(extra?.activities ?? [], FAMILY?.units[unit.id]?.activities).flatMap(
			(activity, i) =>
				activity.title === "About these activities"
					? []
					: [
							{
								...base,
								id: `activity:${unit.id}:${i}`,
								title: activity.title,
								href: `${page}?at=${activityAnchor(i)}`,
								note: minutes(activity.minutes),
							},
						],
		)
	if (kind === "checks" && extra && extra.checks > 0)
		return [
			{
				...base,
				id: `check:${unit.id}`,
				title: "End of unit check",
				href: `${page}?at=checks-title`,
				note: plural(extra.checks, "question"),
			},
		]
	return []
}

const every = 10_000

/** The items asked for, by unit in teaching order; with words to look for, the best matches first. */
export const listing = (ask: Ask, index: LibraryIndex): ReadonlyArray<Group> => {
	const q = ask.q.trim()
	const matches = q
		? new Map(searchLessons(q, undefined, every).map((hit, rank) => [hit.lesson.id, rank]))
		: null
	const words = q.toLowerCase()
	// A parent can search for a game by the same words shown beneath its title.
	if (matches && ask.kind === "games") {
		for (const [id, lesson] of Object.entries(index.lessons)) {
			if (lesson.games.some((type) => gameLabel(type).toLowerCase() === words)) matches.set(id, -1)
		}
	}
	const groups: Array<{ group: Group; rank: number }> = []
	for (const level of COURSE.course.levels) {
		if (ask.grade !== null && level.id !== ask.grade) continue
		for (const unit of level.units) {
			const lessons = unit.lessons.filter(
				(l) =>
					(ask.subject === null || l.strand === ask.subject) &&
					(matches === null || matches.has(l.id)),
			)
			const ofSubject = ask.subject === null || unit.lessons.some((l) => l.strand === ask.subject)
			const own = ofSubject
				? unitItems(unit, ask.kind, index).filter(
						(item) =>
							matches === null || item.title.toLowerCase().includes(words) || lessons.length > 0,
					)
				: []
			const items = [...lessons.flatMap((l) => lessonItem(l, ask.kind, index) ?? []), ...own]
			if (items.length === 0) continue
			const rank = matches === null ? 0 : Math.min(every, ...lessons.map((l) => matches.get(l.id)!))
			groups.push({ group: { unit, items }, rank })
		}
	}
	// Stable: units that match as well as each other keep the course's order.
	return groups.sort((a, b) => a.rank - b.rank).map(({ group }) => group)
}

export const countOf = (groups: ReadonlyArray<Group>): number =>
	groups.reduce((n, group) => n + group.items.length, 0)

/** The library's index, loaded once, the first time the page opens. */
let loading: Promise<LibraryIndex> | null = null
export const loadLibrary = (): Promise<LibraryIndex> =>
	(loading ??= import("@playhouse/content/app/library.json").then(
		(m) => m.default as unknown as LibraryIndex,
		(error: unknown) => {
			loading = null
			throw error
		},
	))
