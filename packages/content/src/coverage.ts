/**
 * The coverage matrix: for every standard, in each band of the program, how many lessons, interactive games, hands-on
 * activities, checks and Socratic teaching scripts work on it. docs/socratic-teaching.md section 7 sets the bar: every
 * standard is taught through a lesson, an interactive game, a hands-on activity and a check, with questioning that makes
 * the child predict, explain or spot a mistake.
 *
 * Bands:
 * - "k" is Kindergarten (K3 lessons and units). Every Common Core K code is expected here.
 * - "prek" is the pre-K years (K1 and K2). Every New York pre-K code is expected here. Common Core K codes are listed
 *   too, as what the pre-K years build toward; those rows are for information and never count as gaps.
 * - "g1" to "g8" are the grades (the G1 to G8 levels: elementary to Grade 5, then middle school). Every Common Core code of that grade is listed, and
 *   the band shows how far the grade has got, but the tests expect full coverage only for grades in COMPLETE_GRADES.
 *
 * Written by `bun run --cwd packages/content standards-map` into docs/coverage-matrix.md and generated/coverage.json.
 */
import {
	ELEMENTARY_LEVELS,
	GRADE_STANDARDS,
	KINDERGARTEN_LEVEL,
	PREK_LEVELS,
	PREK_STANDARDS,
	STANDARDS,
	prekFor,
	routinePrek,
	type CheckItem,
	type Course,
	type CourseLesson,
	type CourseUnit,
	type ScreenType,
	type TeacherSection,
} from "@playhouse/curriculum"
import { normalizeCodes } from "./lib/util"

export type BandId = "k" | "prek" | "g1" | "g2" | "g3" | "g4" | "g5" | "g6" | "g7" | "g8"

/**
 * The elementary grades whose band must be fully covered (every code taught by a lesson, an interactive game, a
 * hands-on activity and a check). Add a grade when it is finished; its level then needs a readiness check that covers
 * every code of the grade (tests/elementary.test.ts).
 */
export const COMPLETE_GRADES: number[] = [1, 2, 3, 4, 5, 6, 7, 8]

/** The grades 1 to 8, in order. */
export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8] as const
export type Part = "lessons" | "interactive" | "handsOn" | "checks" | "socratic"
export const PARTS: readonly Part[] = ["lessons", "interactive", "handsOn", "checks", "socratic"]

/** A practice game in the lessons app (apps/app/src/engine/meta.ts KIND_META), with canonical standard codes. */
export interface PracticeGame {
	kind: string
	name: string
	standards: string[]
}

export interface CoverageRow {
	code: string
	subject: string
	domain: string
	text: string
	/** New York's own code, for pre-K rows. */
	ny?: string
	/** Common Core K codes a pre-K standard leads into. */
	leadsTo?: string[]
	/** Daily routines from the K1 and K2 guides that practise a pre-K standard (not counted as lessons). */
	routines?: string[]
	/** Whether the band is expected to cover this standard (false: informational, "building toward"). */
	expected: boolean
	lessons: number
	lessonIds: string[]
	/** Lessons with at least MIN_SCORED_SCREENS scored screens. */
	interactiveLessons: number
	practiceGames: number
	practiceGameKinds: string[]
	/** Lessons with manipulatives or a hands-on, guided play or off-screen section in the teacher's edition. */
	handsOnLessons: number
	unitActivities: number
	lessonChecks: number
	unitChecks: number
	/** Lessons whose teacher's edition has at least MIN_SOCRATIC_PROMPTS questioning prompts. */
	socraticLessons: number
	/** Parts with nothing, in PARTS order. Empty when fully covered. */
	missing: Part[]
	fullyCovered: boolean
}

export interface BandCoverage {
	id: BandId
	name: string
	levels: string[]
	/** The standards this band is expected to cover. */
	rows: CoverageRow[]
	/** Common Core K rows in the pre-K band: what the pre-K years build toward. Not gaps. */
	buildingToward: CoverageRow[]
	expected: number
	fullyCovered: number
	/** How many expected standards are missing each part. */
	gaps: Record<Part, number>
}

