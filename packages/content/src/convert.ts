/**
 * `bun run --cwd packages/content convert <level>`: move one level to the canonical source format, once.
 * `bun run --cwd packages/content convert check <level>`: before writing a level's converter, carry the level as
 * its old importer reads it through the canonical format in memory, and print what doesn't come back the same.
 *
 * Each level's converter runs that level's old importer and writes the canonical files (see docs/content-format.md
 *). Afterwards, build and compare course.json with the one from before:
 *
 *   cp generated/course.json /tmp/before.json
 *   bun run convert <level> && bun run build
 *   bun run compare /tmp/before.json generated/course.json
 *
 * Once the level imports through import/canonical.ts, its converter and old importer are deleted.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { CourseLevel } from "@playhouse/curriculum"
import { ImportReport, REPO_ROOT } from "./index"
import { roundTrip } from "./canonical/roundtrip"
import type { Conversion } from "./convert/types"

/** Levels still in their old format: their importers, for `check`. */
const OLD_IMPORTERS: Record<
	string,
	(dir: string, repoRoot: string, report: ImportReport) => CourseLevel
> = {}
/**
 * Each level's one-time converter, while it is being moved (K2's, K1's and K3's were convert/k2.ts, convert/k1.ts and convert/k3.ts, in
 * git history).
 */
const CONVERTERS: Record<string, (repoRoot: string) => Conversion> = {}

if (process.argv[2] === "check") {
	const id = process.argv[3] ?? ""
	const importer = OLD_IMPORTERS[id]
	if (!importer) {
		console.error(`usage: convert check <level>, one of: ${Object.keys(OLD_IMPORTERS).join(", ")}`)
		process.exit(1)
	}
	// The level as its importer returns it, before the build adds pre-K codes and off-screen minutes.
	const level = importer(join(REPO_ROOT, "content", id), REPO_ROOT, new ImportReport())
	const { warnings, comparison } = roundTrip(level)
	for (const w of warnings) console.log("warning: " + w)
	console.log(`${id}: ${comparison.verdict}`)
	for (const d of comparison.differences.slice(0, 30)) console.log("  " + d)
	process.exit(comparison.verdict === "different" || warnings.length ? 1 : 0)
}

const level = process.argv[2] ?? ""
const convert = CONVERTERS[level]
if (!convert) {
	console.error(
		`usage: convert <level>, one of: ${Object.keys(CONVERTERS).join(", ") || "(none left)"}`,
	)
	process.exit(1)
}
const { write, remove } = convert(REPO_ROOT)
for (const [rel, text] of write) {
	const path = join(REPO_ROOT, rel)
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, text)
}
for (const rel of remove) rmSync(join(REPO_ROOT, rel))
console.log(`${level}: wrote ${write.size} files, removed ${remove.length}`)
