/**
 * Writing the canonical source format: the inverse of import/canonical.ts, used by the one-time converters that
 * move a level from its old format, and by the round-trip test that keeps this
 * writer and the importer in step.
 */
import type {
	CheckItem,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	TeacherSection,
} from "@playhouse/curriculum"
import type {
	CheckSource,
	GuideEntry,
	LessonSource,
	LevelSource,
	UnitSource,
	VocabularySource,
} from "./schema"

/**
 * JSON the way a person would write it: two-space indents, and anything that fits on one line within `width`
 * characters (a screen, a check's standards, a visual) kept on that line, so a diff shows the one screen that changed.
 */
export function formatJson(value: unknown, width = 100): string {
	return block(value, "", 0, width) + "\n"
}

function inline(v: unknown): string {
	if (Array.isArray(v)) return `[${v.map(inline).join(", ")}]`
	if (v && typeof v === "object")
		return `{${Object.entries(v)
			.filter(([, x]) => x !== undefined)
			.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`)
			.join(", ")}}`
	return JSON.stringify(v) ?? "null"
}

function block(v: unknown, indent: string, used: number, width: number): string {
	const flat = inline(v)
	if (!v || typeof v !== "object" || indent.length + used + flat.length <= width) return flat
	const inner = indent + "  "
	if (Array.isArray(v)) {
		if (!v.length) return "[]"
		return `[\n${v.map((x) => inner + block(x, inner, 0, width)).join(",\n")}\n${indent}]`
	}
	const entries = Object.entries(v).filter(([, x]) => x !== undefined)
	if (!entries.length) return "{}"
	const lines = entries.map(([k, x]) => {
		const key = `${JSON.stringify(k)}: `
		return inner + key + block(x, inner, key.length, width)
	})
	return `{\n${lines.join(",\n")}\n${indent}}`
}

/**
 * A Markdown file of `##` sections. `preamble` (a `#` title, an introduction) goes before the first section; the
 * build doesn't show it. Every section must survive being split again at `##` (see `splitsCleanly`).
 */
export function sectionsMarkdown(sections: readonly TeacherSection[], preamble = ""): string {
	const parts = sections.map((s) =>
		s.markdown ? `## ${s.heading}\n\n${s.markdown}` : `## ${s.heading}`,
	)
	if (preamble.trim()) parts.unshift(preamble.trim())
	return parts.join("\n\n") + "\n"
}

/** False when a section's Markdown has its own `##` heading (outside code), so it needs a file of its own. */
export function splitsCleanly(section: TeacherSection): boolean {
	let fence = false
	for (const line of section.markdown.split(/\r?\n/)) {
		if (line.startsWith("```")) fence = !fence
		if (!fence && line.startsWith("## ")) return false
	}
	return true
}

/** A repo path ("content/k2/printables/u01/a.pdf") as a path inside the level folder ("printables/u01/a.pdf"). */
export function inLevel(levelDir: string, repoPath: string): string {
	const prefix = levelDir.replace(/\/+$/, "") + "/"
	if (!repoPath.startsWith(prefix)) throw new Error(`${repoPath} is not inside ${levelDir}`)
	return repoPath.slice(prefix.length)
}

const nonEmpty = <T>(xs: readonly T[] | undefined): T[] | undefined =>
	xs && xs.length ? [...xs] : undefined

/** Source-only facts the course doesn't keep, to write back beside a lesson or check. */
export interface LessonExtras {
	items?: string[]
	/** The lesson's vocabulary as source writes it, with meanings; by default the course's words. */
	vocabulary?: VocabularySource[]
	/** Check id to the lesson ids it checks. */
	checkLessons?: Map<string, string[]>
}

/** A check item for source: as the course has it, plus the lessons it checks when known. */
export function checkSource(check: CheckItem, lessons?: readonly string[]): CheckSource {
	return lessons?.length ? { ...check, lessons: [...lessons] } : { ...check }
}

/**
 * A lesson's JSON file from the course's lesson. The fields the build fills in (level, unit, teacher's edition,
 * source, pre-K codes) are left out; empty lists are left out.
 */
export function lessonSource(
	lesson: CourseLesson,
	levelDir: string,
	extras: LessonExtras = {},
): LessonSource {
	const i = lesson.interactive
	if (i?.unsupported?.length)
		throw new Error(`${lesson.id} has unsupported screens; fix them before converting`)
	const out: LessonSource = {
		id: lesson.id,
		order: lesson.order,
		title: lesson.title,
		strand: lesson.strand,
		domain: lesson.domain,
		week: lesson.week,
		standards: [...lesson.standards],
		skills: lesson.skills ? [...lesson.skills] : undefined,
		items: nonEmpty(extras.items),
		foundations: nonEmpty(lesson.foundations),
		objective: lesson.objective,
		objectiveChild: lesson.objectiveChild,
		durationMin: lesson.durationMin,
		sessions: lesson.sessions,
		materials: nonEmpty(lesson.materials),
		manipulatives: nonEmpty(lesson.manipulatives),
		vocabulary: nonEmpty(extras.vocabulary ?? lesson.vocabulary),
		review: nonEmpty(lesson.review),
		prerequisites: nonEmpty(lesson.prerequisites),
		checks: nonEmpty(lesson.checks.map((c) => checkSource(c, extras.checkLessons?.get(c.id)))),
		printablePdfs: nonEmpty(lesson.printablePdfs.map((p) => inLevel(levelDir, p))),
		printableSpec: lesson.printableSpec,
		interactive: i && {
			screenMin: i.screenMin,
			offscreenMin: i.offscreenMin,
			parentIntro: i.parentIntro,
			screens: i.screens.map(typeFirst),
		},
	} as LessonSource
	return dropUndefined(out)
}

