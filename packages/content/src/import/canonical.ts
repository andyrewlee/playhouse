/**
 * The canonical importer: reads one level written in the canonical source format (docs/content-format.md) and
 * returns its CourseLevel. It knows nothing about any particular level: the level's id, name and folders all come
 * from the files.
 *
 *   content/<level>/level.json                      LevelSourceSchema
 *   content/<level>/units/<unit folder>/unit.json   UnitSourceSchema
 *   content/<level>/units/<unit folder>/*.md        the unit guide, the Markdown files unit.json names
 *   content/<level>/units/<unit folder>/activities.md
 *   content/<level>/units/<unit folder>/lessons/<lesson file>.json   LessonSourceSchema
 *   content/<level>/units/<unit folder>/lessons/<lesson file>.md     its teacher's edition
 *
 * Like every importer it never throws on bad source: a file that doesn't match its schema is skipped with a warning
 * naming the file and the field, and a screen that doesn't match is dropped (kept under `unsupported`) while the
 * rest of its lesson still imports. The build's tests fail on any warning.
 *
 * The build output keeps a fixed field order for the level, unit, lesson and interactive objects, and keeps the
 * source's own order inside what the source writes whole (checks, screens, the printable spec).
 */
import { basename, join } from "node:path"
import type {
	CheckItem,
	CourseLesson,
	CourseLevel,
	CourseUnit,
	InteractiveLesson,
	Screen,
	TeacherSection,
	UnitWord,
} from "@playhouse/curriculum"
import { ScreenSchema } from "@playhouse/curriculum/schema"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import {
	LessonShellSchema,
	LevelSourceSchema,
	SOURCE_PARSE,
	UnitSourceSchema,
	type CheckSource,
	type GuideEntry,
	type VocabularySource,
} from "../canonical/schema"
import { diskFiles, type ContentFiles } from "../lib/files"
import { splitSections } from "../lib/markdown"
import { screenProblems } from "../lib/screens"
import { repoPath, type ImportReport } from "../lib/util"

interface Ctx {
	/** content/<level>, absolute. */
	dir: string
	repoRoot: string
	report: ImportReport
	files: ContentFiles
	/** "k2: " and so on, for warnings. */
	tag: string
	/** Check id to the lesson ids its source names. */
	lessonRefs: Map<string, readonly string[]>
}

/** True when `dir` holds a level in the canonical format (it has a level.json). */
export function isCanonicalLevel(dir: string, files: ContentFiles = diskFiles): boolean {
	return files.exists(join(dir, "level.json"))
}

/** Import the canonical level in `dir`. Returns undefined, with a warning, when its level.json is missing or wrong. */
export function importCanonical(
	dir: string,
	repoRoot: string,
	report: ImportReport,
	files: ContentFiles = diskFiles,
): CourseLevel | undefined {
	const ctx: Ctx = {
		dir,
		repoRoot,
		report,
		files,
		tag: `${basename(dir)}: `,
		lessonRefs: new Map(),
	}
	const src = readJson(ctx, join(dir, "level.json"), LevelSourceSchema)
	if (!src) return undefined
	ctx.tag = `${src.id}: `

	const level: CourseLevel = {
		id: src.id,
		name: src.name,
		ages: src.ages,
		summary: src.summary,
		guide: readGuide(ctx, dir, src.guide),
		units: [],
		readiness: toChecks(ctx, src.readiness),
	}

	const unitsDir = join(dir, "units")
	for (const name of files.list(unitsDir)) {
		const unitDir = join(unitsDir, name)
		if (!files.isDirectory(unitDir)) continue
		const unit = readUnit(ctx, unitDir, src.id)
		if (unit) level.units.push(unit)
	}
	level.units.sort((a, b) => a.number - b.number)
	if (!level.units.length) warn(ctx, `${repoPath(repoRoot, unitsDir)} has no units`)
	checkUniqueIds(ctx, level)
	checkLessonRefs(ctx, level)
	return level
}

// ---------------------------------------------------------------- units