export interface Coverage {
	criteria: {
		minScoredScreens: number
		unscoredScreens: string[]
		minSocraticPrompts: number
		socraticPatterns: string[]
		handsOnHeading: string
		fullyCovered: string
	}
	practiceGames: PracticeGame[]
	bands: BandCoverage[]
}

// ---------- criteria ----------

export const MIN_SCORED_SCREENS = 3
export const UNSCORED_SCREENS: readonly ScreenType[] = [
	"show",
	"listen",
	"say-aloud",
	"story",
	"draw",
	"done",
]
export const MIN_SOCRATIC_PROMPTS = 2

/** Questioning that makes the child predict, explain or spot a mistake. */
export const SOCRATIC_PATTERNS: readonly RegExp[] = [
	/how do (?:you|we|i) know/gi,
	/what do you think (?:will|is going to) happen|what will happen/gi,
	/\bis (?:it|that|this|he|she|they|[a-z]+(?: [a-z]+){0,3}) right\?/gi,
	/\bwhy\b[^.?!\n]{0,80}\?/gi,
	/\bwhat if\b/gi,
	/\bshow me\b/gi,
]

const HANDS_ON_HEADING = /hands-on|guided play|off-screen|away from the screen/i
const CODE_IN_TEXT =
	/\b(?:RL|RI|RF|W|SL|L)\.[K1-8]\.\d+\.?[a-j]?\b|\b[K1-8]\.(?:CC|OA|NBT|NF|MD|G|RP|NS|EE|F|SP)\.(?:[A-D]\.)?\d{1,2}\.?[a-d]?\b/g
/** An activity's own "**Standards:** ..." line: when present, its codes (program and math-practice codes too) are the activity's codes. */
const STANDARDS_LINE = /^\*\*Standards?:\*\*(.*)$/m
const LINE_CODES = new RegExp(`${CODE_IN_TEXT.source}|\\bPK\\.[A-Z]+\\b|\\bMP\\.?[1-8]\\b`, "g")
const LESSON_ID_IN_TEXT = /\b(?:k[123]|g[1-8])-[a-z0-9]+(?:-[a-z0-9]+)+\b/g
const NOT_AN_ACTIVITY = /^about these activities$/i

export function scoredScreens(lesson: CourseLesson): number {
	return (lesson.interactive?.screens ?? []).filter((s) => !UNSCORED_SCREENS.includes(s.type))
		.length
}

export function isInteractive(lesson: CourseLesson): boolean {
	return scoredScreens(lesson) >= MIN_SCORED_SCREENS
}

export function isHandsOn(lesson: CourseLesson): boolean {
	return (
		lesson.manipulatives.length > 0 ||
		lesson.teacherEdition.some((s) => HANDS_ON_HEADING.test(s.heading))
	)
}

/** How many questioning prompts a teacher's edition has. */
export function socraticPrompts(sections: readonly TeacherSection[]): number {
	const text = sections.map((s) => s.markdown).join("\n")
	return SOCRATIC_PATTERNS.reduce((n, re) => n + (text.match(re)?.length ?? 0), 0)
}

export function isSocratic(lesson: CourseLesson): boolean {
	return socraticPrompts(lesson.teacherEdition) >= MIN_SOCRATIC_PROMPTS
}

/**
 * The codes a unit activity works on: its "**Standards:**" line if it has one, else the Common Core codes it names,
 * or else the standards of the lessons it names.
 * The intro section ("About these activities") is not an activity.
 */
export function activityStandards(
	section: TeacherSection,
	lessonsById: ReadonlyMap<string, CourseLesson>,
): string[] {
	if (NOT_AN_ACTIVITY.test(section.heading)) return []
	const line = STANDARDS_LINE.exec(section.markdown)
	if (line) {
		const listed = normalizeCodes(line[1]!.match(LINE_CODES) ?? []).codes
		if (listed.length) return listed
	}
	const text = `${section.heading}\n${section.markdown}`
	const named = normalizeCodes(text.match(CODE_IN_TEXT) ?? []).codes
	if (named.length) return named
	const out = new Set<string>()
	for (const id of text.match(LESSON_ID_IN_TEXT) ?? [])
		for (const c of lessonsById.get(id)?.standards ?? []) out.add(c)
	return [...out]
}

