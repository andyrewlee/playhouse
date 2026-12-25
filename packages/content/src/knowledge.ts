/**
 * The rules for science (S) and history (H) lessons, and for the parent guide every unit has:
 * docs/science-history-format.md, with the lessons listed in docs/science-history-plan.md.
 *
 *   bun packages/content/src/knowledge.ts g3-s01 g4-h02   check these units
 *   bun packages/content/src/knowledge.ts                 check everything
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { knowledgeGrades, type CourseLesson, type CourseUnit } from "@playhouse/curriculum"
import { isSocratic, scoredScreens } from "./coverage"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")

export interface PlannedLesson {
	readonly id: string
	readonly unitId: string
	readonly unitTitle: string
	readonly question: string
	readonly title: string
	readonly codes: ReadonlyArray<string>
}

/** The lessons docs/science-history-plan.md lists, in order. */
export function plannedLessons(root: string = REPO_ROOT): PlannedLesson[] {
	const text = readFileSync(join(root, "docs", "science-history-plan.md"), "utf8")
	return text.split("\n").flatMap((line) => {
		const m = /^\| `((?:k3|g[1-8])-[sh]\d\d)-(l\d\d)` \| (.+?) \| (.+?) \| (.+?) \| (.+?) \|$/.exec(
			line,
		)
		if (!m) return []
		return [
			{
				id: `${m[1]}-${m[2]}`,
				unitId: m[1]!,
				unitTitle: m[3]!,
				question: m[4]!,
				title: m[5]!,
				codes: m[6]!.split(", "),
			},
		]
	})
}

/** True for a science or history unit or lesson id ("g3-s01", "k3-h02-l01"). */
export const isKnowledge = (id: string): boolean => /^(?:k3|g[1-8])-[sh]\d\d(?:-|$)/.test(id)

const gradeOfId = (id: string): number => (id.startsWith("k3") ? 0 : Number(id.slice(1, 2)))
const isKnowledgeCode = (code: string): boolean => knowledgeGrades(code).length > 0

const LABELS = [
	"Warm-up:",
	"Ask, don't tell:",
	"If your child is stuck:",
	"When they get it right:",
	"Come back to it:",
]
const PARENT_GUIDE = "Learn it yourself first"
const PARENT_PARTS = [
	"The big idea in plain words",
	"See it worked",
	"Words you'll hear",
	"What children get wrong, and why",
	"Try it yourself",
	"Where this fits",
]
const UNSCORED = new Set(["show", "listen", "say-aloud", "trace", "story", "draw", "done"])

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length
/** The numbered items at the start of a line. */
const numbered = (md: string): string[] => md.match(/^\d+\. .+$/gm) ?? []

/** The `##` headings a lesson has, in order. */
export function lessonHeadings(grade: number): string[] {
	const show = "Show what you know"
	return [
		"Purpose",
		"Understand it first",
		"Prep",
		"Questions to ask",
		"Day 1: Explore",
		"Reading passage",
		...(grade === 0 ? [`Day 2: ${show}`] : ["Day 2: Read and explain", `Day 3: ${show}`]),
		"If your child needs more support",
		"If your child is ready for more",
		"Common mistakes and fixes",
		"Quick check",
		"Hands-on activities",
		"Connect to life",
		"Sources",
	]
}

/** Shortest and longest: a day's minutes, and the passage's words, by grade. */
const MINUTES = (g: number) =>
	g === 0 ? [15, 20] : g <= 2 ? [20, 25] : g <= 5 ? [30, 40] : [40, 50]
const PASSAGE = (g: number) =>
	g === 0
		? [75, 170]
		: g === 1
			? [110, 240]
			: g === 2
				? [170, 330]
				: g <= 5
					? [280, 560]
					: [430, 820]
const BUDGET = (g: number) => (g <= 2 ? 2100 : g <= 5 ? 2500 : 3000)
const PROBLEMS = (g: number) => (g === 0 ? [4, 6] : [6, 8])

