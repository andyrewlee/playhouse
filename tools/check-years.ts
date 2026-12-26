/**
 * bun run build && bun tools/check-years.ts
 * A continuous school record, then each grade with every starting weekday,
 * a midyear break and each possible regular day off. No family data is used.
 */
import { childTracks } from "../packages/curriculum/src/school"
import { cleanLog, type LogEntry } from "../packages/curriculum/src/log"
import { minutesOf, nextSchoolDay, planDay, YEAR_DAYS } from "../packages/curriculum/src/year"
import type { Course } from "../packages/curriculum/src"
import outline from "../packages/content/generated/app/outline.json"

const levels = (outline as unknown as Course).levels
const dayOfWeek = (day: string) => new Date(day).getUTCDay()

function teach(
	level: Course["levels"][number],
	start: string,
	off: number,
	log: LogEntry[],
	taught: Set<string>,
) {
	const tracks = childTracks(level, {})
	const left = new Set(tracks.flatMap((t) => t.steps.map((s) => s.key)))
	const lessons = new Map(level.units.flatMap((u) => u.lessons.map((m) => [m.id, m] as const)))
	let day = start
	const problem = (what: string) =>
		new Error(`${level.name}, started ${start}, off ${off}, on ${day} — ${what}`)
	for (let n = 0; n < YEAR_DAYS; n++) {
		if (n === 87 && off >= 0) for (let j = 0; j < 7; j++) day = nextSchoolDay(day)
		if (dayOfWeek(day) === off) day = nextSchoolDay(day)
		const plan = planDay({ level: level.id, tracks, log, today: day })
		const today = new Set<string>()
		for (const b of plan.blocks) {
			if (b.done || today.has(b.key)) throw problem("repeated block " + b.key)
			today.add(b.key)
			log.push({ day, key: b.key, minutes: minutesOf(b), at: day + "T15:00:00.000Z" })
			if (b.kind !== "step") continue
			if (!left.delete(b.key)) throw problem("repeated session " + b.key)
			const { lessonId, session, sessions } = b.step
			if (!lessonId) continue
			for (const pre of lessons.get(lessonId)!.prerequisites)
				if ((off < 0 || lessons.has(pre)) && !taught.has(pre))
					throw problem(lessonId + " before " + pre)
			if (session === sessions) taught.add(lessonId)
		}
		day = nextSchoolDay(day)
	}
	if (left.size) throw problem("missing " + [...left].join(", "))
}

const log: LogEntry[] = []
const taught = new Set<string>()
for (const [i, level] of levels.entries()) {
	let start = `${2027 + i}-01-01`
	while (dayOfWeek(start) !== 1) start = nextSchoolDay(start)
	teach(level, start, -1, log, taught)
}
if (cleanLog(log).length !== log.length)
	throw new Error("Lost entries in the combined school record")
console.log(`${taught.size} lessons, ${log.length} entries in one school record`)
for (const level of levels) {
	for (let off = 0; off <= 5; off++)
		for (let first = 4; first <= 8; first++) teach(level, `2027-01-0${first}`, off, [], new Set())
	console.log(level.name, "passed all 30 calendars")
}
