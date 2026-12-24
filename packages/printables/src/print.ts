#!/usr/bin/env bun
/**
 * Everything a family prints, in one folder:
 *
 *   bun run print [--level k1|k2|k3|g1|g2|g3|g4|g5] [--profile learner.json] [--out dir] [--course course.json] [--family file|--no-family]
 *
 * The family's own changes (personal/family.local.json, or PLAYHOUSE_FAMILY_FILE, or --family) are
 * laid over the course first, and their own worksheets and manipulatives are drawn into the student
 * pages (family.ts). --no-family prints the course as it is.
 *
 * For each level, into <out>/<level>/ (default packages/printables/out/print):
 *   <unit-id>-student-pages.pdf     the level team's student pages for the unit, merged in lesson order
 *   <unit-id>-teachers-edition.pdf  the unit's teacher's edition, from the course, with each lesson's
 *                                   Questions to ask in a box and a one-page Questions to ask card for the unit
 *   <level>-teachers-guide.pdf      the level guide: guide sections, Common Core coverage, readiness, and
 *                                   every lesson's Questions to ask, unit by unit
 *   <level>-practice-pages.pdf      paper versions of the newer screens (missing numbers, double ten frame, two-color
 *                                   counters, and the computing screens: arrow cards and grids, find the wrong step,
 *                                   sorting mats, finish the line), when used
 *   <level>-flashcards.pdf, <level>-progress-checklist.pdf   cards (with the computing lessons' words) and the
 *                                   skills checklist, filled from the course
 * Levels with no units yet still get a guide (and the generator's pages), so the run never fails
 * on an empty level. A grade level (g1 to g5) that isn't in the course yet is left out of a full run, and
 * `--level g1` on such a course prints nothing and says why. PLAYHOUSE_PROFILE, PLAYHOUSE_OUT and PLAYHOUSE_COURSE stand in for the flags; course.json and the profile are
 * decoded with their schemas first, so a bad file stops the run with one plain message.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import {
	isElementary,
	isLevelId,
	LEVEL_IDS,
	type Course,
	type LearnerProfile,
	type LevelId,
} from "@playhouse/curriculum"
import {
	FamilyFileError,
	PrintablesConfig,
	fromEnv,
	loadCourseEffect,
	loadProfileEffect,
	parseWith,
	render,
	cliErrors,
} from "./program"
import { bundleUnit, studentPagesName } from "./bundle"
import {
	courseComputingWords,
	courseMilestones,
	coursePath,
	courseSightWords,
	levelGuidePath,
	loadCourse,
	renderCourseLevelGuide,
	renderCourseTeachersEdition,
	teachersEditionPath,
} from "./course"
import { fillPlaceholders } from "./markdown"
import { renderChecklist, renderLevelFlashcards, type LevelSheet } from "./pack"
import { practicePagesPath, renderPracticePages } from "./practice"
import { familyFilePath, readFamilyFile, withFamily } from "./family"

export interface PrintArgs {
	level?: LevelId
	profile?: string
	out: string
	course: string
	help: boolean
	family?: string | false
}

const USAGE = `Usage: bun run print [--level ${LEVEL_IDS.join("|")}] [--profile learner.json] [--out dir] [--course course.json] [--family file|--no-family]`

export function parsePrintArgs(argv: string[]): PrintArgs {
	const a: PrintArgs = {
		out: resolve(import.meta.dir, "..", "out", "print"),
		course: coursePath(),
		help: false,
	}
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!
		const [flag, inline] = arg.includes("=")
			? [arg.slice(0, arg.indexOf("=")), arg.slice(arg.indexOf("=") + 1)]
			: [arg, undefined]
		const value = () => {
			const v = inline ?? argv[++i]
			if (v === undefined) throw new Error(`${flag} needs a value`)
			return v
		}
		switch (flag) {
			case "--level": {
				const v = value().toLowerCase()
				if (!isLevelId(v))
					throw new Error(`Unknown level "${v}". Use one of ${LEVEL_IDS.join(", ")}.`)
				a.level = v
				break
			}
			case "--profile":
				a.profile = resolve(value())
				break
			case "--out":
				a.out = resolve(value())
				break
			case "--course":
				a.course = resolve(value())
				break
			case "--family":
				a.family = resolve(value())
				break
			case "--no-family":
				a.family = false
				break
			case "-h":
			case "--help":
				a.help = true
				break
			default:
				throw new Error(`Unknown option ${arg}`)
		}
	}
	return a
}

export interface PrintSummary {
	files: string[]
	warnings: string[]
}

/** Write every print file for the course into `out`. Pass `loaded` to skip reading args.course (the CLI decodes it first). */
export async function printCourse(
	args: PrintArgs,
	profile?: LearnerProfile,
	repoRoot?: string,
	loaded?: Course,
): Promise<PrintSummary> {
	const course = loaded ?? loadCourse(args.course)
	const files: string[] = []
	const warnings: string[] = []
	const write = (p: string, data: Buffer) => {
		writeFileSync(p, data)
		files.push(p)
		console.log(`  wrote ${p}`)
	}
	const inCourse = (id: LevelId) => course.levels.some((l) => l.id === id)
	// K1 to K3 always print (the generator's pages when the course lacks them); a grade level only once it has content.
	const asked: LevelId[] = args.level ? [args.level] : [...LEVEL_IDS]
	const ids = asked.filter((id) => !isElementary(id) || inCourse(id))
	if (!course.levels.length)
		warnings.push(
			`No course found at ${args.course}; run the content build first. Only the generator's pages were written.`,
		)
	else if (args.level && !ids.length)
		warnings.push(
			`${args.level.toUpperCase()} has no content in the course yet (no content/${args.level}/level.json), so nothing was printed for it.`,
		)
	for (const id of ids) {
		const level = course.levels.find((l) => l.id === id)
		const dir = join(args.out, id)
		mkdirSync(dir, { recursive: true })
		if (!level) continue
		console.log(
			`${id.toUpperCase()} ${level.name}: ${level.units.length} unit${level.units.length === 1 ? "" : "s"}`,
		)
		for (const unit of level.units) {
			const bundleFile = join(dir, studentPagesName(unit))
			const b = await bundleUnit(level, unit, bundleFile, repoRoot, profile)
			if (b.path) {
				files.push(b.path)
				console.log(`  wrote ${b.path} (${b.pages} pages)`)
			}
			for (const m of b.missing) warnings.push(`${unit.id}: student page not found: ${m}`)
			for (const m of b.unreadable)
				warnings.push(
					m.startsWith("drawn:")
						? `${unit.id}: the family's pages for ${m.slice(6)} couldn't be drawn`
						: `${unit.id}: not a readable PDF: ${m}`,
				)
			const pagesOf = new Map(b.parts.map((p) => [p.source, { start: p.start, end: p.end }]))
			write(
				join(dir, teachersEditionPath(unit)),
				await renderCourseTeachersEdition(level, unit, {
					profile,
					pagesOf,
					bundleName: b.path ? studentPagesName(unit) : undefined,
					repoRoot,
				}),
			)
		}
		write(
			join(dir, levelGuidePath(level)),
			await renderCourseLevelGuide(level, { profile, repoRoot }),
		)
		const practice = await renderPracticePages(level, profile)
		if (practice) write(join(dir, practicePagesPath(level)), practice)
	}
	// The level-wide flashcards and progress checklist, filled from the course (a level not in it yet gets the
	// generator's cards and an empty checklist).
	for (const id of ids) {
		const level = course.levels.find((l) => l.id === id)
		const dir = join(args.out, id)
		mkdirSync(dir, { recursive: true })
		const sheet: LevelSheet = {
			id,
			name: level?.name || id.toUpperCase(),
			summary: level ? fillPlaceholders(level.summary, profile?.name) : "",
			milestones: level ? courseMilestones(level, profile?.name) : [],
		}
		write(
			join(dir, `${id}-flashcards.pdf`),
			await renderLevelFlashcards(
				sheet,
				profile,
				level ? courseSightWords(level) : [],
				level ? courseComputingWords(level) : [],
			),
		)
		write(join(dir, `${id}-progress-checklist.pdf`), await renderChecklist(sheet, profile))
	}
	return { files, warnings }
}