function readUnit(ctx: Ctx, unitDir: string, levelId: CourseLevel["id"]): CourseUnit | undefined {
	const src = readJson(ctx, join(unitDir, "unit.json"), UnitSourceSchema)
	if (!src) return undefined
	const unit: CourseUnit = {
		id: src.id,
		level: levelId,
		number: src.number,
		title: src.title,
		guide: readGuide(ctx, unitDir, src.guide),
		activities: readSectionsIfAny(ctx, join(unitDir, "activities.md")),
		checks: toChecks(ctx, src.checks),
		manipulativePdfs: levelFiles(ctx, src.manipulativePdfs, `${src.id} manipulative`),
		lessons: [],
	}
	if (src.theme !== undefined) unit.theme = src.theme
	if (src.weeks !== undefined) unit.weeks = src.weeks

	// Every lesson file in lessons/, then in the order unit.json lists them.
	const lessonsDir = join(unitDir, "lessons")
	const byId = new Map<string, CourseLesson>()
	const meanings = new Map<string, readonly VocabularySource[]>()
	const names = ctx.files.list(lessonsDir)
	for (const name of names.filter((n) => n.endsWith(".json"))) {
		const lesson = readLesson(ctx, join(lessonsDir, name), unit, meanings)
		if (!lesson) continue
		if (byId.has(lesson.id))
			warn(ctx, `lesson ${lesson.id} is in two files in ${repoPath(ctx.repoRoot, lessonsDir)}`)
		else byId.set(lesson.id, lesson)
	}
	for (const name of names)
		if (name.endsWith(".md") && !names.includes(name.replace(/\.md$/, ".json")))
			warn(
				ctx,
				`${repoPath(ctx.repoRoot, join(lessonsDir, name))} has no .json file beside it, so it is not a lesson`,
			)
	for (const id of src.lessons) {
		const lesson = byId.get(id)
		if (!lesson)
			warn(
				ctx,
				`${src.id} lists lesson ${id}, but no file in ${repoPath(ctx.repoRoot, lessonsDir)} holds it`,
			)
		else {
			unit.lessons.push(lesson)
			byId.delete(id)
		}
	}
	for (const lesson of byId.values()) {
		warn(ctx, `${lesson.source} is not in ${src.id}'s lessons list in unit.json; it runs last`)
		unit.lessons.push(lesson)
	}
	if (!unit.lessons.length) warn(ctx, `${src.id} has no lessons`)
	const words = unitWords(unit.lessons, meanings)
	if (words.length > 0) unit.words = words
	for (const lesson of unit.lessons) {
		const own = ownWords(meanings.get(lesson.id) ?? [], words)
		if (own.length > 0) lesson.words = own
	}
	return unit
}

// ---------------------------------------------------------------- lessons

/** The words that have a meaning, each once, in the order they are taught: the first meaning given is the one kept. */
function unitWords(
	lessons: readonly CourseLesson[],
	meanings: ReadonlyMap<string, readonly VocabularySource[]>,
): UnitWord[] {
	const words = new Map<string, { word: string; meaning?: string }>()
	for (const l of lessons)
		for (const v of meanings.get(l.id) ?? []) {
			const { word, meaning } = typeof v === "string" ? { word: v, meaning: undefined } : v
			const known = words.get(word.toLowerCase()) ?? { word }
			if (known.meaning === undefined && meaning !== undefined) known.meaning = meaning
			words.set(word.toLowerCase(), known)
		}
	return [...words.values()].flatMap(({ word, meaning }) =>
		meaning === undefined ? [] : [{ word, meaning }],
	)
}

/** The meanings a lesson gives that aren't the ones its unit keeps. */
function ownWords(given: readonly VocabularySource[], unit: readonly UnitWord[]): UnitWord[] {
	return given.flatMap((v) => {
		if (typeof v === "string") return []
		const kept = unit.find((each) => each.word.toLowerCase() === v.word.toLowerCase())
		return kept?.meaning === v.meaning ? [] : [{ word: v.word, meaning: v.meaning }]
	})
}

