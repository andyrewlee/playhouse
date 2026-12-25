/**
 * Teacher's Editions from the course written by the level teams (@playhouse/content's course.json).
 *
 *   out/print/<level>/<unit-id>-teachers-edition.pdf   one per unit
 *   out/print/<level>/<level>-teachers-guide.pdf        one per level
 *
 * A unit's edition has the unit guide, the hands-on activities, every lesson's teacher's notes
 * (standards with their text, materials, vocabulary, the lesson's check and its student pages),
 * and the end-of-unit checks as a record sheet. The level guide has the level's own guide, a
 * Common Core coverage index (each code of the level's grade, Kindergarten for K1 to K3 and the grade's own
 * for G1 to G5, and the lessons that teach it, with the codes no lesson teaches flagged), and the readiness
 * record sheet.
 */
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { basename, join } from "node:path"
import {
	LEVEL_NAMES,
	ELEMENTARY_STANDARDS,
	GRADE_STANDARDS,
	KNOWLEDGE_STANDARDS,
	MATH_PRACTICES,
	PROGRAM_CODES,
	STANDARDS,
	gradeOfLevel,
	knowledgeGrades,
	normalizeStandard,
	prekStandard,
	type LevelId,
	type Area,
	type Course,
	type CourseLesson,
	type CourseLevel,
	type CourseUnit,
	type LearnerProfile,
	type Milestone,
	type Standard,
	type Strand,
	type GradeNumber,
} from "@playhouse/curriculum"
import { officialText } from "@playhouse/curriculum/official"
import { MUTED } from "./draw"
import { fillPlaceholders, renderMarkdown } from "./markdown"
import {
	drawQuestions,
	isQuestionsHeading,
	lessonQuestions,
	questionCard,
	questionsByLesson,
} from "./questions"
import { cardName, titlesOf, withNames } from "./names"
import { Flow, TE_LAYOUT, bookTitle, codeList, recordSheet } from "./teacher"

const { W } = TE_LAYOUT

export const REPO_ROOT = join(import.meta.dir, "..", "..", "..")

const STRAND_LABEL: Record<Strand, string> = {
	literacy: "Language and literacy",
	math: "Math",
	science: "Science",
	history: "History and social studies",
	social: "Feelings and friends",
	motor: "Body and hands",
	world: "World and computers",
}

/** Where the generated course lives: @playhouse/content's course.json. */
export function coursePath(): string {
	try {
		return createRequire(import.meta.url).resolve("@playhouse/content/course.json")
	} catch {
		return join(REPO_ROOT, "packages", "content", "generated", "course.json")
	}
}

/** Read the course. A missing file gives an empty course (nothing to print yet), not an error. */
export function loadCourse(path = coursePath()): Course {
	if (!existsSync(path)) return { generatedAt: "", levels: [] }
	const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<Course>
	return { generatedAt: raw.generatedAt ?? "", levels: raw.levels ?? [] }
}

export function teachersEditionPath(unit: CourseUnit): string {
	return `${unit.id}-teachers-edition.pdf`
}

export function levelGuidePath(level: CourseLevel): string {
	return `${level.id}-teachers-guide.pdf`
}

/** Lessons in teaching order. */
export function lessonsInOrder(unit: CourseUnit): CourseLesson[] {
	return unit.lessons
		.map((l, i) => ({ l, i }))
		.sort((a, b) => a.l.order - b.l.order || a.i - b.i)
		.map((x) => x.l)
}

// ------------------------------------------------------------------ standards
const ALL: Standard[] = [
	...STANDARDS,
	...ELEMENTARY_STANDARDS,
	...KNOWLEDGE_STANDARDS,
	...MATH_PRACTICES,
	...PROGRAM_CODES,
]

/**
 * The Common Core codes a level's coverage index lists: Kindergarten for K1 to K3 (K1 and K2 build toward them),
 * and the grade's own codes for G1 to G5.
 */
