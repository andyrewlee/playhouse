/**
 * The skill map (content/skill-map.json): for each lesson, the lessons whose skills it directly builds on, with a
 * one-line reason each. It lives in one file so every level shares it without changing their source formats.
 * The build merges it into each lesson's `prerequisites`, after the prerequisites the level's own source lists.
 */
import { LEVEL_IDS, type CourseLesson, type CourseLevel } from "@playhouse/curriculum"
import type { ImportReport } from "./lib/util"

/** The file under content/. */
export const SKILL_MAP_FILE = "skill-map.json"

/** A reason that starts with this marks a prerequisite that is allowed to come later in the course. */
export const OUT_OF_ORDER = "Out of order:"

export interface SkillMap {
	/** The very first lessons, which build on nothing, with why. */
	roots: Record<string, string>
	/** Lesson id to { prerequisite id: reason }. */
	lessons: Record<string, Record<string, string>>
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

/** Read the map's JSON, warning on (and dropping) anything that isn't a lesson id to { id: reason } entry. */
export function parseSkillMap(
	text: string,
	report: ImportReport,
	where = SKILL_MAP_FILE,
): SkillMap {
	const map: SkillMap = { roots: {}, lessons: {} }
	let raw: unknown
	try {
		raw = JSON.parse(text)
	} catch (e) {
		report.warn(`${where}: not valid JSON (${(e as Error).message})`)
		return map
	}
	if (!isRecord(raw)) {
		report.warn(`${where}: expected an object`)
		return map
	}
	if (isRecord(raw.roots))
		for (const [id, why] of Object.entries(raw.roots))
			if (typeof why === "string") map.roots[id] = why
			else report.warn(`${where}: root ${id} needs a reason`)
	if (!isRecord(raw.lessons)) {
		report.warn(`${where}: "lessons" should map lesson ids to their prerequisites`)
		return map
	}
	for (const [id, prereqs] of Object.entries(raw.lessons)) {
		if (!isRecord(prereqs)) {
			report.warn(`${where}: ${id} should map prerequisite ids to reasons`)
			continue
		}
		const out: Record<string, string> = {}
		for (const [p, why] of Object.entries(prereqs))
			if (typeof why === "string" && why.trim()) out[p] = why
			else report.warn(`${where}: ${id} -> ${p} needs a one-line reason`)
		map.lessons[id] = out
	}
	return map
}

/**
 * Add the map's prerequisites to the lessons, after the ones each lesson already has, without repeats.
 * Unknown lesson or prerequisite ids are warned about and skipped, so a typo never reaches the app.
 */
export function applySkillMap(
	levels: CourseLevel[],
	map: SkillMap,
	report: ImportReport,
	where = SKILL_MAP_FILE,
): void {
	const lessons = new Map<string, CourseLesson>()
	for (const level of levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons) lessons.set(lesson.id, lesson)
	for (const id of Object.keys(map.roots))
		if (!lessons.has(id)) report.warn(`${where}: unknown root lesson ${id}`)
	for (const [id, prereqs] of Object.entries(map.lessons)) {
		const lesson = lessons.get(id)
		if (!lesson) {
			report.warn(`${where}: unknown lesson ${id}`)
			continue
		}
		for (const p of Object.keys(prereqs)) {
			if (p === id) report.warn(`${where}: ${id} lists itself as a prerequisite`)
			else if (!lessons.has(p)) report.warn(`${where}: ${id} lists unknown prerequisite ${p}`)
			else if (!lesson.prerequisites.includes(p)) lesson.prerequisites.push(p)
		}
	}
}

/**
 * Every lesson's place in the course, in the order a family meets them (as the app's planOrder does): level by level;
 * within a level week by week when every lesson has a week (K1 and K3, whose units run side by side), otherwise unit
 * by unit; then the unit's number and the lesson's order.
 */
export function coursePositions(levels: CourseLevel[]): Map<string, number> {
	const out = new Map<string, number>()
	const sorted = [...levels].sort((a, b) => LEVEL_IDS.indexOf(a.id) - LEVEL_IDS.indexOf(b.id))
	for (const level of sorted) {
		const rows = level.units.flatMap((u) => u.lessons.map((l) => ({ l, unit: u.number })))
		// Kindergarten's math and English go by weeks. Its science and history have none, and come after.
		const week = (l: CourseLesson) => l.week ?? Number.MAX_SAFE_INTEGER
		rows.sort((a, b) => week(a.l) - week(b.l) || a.unit - b.unit || a.l.order - b.l.order)
		for (const r of rows) out.set(r.l.id, out.size)
	}
	return out
}

/** The first cycle found in the prerequisite graph, as a list of ids, or null when there is none. */
export function findCycle(prereqs: ReadonlyMap<string, readonly string[]>): string[] | null {
	const state = new Map<string, "open" | "done">()
	const stack: string[] = []
	const visit = (id: string): string[] | null => {
		if (state.get(id) === "done") return null
		if (state.get(id) === "open") return [...stack.slice(stack.indexOf(id)), id]
		state.set(id, "open")
		stack.push(id)
		for (const p of prereqs.get(id) ?? []) {
			const found = visit(p)
			if (found) return found
		}
		stack.pop()
		state.set(id, "done")
		return null
	}
	for (const id of prereqs.keys()) {
		const found = visit(id)
		if (found) return found
	}
	return null
}