/** KIND_META entries from the source of apps/app/src/engine/meta.ts, with codes made canonical. */
export function parsePracticeGames(metaSource: string): PracticeGame[] {
	const out: PracticeGame[] = []
	const re = /^\s*"?([\w-]+)"?\s*:\s*\{\s*name:\s*"([^"]+)",\s*standards:\s*\[([^\]]*)\]/gm
	for (const m of metaSource.matchAll(re)) {
		const raw = [...m[3]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!)
		out.push({ kind: m[1]!, name: m[2]!, standards: normalizeCodes(raw).codes })
	}
	return out
}

// ---------- counting ----------

interface Tagged<T> {
	item: T
	codes: ReadonlySet<string>
}

interface BandInput {
	lessons: Tagged<CourseLesson>[]
	activities: Tagged<TeacherSection>[]
	lessonChecks: Tagged<CheckItem>[]
	unitChecks: Tagged<CheckItem>[]
	games: Tagged<PracticeGame>[]
}

const lessonPrek = (l: CourseLesson) => l.prek ?? prekFor(l.standards, l.skills ?? [])
const checkPrek = (c: CheckItem) => prekFor(c.standards, c.skills ?? [])

/** `codesFor` "cc" counts the Common Core codes items are tagged with; "prek" maps them to New York pre-K codes. */
function bandInput(units: CourseUnit[], games: PracticeGame[], codesFor: "cc" | "prek"): BandInput {
	const lessons = units.flatMap((u) => u.lessons)
	const byId = new Map(lessons.map((l) => [l.id, l]))
	const k = <T>(item: T, codes: readonly string[]): Tagged<T> => ({ item, codes: new Set(codes) })
	const prekOfActivity = (s: TeacherSection) => {
		const out = new Set(prekFor(activityStandards(s, byId)))
		// An activity tied to a lesson also works on that lesson's pre-K standards, skill-based ones included.
		if (
			!NOT_AN_ACTIVITY.test(s.heading) &&
			!STANDARDS_LINE.test(s.markdown) &&
			!(s.markdown.match(CODE_IN_TEXT) ?? []).length
		)
			for (const id of `${s.heading}\n${s.markdown}`.match(LESSON_ID_IN_TEXT) ?? [])
				for (const p of byId.get(id)?.prek ?? []) out.add(p)
		return [...out]
	}
	return codesFor === "cc"
		? {
				lessons: lessons.map((l) => k(l, l.standards)),
				activities: units.flatMap((u) => u.activities.map((a) => k(a, activityStandards(a, byId)))),
				lessonChecks: lessons.flatMap((l) => l.checks.map((c) => k(c, c.standards))),
				unitChecks: units.flatMap((u) => u.checks.map((c) => k(c, c.standards))),
				games: games.map((g) => k(g, g.standards)),
			}
		: {
				lessons: lessons.map((l) => k(l, lessonPrek(l))),
				activities: units.flatMap((u) => u.activities.map((a) => k(a, prekOfActivity(a)))),
				lessonChecks: lessons.flatMap((l) => l.checks.map((c) => k(c, checkPrek(c)))),
				unitChecks: units.flatMap((u) => u.checks.map((c) => k(c, checkPrek(c)))),
				games: games.map((g) => k(g, prekFor(g.standards))),
			}
}

type RowMeta = Pick<
	CoverageRow,
	"code" | "subject" | "domain" | "text" | "ny" | "leadsTo" | "routines"
>