export function levelStandards(level: LevelId): Standard[] {
	const grade = gradeOfLevel(level)
	return grade !== null && grade >= 1 ? GRADE_STANDARDS[grade as GradeNumber] : STANDARDS
}

/** "Kindergarten" or "Grade 2": the Common Core grade a level's coverage index uses. */
export function levelGradeName(level: LevelId): string {
	const grade = gradeOfLevel(level)
	return grade !== null && grade >= 1 ? `Grade ${grade}` : "Kindergarten"
}

/** What comes after the level, for "before ..." lines: "1st grade" after K3, "Grade 3" after G2, "6th grade" after G5, "high school" after G8. */
function nextGradeName(level: LevelId): string {
	const grade = gradeOfLevel(level) ?? 0
	return grade === 0
		? "1st grade"
		: grade >= 8
			? "high school"
			: grade === 5
				? "6th grade"
				: `Grade ${grade + 1}`
}
const BY_CODE = new Map(ALL.map((s) => [s.code, s]))

/** The standard's text, or null for a code that isn't in the list. */
export function standardText(code: string): string | null {
	return BY_CODE.get(normalizeStandard(code) ?? code)?.text ?? null
}

/** One line per code: the parent wording, then the official Common Core wording when it differs. */
function standardLines(codes: string[]): string[] {
	return [...new Set(codes)].map((c) => {
		const code = normalizeStandard(c) ?? c
		const t = standardText(c)
		if (!t) return `**${c}** (not a known Common Core or program code)`
		const official = officialText(code)
		return official && official !== t
			? `**${code}:** ${t} *Common Core: ${official}*`
			: `**${code}:** ${t}`
	})
}

/** Common Core code of the level's grade (levelStandards) -> ids of the lessons that list it. Codes no lesson lists map to []. */
export function coverageIndex(level: CourseLevel): {
	index: Map<string, string[]>
	uncovered: string[]
	other: Map<string, string[]>
} {
	const codes = levelStandards(level.id)
	const index = new Map<string, string[]>(codes.map((s) => [s.code, []]))
	const other = new Map<string, string[]>()
	for (const u of level.units) {
		for (const l of lessonsInOrder(u)) {
			for (const raw of new Set(l.standards)) {
				const code = normalizeStandard(raw) ?? raw
				const list = index.get(code)
				if (list) {
					if (!list.includes(l.id)) list.push(l.id)
					continue
				}
				const o = other.get(code) ?? []
				if (!o.includes(l.id)) o.push(l.id)
				other.set(code, o)
			}
		}
	}
	const uncovered = codes.filter((s) => !index.get(s.code)!.length).map((s) => s.code)
	return { index, uncovered, other }
}

// ------------------------------------------------------------------ unit teacher's edition
export interface RenderOpts {
	profile?: LearnerProfile | undefined
	/** Pages of each student PDF inside the unit's student-pages bundle (from bundleUnit). */
	pagesOf?: Map<string, { start: number; end: number }>
	/** File name of the unit's bundle, for the printables list. */
	bundleName?: string | undefined
	repoRoot?: string | undefined
}

function sections(f: Flow, list: { heading: string; markdown: string }[], name?: string): void {
	for (const s of list) {
		if (!s.markdown.trim() && !s.heading.trim()) continue
		f.h2(fillPlaceholders(s.heading, name) || "Notes")
		renderMarkdown(f, s.markdown, { childName: name })
	}
}

