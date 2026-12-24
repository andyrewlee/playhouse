/**
 * docs/cs-map.md: every CSTA K-2 (Level 1A) computer science standard, the grade 3 to 5 (Level 1B) and grade 6 to 8
 * (Level 2) ones once a lesson names one, and every AI4K12 big idea, with the
 * lessons whose teacher's edition names it, mostly in their "Computer science twist" section and in
 * the computing units. Written by `bun run --cwd packages/content standards-map`.
 */
import {
	AI4K12_BIG_IDEAS,
	CSTA_1A,
	CSTA_1B,
	CSTA_2,
	bigIdeasIn,
	cstaCodesIn,
	type Course,
} from "@playhouse/curriculum"

/** The Markdown for docs/cs-map.md, with the CSTA codes no lesson names yet. */
export function csMap(course: Course): { markdown: string; gaps: string[] } {
	const byCode = new Map<string, Map<string, string[]>>()
	for (const level of course.levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons) {
				const text = lesson.teacherEdition.map((s) => s.markdown).join("\n")
				const codes = [...cstaCodesIn(text).known, ...bigIdeasIn(text).map((i) => i.code)]
				for (const code of codes) {
					const levels = byCode.get(code) ?? new Map<string, string[]>()
					levels.set(level.id, [
						...(levels.get(level.id) ?? []),
						`${lesson.title} (\`${lesson.id}\`)`,
					])
					byCode.set(code, levels)
				}
			}

	const levelIds = course.levels.map((l) => l.id)
	const lines: string[] = [
		"# Computer science and AI map",
		"",
		'Which lessons build toward each CSTA K-2 computer science standard (Level 1A, 2017) and each of the AI4K12 Five Big Ideas in AI. Almost every lesson has an optional, no-screen "Computer science twist" that names one of these (see [cs-twists.md](cs-twists.md)), and the computing units teach them head on. These are a stretch strand, not course standards: lessons stay tagged with their Common Core and program codes. The descriptions are our own short summaries, not the official wording.',
		"",
		"Generated from the lessons by `bun run --cwd packages/content standards-map`, so don't edit it by hand.",
		"",
	]
	const gaps: string[] = []
	const table = (title: string, ideas: typeof CSTA_1A) => {
		lines.push(`## ${title}`, "")
		lines.push(
			`| Code | Area | What it means | ${levelIds.map((l) => l.toUpperCase()).join(" | ")} |`,
		)
		lines.push(`| --- | --- | --- | ${levelIds.map(() => "---").join(" | ")} |`)
		for (const i of ideas) {
			const levels = byCode.get(i.code)
			const cells = levelIds.map((l) => String(levels?.get(l)?.length ?? 0))
			lines.push(`| ${i.code} | ${i.area} | ${i.text} | ${cells.join(" | ")} |`)
		}
		lines.push("")
	}
	table("CSTA K-2 computer science standards (Level 1A)", CSTA_1A)
	const uses1B = CSTA_1B.some((i) => byCode.has(i.code))
	if (uses1B) table("CSTA grades 3 to 5 computer science standards (Level 1B)", CSTA_1B)
	const uses2 = CSTA_2.some((i) => byCode.has(i.code))
	if (uses2) table("CSTA grades 6 to 8 computer science standards (Level 2)", CSTA_2)
	table("AI4K12 Five Big Ideas", AI4K12_BIG_IDEAS)
	lines.push("Numbers are how many lessons name the code or idea.", "")

	for (const i of CSTA_1A) if (!byCode.has(i.code)) gaps.push(i.code)
	const named = CSTA_1A.length - gaps.length
	const named1B = CSTA_1B.filter((i) => byCode.has(i.code)).length
	const named2 = CSTA_2.filter((i) => byCode.has(i.code)).length
	const ai = `${AI4K12_BIG_IDEAS.filter((i) => byCode.has(i.code)).length} of ${AI4K12_BIG_IDEAS.length} AI4K12 big ideas`
	lines.push(
		"## Coverage",
		"",
		uses1B
			? `${named} of ${CSTA_1A.length} CSTA Level 1A standards and ${named1B} of ${CSTA_1B.length} Level 1B standards are named by at least one lesson, and ${ai}.`
			: `${named} of ${CSTA_1A.length} CSTA Level 1A standards are named by at least one lesson, and ${ai}.`,
		"",
	)
	if (uses2)
		lines.push(
			`${named2} of ${CSTA_2.length} CSTA Level 2 standards are named by at least one grade 6 to 8 lesson.`,
			"",
		)
	if (gaps.includes("1A-CS-01"))
		lines.push(
			"1A-CS-01 (choosing and using software for a task) needs a screen, so the no-screen twists leave it out. Using the lessons app itself, a few minutes at a time, is how your child practices it.",
			"",
		)
	const other = gaps.filter((c) => c !== "1A-CS-01")
	if (other.length) lines.push(`Not yet named by any lesson: ${other.join(", ")}.`, "")

	lines.push("## Lessons by code", "")
	for (const i of [...CSTA_1A, ...CSTA_1B, ...CSTA_2, ...AI4K12_BIG_IDEAS].filter((x) =>
		byCode.has(x.code),
	)) {
		lines.push(`### ${i.code}: ${i.area}`, "", i.text, "")
		for (const l of levelIds) {
			const list = byCode.get(i.code)?.get(l)
			if (list?.length) lines.push(`- **${l.toUpperCase()}:** ${list.join(", ")}`)
		}
		lines.push("")
	}
	return { markdown: lines.join("\n"), gaps }
}
