/**
 * Small view functions the Standards and Skill map pages share: a folding card for one domain or
 * unit, a status badge, a lesson link and the "Extra: any time" mark. uicontext has no disclosure
 * card, so the fold is the browser's own <details>, which is keyboard-ready with no script.
 */
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Badge } from "@playhouse/uicontext/Badge"
import type { Tone } from "@playhouse/uicontext/variants"
import * as stylex from "@stylexjs/stylex"
import { ps } from "../../components/parentStyles"
import { fillText } from "../../course/personalize"
import { EXTRA_LABEL } from "../../parent/extras"
import { sx } from "../sx"

const enc = encodeURIComponent

/** The lesson page's path, without the "#/": `lesson/<id>`. */
export const lessonPath = (id: string) => `lesson/${enc(id)}`

const styles = stylex.create({
	// The badge's own text is small; this keeps it as readable as the old mastery badge.
	badge: { fontSize: "0.82rem", fontWeight: 700 },
	extra: { marginBlock: 0, marginInline: 6, verticalAlign: "middle" },
	extraInNote: { marginInline: 0 },
})

/** A status as a soft pill badge in its tone; the words carry the meaning, the colour adds to it. */
export const StatusBadge = <M>(h: Html.H<M>, tone: Tone, label: string) =>
	Badge(h, { tone, pill: true, style: styles.badge }).children(label)

/** The "Extra: any time" mark on an optional lesson; `inNote` when it starts a line of its own. */
export const ExtraBadge = <M>(h: Html.H<M>, inNote = false) =>
	Badge(h, {
		tone: "success",
		pill: true,
		style: [styles.extra, inNote && styles.extraInNote],
	}).children(EXTRA_LABEL)

/** A link to a lesson's page, its title with the child's name filled in. */
export const LessonLink = <M>(h: Html.H<M>, lesson: { id: string; title: string }, name: string) =>
	h.a.attr("href", `#/${lessonPath(lesson.id)}`).children(fillText(lesson.title, name))

/**
 * A folding card: the summary line (a title that takes the free space, then a short count) and
 * what it hides. A details element's `open` follows the Model, so the page keeps which cards are
 * open (`open`) and hears each toggle (`onToggle`).
 */
export const Fold = <M>(
	h: Html.H<M>,
	options: {
		readonly key: string
		readonly title: string
		readonly count: string
		readonly open: boolean
		readonly onToggle: (open: boolean) => M
		readonly children: View.Input<M>
	},
) =>
	sx(h.details, undefined, ps.card, ps.stdDomain)
		.key(options.key)
		.open(options.open)
		.on("toggle", ({ open }) => options.onToggle(open))
		.children(
			sx(h.summary, undefined, ps.stdSummary).children(
				sx(h.span, undefined, ps.grow).children(options.title),
				sx(h.span, undefined, ps.small, ps.muted).children(options.count),
			),
			options.children,
		)

/** Which folding cards the grown-up opened or closed: key to open, over each card's default. */
export type Folds = Readonly<Record<string, boolean>>

/** Whether a card is open: as the grown-up left it, or its default. */
export const isOpen = (folds: Folds, key: string, byDefault = false) => folds[key] ?? byDefault