function lessonPages(
	f: Flow,
	lesson: CourseLesson,
	index: number,
	titles: ReadonlyMap<string, string>,
	o: RenderOpts,
): void {
	const name = o.profile?.name
	f.newPage()
	const sub = [
		STRAND_LABEL[lesson.strand] ?? lesson.strand,
		lesson.domain,
		lesson.week ? `week ${lesson.week}` : "",
		`${lesson.durationMin} min${lesson.sessions && lesson.sessions > 1 ? ` × ${lesson.sessions} sessions` : ""}`,
		lesson.id,
	]
		.filter(Boolean)
		.join("  ·  ")
	f.h1(`Lesson ${index + 1}: ${fillPlaceholders(lesson.title, name)}`, sub)
	f.lead("Goal:", fillPlaceholders(lesson.objective, name))
	if (lesson.objectiveChild && lesson.objectiveChild.trim() !== lesson.objective.trim()) {
		f.space(3)
		f.lead("I can:", fillPlaceholders(lesson.objectiveChild, name))
	}
	f.space(4)
	// The questions to ask, right under the goal on the lesson's first page, so they're easy to find at the table.
	if (lessonQuestions(lesson).length) {
		f.space(4)
		drawQuestions(f, lessonQuestions(lesson, name))
	}

	if (lesson.standards.length || lesson.foundations.length || lesson.prek?.length) {
		f.h2("Standards", 50)
		if (lesson.prek?.length) {
			f.text("New York State pre-K standards:", { size: 10.5 })
			renderMarkdown(f, lesson.prek.map((c) => `- **${c}:** ${prekStandard(c).text}`).join("\n"), {
				size: 10.5,
			})
			if (lesson.standards.length)
				f.text("Builds toward these Common Core Kindergarten standards:", { size: 10.5 })
		}
		if (lesson.standards.length)
			renderMarkdown(
				f,
				standardLines(lesson.standards)
					.map((l) => `- ${l}`)
					.join("\n"),
				{ size: 10.5 },
			)
		if (lesson.foundations.length)
			f.text(`Preschool frameworks: ${lesson.foundations.join(", ")}`, { size: 10, color: MUTED })
	}

	const gather = [
		...lesson.materials,
		...lesson.manipulatives.map((m) => `${cardName(m)} (to print)`),
	]
	if (gather.length || lesson.vocabulary.length) {
		// Heading and both columns together, so the heading never sits alone at the foot of a page.
		f.keep((g) => {
			g.h2("Materials and words", 50)
			g.twoCol(
				["You need", gather.length ? gather : ["Nothing special"]],
				["Words to use", lesson.vocabulary.length ? lesson.vocabulary : ["None for this lesson"]],
				{ size: 10.5 },
			)
		})
		f.space(4)
	}
	// A lesson of another level has no name here, and its id would tell a parent nothing.
	const names = (ids: readonly string[]) => ids.flatMap((id) => titles.get(id) ?? []).join("; ")
	const [reviews, after] = [names(lesson.review), names(lesson.prerequisites)]
	if (reviews) f.lead("Reviews:", reviews, { size: 10.5 })
	if (after) f.lead("Comes after:", after, { size: 10.5 })
	if (lesson.interactive?.screens.length) {
		const n = lesson.interactive.screens.length
		f.lead(
			"On screen:",
			`${n} screen${n === 1 ? "" : "s"}${lesson.interactive.screenMin ? `, about ${lesson.interactive.screenMin} minutes` : ""} in the lessons app. Sit with your child for it.`,
			{ size: 10.5 },
		)
	}

	// What to print, up front (it used to close the lesson and often sat alone on a last page).
	const root = o.repoRoot ?? REPO_ROOT
	const printList = lesson.printablePdfs.map((p) => {
		const at = o.pagesOf?.get(p)
		if (at)
			return `${o.bundleName ?? "student pages"}, page${at.end > at.start ? `s ${at.start} to ${at.end}` : ` ${at.start}`} (${basename(p)})`
		return `${basename(p)}${existsSync(join(root, p)) ? "" : " (not rendered yet)"}`
	})
	if (lesson.pages?.length) {
		const at = o.pagesOf?.get(`drawn:${lesson.id}`)
		const n = lesson.pages.length
		printList.push(
			at
				? `${o.bundleName ?? "student pages"}, page${at.end > at.start ? `s ${at.start} to ${at.end}` : ` ${at.start}`} (your family's ${n === 1 ? "page" : "pages"})`
				: `your family's ${n} ${n === 1 ? "page" : "pages"}`,
		)
	}
	f.lead("Student pages:", printList.length ? printList.join("; ") : "None for this lesson.", {
		size: 10.5,
	})

	sections(
		f,
		lesson.teacherEdition.filter((s) => !isQuestionsHeading(s.heading)),
		name,
	)

	if (lesson.checks.length) {
		// The notes often have their own "Check for understanding" section; this is the record version.
		const echoed = lesson.teacherEdition.some((s) => /check/i.test(s.heading))
		f.keep(
			(g) => {
				g.h2(
					echoed
						? "The check, at a glance"
						: lesson.checks.length > 1
							? "Checks for understanding"
							: "Check for understanding",
					90,
				)
				lesson.checks.forEach((c, i) =>
					g.check(
						{
							...c,
							prompt: fillPlaceholders(c.prompt, name),
							lookFor: fillPlaceholders(c.lookFor, name),
							ifNotYet: fillPlaceholders(c.ifNotYet, name),
							...(c.ifEasy ? { ifEasy: fillPlaceholders(c.ifEasy, name) } : {}),
						},
						`${lesson.checks.length > 1 ? `Check ${i + 1}` : "Check"}${c.standards.length ? `  ·  ${codeList(c.standards)}` : ""}`,
					),
				)
			},
			{ minRoom: 200 },
		)
	}
}

