/**
 * `bun run --cwd packages/content compare <before.json> <after.json> [level] [--ignore <key>]`: is the course the
 * same?
 *
 * Prints "identical" when the two files are the same byte for byte apart from generatedAt, "same content" when they
 * differ only in the order of object keys, and otherwise the first differences, as JSON paths. With a level id
 * ("k2"), compares only that level. `--ignore source` leaves every `source` key out of the comparison, for a
 * conversion that moves the lesson files on purpose. Exits 1 on any difference in content.
 */
import { readFileSync } from "node:fs"
import type { Course } from "@playhouse/curriculum"
import { courseDifferences } from "./lib/compare"

const args = process.argv.slice(2)
const ignore: string[] = []
for (let i = args.indexOf("--ignore"); i !== -1; i = args.indexOf("--ignore"))
	ignore.push(...args.splice(i, 2).slice(1))
const [beforePath, afterPath, levelId] = args
if (!beforePath || !afterPath) {
	console.error("usage: compare <before.json> <after.json> [level] [--ignore <key>]")
	process.exit(1)
}
const load = (p: string) => JSON.parse(readFileSync(p, "utf8")) as Course
const result = courseDifferences(load(beforePath), load(afterPath), levelId, ignore)
console.log(result.verdict)
for (const d of result.differences.slice(0, 20)) console.log("  " + d)
process.exit(result.verdict === "different" ? 1 : 0)