/** A unit's JSON file from the course's unit, with the guide entries the converter chose. */
export function unitSource(
	unit: CourseUnit,
	levelDir: string,
	guide: GuideEntry[],
	checkLessons?: Map<string, string[]>,
): UnitSource {
	return dropUndefined({
		id: unit.id,
		number: unit.number,
		title: unit.title,
		theme: unit.theme,
		weeks: unit.weeks && [...unit.weeks],
		lessons: unit.lessons.map((l) => l.id),
		guide,
		checks: nonEmpty(unit.checks.map((c) => checkSource(c, checkLessons?.get(c.id)))),
		manipulativePdfs: nonEmpty(unit.manipulativePdfs.map((p) => inLevel(levelDir, p))),
	} as UnitSource)
}

/** The level's JSON file from the course's level, with the guide entries the converter chose. */
export function levelSource(
	level: CourseLevel,
	guide: GuideEntry[],
	checkLessons?: Map<string, string[]>,
): LevelSource {
	return dropUndefined({
		id: level.id,
		name: level.name,
		ages: level.ages,
		summary: level.summary,
		guide,
		readiness: nonEmpty(level.readiness.map((c) => checkSource(c, checkLessons?.get(c.id)))),
	} as LevelSource)
}

/** A screen with its type first, the way a person reads it ("choose", then what to say and show). */
export function typeFirst<S extends { type: string }>(screen: S): S {
	const { type, ...rest } = screen
	return { type, ...rest } as S
}

function dropUndefined<T extends object>(o: T): T {
	return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

/** Files of one level in the canonical format, as paths inside the level folder to their text. */
export type LevelFiles = Map<string, string>

/**
 * A whole level in the canonical format, with simple defaults: `level.md`, and per unit `unit.md`, a file of its
 * own for any guide section that has `##` headings inside it, `activities.md`, and lessons named by their id.
 * Converters that keep a level's own file names (as K2's did) build the files themselves from the pieces above;
 * this one is what the round-trip test checks against the importer.
 */
export function levelFiles(level: CourseLevel, levelDir: string): LevelFiles {
	const files: LevelFiles = new Map()
	const guide = (dir: string, base: string, sections: readonly TeacherSection[]): GuideEntry[] => {
		const entries: GuideEntry[] = []
		let run: TeacherSection[] = []
		let n = 0
		const flush = () => {
			if (!run.length) return
			const name = n++ ? `${base}-${n}.md` : `${base}.md`
			files.set(dir + name, sectionsMarkdown(run))
			entries.push(name)
			run = []
		}
		sections.forEach((s, i) => {
			if (splitsCleanly(s)) return void run.push(s)
			flush()
			const name = `${base}-section-${i + 1}.md`
			files.set(dir + name, s.markdown + "\n")
			entries.push({ heading: s.heading, file: name })
		})
		flush()
		return entries
	}
	files.set("level.json", formatJson(levelSource(level, guide("", "level", level.guide))))
	for (const unit of level.units) {
		const dir = `units/${unit.id}/`
		files.set(
			dir + "unit.json",
			formatJson(unitSource(unit, levelDir, guide(dir, "unit", unit.guide))),
		)
		if (!unit.activities.every(splitsCleanly))
			throw new Error(`${unit.id} has an activity with ## headings inside it`)
		if (unit.activities.length) files.set(dir + "activities.md", sectionsMarkdown(unit.activities))
		for (const lesson of unit.lessons) {
			if (!lesson.teacherEdition.every(splitsCleanly))
				throw new Error(`${lesson.id} has a teacher's edition section with ## headings inside it`)
			const base = `${dir}lessons/${lesson.id}`
			const vocabulary = lesson.vocabulary.map((word): VocabularySource => {
				const known = unit.words?.find((w) => w.word.toLowerCase() === word.toLowerCase())
				return known ? { word, meaning: known.meaning } : word
			})
			files.set(base + ".json", formatJson(lessonSource(lesson, levelDir, { vocabulary })))
			files.set(base + ".md", sectionsMarkdown(lesson.teacherEdition, `# ${lesson.title}`))
		}
	}
	return files
}