export async function renderCourseTeachersEdition(
	level: CourseLevel,
	written: CourseUnit,
	o: RenderOpts = {},
): Promise<Buffer> {
	const titles = titlesOf(level)
	const unit = withNames(written, titles)
	const lv = LEVEL_NAMES[level.id]
	const name = o.profile?.name
	const title = fillPlaceholders(unit.title, name)
	const f = new Flow(
		`${lv} Unit ${unit.number}: ${title} · Teacher's Edition`,
		`${lv} · Unit ${unit.number}: ${title} · Teacher's Edition`,
	)
	const lessons = lessonsInOrder(unit)
	const weeks = unit.weeks?.length
		? `Weeks ${Math.min(...unit.weeks)} to ${Math.max(...unit.weeks)}`
		: ""
	const levelName = level.name && level.name !== lv ? ` · ${level.name}` : ""
	bookTitle(
		f,
		`${lv}${levelName} · Unit ${unit.number} · Teacher's Edition`,
		title,
		[
			unit.theme ? `Theme: ${fillPlaceholders(unit.theme, name)}` : "",
			[
				weeks,
				`${lessons.length} lesson${lessons.length === 1 ? "" : "s"}`,
				level.ages ? `ages ${level.ages}` : "",
			]
				.filter(Boolean)
				.join("  ·  "),
		].filter(Boolean),
	)

	if (lessons.length) {
		f.h2("Lessons at a glance", 80)
		f.table(
			["#", "Lesson", "Area", "Standards", "Min"],
			[26, 190, 92, W - 26 - 190 - 92 - 40, 40],
			lessons.map((l, i) => [
				String(i + 1),
				`${fillPlaceholders(l.title, name)}\n${l.id}`,
				STRAND_LABEL[l.strand] ?? l.strand,
				codeList(l.standards) || "-",
				String(l.durationMin),
			]),
			{ size: 10 },
		)
	}
	sections(f, unit.guide, name)
	questionCard(f, unit, lessons, name)

	if (unit.activities.length) {
		f.newPage()
		f.h1("Hands-on activities", "Do these through the unit, off screen, whenever they fit.")
		sections(f, unit.activities, name)
	}

	lessons.forEach((l, i) => lessonPages(f, l, i, titles, o))

	if (unit.manipulativePdfs.length || unit.pages?.length) {
		f.newPage()
		f.h1(
			"Manipulatives for this unit",
			"Print, cut out and keep these in a folder. They're at the end of the student pages.",
		)
		const pagesAt = (at: { start: number; end: number } | undefined) =>
			at ? `: page${at.end > at.start ? `s ${at.start} to ${at.end}` : ` ${at.start}`}` : ""
		const lines = unit.manipulativePdfs.map(
			(p) => `- **${basename(p)}**${pagesAt(o.pagesOf?.get(p))}`,
		)
		if (unit.pages?.length)
			lines.push(`- **Your family's pages**${pagesAt(o.pagesOf?.get(`drawn:${unit.id}`))}`)
		renderMarkdown(f, lines.join("\n"))
	}

	f.newPage()
	f.h1(
		`End of unit ${unit.number}: checks for understanding`,
		"Try these in the last week, a few at a time, in play. Tick what you see and write the date.",
	)
	if (unit.checks.length)
		recordSheet(
			f,
			unit.checks.map((c) => ({
				...c,
				prompt: fillPlaceholders(c.prompt, name),
				lookFor: fillPlaceholders(c.lookFor, name),
				ifNotYet: fillPlaceholders(c.ifNotYet, name),
			})),
			o.profile,
		)
	else {
		f.text(
			"This unit has no end-of-unit checks of its own. Use each lesson's check, and tick it here when it's solid.",
			{ color: MUTED },
		)
		f.space(6)
		recordSheet(
			f,
			lessons
				.flatMap((l) => l.checks)
				.map((c) => ({
					...c,
					prompt: fillPlaceholders(c.prompt, name),
					lookFor: fillPlaceholders(c.lookFor, name),
					ifNotYet: fillPlaceholders(c.ifNotYet, name),
				})),
			o.profile,
		)
	}
	return f.finish()
}