function countRow(meta: RowMeta, input: BandInput, expected: boolean): CoverageRow {
	const has = <T>(xs: Tagged<T>[]) => xs.filter((x) => x.codes.has(meta.code)).map((x) => x.item)
	const lessons = has(input.lessons)
	const games = has(input.games)
	const counts = {
		lessons: lessons.length,
		lessonIds: lessons.map((l) => l.id),
		interactiveLessons: lessons.filter(isInteractive).length,
		practiceGames: games.length,
		practiceGameKinds: games.map((g) => g.kind),
		handsOnLessons: lessons.filter(isHandsOn).length,
		unitActivities: has(input.activities).length,
		lessonChecks: has(input.lessonChecks).length,
		unitChecks: has(input.unitChecks).length,
		socraticLessons: lessons.filter(isSocratic).length,
	}
	const value: Record<Part, number> = {
		lessons: counts.lessons,
		interactive: counts.interactiveLessons + counts.practiceGames,
		handsOn: counts.handsOnLessons + counts.unitActivities,
		checks: counts.lessonChecks + counts.unitChecks,
		socratic: counts.socraticLessons,
	}
	const missing = PARTS.filter((p) => value[p] < 1)
	return { ...meta, expected, ...counts, missing, fullyCovered: missing.length === 0 }
}

function band(
	id: BandId,
	name: string,
	levels: string[],
	rows: CoverageRow[],
	buildingToward: CoverageRow[],
): BandCoverage {
	const expectedRows = rows.filter((r) => r.expected)
	const gaps = Object.fromEntries(
		PARTS.map((p) => [p, expectedRows.filter((r) => r.missing.includes(p)).length]),
	) as Record<Part, number>
	return {
		id,
		name,
		levels,
		rows,
		buildingToward,
		expected: expectedRows.length,
		fullyCovered: expectedRows.filter((r) => r.fullyCovered).length,
		gaps,
	}
}

const K_CODES = STANDARDS.filter((s) => s.subject === "ELA" || s.subject === "Math")

/** "Grade 1 (G1)". */
export function gradeBandName(grade: number): string {
	return `Grade ${grade} (G${grade})`
}

export function coverage(course: Course, games: PracticeGame[] = []): Coverage {
	const unitsOf = (ids: readonly string[]) =>
		course.levels.filter((l) => ids.includes(l.id)).flatMap((l) => l.units)
	const kMeta = (s: (typeof K_CODES)[number]): RowMeta => ({
		code: s.code,
		subject: s.subject,
		domain: s.domain,
		text: s.text,
	})

	const kUnits = unitsOf([KINDERGARTEN_LEVEL])
	const kInput = bandInput(kUnits, games, "cc")
	const kBand = band(
		"k",
		"Kindergarten (K3)",
		[KINDERGARTEN_LEVEL],
		K_CODES.map((s) => countRow(kMeta(s), kInput, true)),
		[],
	)

	const pUnits = unitsOf(PREK_LEVELS)
	const pInput = bandInput(pUnits, games, "prek")
	const pkInput = bandInput(pUnits, games, "cc")
	const pBand = band(
		"prek",
		"Pre-K (K1 and K2)",
		[...PREK_LEVELS],
		PREK_STANDARDS.map((s) => {
			const routines = routinePrek(s.code).map((r) => r.name)
			const meta: RowMeta = {
				code: s.code,
				subject: s.subject,
				domain: s.domain,
				text: s.text,
				ny: s.ny,
				leadsTo: [...s.leadsTo],
			}
			if (routines.length) meta.routines = routines
			return countRow(meta, pInput, true)
		}),
		K_CODES.map((s) => countRow(kMeta(s), pkInput, false)),
	)

	// One band per grade, counted like Kindergarten from the grade level's own lessons. A grade with no level yet
	// still lists every code, with nothing counted.
	const gradeBands = GRADES.map((g) => {
		const level = ELEMENTARY_LEVELS[g - 1]!
		const input = bandInput(unitsOf([level]), games, "cc")
		return band(
			level,
			gradeBandName(g),
			[level],
			GRADE_STANDARDS[g].map((s) => countRow(kMeta(s), input, true)),
			[],
		)
	})

	return {
		criteria: {
			minScoredScreens: MIN_SCORED_SCREENS,
			unscoredScreens: [...UNSCORED_SCREENS],
			minSocraticPrompts: MIN_SOCRATIC_PROMPTS,
			socraticPatterns: SOCRATIC_PATTERNS.map((r) => r.source),
			handsOnHeading: HANDS_ON_HEADING.source,
			fullyCovered:
				"lessons, interactive (lessons + practice games), hands-on (lessons + unit activities), checks (lesson + unit) and socratic lessons are all at least 1",
		},
		practiceGames: games,
		bands: [kBand, pBand, ...gradeBands],
	}
}