/** `bun run print`: flags, then PLAYHOUSE_PROFILE / PLAYHOUSE_OUT / PLAYHOUSE_COURSE from the environment, then the defaults. */
export const printProgram = (argv: string[]) =>
	Effect.gen(function* () {
		const args = yield* parseWith(parsePrintArgs, argv)
		if (args.help) return yield* Console.log(USAGE)
		const env = yield* PrintablesConfig
		const has = (flag: string) => argv.some((a) => a === flag || a.startsWith(`${flag}=`))
		if (!has("--out") && fromEnv(env.out)) args.out = resolve(fromEnv(env.out)!)
		if (!has("--course") && fromEnv(env.course)) args.course = resolve(fromEnv(env.course)!)
		const profilePath = args.profile ?? fromEnv(env.profile)
		const profile = profilePath ? yield* loadProfileEffect(resolve(profilePath)) : undefined
		const base = yield* loadCourseEffect(args.course)
		const familyPath = args.family === false ? null : (args.family ?? familyFilePath())
		const family = familyPath
			? yield* Effect.try({
					try: () => readFamilyFile(familyPath),
					catch: (e) =>
						new FamilyFileError({
							path: familyPath,
							message: e instanceof Error ? e.message : String(e),
						}),
				})
			: null
		if (family) yield* Console.log(`Printing with your family's changes from ${familyPath}`)
		const course = withFamily(base, family)
		const { files, warnings } = yield* render(() => printCourse(args, profile, undefined, course))
		if (warnings.length) {
			yield* Console.log(`\n${warnings.length} warning${warnings.length === 1 ? "" : "s"}:`)
			for (const w of warnings.slice(0, 40)) yield* Console.log(`  ${w}`)
			if (warnings.length > 40) yield* Console.log(`  ... and ${warnings.length - 40} more`)
		}
		yield* Console.log(`Done: ${files.length} course PDFs in ${args.out}`)
	}).pipe(cliErrors(USAGE))

if (import.meta.main)
	BunRuntime.runMain(printProgram(process.argv.slice(2)).pipe(Effect.provide(BunServices.layer)))
