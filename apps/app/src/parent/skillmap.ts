/**
 * The skill map: for one strand of one level, the lessons in teaching order, each with what it
 * builds on (its prerequisites, from content/skill-map.json and the level's source), what it
 * leads to, and where your child is with it from the progress kept on this device: secure,
 * needing review, on the way, ready next (everything it builds on is going well) or still to come.
 */
import { LEVEL_IDS, type CourseLesson, type LevelId, type Strand } from "@playhouse/curriculum"
import { COURSE, type CourseIndex } from "../course/data"
import type { MasteryState } from "../engine/mastery"
import { planOrder } from "./plan"

export type SkillStatus = "secure" | "review" | "on-the-way" | "ready" | "to-come"

export const SKILL_STATUS_LABEL: Record<SkillStatus, string> = {
	secure: "Secure",
	review: "Needs review",
	"on-the-way": "On the way",
	ready: "Ready next",
	"to-come": "Still to come",
}

export const STRAND_LABEL: Record<Strand, string> = {
	literacy: "Letters, reading and writing",
	math: "Math",
	science: "Science",
	history: "History and social studies",
	world: "Thinking like a computer",
	social: "Feelings and friends",
	motor: "Moving and making",
}

const STRAND_ORDER: Strand[] = [
	"literacy",
	"math",
	"science",
	"history",
	"world",
	"social",
	"motor",
]

export function isStrand(x: string | undefined): x is Strand {
	return x !== undefined && (STRAND_ORDER as string[]).includes(x)
}

/** The strands a level teaches, in a fixed order. */
export function strandsOf(level: LevelId, index: CourseIndex = COURSE): Strand[] {
	const here = new Set(planOrder(level, index).map((l) => l.strand))
	return STRAND_ORDER.filter((s) => here.has(s))
}

/** Lessons that list `id` as a prerequisite, in course order (any level). */
export function leadsTo(id: string, index: CourseIndex = COURSE): CourseLesson[] {
	const out: CourseLesson[] = []
	for (const level of LEVEL_IDS)
		for (const l of planOrder(level, index)) if (l.prerequisites.includes(id)) out.push(l)
	return out
}

/** The lessons a lesson builds on, skipping any id the course doesn't have. */
export function buildsOn(lesson: CourseLesson, index: CourseIndex = COURSE): CourseLesson[] {
	return lesson.prerequisites.flatMap((id) => {
		const l = index.lessons.get(id)
		return l ? [l] : []
	})
}

/**
 * A prerequisite is met when it is going well (developing, secure, or secure and due for review).
 * One from an earlier level that your child has no record of counts as met too: families who start
 * at a later level are assumed to have those skills until the device shows otherwise.
 */
export function prerequisiteMet(
	prereq: CourseLesson,
	lesson: CourseLesson,
	mastery: ReadonlyMap<string, MasteryState>,
): boolean {
	const state = mastery.get(prereq.id) ?? "not-started"
	if (state === "developing" || state === "secure" || state === "slipping") return true
	return (
		state === "not-started" && LEVEL_IDS.indexOf(prereq.level) < LEVEL_IDS.indexOf(lesson.level)
	)
}

export function skillStatus(
	lesson: CourseLesson,
	mastery: ReadonlyMap<string, MasteryState>,
	index: CourseIndex = COURSE,
): SkillStatus {
	const state = mastery.get(lesson.id) ?? "not-started"
	if (state === "secure") return "secure"
	if (state === "slipping") return "review"
	if (state === "emerging" || state === "developing") return "on-the-way"
	return buildsOn(lesson, index).every((p) => prerequisiteMet(p, lesson, mastery))
		? "ready"
		: "to-come"
}

export interface SkillNode {
	lesson: CourseLesson
	status: SkillStatus
	mastery: MasteryState
	buildsOn: CourseLesson[]
	leadsTo: CourseLesson[]
}

/** One strand of one level, in teaching order. */
export function skillChain(
	level: LevelId,
	strand: Strand,
	mastery: ReadonlyMap<string, MasteryState>,
	index: CourseIndex = COURSE,
): SkillNode[] {
	return planOrder(level, index)
		.filter((l) => l.strand === strand)
		.map((lesson) => ({
			lesson,
			status: skillStatus(lesson, mastery, index),
			mastery: mastery.get(lesson.id) ?? "not-started",
			buildsOn: buildsOn(lesson, index),
			leadsTo: leadsTo(lesson.id, index),
		}))
}

/** Every lesson whose mastery the chain needs: its own lessons and what they build on. */
export function lessonsToRate(
	level: LevelId,
	strand: Strand,
	index: CourseIndex = COURSE,
): CourseLesson[] {
	const seen = new Map<string, CourseLesson>()
	for (const l of planOrder(level, index))
		if (l.strand === strand) {
			seen.set(l.id, l)
			for (const p of buildsOn(l, index)) seen.set(p.id, p)
		}
	return [...seen.values()]
}

export function countStatus(nodes: SkillNode[]): Record<SkillStatus, number> {
	const out: Record<SkillStatus, number> = {
		secure: 0,
		review: 0,
		"on-the-way": 0,
		ready: 0,
		"to-come": 0,
	}
	for (const n of nodes) out[n.status]++
	return out
}

/** The chain cut into its units, in the order the units first appear. */
export function byUnit(
	nodes: SkillNode[],
	index: CourseIndex = COURSE,
): { title: string; id: string; nodes: SkillNode[] }[] {
	const groups = new Map<string, SkillNode[]>()
	for (const n of nodes) {
		const list = groups.get(n.lesson.unitId) ?? []
		list.push(n)
		groups.set(n.lesson.unitId, list)
	}
	return [...groups].map(([id, list]) => ({
		id,
		title: index.units.get(id)?.title ?? id,
		nodes: list,
	}))
}

/** The skill map's address for a level and strand. */
export function skillMapPath(level: LevelId, strand: Strand): string {
	return `skill-map/${level}/${strand}`
}
