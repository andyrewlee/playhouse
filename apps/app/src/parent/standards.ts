/**
 * Standards progress for the parent: each Common Core standard of the level's grade (Kindergarten for K1 to K3,
 * the grade's own from Grade 1; and, for K1 and K2, each New York pre-K standard), the science and social studies
 * standards the level teaches, the level's lessons that teach each, and a status worked out from
 * the existing progress data: the mastery of those lessons and any checks marked for the standard.
 */
import {
	GRADE_STANDARDS,
	gradeOfLevel,
	normalizeStandard,
	PREK_GAP_ACTIVITIES,
	PREK_STANDARDS,
	routinePrek,
	SCIENCE_STANDARDS,
	SOCIAL_STANDARDS,
	STANDARDS,
	type CourseLesson,
	type GradeNumber,
	type LevelId,
	type Standard,
} from "@playhouse/curriculum"
import type { MasteryState } from "../engine/mastery"
import { standardsStatus, type Progress, type Status } from "../engine/progress"

/** "none" means no lesson in this level teaches it. */
export type StandardState = MasteryState | "none"

export interface StandardRow {
	code: string
	domain: string
	text: string
	/** Lessons in this level that teach it, in plan order. */
	lessons: CourseLesson[]
	state: StandardState
	/** The best check result marked for it, if any. */
	check?: Status | undefined
	/** The lesson to practise next: the first not yet secure, else the first. */
	practise?: CourseLesson | undefined
	/** For pre-K standards: daily routines and an everyday idea when no lesson teaches it. */
	routines?: string[]
	everyday?: string | undefined
}

export const STATE_LABEL: Record<StandardState, string> = {
	none: "Not in this level",
	"not-started": "Not started",
	emerging: "Emerging",
	developing: "Developing",
	secure: "Secure",
	slipping: "Needs review",
}

/** The standard's state from its lessons: secure when every one is, else the furthest any lesson got. */
export function stateOf(
	lessons: CourseLesson[],
	mastery: Map<string, MasteryState>,
): StandardState {
	if (lessons.length === 0) return "none"
	const states = lessons.map((l) => mastery.get(l.id) ?? "not-started")
	if (states.includes("slipping")) return "slipping"
	if (states.every((s) => s === "secure")) return "secure"
	if (states.some((s) => s === "developing" || s === "secure")) return "developing"
	if (states.includes("emerging")) return "emerging"
	return "not-started"
}

function practiseOf(
	lessons: CourseLesson[],
	mastery: Map<string, MasteryState>,
): CourseLesson | undefined {
	return lessons.find((l) => mastery.get(l.id) !== "secure") ?? lessons[0]
}

/** Checks for each canonical code (the practice games use short spellings such as "K.CC.4a"). */
function checksByCode(progress: Progress, level: LevelId): Map<string, Status> {
	const order: Status[] = ["not-yet", "emerging", "got-it"]
	const out = new Map<string, Status>()
	for (const [code, status] of Object.entries(standardsStatus(progress, level))) {
		const c = normalizeStandard(code) ?? code
		const prev = out.get(c)
		if (!prev || order.indexOf(status) > order.indexOf(prev)) out.set(c, status)
	}
	return out
}

/** The Common Core grade a level's Standards page shows: 0 (Kindergarten) for K1 to K3, the grade from Grade 1. */
export function levelGrade(level: LevelId): 0 | GradeNumber {
	return Math.max(0, gradeOfLevel(level) ?? 0) as 0 | GradeNumber
}

/** "Kindergarten" or "Grade 3". */
export function gradeName(level: LevelId): string {
	const g = levelGrade(level)
	return g === 0 ? "Kindergarten" : `Grade ${g}`
}

/** The Common Core ELA and math standards a level's Standards page lists. */
export function levelStandards(level: LevelId): Standard[] {
	const g = levelGrade(level)
	return (g === 0 ? STANDARDS : GRADE_STANDARDS[g]).filter((s) => s.subject !== "Program")
}

export function commonCoreRows(
	plan: CourseLesson[],
	mastery: Map<string, MasteryState>,
	progress: Progress,
	level: LevelId,
): StandardRow[] {
	const checks = checksByCode(progress, level)
	return levelStandards(level).map((s) => {
		const lessons = plan.filter((l) => l.standards.includes(s.code))
		return {
			code: s.code,
			domain: s.domain,
			text: s.text,
			lessons,
			state: stateOf(lessons, mastery),
			check: checks.get(s.code),
			practise: practiseOf(lessons, mastery),
		}
	})
}

/**
 * The science or social studies standards this level's lessons teach. Most are written for a band of three
 * grades, so the ones another grade teaches are left out here.
 */
export function knowledgeRows(
	subject: "science" | "social",
	plan: CourseLesson[],
	mastery: Map<string, MasteryState>,
	progress: Progress,
	level: LevelId,
): StandardRow[] {
	const checks = checksByCode(progress, level)
	return (subject === "science" ? SCIENCE_STANDARDS : SOCIAL_STANDARDS).flatMap((s) => {
		const lessons = plan.filter((l) => l.standards.includes(s.code))
		return lessons.length === 0
			? []
			: [
					{
						code: s.code,
						domain: s.domain,
						text: s.text,
						lessons,
						state: stateOf(lessons, mastery),
						check: checks.get(s.code),
						practise: practiseOf(lessons, mastery),
					},
				]
	})
}

export function prekRows(
	plan: CourseLesson[],
	mastery: Map<string, MasteryState>,
	level: LevelId,
): StandardRow[] {
	return PREK_STANDARDS.map((s) => {
		const lessons = plan.filter((l) => l.prek?.includes(s.code))
		const routines = routinePrek(s.code)
			.filter((r) => (r.levels as LevelId[]).includes(level))
			.map((r) => r.name)
		return {
			code: s.code,
			domain: `${s.subject === "ELA" ? "Language and literacy" : "Math"}: ${s.domain}`,
			text: s.text,
			lessons,
			state: stateOf(lessons, mastery),
			practise: practiseOf(lessons, mastery),
			routines,
			everyday: lessons.length === 0 ? PREK_GAP_ACTIVITIES[s.code] : undefined,
		}
	})
}

/** Rows grouped by domain, in the order the standards are listed. */
export function byDomain(rows: StandardRow[]): [string, StandardRow[]][] {
	const out = new Map<string, StandardRow[]>()
	for (const r of rows) out.set(r.domain, [...(out.get(r.domain) ?? []), r])
	return [...out]
}

export function countStates(rows: StandardRow[]): Record<StandardState, number> {
	const out: Record<StandardState, number> = {
		none: 0,
		"not-started": 0,
		emerging: 0,
		developing: 0,
		secure: 0,
		slipping: 0,
	}
	for (const r of rows) out[r.state]++
	return out
}
