import type { CheckItem } from "@playhouse/curriculum"
import type { PracticeLevel } from "../course/practice"
import { checkKey, type Progress } from "../engine/progress"
import { itemNumber } from "./checkDays"

export const checkAnchor = (item: CheckItem) => "question-" + item.id

/** Resolve saved marks against this child's current course. A repeated check has one current result. */
export function checkPractice(level: PracticeLevel, progress: Progress) {
	const rows = []
	const last = new Map<string, number>()
	for (const [index, entry] of progress.entries.entries()) {
		if (entry.level === level.id && entry.source?.startsWith("check:"))
			last.set(entry.source.slice(6), index)
	}
	const group = (unit: number, week: number, items: readonly CheckItem[]) => {
		const path = [level.id, unit, week].filter(Boolean).join("/")
		const title =
			unit === 0
				? "Year-end check"
				: week === 0
					? "Unit " + unit + " check"
					: "Unit " + unit + ", week " + week
		return items.flatMap((item, index) => {
			const key = checkKey({ level: level.id, unit, week }, item.id)
			const status = progress.checks[key]
			if (status !== "not-yet" && status !== "emerging") return []
			return [
				{
					key,
					item,
					status,
					last: last.get(key) ?? -1,
					title: title + " · item " + (itemNumber(item.id) ?? index + 1),
					href: "#/check/" + path + "?at=" + checkAnchor(item),
				},
			]
		})
	}
	rows.push(...group(0, 0, level.readiness))
	for (const unit of level.units) {
		rows.push(...group(unit.number, 0, unit.assessment))
		for (const week of unit.weeks) rows.push(...group(unit.number, week.inUnit, week.checks))
	}
	return rows.sort((a, b) =>
		a.status === b.status ? b.last - a.last : a.status === "not-yet" ? -1 : 1,
	)
}
