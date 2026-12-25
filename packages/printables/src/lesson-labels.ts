/**
 * Draws the pictures and maps to label that go with the course's own lessons. A lesson asks for them in
 * `printableSpec.pages`, and its `printablePdfs` names the file, second after the practice page:
 *
 *   bun run --cwd packages/printables labels
 *
 * tests/label-page.test.ts draws them again and fails when a file is missing or out of date.
 */
import { Glob } from "bun"
import { LEVEL_NAMES, PrintableSpecSchema, type LevelId } from "@playhouse/curriculum"
import * as Schema from "effect/Schema"
import { join } from "node:path"
import { renderPages } from "./draw-pages"

const CONTENT = join(import.meta.dir, "..", "..", "..", "content")
/** The course's files keep one date, so drawing them again changes nothing. */
const MADE = new Date("2026-12-24T12:00:00Z")
/** A field no page knows is an error: left out quietly, it would be missing from the paper. */
const pagesOf = Schema.decodeUnknownSync(Schema.mutable(Schema.Array(PrintableSpecSchema)), {
	onExcessProperty: "error",
})

export interface LessonLabels {
	readonly id: string
	/** Where the PDF is kept. */
	readonly path: string
	/** Whether the lesson lists that file, after its practice page. */
	readonly listed: boolean
	readonly draw: () => Promise<Buffer>
}

export async function lessonLabels(): Promise<LessonLabels[]> {
	const out: LessonLabels[] = []
	for (const file of [...new Glob("g*/units/*/lessons/*.json").scanSync(CONTENT)].toSorted()) {
		const lesson = (await Bun.file(join(CONTENT, file)).json()) as {
			id: string
			title: string
			printablePdfs?: string[]
			printableSpec?: { pages?: unknown }
		}
		if (!lesson.printableSpec?.pages) continue
		const pages = pagesOf(lesson.printableSpec.pages)
		const level = file.split("/")[0] as LevelId
		const map = pages.every(
			(p) => p.kind === "label" && ["world-map", "us-regions"].includes(p.diagram),
		)
		const name = `printables/lessons/${lesson.id}-${map ? "map" : "picture"}-to-label.pdf`
		out.push({
			id: lesson.id,
			path: join(CONTENT, level, name),
			listed: (lesson.printablePdfs ?? []).indexOf(name) > 0,
			draw: () =>
				renderPages(level, `${LEVEL_NAMES[level]} · ${lesson.title}`, pages, { date: MADE }),
		})
	}
	return out
}

if (import.meta.main) {
	const all = await lessonLabels()
	for (const lesson of all) await Bun.write(lesson.path, await lesson.draw())
	console.log(`${all.length} lessons' pictures to label`)
}
