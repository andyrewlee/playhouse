/**
 * Puts together the files the server reads for itself (apps/server/src/CourseFiles.ts): the course
 * as the content build wrote it, the screen types an agent reads, and the worksheets' fonts.
 */
import { cp, mkdir, readdir, rm } from "node:fs/promises"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const out = join(root, "apps/server/dist")
const course = join(root, "packages/content/generated/app")
const fonts = join(root, "packages/printables/assets/fonts")

await rm(out, { recursive: true, force: true })
await mkdir(join(out, "fonts"), { recursive: true })
for (const name of await readdir(course))
	if (/^(?:outline|(?:level|together)-\w+)\.json$/u.test(name))
		await cp(join(course, name), join(out, name))
for (const name of await readdir(fonts)) await cp(join(fonts, name), join(out, "fonts", name))
// the course's worksheet pages as written, a file for each unit: only agents read them
await mkdir(join(out, "pages"))
const whole = (await Bun.file(join(root, "packages/content/generated/course.json")).json()) as {
	levels: { units: { id: string; lessons: { id: string; printableSpec?: unknown }[] }[] }[]
}
for (const unit of whole.levels.flatMap((level) => level.units))
	await Bun.write(
		join(out, "pages", `${unit.id}.json`),
		JSON.stringify(
			Object.fromEntries(unit.lessons.map((lesson) => [lesson.id, lesson.printableSpec])),
		),
	)
await cp(join(root, "docs/screen-types.md"), join(out, "screen-types.md"))
console.log(`server files: ${(await readdir(out)).length} in ${out}`)
