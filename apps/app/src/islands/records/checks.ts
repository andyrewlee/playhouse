/**
 * How a school year's checks went, for the printed School records: a row for each unit check with an
 * answer marked that year, and one for each subject of a year-end check. The latest answer counts.
 */
import {
	LEVEL_IDS,
	isDay,
	subjectOf,
	unitStrand,
	type CheckItem,
	type LevelId,
	type SubjectId,
} from "@playhouse/curriculum"
import { courseLevel } from "../../course/data"
import type { ProgressEntry, Status } from "../../engine/progress"
import { strandOfId } from "../../parent/year"

export interface CheckRow {
	readonly id: string
	readonly level: LevelId
	/** The unit's title, or null for the year-end check. */
	readonly unit: string | null
	readonly subject: SubjectId
	/** How many questions the check has in this subject, or zero if the full check is offline. */
	readonly of: number
	readonly counts: Readonly<Record<Status, number>>
}

const SOURCE = /^check:([a-z]\d)\/(\d+)\/0\/(.+)$/

/** What a question in a mixed check is about, from the first of its codes that says. */
const subjectOfItem = (item: Pick<CheckItem, "standards">): SubjectId => {
	for (const code of item.standards) {
		if (/^(RL|RI|RF|W|SL|L|RH|RST|WHST)\./.test(code)) return "english"
		if (/^(?:(?:K|\d)\.[A-Z]+\.|MP[1-8]$)/.test(code)) return "math"
		if (/^D\d\./.test(code)) return "history"
		if (/^(K|\d|MS)-(\d-)?[A-Z]/.test(code)) return "science"
	}
	return "other"
}

/** An assessment can be the only record of work in a school year. */
export const checkDates = (entries: readonly ProgressEntry[]) =>
	entries.flatMap((e) => (e.source && SOURCE.test(e.source) && isDay(e.date) ? [e.date] : []))

export function checkRows(
	entries: readonly ProgressEntry[],
	from: string,
	to: string,
): readonly CheckRow[] {
	// A question asked again later in the year replaces its first answer.
	const latest = new Map<string, ProgressEntry>()
	for (const e of entries) {
		if (e.date < from || e.date > to || !e.source || !SOURCE.test(e.source)) continue
		const before = latest.get(e.source)
		if (!before || `${before.date} ${before.at ?? ""}` <= `${e.date} ${e.at ?? ""}`)
			latest.set(e.source, e)
	}
	const places = new Set([...latest.keys()].map((s) => SOURCE.exec(s)!.slice(1, 3).join("/")))
	return [...places]
		.flatMap((place) => {
			const [id = "", number = ""] = place.split("/")
			const level = courseLevel(id)
			const unit = level?.units.find((u) => u.number === Number(number))
			if (!level || (number !== "0" && !unit)) return []
			// Other grades may only have their outlines loaded. A saved mark carries
			// its standards, so retain it without downloading years of lesson text.
			const full = unit ? unit.checks : level.readiness
			const prefix = `check:${place}/0/`
			const itemsHere = full.length
				? full
				: [...latest].flatMap(([source, entry]) =>
						source.startsWith(prefix)
							? [{ id: source.slice(prefix.length), standards: entry.standards ?? [] }]
							: [],
					)
			// Preschool units alternate English and math. The first lesson's subject
			// cannot stand for every question in the check.
			const mixed = unit && !unitStrand(unit)
			const groups = new Map<SubjectId, string[]>()
			for (const item of itemsHere) {
				const subject =
					unit && !mixed
						? subjectOf({ day: "", key: unit.id, minutes: 0 }, strandOfId)
						: subjectOfItem(item)
				groups.set(subject, [...(groups.get(subject) ?? []), item.id])
			}
			return [...groups].flatMap(([subject, items]) => {
				const counts = { "got-it": 0, emerging: 0, "not-yet": 0 }
				for (const item of items) {
					const status = latest.get(prefix + item)?.status
					if (status) counts[status] += 1
				}
				if (counts["got-it"] + counts.emerging + counts["not-yet"] === 0) return []
				const row: CheckRow = {
					id: `${place}/${subject}`,
					level: level.id,
					unit: unit?.title ?? null,
					subject,
					of: full.length ? items.length : 0,
					counts,
				}
				return [{ row, order: unit?.number ?? Number.MAX_SAFE_INTEGER }]
			})
		})
		.sort(
			(a, b) =>
				LEVEL_IDS.indexOf(a.row.level) - LEVEL_IDS.indexOf(b.row.level) || a.order - b.order,
		)
		.map(({ row }) => row)
}