// ---------- the document ----------

const PART_NAME: Record<Part, string> = {
	lessons: "lesson",
	interactive: "interactive game",
	handsOn: "hands-on activity",
	checks: "check",
	socratic: "Socratic script",
}

function table(rows: CoverageRow[], prek: boolean): string[] {
	const head = prek
		? "| Standard | NY code | Leads into | Lessons | Interactive (lessons / games) | Hands-on (lessons / activities) | Checks (lesson / unit) | Socratic | Status |"
		: "| Standard | Domain | Lessons | Interactive (lessons / games) | Hands-on (lessons / activities) | Checks (lesson / unit) | Socratic | Status |"
	const out = [head, `|${" --- |".repeat(head.split("|").length - 2)}`]
	for (const r of rows) {
		const status = !r.expected
			? "building toward"
			: r.fullyCovered
				? "covered"
				: `missing: ${r.missing.map((p) => PART_NAME[p]).join(", ")}`
		const cells = [
			r.lessons,
			`${r.interactiveLessons} / ${r.practiceGames}`,
			`${r.handsOnLessons} / ${r.unitActivities}`,
			`${r.lessonChecks} / ${r.unitChecks}`,
			r.socraticLessons,
			status,
		]
		const lead = prek
			? [r.code, r.ny ?? "", r.leadsTo?.length ? r.leadsTo.join(", ") : "none"]
			: [r.code, r.domain]
		out.push(`| ${[...lead, ...cells].join(" | ")} |`)
	}
	return out
}

function gapSection(b: BandCoverage, hasLessons = true): string[] {
	const out = [`${b.fullyCovered} of ${b.expected} expected standards are fully covered.`, ""]
	if (!hasLessons)
		return [
			...out,
			`${b.levels.map((l) => l.toUpperCase()).join(" and ")} has no lessons yet, so every part is still to come for every standard below.`,
			"",
		]
	out.push("| Part | Standards missing it |", "| --- | --- |")
	for (const p of PARTS) out.push(`| ${PART_NAME[p]} | ${b.gaps[p]} |`)
	out.push("")
	const gaps = b.rows.filter((r) => r.expected && !r.fullyCovered)
	if (!gaps.length) return [...out, "No gaps.", ""]
	out.push("Gaps, by standard:", "")
	for (const r of gaps) {
		const routine = r.routines?.length
			? ` A daily routine practises it, which this matrix doesn't count: ${r.routines.join("; ")}.`
			: ""
		out.push(
			`- **${r.code}**${r.ny ? ` (${r.ny})` : ""}: no ${r.missing.map((p) => PART_NAME[p]).join(", no ")}.${routine}`,
		)
	}
	out.push("", "Gaps, by part:", "")
	for (const p of PARTS) {
		const codes = gaps.filter((r) => r.missing.includes(p)).map((r) => r.code)
		if (codes.length) out.push(`- **${PART_NAME[p]}** (${codes.length}): ${codes.join(", ")}`)
	}
	out.push("")
	return out
}

