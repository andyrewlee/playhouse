/**
 * What the practice game pages (islands/course/Practice*.ts) share: their messages and events,
 * their styles, and the "3 of 5 checked, 2 got it" line for a set of check items.
 */
import type { CheckItem, LevelId } from "@playhouse/curriculum"
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { checkKey, type Progress } from "../../engine/progress"

export const PracticePageMessage = UiSchema.TaggedEnum({
	ClickedPage: { path: Schema.String },
})

export type PracticePageMessage = typeof PracticePageMessage.Type

/** Events for the host: open another page of the app. */
export const PracticePageEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

export const practice = stylex.create({
	/** The intro under the page title. */
	hero: { marginBottom: 8 },
	/** Today's week: words, then the buttons, wrapping on a phone. */
	today: {
		display: "flex",
		flexWrap: "wrap",
		gap: 14,
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 14,
		marginInline: 0,
		marginBottom: 26,
	},
	/** A week's heading beside its buttons. */
	weekHead: {
		display: "flex",
		flexWrap: "wrap",
		gap: 14,
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 8,
	},
	/** A game: its icon, what it is, then its buttons. */
	gameRow: { display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" },
	icon: { fontSize: "2rem", flexGrow: 0, flexShrink: 0, flexBasis: 48, textAlign: "center" },
	gameBody: { flexGrow: 1, flexShrink: 1, flexBasis: 220 },
	gameActions: { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" },
	tip: { display: "block", fontSize: "0.9rem", color: "var(--muted-foreground)" },
	played: { color: "var(--muted-foreground)", fontSize: "0.9rem" },
})

/** "3 of 5 checked, 2 got it" for a set of check items at one place. */
export function checkSummary(
	progress: Progress | undefined,
	level: LevelId,
	unit: number,
	week: number,
	items: ReadonlyArray<CheckItem>,
): string {
	if (items.length === 0) return ""
	const statuses = items.map((i) => progress?.checks[checkKey({ level, unit, week }, i.id)])
	const checked = statuses.filter(Boolean).length
	const got = statuses.filter((s) => s === "got-it").length
	if (checked === 0) return `${items.length} quick checks`
	return `${checked} of ${items.length} checked, ${got} got it`
}
