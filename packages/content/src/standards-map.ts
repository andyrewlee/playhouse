/**
 * Writes docs/standards-map.md: every Common Core Kindergarten standard, and the lessons in each level that teach it,
 * docs/prek-standards-map.md: every New York State pre-K standard, and the K1 and K2 lessons that teach it,
 * and docs/elementary-standards-map.md: every Common Core grade 1 to 8 standard, and the lessons that teach it.
 * It also writes the coverage matrix (see coverage.ts): docs/coverage-matrix.md and generated/coverage.json,
 * and the computer science and AI map (see cs-map.ts): docs/cs-map.md.
 * Run after `bun run build`: `bun run standards-map`.
 */
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import {
	GRADE_STANDARDS,
	PREK_GAP_ACTIVITIES,
	PREK_ROUTINES,
	PREK_STANDARDS,
	STANDARDS,
	isPrekLevel,
	levelOfGrade,
	routinePrek,
	type Course,
	type Standard,
} from "@playhouse/curriculum"
import { decodeCourse } from "@playhouse/curriculum/schema"
import { coverage, coverageMarkdown, GRADES, parsePracticeGames } from "./coverage"
import { csMap } from "./cs-map"

/** The Markdown for docs/standards-map.md. */
export function standardsMap(course: Course): {
	markdown: string
	covered: number
	gaps: string[]
} {
	const byCode = new Map<string, Map<string, string[]>>()
	for (const level of course.levels) {
		for (const unit of level.units) {
			for (const lesson of unit.lessons) {
				for (const code of lesson.standards) {
					const levels = byCode.get(code) ?? new Map<string, string[]>()
					const list = levels.get(level.id) ?? []
					list.push(`${lesson.title} (\`${lesson.id}\`)`)
					levels.set(level.id, list)
					byCode.set(code, levels)
				}
			}
		}
	}

	const levelIds = course.levels.map((l) => l.id)
	const lines: string[] = [
		"# Common Core Kindergarten standards map",
		"",
		"Which lessons teach each Common Core Kindergarten standard, by level. K1 and K2 lessons build toward a standard; K3 lessons teach it to the Kindergarten bar. Generated from the lessons by `bun run --cwd packages/content standards-map`, so don't edit it by hand.",
		"",
	]
	let covered = 0
	const gaps: string[] = []
	for (const subject of ["ELA", "Math"] as const) {
		lines.push(`## ${subject === "ELA" ? "English Language Arts" : "Math"}`, "")
		lines.push(`| Standard | What it means | ${levelIds.map((l) => l.toUpperCase()).join(" | ")} |`)
		lines.push(`| --- | --- | ${levelIds.map(() => "---").join(" | ")} |`)
		for (const s of STANDARDS.filter((x) => x.subject === subject)) {
			const levels = byCode.get(s.code)
			if (levels) covered++
			else gaps.push(s.code)
			const cells = levelIds.map((l) => String(levels?.get(l)?.length ?? 0))
			lines.push(`| ${s.code} | ${s.text.replace(/\|/g, "/")} | ${cells.join(" | ")} |`)
		}
		lines.push("")
	}
	lines.push("Numbers are how many lessons tag the standard.", "")
	lines.push(
		`## Coverage`,
		"",
		`${covered} of ${STANDARDS.filter((s) => s.subject !== "Program").length} standards are taught by at least one lesson.`,
		"",
	)
	if (gaps.length) lines.push(`Not yet tagged by any lesson: ${gaps.join(", ")}.`, "")
	lines.push("## Lessons by standard", "")
	for (const s of STANDARDS.filter((x) => byCode.has(x.code))) {
		lines.push(`### ${s.code}`, "", s.text, "")
		for (const l of levelIds) {
			const list = byCode.get(s.code)?.get(l)
			if (list?.length) lines.push(`- **${l.toUpperCase()}:** ${list.join(", ")}`)
		}
		lines.push("")
	}
	return { markdown: lines.join("\n"), covered, gaps }
}

