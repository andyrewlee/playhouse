/**
 * Says on the level, unit and lesson pages when the family's own changes (course/family.ts, made by
 * the parent's agent) touch this level's guide, this unit or this lesson. The Changes page lists them
 * all.
 *
 *   FamilyNote(h, { lessonId: lesson.id, unitId: lesson.unitId })
 *   FamilyNote(h, { unitId: unit.id })
 *   FamilyNote(h, { levelId: level.id })
 */
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import type { FamilyEdits } from "@playhouse/curriculum"
import { FAMILY } from "../../course/family"
import { sx } from "../sx"

export interface FamilyNoteOptions {
	readonly lessonId?: string | undefined
	readonly unitId?: string | undefined
	readonly levelId?: string | undefined
	readonly family?: FamilyEdits | null
}

export const FamilyNote = <M>(
	h: Html.H<M>,
	{ lessonId, unitId, levelId, family = FAMILY }: FamilyNoteOptions,
) => {
	const lesson = lessonId ? family?.lessons[lessonId] : undefined
	const unit = unitId ? family?.units[unitId] : undefined
	const level = levelId ? family?.levels?.[levelId] : undefined
	if (!lesson && !unit && !level) return null
	const what = lesson
		? "This lesson is personalized"
		: unit
			? "This unit is personalized"
			: "This level's guide is personalized"
	const note = lesson?.note ?? unit?.note ?? level?.note
	return sx(h.p, "family-note", ps.small, ps.muted).children(
		`${what}${note ? `: ${note}` : "."} `,
		sx(h.a, undefined, ps.link).attr("href", "#/changes").children("See changes"),
	)
}
