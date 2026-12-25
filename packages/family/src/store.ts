/**
 * Where one kid's changes to the course are kept, as the session needs it. The server keeps them in
 * the family's Durable Object (apps/server); tests keep them in memory.
 */
import {
	emptyFamily,
	type FamilyEdits,
	type LessonEdit,
	type LevelEdit,
	type UnitEdit,
} from "@playhouse/curriculum"

export type OwnerKind = "lesson" | "unit" | "level"
export type OwnerEdit = LessonEdit | UnitEdit | LevelEdit

/** A saved change, as it is listed. Beside the course's parts, what is kept about the kid and the family's pictures. */
export interface SavedChange {
	readonly at: string
	readonly kind: OwnerKind | "kid" | "picture"
	readonly id: string
	readonly summary: string
	/** Who made it: an agent's name, or null for the parent in the app. */
	readonly by: string | null
}

/** One saved change to the course: what it touched and what was there before, so it can be undone. */
export interface HistoryEntry extends SavedChange {
	readonly kind: OwnerKind
	/** The kid's edit to that lesson, unit or level before the change; null when there was none. */
	readonly before: OwnerEdit | null
}

export interface EditStore {
	readonly read: () => FamilyEdits
	/** Keeps the edit to one lesson, unit or level (null takes it away) and the change, together. */
	readonly save: (kind: OwnerKind, id: string, next: OwnerEdit | null, entry: HistoryEntry) => void
	/** The last changes, newest first. */
	readonly recent: (count: number) => ReadonlyArray<SavedChange>
	/** Puts back what the newest change replaced and forgets the change; null when there is none. */
	readonly undo: () => SavedChange | null
}

/** The edits with one lesson's, unit's or level's replaced, or taken away. */
export const withEdit = (
	edits: FamilyEdits,
	kind: OwnerKind,
	id: string,
	next: OwnerEdit | null,
): FamilyEdits => {
	const put = <A extends object>(map: Record<string, A> | undefined): Record<string, A> => {
		const { [id]: _gone, ...rest } = map ?? {}
		return next === null ? rest : { ...rest, [id]: next as A }
	}
	return kind === "lesson"
		? { ...edits, lessons: put(edits.lessons) }
		: kind === "unit"
			? { ...edits, units: put(edits.units) }
			: { ...edits, levels: put(edits.levels) }
}

export const memoryStore = (): EditStore => {
	let edits = emptyFamily()
	const history: Array<HistoryEntry> = []
	return {
		read: () => edits,
		save: (kind, id, next, entry) => {
			edits = withEdit(edits, kind, id, next)
			history.push(entry)
		},
		recent: (count) => history.slice(-count).reverse(),
		undo: () => {
			const last = history.pop()
			if (last === undefined) return null
			edits = withEdit(edits, last.kind, last.id, last.before)
			return last
		},
	}
}