/** The Markdown for docs/prek-standards-map.md. */
export function prekStandardsMap(course: Course): {
	markdown: string
	covered: number
	gaps: string[]
} {
	const prekLevels = course.levels.filter((l) => isPrekLevel(l.id))
	const byCode = new Map<string, Map<string, string[]>>()
	for (const level of prekLevels)
		for (const unit of level.units)
			for (const lesson of unit.lessons)
				for (const code of lesson.prek ?? []) {
					const levels = byCode.get(code) ?? new Map<string, string[]>()
					levels.set(level.id, [
						...(levels.get(level.id) ?? []),
						`${lesson.title} (\`${lesson.id}\`)`,
					])
					byCode.set(code, levels)
				}

	const levelIds = prekLevels.map((l) => l.id)
	const lines: string[] = [
		"# Pre-K standards map",
		"",
		"Common Core starts at Kindergarten, so K1 and K2 (ages 3 and 4) follow the New York State Prekindergarten Learning Standards (2019), which New York wrote to lead into its version of Common Core. Each row names the New York code and the Common Core Kindergarten standards it grows into; K3 then teaches those to the Kindergarten bar (see standards-map.md). The descriptions are our own short summaries, not the official wording.",
		"",
		"Generated from the lessons by `bun run --cwd packages/content standards-map`, so don't edit it by hand.",
		"",
	]
	let covered = 0
	const gaps: string[] = []
	for (const subject of ["ELA", "Math"] as const) {
		lines.push(`## ${subject === "ELA" ? "English Language Arts and Literacy" : "Math"}`, "")
		lines.push(
			`| Standard | New York code | What it means | Leads into | ${levelIds.map((l) => `${l.toUpperCase()} lessons`).join(" | ")} | Daily routines |`,
		)
		lines.push(`| --- | --- | --- | --- | ${levelIds.map(() => "---").join(" | ")} | --- |`)
		for (const s of PREK_STANDARDS.filter((x) => x.subject === subject)) {
			const levels = byCode.get(s.code)
			const routines = routinePrek(s.code)
			if (levels || routines.length) covered++
			else gaps.push(s.code)
			const cells = levelIds.map((l) => String(levels?.get(l)?.length ?? 0))
			const leads = s.leadsTo.length ? s.leadsTo.join(", ") : "no K standard"
			lines.push(
				`| ${s.code} | ${s.ny} | ${s.text.replace(/\|/g, "/")} | ${leads} | ${cells.join(" | ")} | ${routines.length ? "yes" : ""} |`,
			)
		}
		lines.push("")
	}
	lines.push(
		"Numbers are how many lessons tag the standard. Motor, social-emotional and science work is tagged with the program codes PK.MOTOR, PK.SEL, PK.EF and PK.SCI, which match New York's pre-K domains for physical development, social and emotional learning, approaches to learning and science.",
		"",
	)
	lines.push(
		"## Coverage",
		"",
		`${covered} of ${PREK_STANDARDS.length} pre-K standards are taught by a K1 or K2 lesson or a daily routine.`,
		"",
	)
	if (gaps.length) {
		lines.push(
			"## Filling the gaps",
			"",
			"No lesson or routine targets these yet. Each has a short everyday activity you can do instead:",
			"",
		)
		for (const code of gaps) {
			const s = PREK_STANDARDS.find((x) => x.code === code)!
			lines.push(`- **${code} (${s.ny}):** ${PREK_GAP_ACTIVITIES[code] ?? s.text}`)
		}
		lines.push("")
	}
	lines.push(
		"## Daily routines",
		"",
		"These run every day outside the lessons, as the level guides describe.",
		"",
	)
	for (const r of PREK_ROUTINES)
		lines.push(
			`- **${r.name}** (${r.levels.map((l) => l.toUpperCase()).join(" and ")}): ${r.prek.join(", ")}. See ${r.source}.`,
		)
	lines.push("")
	lines.push("## Lessons by standard", "")
	for (const s of PREK_STANDARDS.filter((x) => byCode.has(x.code))) {
		lines.push(`### ${s.code} (${s.ny})`, "", s.text, "")
		for (const l of levelIds) {
			const list = byCode.get(s.code)?.get(l)
			if (list?.length) lines.push(`- **${l.toUpperCase()}:** ${list.join(", ")}`)
		}
		lines.push("")
	}
	return { markdown: lines.join("\n"), covered, gaps }
}

/**
 * The Markdown for docs/elementary-standards-map.md: for each grade 1 to 8, by subject and domain, every Common Core
 * code with its wording for parents and the lessons (in any level) that tag it, and a coverage line per grade.
 */