/** What is wrong with one lesson, in words a writer can act on. */
export function lessonProblems(lesson: CourseLesson, plan: PlannedLesson | undefined): string[] {
	const bad: string[] = []
	const g = gradeOfId(lesson.id)
	const between = (what: string, n: number, [lo, hi]: number[]) => {
		if (n < lo! || n > hi!) bad.push(`${what}: ${n}, should be ${lo} to ${hi}`)
	}
	const section = (heading: string) =>
		lesson.teacherEdition.find((s) => s.heading === heading)?.markdown ?? ""

	if (!plan) return [`not in docs/science-history-plan.md`]
	if (lesson.title !== plan.title) bad.push(`title should be "${plan.title}"`)
	for (const c of plan.codes) if (!lesson.standards.includes(c)) bad.push(`standards lack ${c}`)
	const extra = lesson.standards.filter((c) => !plan.codes.includes(c))
	if (extra.some(isKnowledgeCode))
		bad.push(`has codes the plan gives elsewhere: ${extra.join(", ")}`)
	if (extra.length > 1) bad.push(`more than one added Common Core code: ${extra.join(", ")}`)
	const checked = new Set(lesson.checks.flatMap((c) => c.standards))
	for (const c of plan.codes) if (!checked.has(c)) bad.push(`no check item for ${c}`)
	between("checks", lesson.checks.length, [2, 3])

	const science = /-s\d\d-/.test(lesson.id)
	if (lesson.strand !== (science ? "science" : "history")) bad.push(`strand ${lesson.strand}`)
	const domains = science ? ["Science"] : ["History", "Geography", "Civics", "Economics"]
	if (!domains.includes(lesson.domain ?? "")) bad.push(`domain should be ${domains.join(" or ")}`)
	if (lesson.sessions !== (g === 0 ? 2 : 3)) bad.push(`sessions should be ${g === 0 ? 2 : 3}`)
	between("durationMin", lesson.durationMin, MINUTES(g))
	if (!lesson.objectiveChild?.startsWith("I can ")) bad.push('objectiveChild starts with "I can "')
	if (!lesson.prerequisites.length) bad.push("no prerequisites")
	between("vocabulary", lesson.vocabulary.length, [3, 8])
	if (!lesson.materials.length) bad.push("no materials")

	const have = lesson.teacherEdition.map((s) => s.heading)
	const want = lessonHeadings(g)
	if (have.join("|") !== want.join("|")) {
		const missing = want.filter((h) => !have.includes(h))
		const odd = have.filter((h) => !want.includes(h))
		bad.push(
			missing.length || odd.length
				? `sections missing: ${missing.join(", ") || "none"}; not expected: ${odd.join(", ") || "none"}`
				: "sections are out of order",
		)
	}

	const first = section("Understand it first")
	between("Understand it first, words", words(first), [130, 380])
	if (!first.includes("**What many adults get wrong:**"))
		bad.push('Understand it first needs "**What many adults get wrong:**"')
	const ask = section("Questions to ask")
	for (const label of LABELS)
		if (!ask.includes(label)) bad.push(`Questions to ask lacks "${label}"`)

	for (const [heading, range] of [
		["Day 1: Explore", [4, 6]],
		...(g === 0 ? [] : [["Day 2: Read and explain", [3, 5]]]),
	] as Array<[string, number[]]>) {
		const md = section(heading)
		const blocks = md.split(/^### /m).slice(1)
		between(`${heading} steps`, blocks.length, range)
		let total = 0
		for (const b of blocks) {
			const title = b.split("\n")[0]!
			const m = /^Step \d+\. [^:]+: .+ \((\d+) min\)$/.exec(title)
			if (!m) bad.push(`${heading}: "${title}" should read "Step N. Part: what (M min)"`)
			total += Number(m?.[1] ?? 0)
			for (const p of ["**Do:**", "**Say:**", "**Your child:**"])
				if (!b.includes(p)) bad.push(`${heading}: "${title}" lacks ${p}`)
		}
		if (Math.abs(total - lesson.durationMin) > 6)
			bad.push(`${heading} adds up to ${total} min; durationMin is ${lesson.durationMin}`)
	}
	between("Reading passage, words", words(section("Reading passage")), PASSAGE(g))

	const show = section(want.find((h) => h.endsWith("Show what you know"))!)
	const [problems = "", key] = show.split("**Answer key:**")
	const n = numbered(problems).length
	between("Show what you know problems", n, PROBLEMS(g))
	if (key === undefined) bad.push('Show what you know needs "**Answer key:**"')
	else
		for (let i = 1; i <= n; i++)
			if (!new RegExp(`(?:^|\\s)${i}\\. `).test(key)) bad.push(`the answer key lacks ${i}.`)
	const sheets = (
		lesson.printableSpec as { worksheets?: { items?: { type?: string }[] }[] } | undefined
	)?.worksheets
	const items = (sheets?.[0]?.items ?? []).filter((i) => i.type !== "passage" && i.type !== "info")
	if (sheets?.length !== 1 || items.length !== n)
		bad.push(`the worksheet has ${items.length} numbered items for ${n} problems`)

	const quick = section("Quick check")
	const asked = numbered(quick).filter((x) => !/^\d+\. Bonus\b/i.test(x)).length
	const rule = /\*\*Mastery:\*\* (\d+) of (\d+)/.exec(quick)
	between("Quick check items", asked, [3, 5])
	if (!rule || Number(rule[2]) !== asked)
		bad.push(`"**Mastery:** N of ${asked} correct" is missing`)
	const acts = section("Hands-on activities").match(/^### .+ \(\d+ min\)$/gm) ?? []
	between("Hands-on activities", acts.length, [1, 2])
	const sources = section("Sources").match(/^- .+https?:\/\/\S+$/gm) ?? []
	between("Sources with a link", sources.length, [2, 8])

	if (!isSocratic(lesson))
		bad.push(
			'too few questions that make a child think ("How do you know?", "What do you think will happen?", "Why ...?", "What if ...?", "Show me")',
		)
	if (scoredScreens(lesson) < 5)
		bad.push(`scored screens: ${scoredScreens(lesson)}, should be 5 or more`)
	const body = lesson.teacherEdition.filter((s) => s.heading !== "Reading passage")
	between(
		"words, not counting the passage",
		body.reduce((t, s) => t + words(s.markdown), 0),
		[g === 0 ? 700 : 1000, BUDGET(g)],
	)
	const text = JSON.stringify(lesson)
	if (/[—–]/.test(text)) bad.push("has a long dash")
	const learner = body.map((s) => s.markdown).join("\n")
	if (/\bIf (?:she|he)\b|\b[Yy]our child\b[^.]{0,40}\b(?:himself|herself)\b/.test(learner))
		bad.push("she or he for the learner")

	const screens = lesson.interactive?.screens ?? []
	if (lesson.interactive?.unsupported?.length)
		bad.push("a screen was dropped: see the build warnings")
	if (screens[0]?.type !== "show" || screens.at(-1)?.type !== "done")
		bad.push("screens start with show and end with done")
	const scored = screens.filter((s) => !UNSCORED.has(s.type))
	if (scored.length < 5) bad.push(`${scored.length} scored screens, should be 5 or more`)
	for (const [i, s] of scored.entries())
		if ((s.hints?.length ?? 0) !== 2) bad.push(`scored screen ${i + 1} (${s.type}) needs 2 hints`)
	const min = lesson.interactive?.screenMin ?? 0
	between("screenMin", min, [5, g >= 6 ? 10 : 8])
	// The right answer shouldn't always sit in the same place.
	const places = scored.flatMap((s) =>
		s.type === "choose" && typeof s.answer === "number" ? [s.answer] : [],
	)
	if (places.length >= 3 && new Set(places).size === 1)
		bad.push("every right answer is in the same place: move some")
	return bad
}

/**
 * One more part a guide may have after the mistakes. Math: right methods that differ from the page's.
 * English: a child's answer shown as good, nearly and not yet.
 */
const EXTRA_PARTS = ["When your child does it another way", "What a good answer sounds like"]

/** What is wrong with a unit's parent guide (every subject has one). */
export function parentGuideProblems(unit: CourseUnit): string[] {
	const guide = unit.guide[0]
	if (guide?.heading !== PARENT_GUIDE) return [`the guide should start with "${PARENT_GUIDE}"`]
	const bad: string[] = []
	const md = guide.markdown
	const parts = [...md.matchAll(/^### (.+)$/gm)].map((m) => m[1])
	const more = EXTRA_PARTS.find((p) => parts.includes(p))
	const due = PARENT_PARTS.flatMap((p, i) => (more && i === 3 ? [p, more] : [p]))
	if (parts.join("|") !== due.join("|")) bad.push(`parent guide parts: ${parts.join(", ")}`)
	const n = words(md)
	if (n < 500 || n > (more ? 1250 : 1050))
		bad.push(`parent guide is ${n} words, should be 550 to ${more ? 1200 : 900}`)
	if (!/\*\*Answers:\*\*/.test(md)) bad.push("parent guide has no **Answers:**")
	const list = (from: string, to: string) => md.split(`### ${from}`)[1]?.split(`### ${to}`)[0] ?? ""
	const terms = list(PARENT_PARTS[2]!, PARENT_PARTS[3]!).match(/^- \*\*.+?\*\*: /gm) ?? []
	if (terms.length < 5 || terms.length > 10)
		bad.push(`parent guide has ${terms.length} words to know`)
	if (/[—–]/.test(md)) bad.push("parent guide has a long dash")
	return bad
}

/** What is wrong with a science or history unit's own files. */
export function unitProblems(unit: CourseUnit, plan: readonly PlannedLesson[]): string[] {
	const bad: string[] = []
	const mine = plan.filter((p) => p.unitId === unit.id)
	if (!mine.length) return ["not in docs/science-history-plan.md"]
	if (unit.title !== mine[0]!.unitTitle) bad.push(`title should be "${mine[0]!.unitTitle}"`)
	const number = (unit.id.includes("-s") ? 59 : 69) + Number(unit.id.slice(-2))
	if (unit.number !== number) bad.push(`number should be ${number}`)
	if (!unit.theme?.startsWith(mine[0]!.question))
		bad.push(`theme starts with "${mine[0]!.question}"`)
	const ids = unit.lessons.map((l) => l.id).join(" ")
	const want = mine.map((p) => p.id).join(" ")
	if (ids !== want) bad.push(`lessons should be ${want}, not ${ids}`)
	for (const h of [
		"What this unit is about",
		"Lessons at a glance",
		"How to run the check",
		"Record sheet",
	])
		if (!unit.guide.some((s) => s.heading === h)) bad.push(`no "${h}" section`)
	for (const c of new Set(mine.flatMap((p) => p.codes))) {
		const n = unit.checks.filter((k) => k.standards.includes(c)).length
		if (n < 2) bad.push(`the unit check asks about ${c} ${n} times, should be 2 or more`)
	}
	if (!unit.checks.some((c) => /-check-m\d$/.test(c.id)))
		bad.push("the unit check has no mixed item")
	const acts = unit.activities.filter((a) => !/^about these activities$/i.test(a.heading))
	if (acts.length < 2 || acts.length > 4) bad.push(`${acts.length} activities, should be 2 or 3`)
	for (const a of acts)
		if (!a.markdown.includes("**Goes with:**") || !a.markdown.includes("**Standards:**"))
			bad.push(`activity "${a.heading}" needs **Goes with:** and **Standards:**`)
	if (!acts.some((a) => /project/i.test(a.heading)))
		bad.push('no activity with "project" in its name')
	return [...bad, ...parentGuideProblems(unit)]
}

if (import.meta.main) {
	const { buildCourse, ImportReport } = await import("./index")
	const report = new ImportReport()
	const course = buildCourse(REPO_ROOT, report, undefined, "check")
	const plan = plannedLessons()
	const ids = process.argv.slice(2)
	const units = course.levels.flatMap((l) => l.units)
	const pick = units.filter((u) => (ids.length ? ids.includes(u.id) : isKnowledge(u.id)))
	let count = 0
	const say = (where: string, problems: string[]) => {
		for (const p of problems) {
			count++
			console.log(`${where}: ${p}`)
		}
	}
	for (const id of ids) if (!units.some((u) => u.id === id)) say(id, ["no such unit in the course"])
	for (const u of pick) {
		if (isKnowledge(u.id)) {
			say(u.id, unitProblems(u, plan))
			for (const l of u.lessons)
				say(
					l.id,
					lessonProblems(
						l,
						plan.find((p) => p.id === l.id),
					),
				)
		} else say(u.id, parentGuideProblems(u))
	}
	for (const w of report.warnings)
		if (pick.some((u) => w.includes(u.id) || w.includes(`${u.level}/units/${u.id.slice(3)}`)))
			say("build", [w])
	console.log(count ? `${count} to fix` : `${pick.length} units are fine`)
	process.exit(count ? 1 : 0)
}
