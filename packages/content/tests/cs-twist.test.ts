/**
 * The "Computer science twist" section (content/k3/FORMAT.md, docs/cs-twists.md): an optional,
 * harder, no-screen variation on a lesson's own skill. Every twist in the course has the same
 * shape, names a real CSTA K-2 (Level 1A) standard or an AI4K12 big idea, and sits right after the
 * level's "if it's easy" section, so a parent always finds it in the same place.
 */
import { describe, expect, test } from "bun:test"
import { bigIdeasIn, cstaCodesIn, type CourseLesson } from "@playhouse/curriculum"
import { buildCourse, ImportReport, REPO_ROOT } from "../src"

const course = buildCourse(REPO_ROOT, new ImportReport(), undefined, "t")
const lessons: CourseLesson[] = course.levels.flatMap((l) => l.units.flatMap((u) => u.lessons))
const HEADING = "Computer science twist"
/** The section a twist follows, by level. */
const EXTEND: Record<string, RegExp> = {
	k1: /^Extend$/,
	k2: /^If it's easy/,
	k3: /^If your child is ready for more$/,
	g1: /^If your child is ready for more$/,
	g2: /^If your child is ready for more$/,
	g3: /^If your child is ready for more$/,
	g4: /^If your child is ready for more$/,
	g5: /^If your child is ready for more$/,
	g6: /^If your child is ready for more$/,
	g7: /^If your child is ready for more$/,
	g8: /^If your child is ready for more$/,
}
const twists = lessons.flatMap((l) =>
	l.teacherEdition
		.filter((s) => s.heading === HEADING)
		.map((s) => ({ lesson: l, markdown: s.markdown })),
)

describe("computer science twists", () => {
	test("at least one per level, and never twice in a lesson", () => {
		for (const level of course.levels)
			expect(
				twists.filter((t) => t.lesson.id.startsWith(level.id)).length,
				level.id,
			).toBeGreaterThan(0)
		const twice = lessons.filter(
			(l) => l.teacherEdition.filter((s) => s.heading === HEADING).length > 1,
		)
		expect(twice.map((l) => l.id)).toEqual([])
	})

	test("each sits right after its level's extend section", () => {
		const bad = lessons.filter((l) => {
			const i = l.teacherEdition.findIndex((s) => s.heading === HEADING)
			if (i < 0) return false
			const level = l.id.slice(0, 2)
			return !EXTEND[level]!.test(l.teacherEdition[i - 1]?.heading ?? "")
		})
		expect(bad.map((l) => l.id)).toEqual([])
	})

	test("each opens with an italic note naming a real CSTA 1A standard or AI4K12 big idea", () => {
		const bad = twists.filter(({ markdown }) => {
			const note = markdown.trim().split("\n")[0]!
			if (!/^\*[^*].*\*$/.test(note)) return true
			const { known, unknown } = cstaCodesIn(note)
			if (unknown.length) return true
			return known.length === 0 && bigIdeasIn(note).length === 0
		})
		expect(bad.map((t) => t.lesson.id)).toEqual([])
	})

	test("grades 3 to 5 may name Level 1B standards; younger levels stay with Level 1A", () => {
		const young = lessons.filter((l) => /^(k1|k2|k3|g1|g2)-/.test(l.id))
		const bad = young.filter((l) =>
			cstaCodesIn(l.teacherEdition.map((s) => s.markdown).join("\n")).known.some((c) =>
				c.startsWith("1B-"),
			),
		)
		expect(bad.map((l) => l.id)).toEqual([])
	})

	test("only grades 6 to 8 name Level 2 standards, and they name no Level 1A or 1B ones", () => {
		const codes = (l: CourseLesson) =>
			cstaCodesIn(l.teacherEdition.map((s) => s.markdown).join("\n")).known
		const middle = (l: CourseLesson) => /^g[678]-/.test(l.id)
		const bad = lessons.filter((l) =>
			middle(l)
				? codes(l).some((c) => /^1[AB]-/.test(c))
				: codes(l).some((c) => c.startsWith("2-")),
		)
		expect(bad.map((l) => l.id)).toEqual([])
	})

	test("no made-up CSTA codes anywhere in the course", () => {
		const bad = lessons.filter(
			(l) => cstaCodesIn(l.teacherEdition.map((s) => s.markdown).join("\n")).unknown.length,
		)
		expect(bad.map((l) => l.id)).toEqual([])
	})

	test("each is one short activity with what to gather, a line to say and what to look for", () => {
		const bad = twists.filter(({ markdown }) => {
			const activities = markdown.match(/^### .+\((\d+) min\)$/gm) ?? []
			const minutes = Number(/\((\d+) min\)/.exec(activities[0] ?? "")?.[1] ?? 0)
			return (
				activities.length !== 1 ||
				minutes < 2 ||
				minutes > 8 ||
				!markdown.includes("**You need:**") ||
				!markdown.includes("**Say:**") ||
				!markdown.includes("**Look for:**") ||
				/—/.test(markdown)
			)
		})
		expect(bad.map((t) => t.lesson.id)).toEqual([])
	})
})