function readLesson(
	ctx: Ctx,
	file: string,
	unit: CourseUnit,
	meanings: Map<string, readonly VocabularySource[]>,
): CourseLesson | undefined {
	const src = readJson(ctx, file, LessonShellSchema)
	if (!src) return undefined
	meanings.set(src.id, src.vocabulary ?? [])
	const where = repoPath(ctx.repoRoot, file)
	if (!basename(file).startsWith(src.id))
		warn(ctx, `${where} holds lesson ${src.id}; its file name should start with that id`)
	if (!src.standards.length) warn(ctx, `${src.id} has no standards`)

	const mdFile = file.replace(/\.json$/, ".md")
	let teacherEdition: TeacherSection[] = []
	if (ctx.files.exists(mdFile)) {
		const text = ctx.files.readText(mdFile)
		teacherEdition = sections(text)
		const h1 = /^# (.+)$/m.exec(preamble(text))?.[1]?.trim()
		if (h1 !== undefined && h1 !== src.title)
			warn(
				ctx,
				`${repoPath(ctx.repoRoot, mdFile)} is headed "${h1}" but the lesson's title is "${src.title}"`,
			)
	}
	if (!teacherEdition.length)
		warn(
			ctx,
			`${src.id} has no teacher's edition (## sections in ${repoPath(ctx.repoRoot, mdFile)})`,
		)

	const lesson: CourseLesson = {
		id: src.id,
		level: unit.level,
		unitId: unit.id,
		order: src.order,
		title: src.title,
		strand: src.strand,
		standards: src.standards,
		foundations: src.foundations ?? [],
		...(src.skills ? { skills: src.skills } : {}),
		objective: src.objective,
		durationMin: src.durationMin,
		materials: src.materials ?? [],
		manipulatives: src.manipulatives ?? [],
		vocabulary: (src.vocabulary ?? []).map((v) => (typeof v === "string" ? v : v.word)),
		review: src.review ?? [],
		prerequisites: src.prerequisites ?? [],
		teacherEdition,
		printablePdfs: levelFiles(ctx, src.printablePdfs, `${src.id} printable`),
		checks: toChecks(ctx, src.checks),
		source: repoPath(ctx.repoRoot, ctx.files.exists(mdFile) ? mdFile : file),
	}
	if (src.domain !== undefined) lesson.domain = src.domain
	if (src.objectiveChild !== undefined) lesson.objectiveChild = src.objectiveChild
	if (src.sessions !== undefined) lesson.sessions = src.sessions
	if (src.week !== undefined) lesson.week = src.week
	if (src.printableSpec !== undefined) lesson.printableSpec = src.printableSpec
	if (src.interactive) lesson.interactive = readInteractive(ctx, src.interactive, src.id)
	return lesson
}

function readInteractive(
	ctx: Ctx,
	src: typeof LessonShellSchema.Type.interactive & {},
	id: string,
): InteractiveLesson {
	const out: InteractiveLesson = { screens: [] }
	src.screens.forEach((raw, i) => {
		const type =
			typeof (raw as { type?: unknown } | null)?.type === "string"
				? String((raw as { type: string }).type)
				: ""
		const decoded = Schema.decodeUnknownResult(ScreenSchema, SOURCE_PARSE)(raw)
		const problems = Result.isSuccess(decoded)
			? screenProblems(decoded.success)
			: [firstLine(decoded.failure.message)]
		if (Result.isSuccess(decoded) && !problems.length) {
			// The decoded screen: its fields in the model's order, whatever order the source writes them in.
			out.screens.push(decoded.success as Screen)
			return
		}
		;(out.unsupported ??= []).push({ type: type || "(none)", raw })
		warn(ctx, `${id} screen ${i + 1} (${type || "no type"}) dropped: ${problems.join("; ")}`)
	})
	if (src.screenMin !== undefined) out.screenMin = src.screenMin
	if (src.offscreenMin !== undefined) out.offscreenMin = src.offscreenMin
	if (src.parentIntro !== undefined) out.parentIntro = src.parentIntro
	return out
}

// ---------------------------------------------------------------- files

/**
 * Read and check one JSON file. Returns the parsed value itself (so fields keep the order they are written in)
 * once the schema has accepted it, or undefined with a warning.
 */
function readJson<S extends Schema.Top & { readonly DecodingServices: never }>(
	ctx: Ctx,
	file: string,
	schema: S,
): S["Type"] | undefined {
	const where = repoPath(ctx.repoRoot, file)
	if (!ctx.files.exists(file)) {
		warn(ctx, `missing ${where}`)
		return undefined
	}
	let raw: unknown
	try {
		raw = JSON.parse(ctx.files.readText(file))
	} catch (e) {
		warn(ctx, `${where} is not valid JSON: ${(e as Error).message}`)
		return undefined
	}
	const decoded = Schema.decodeUnknownResult(schema as never, SOURCE_PARSE)(raw)
	if (Result.isFailure(decoded)) {
		warn(
			ctx,
			`${where} does not match the format: ${(decoded.failure as Error).message.replace(/\s*\n\s*/g, " ")}`,
		)
		return undefined
	}
	return raw as S["Type"]
}