/** The Markdown for docs/coverage-matrix.md. */
export function coverageMarkdown(c: Coverage): string {
	const k = c.bands.find((b) => b.id === "k")!
	const p = c.bands.find((b) => b.id === "prek")!
	const grades = c.bands.filter((b) => b.id !== "k" && b.id !== "prek")
	const gradeOfBand = (b: BandCoverage) => Number(b.id.slice(1))
	const hasLessons = (b: BandCoverage) => b.rows.some((r) => r.lessons > 0)
	const lines = [
		"# Coverage matrix",
		"",
		"How well each standard meets the bar in docs/socratic-teaching.md section 7: a lesson, an interactive game, a hands-on activity and a check, taught with questions that make the child predict, explain or spot a mistake. Generated by `bun run --cwd packages/content standards-map` (after `bun run --cwd packages/content build`), so don't edit it by hand. The same data is in packages/content/generated/coverage.json.",
		"",
		"## How it is counted",
		"",
		"- **Lessons:** lessons that tag the standard.",
		`- **Interactive:** lessons that tag it and have at least ${c.criteria.minScoredScreens} scored screens (anything but ${c.criteria.unscoredScreens.join(", ")}), then practice games in the lessons app (${c.practiceGames.length} kinds) whose standards include it.`,
		"- **Hands-on:** lessons that tag it and have printable manipulatives or a hands-on, guided play or off-screen section in the teacher's edition, then unit activities that name it (or, when an activity names no standard, the standards of the lessons it names).",
		"- **Checks:** lesson check items, then unit check items, whose standards include it.",
		`- **Socratic:** lessons that tag it whose teacher's edition has at least ${c.criteria.minSocraticPrompts} questioning prompts, such as "How do you know?", "What do you think will happen?", "Is Teddy right?", a "Why ...?" question, "What if" or "Show me".`,
		"",
		"A standard is **fully covered** in a band when all five are at least 1.",
		"",
		"## Which standards each band is expected to cover",
		"",
		`- **${k.name}:** all ${k.expected} Common Core Kindergarten codes.`,
		`- **${p.name}:** all ${p.expected} New York pre-K codes. Pre-K-band lessons, checks and activities are tagged with Common Core K codes and mapped to pre-K codes with prekFor (the Common Core K standards each pre-K standard leads into, plus skill ids). The Common Core K codes are also listed for the pre-K band, as what the pre-K years build toward. That table is for information only and is not counted as gaps.`,
		...grades.map(
			(b) =>
				`- **${b.name}:** all ${b.expected} Common Core Grade ${gradeOfBand(b)} codes, from the ${b.levels.join(", ").toUpperCase()} lessons. ${COMPLETE_GRADES.includes(gradeOfBand(b)) ? "This grade is finished, so the tests expect every code fully covered." : "This grade is still being written, so its table shows progress and the tests don't yet expect full coverage."}`,
		),
		"",
		"## Summary",
		"",
		"| Band | Expected | Fully covered | No lesson | No interactive | No hands-on | No check | No Socratic |",
		"| --- | --- | --- | --- | --- | --- | --- | --- |",
		...c.bands.map(
			(b) =>
				`| ${b.name} | ${b.expected} | ${b.fullyCovered} | ${PARTS.map((x) => b.gaps[x]).join(" | ")} |`,
		),
		"",
		`## ${k.name}: Common Core Kindergarten`,
		"",
		...gapSection(k),
		...table(k.rows, false),
		"",
		`## ${p.name}: New York pre-K standards`,
		"",
		...gapSection(p),
		...table(p.rows, true),
		"",
		`## ${p.name}: building toward Common Core Kindergarten`,
		"",
		"For information, not gaps: how K1 and K2 work toward each Common Core Kindergarten standard, counted the same way with the lessons' own Common Core K tags.",
		"",
		`${p.buildingToward.filter((r) => r.lessons > 0).length} of ${p.buildingToward.length} Common Core K codes are tagged by at least one K1 or K2 lesson; ${p.buildingToward.filter((r) => r.missing.length === 0).length} meet all five parts.`,
		"",
		...table(p.buildingToward, false),
		"",
		...grades.flatMap((b) => [
			`## ${b.name}: Common Core Grade ${gradeOfBand(b)}`,
			"",
			...gapSection(b, hasLessons(b)),
			...table(b.rows, false),
			"",
		]),
		"## Practice games",
		"",
		"| Game | Standards |",
		"| --- | --- |",
		...c.practiceGames.map((g) => `| ${g.name} (\`${g.kind}\`) | ${g.standards.join(", ")} |`),
		"",
	]
	return lines.join("\n")
}
