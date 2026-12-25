/**
 * The passage a lesson reads, for the child to look back at while they play its screens: the
 * lesson's "Reading passage" section, without the lines that speak to the grown-up.
 */
import type { CourseLesson } from "@playhouse/curriculum"

const FOR_GROWN_UPS =
	/\byour child\b|^\(?(?:copy|print|cut out|fold|tape|glue|staple) (?:this|these|the|each|it)\b/i

/** The passage as Markdown, or null for a lesson with nothing to read. */
export function readingOf(lesson: Pick<CourseLesson, "teacherEdition">): string | null {
	const section = lesson.teacherEdition.find((s) => /^reading passages?$/i.test(s.heading.trim()))
	const text = section?.markdown
		.split(/\n\s*\n/)
		.filter((p) => p.trim() && !FOR_GROWN_UPS.test(p.trim()))
		.join("\n\n")
		.trim()
	return text ? text : null
}