/** The guide: each entry is a Markdown file split at `##`, or one whole file under a heading. */
function readGuide(ctx: Ctx, dir: string, entries: readonly GuideEntry[]): TeacherSection[] {
	const out: TeacherSection[] = []
	for (const entry of entries) {
		const file = join(dir, typeof entry === "string" ? entry : entry.file)
		if (!ctx.files.exists(file)) {
			warn(ctx, `missing ${repoPath(ctx.repoRoot, file)}`)
			continue
		}
		const text = ctx.files.readText(file)
		if (typeof entry === "string") out.push(...sections(text))
		else out.push({ heading: entry.heading, markdown: entry.nest ? nested(text) : text.trim() })
	}
	return out
}

function readSectionsIfAny(ctx: Ctx, file: string): TeacherSection[] {
	return ctx.files.exists(file) ? sections(ctx.files.readText(file)) : []
}

/**
 * A file's `##` sections. A heading may end with an anchor, `## Book Nest Picnic {#k1-act-u01-01}`, which other
 * files can refer to; the anchor is not part of the heading the course shows.
 */
function sections(markdown: string): TeacherSection[] {
	return splitSections(markdown).map((s) => ({ ...s, heading: s.heading.replace(ANCHOR, "") }))
}
const ANCHOR = /\s*\{#[a-z0-9]+(?:-[a-z0-9]+)*\}$/

/** A whole document inside one section: without its `#` title line, every heading one level down. */
function nested(markdown: string): string {
	let fence = false
	return markdown
		.replace(/^\s*# [^\n]*\n/, "")
		.trim()
		.split("\n")
		.map((line) => {
			if (line.startsWith("```")) fence = !fence
			return !fence && /^#{1,5} /.test(line) ? "#" + line : line
		})
		.join("\n")
}

/** Paths inside the level's folder, as repo paths; a missing file is left out with a warning. */
function levelFiles(ctx: Ctx, paths: readonly string[] | undefined, what: string): string[] {
	const out: string[] = []
	for (const p of paths ?? []) {
		const abs = join(ctx.dir, p)
		if (ctx.files.exists(abs)) out.push(repoPath(ctx.repoRoot, abs))
		else warn(ctx, `${what} ${repoPath(ctx.repoRoot, abs)} does not exist`)
	}
	return out
}

/** The course's check items: as written, less the source-only `lessons`. */
function toChecks(ctx: Ctx, checks: readonly CheckSource[] | undefined): CheckItem[] {
	return (checks ?? []).map(({ lessons, ...item }) => {
		if (lessons) ctx.lessonRefs.set(item.id, lessons)
		return item
	})
}

/** Every lesson id a source check names in `lessons` must be a lesson of this level. */
function checkLessonRefs(ctx: Ctx, level: CourseLevel): void {
	const ids = new Set(level.units.flatMap((u) => u.lessons.map((l) => l.id)))
	for (const [check, lessons] of ctx.lessonRefs)
		for (const id of lessons)
			if (!ids.has(id)) warn(ctx, `check ${check} names lesson ${id}, which is not in ${level.id}`)
}

function checkUniqueIds(ctx: Ctx, level: CourseLevel): void {
	const seen = new Set<string>()
	const see = (id: string) => {
		if (seen.has(id)) warn(ctx, `id ${id} is used more than once`)
		seen.add(id)
	}
	const checks = (cs: CheckItem[]) => cs.forEach((c) => see(c.id))
	for (const u of level.units) {
		see(u.id)
		checks(u.checks)
		for (const l of u.lessons) {
			see(l.id)
			checks(l.checks)
		}
	}
	checks(level.readiness)
}

function warn(ctx: Ctx, message: string): void {
	ctx.report.warn(ctx.tag + message)
}

/** The text before the first `##` heading: a `#` title and any introduction, which the build doesn't show. */
export function preamble(markdown: string): string {
	const lines = markdown.split(/\r?\n/)
	const first = lines.findIndex((l) => l.startsWith("## "))
	return (first === -1 ? lines : lines.slice(0, first)).join("\n")
}

function firstLine(s: string): string {
	return s.replace(/\s*\n\s*/g, " ")
}