// ------------------------------------------------------------------ level guide
export async function renderCourseLevelGuide(
	written: CourseLevel,
	o: RenderOpts = {},
): Promise<Buffer> {
	const level = withNames(written, titlesOf(written))
	const lv = LEVEL_NAMES[level.id]
	const name = o.profile?.name
	// K3 and the grade levels teach their grade's codes to the full bar; K1 and K2 build toward Kindergarten.
	const finishing = gradeOfLevel(level.id) !== null
	const gradeName = levelGradeName(level.id)
	const next = nextGradeName(level.id)
	const codes = levelStandards(level.id)
	const named = level.name && level.name !== lv ? ` · ${level.name}` : ""
	const f = new Flow(
		`${lv} Teacher's Guide${named ? `: ${level.name}` : ""}`,
		`${lv}${named} · Teacher's Guide`,
		"Playhouse · Teacher's Guide",
	)
	bookTitle(
		f,
		`${lv} · Teacher's Guide`,
		level.name,
		[level.ages ? `Ages ${level.ages}` : "", fillPlaceholders(level.summary, name)].filter(Boolean),
	)

	if (level.units.length) {
		f.h2("Units in this level", 80)
		f.table(
			["Unit", "Title", "Lessons", "Weeks"],
			[46, W - 46 - 70 - 90, 70, 90],
			level.units.map((u) => [
				String(u.number),
				`${fillPlaceholders(u.title, name)}${u.theme ? `\n${fillPlaceholders(u.theme, name)}` : ""}`,
				String(u.lessons.length),
				u.weeks?.length ? `${Math.min(...u.weeks)} to ${Math.max(...u.weeks)}` : "-",
			]),
			{ size: 10 },
		)
	} else {
		f.text("The units for this level haven't been written yet. This guide fills in as they are.", {
			color: MUTED,
		})
		f.space(8)
	}
	sections(f, level.guide, name)

	// --- coverage index
	f.newPage()
	const { index, uncovered, other } = coverageIndex(level)
	f.h1(
		"Common Core coverage",
		finishing
			? `Every Common Core ${gradeName} code and the lessons in this level that teach it.`
			: `Every Common Core ${gradeName} code and the ${lv} lessons that build toward it. Children aren't expected to meet these fully yet.`,
	)
	const covered = codes.length - uncovered.length
	f.lead("Coverage:", `${covered} of ${codes.length} codes have at least one lesson.`)
	if (uncovered.length) {
		f.space(3)
		f.lead(
			"No lesson yet:",
			`${uncovered.join(", ")}.${finishing ? ` Check that another level teaches these before ${next}.` : " Later levels may pick these up."}`,
			{ color: "#B42318" },
		)
	}
	f.space(6)
	const groups: [string, Standard[]][] = []
	for (const s of codes) {
		const key = `${s.subject === "ELA" ? "English language arts" : s.subject}: ${s.domain}`
		const g = groups.find(([k]) => k === key)
		if (g) g[1].push(s)
		else groups.push([key, [s]])
	}
	for (const [title, list] of groups) {
		f.h3(title, 60)
		f.table(
			["Code", "Standard", "Lessons"],
			[72, 270, W - 342],
			list.map((s) => [
				s.code,
				s.text,
				index.get(s.code)!.length ? index.get(s.code)!.join(", ") : "NO LESSON YET",
			]),
			{ size: 10, shadeFirst: true },
		)
	}
	if (other.size) {
		f.h3("Other codes the lessons list", 60)
		f.text(
			`Mathematical Practices, program goals, science and history standards, and any other code that isn't a Common Core ${gradeName} code.`,
			{ size: 10.5, color: MUTED },
		)
		f.space(4)
		f.table(
			["Code", "What it is", "Lessons"],
			[98, 256, W - 354],
			[...other.entries()]
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([c, ids]) => [
					c,
					standardText(c) ?? "Not a known code: check the spelling",
					ids.join(", "),
				]),
			{ size: 10, shadeFirst: true },
		)
	}

	// --- readiness
	f.newPage()
	f.h1(
		`End of ${lv}: readiness check`,
		finishing
			? `Near the end of the year, to see what's solid before ${next}.`
			: "Near the end of the level, to see what's solid before moving on.",
	)
	if (level.readiness.length)
		recordSheet(
			f,
			level.readiness.map((c) => ({
				...c,
				prompt: fillPlaceholders(c.prompt, name),
				lookFor: fillPlaceholders(c.lookFor, name),
				ifNotYet: fillPlaceholders(c.ifNotYet, name),
			})),
			o.profile,
		)
	else
		f.text(
			"The readiness checks for this level haven't been written yet. Until they are, use the end-of-unit checks.",
			{ color: MUTED },
		)

	// --- each lesson's questions to ask, unit by unit
	questionsByLesson(f, level, lessonsInOrder, name)
	return f.finish()
}