export function elementaryStandardsMap(course: Course): {
	markdown: string
	covered: Record<number, number>
} {
	const lessonsByCode = new Map<string, string[]>()
	const levelIds = new Set(course.levels.map((l) => l.id))
	for (const level of course.levels)
		for (const unit of level.units)
			for (const lesson of unit.lessons)
				for (const code of lesson.standards)
					lessonsByCode.set(code, [
						...(lessonsByCode.get(code) ?? []),
						`${lesson.title} (\`${lesson.id}\`)`,
					])

	const lines: string[] = [
		"# Common Core grade 1 to 8 standards map",
		"",
		"Which lessons teach each Common Core English Language Arts and Math standard for grades 1 to 8. Each grade has its own level, G1 to G8, which teaches that grade's standards; a level that isn't written yet shows every standard with no lessons, so you can see how far each grade has got. The descriptions are our own short summaries of the official wording. Generated from the lessons by `bun run --cwd packages/content standards-map`, so don't edit it by hand.",
		"",
	]
	const covered: Record<number, number> = {}
	for (const g of GRADES) {
		const codes = GRADE_STANDARDS[g]
		const level = levelOfGrade(g)
		covered[g] = codes.filter((s) => lessonsByCode.has(s.code)).length
		lines.push(`## Grade ${g}`, "")
		lines.push(
			`Coverage: ${covered[g]} of ${codes.length} Grade ${g} standards are taught by at least one lesson.${levelIds.has(level) ? "" : ` Level ${level.toUpperCase()} has no lessons yet.`}`,
			"",
		)
		for (const subject of ["ELA", "Math"] as const) {
			const inSubject = codes.filter((s) => s.subject === subject)
			if (!inSubject.length) continue
			lines.push(`### ${subject === "ELA" ? "English Language Arts" : "Math"}`, "")
			const domains = [...new Set(inSubject.map((s) => s.domain))]
			for (const domain of domains) {
				lines.push(
					`#### ${domain}`,
					"",
					"| Standard | What it means | Lessons |",
					"| --- | --- | --- |",
				)
				for (const s of inSubject.filter((x: Standard) => x.domain === domain)) {
					const lessons = lessonsByCode.get(s.code)
					lines.push(
						`| ${s.code} | ${s.text.replace(/\|/g, "/")} | ${lessons?.length ? lessons.join(", ") : "none yet"} |`,
					)
				}
				lines.push("")
			}
		}
	}
	return { markdown: lines.join("\n"), covered }
}

const program = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem
	const path = yield* Path.Path
	const root = path.join(import.meta.dir, "..", "..", "..")
	const text = yield* fs.readFileString(
		path.join(import.meta.dir, "..", "generated", "course.json"),
	)
	const course = (yield* decodeCourse(JSON.parse(text))) as Course
	const { markdown, covered, gaps } = standardsMap(course)
	yield* fs.writeFileString(path.join(root, "docs", "standards-map.md"), markdown)
	yield* Console.log(
		`wrote docs/standards-map.md: ${covered} standards covered, ${gaps.length} gaps`,
	)
	const prek = prekStandardsMap(course)
	yield* fs.writeFileString(path.join(root, "docs", "prek-standards-map.md"), prek.markdown)
	yield* Console.log(
		`wrote docs/prek-standards-map.md: ${prek.covered} pre-K standards covered, gaps: ${prek.gaps.join(", ") || "none"}`,
	)
	const elementary = elementaryStandardsMap(course)
	yield* fs.writeFileString(
		path.join(root, "docs", "elementary-standards-map.md"),
		elementary.markdown,
	)
	yield* Console.log(
		`wrote docs/elementary-standards-map.md: standards taught by grade ${GRADES.map((g) => `${g}: ${elementary.covered[g]}`).join(", ")}`,
	)
	const cs = csMap(course)
	yield* fs.writeFileString(path.join(root, "docs", "cs-map.md"), cs.markdown)
	yield* Console.log(
		`wrote docs/cs-map.md: CSTA 1A codes no lesson names: ${cs.gaps.join(", ") || "none"}`,
	)
	const metaPath = path.join(root, "apps", "app", "src", "engine", "meta.ts")
	const games = (yield* fs.exists(metaPath))
		? parsePracticeGames(yield* fs.readFileString(metaPath))
		: []
	const matrix = coverage(course, games)
	yield* fs.writeFileString(path.join(root, "docs", "coverage-matrix.md"), coverageMarkdown(matrix))
	yield* fs.writeFileString(
		path.join(import.meta.dir, "..", "generated", "coverage.json"),
		JSON.stringify(matrix, null, 2) + "\n",
	)
	for (const b of matrix.bands)
		yield* Console.log(
			`coverage ${b.name}: ${b.fullyCovered} of ${b.expected} fully covered; missing ${Object.entries(
				b.gaps,
			)
				.map(([p, n]) => `${p} ${n}`)
				.join(", ")}`,
		)
	yield* Console.log("wrote docs/coverage-matrix.md and packages/content/generated/coverage.json")
})

if (import.meta.main) BunRuntime.runMain(program.pipe(Effect.provide(BunServices.layer)))
