import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const content = join(import.meta.dir, "../../../content")
export const GRADES = ["g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const

interface Screen {
	readonly type: string
	readonly answer?: unknown
}

/** For each unit of a grade, the place of the right answer on every "choose" screen. */
export function screensOf(grade: string): Map<string, number[]> {
	const out = new Map<string, number[]>()
	const units = join(content, grade, "units")
	for (const unit of readdirSync(units)) {
		const lessons = join(units, unit, "lessons")
		for (const file of readdirSync(lessons).filter((f) => f.endsWith(".json"))) {
			const lesson = JSON.parse(readFileSync(join(lessons, file), "utf8")) as {
				readonly interactive?: { readonly screens?: readonly Screen[] }
			}
			for (const s of lesson.interactive?.screens ?? [])
				if (s.type === "choose" && typeof s.answer === "number")
					out.set(unit, [...(out.get(unit) ?? []), s.answer])
		}
	}
	return out
}