// ------------------------------------------------------------------ progress checklist and flashcards
/** An area for a code when no lesson says: Common Core math codes start with K., program codes name theirs. */
function areaOfCodes(codes: string[]): Area {
	for (const c of codes) {
		if (/^[K1-8]\./.test(c)) return "math"
		if (/^(RF|RL|RI|L|W|SL)\./.test(c)) return "literacy"
		if (knowledgeGrades(c).length) return c.startsWith("D2.") ? "history" : "science"
		if (c === "PK.MOTOR") return "motor"
		if (c === "PK.SEL") return "social"
		if (c === "PK.SCI" || c === "PK.CS") return "world"
	}
	return "literacy"
}

/** A check's "milestone" that is really a scoring rule ("Secure (mastered): 3 or more of 4 points ..."). */
export function isMasteryRule(text: string): boolean {
	return /^\s*(secure|mastered|developing|beginning)\b|\bof \d+ points\b/i.test(text)
}

const sentence = (t: string, name?: string) => {
	const s = fillPlaceholders(t, name).replace(/\s+/g, " ").trim()
	return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * The skills to tick on the level's progress checklist, from the course: each unit's end-of-unit
 * checks (their milestone, with where to find the full check), or, for a unit without its own checks,
 * each lesson's "I can" goal. Repeats are dropped.
 */
export function courseMilestones(level: CourseLevel, childName?: string): Milestone[] {
	const out: Milestone[] = []
	const seen = new Set<string>()
	const add = (m: Milestone) => {
		const key = m.skill.toLowerCase()
		if (!m.skill || seen.has(key)) return
		seen.add(key)
		out.push(m)
	}
	for (const unit of level.units) {
		const where = `Unit ${unit.number}: ${fillPlaceholders(unit.title, childName)}`
		const withMilestone = unit.checks.filter(
			(c) => c.milestone?.trim() && !isMasteryRule(c.milestone),
		)
		// One milestone shared by every check is the unit's scoring rule, not a skill: use the lessons instead.
		const shared =
			withMilestone.length > 1 && new Set(withMilestone.map((c) => c.milestone!.trim())).size === 1
		if (withMilestone.length && !shared) {
			withMilestone.forEach((c) => {
				const byStrand = unit.lessons.find((l) => c.skills?.some((s) => l.skills?.includes(s)))
				// Computing skills sit together under one heading, whichever lesson strand they came from.
				const area =
					c.standards[0] === "PK.CS" ? "world" : (byStrand?.strand ?? areaOfCodes(c.standards))
				add({
					id: c.id,
					area: area as Area,
					skill: sentence(c.milestone!, childName),
					check: `${where}, end-of-unit check`,
					standards: [...new Set(c.standards)].slice(0, 4),
				})
			})
			continue
		}
		for (const l of lessonsInOrder(unit)) {
			add({
				id: l.id,
				area: (l.standards[0] === "PK.CS" ? "world" : l.strand) as Area,
				skill: sentence(l.objectiveChild ?? l.objective, childName),
				check: `${where}, lesson "${fillPlaceholders(l.title, childName)}"`,
				standards: [...new Set(l.standards)].slice(0, 4),
			})
		}
	}
	return out
}

/** Sight words the level teaches, from lesson titles like "Sight words: I, a, the, see". */
export function courseSightWords(level: CourseLevel): string[] {
	const words: string[] = []
	for (const u of level.units) {
		for (const l of lessonsInOrder(u)) {
			const m = l.title.match(/^(?:sight|heart|snap) words?:\s*(.+)$/i)
			if (!m) continue
			for (const w of m[1]!
				.split(/,|\band\b/)
				.map((x) => x.trim())
				.filter(Boolean))
				if (!words.includes(w)) words.push(w)
		}
	}
	return words
}

/** Words a computing lesson may teach, in the form a card prints them. */
export const COMPUTING_WORDS = [
	"step",
	"order",
	"plan",
	"program",
	"arrow",
	"path",
	"bug",
	"debug",
	"test",
	"fix",
	"repeat",
	"loop",
	"if",
	"then",
	"rule",
	"sort",
	"group",
	"example",
	"guess",
	"check",
	"robot",
	"computer",
	"machine",
	"algorithm",
	"data",
	"graph",
	"pattern",
	"next word",
	"teach",
	"learn",
	"recipe",
]

/** The computing words the level's PK.CS lessons teach, from their vocabulary, in teaching order. */
export function courseComputingWords(level: CourseLevel): string[] {
	const words: string[] = []
	for (const u of level.units) {
		for (const l of lessonsInOrder(u)) {
			if (!l.standards.includes("PK.CS")) continue
			for (const v of l.vocabulary) {
				for (const raw of v.replace(/\([^)]*\)/g, "").split(/,|\//)) {
					const w = raw.trim().toLowerCase()
					if (COMPUTING_WORDS.includes(w) && !words.includes(w)) words.push(w)
				}
			}
		}
	}
	return words
}
