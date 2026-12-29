/**
 * Pieces shared by the course pages (Level, Unit and Lesson) in Effect UI: the sample note, the
 * "Extra: any time" chip, mastery badges, standards lists, chips, folded guide sections, PDF links,
 * check items and the not-found page body. Each is a plain view function of `h`.
 */
import { kidPagesHref } from "../../account/Account"
import {
	LEVEL_NAMES,
	describeSpec,
	prekStandard,
	type CheckItem,
	type LevelId,
	type PrintableSpec,
} from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import { Button } from "@playhouse/uicontext/Button"
import { InlineNotice } from "@playhouse/uicontext/InlineNotice"
import type { Tone } from "@playhouse/uicontext/variants"
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { COURSE, repoHref, SINGLE_FILE } from "../../course/data"
import { fillText, personalize } from "../../course/personalize"
import { MASTERY_LABEL, type MasteryState } from "../../engine/mastery"
import { officialTextOf, standardInfo } from "../../engine/standards"
import { EXTRA_LABEL } from "../../parent/extras"
import { Icon } from "../../components/Icon"
import { isPrep } from "../../parent/plan"
import { LOOKS_HEADING } from "../../parent/quickLooks"
import { SLOW_MATH_HEADING, SLOW_READING_HEADING } from "../../parent/slowReading"
import { sx } from "../sx"
import { Markdown } from "../shared/Markdown"
import { answerRuns, practiceKey } from "../../parent/steps"
import { CheckGuide, CodeChip } from "../shared/TeachersEdition"

export const enc = encodeURIComponent

export { lessonPath } from "../../course/paths"

export const styles = stylex.create({
	/** The level's coloured header. */
	levelHead: {
		borderRadius: "var(--radius)",
		paddingBlock: { default: 22, "@media (min-width: 720px)": 30 },
		paddingInline: { default: 20, "@media (min-width: 720px)": 32 },
		marginBottom: 20,
		borderWidth: 1,
		borderStyle: "solid",
	},
	sampleNote: { marginTop: 10, marginInline: 0, marginBottom: 16 },
	/** Folded sections of a guide. */
	section: { marginBottom: 10 },
	summary: {
		cursor: "pointer",
		fontWeight: 700,
		minHeight: 44,
		display: "flex",
		alignItems: "center",
	},
	/** A check item: a card with a thick left edge. */
	checkItem: { borderLeftWidth: 6 },
	/** Standards, each in a small bordered box. */
	stdList: {
		listStyle: "none",
		padding: 0,
		display: "grid",
		gap: 8,
		marginTop: 6,
		marginInline: 0,
		marginBottom: 14,
	},
	box: {
		backgroundColor: "var(--card)",
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 12,
		paddingBlock: 8,
		paddingInline: 12,
	},
	/** The official wording, folded under the parent wording. */
	official: { marginTop: 4 },
	officialSummary: { cursor: "pointer", minHeight: 32, display: "flex", alignItems: "center" },
	officialText: { marginBlock: 4 },
	chips: {
		display: "flex",
		flexWrap: "wrap",
		gap: 8,
		marginTop: 6,
		marginInline: 0,
		marginBottom: 12,
		padding: 0,
		listStyle: "none",
	},
	chip: {
		backgroundColor: "var(--muted)",
		borderWidth: 1,
		borderStyle: "solid",
		borderColor: "var(--border)",
		borderRadius: 999,
		paddingBlock: 5,
		paddingInline: 12,
		fontSize: "0.92rem",
		maxWidth: "100%",
	},
	/** Words with what they mean: one above the other on a phone, side by side where there is room. */
	words: { maxWidth: "76ch", marginTop: 6, marginInline: 0, marginBottom: 14 },
	word: {
		display: "grid",
		gridTemplateColumns: {
			default: "minmax(0, 1fr)",
			"@media (min-width: 600px)": "minmax(0, 11rem) minmax(0, 1fr)",
		},
		columnGap: 16,
		paddingBlock: 8,
		lineHeight: 1.45,
		borderBottomWidth: 1,
		borderBottomStyle: "solid",
		borderBottomColor: "var(--border)",
	},
	term: { fontWeight: 700 },
	meaning: { margin: 0 },
	printNote: { marginBlockEnd: 8 },
	files: {
		listStyle: "none",
		padding: 0,
		display: "grid",
		gap: 8,
		gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
	},
	pageNames: { marginBlock: 0, paddingInlineStart: 20, display: "grid", gap: 4 },
	file: { display: "flex", alignItems: "center", gap: 10, minHeight: 44 },
	fileIcon: { color: "var(--primary)", display: "flex", flexShrink: 0 },
	fileLink: { fontWeight: 600 },
	fileName: { display: "block" },
	/** The "Extra: any time" chip beside a title, or starting a line of its own. */
	extra: { marginBlock: 0, marginInline: 6, verticalAlign: "middle" },
	extraInNote: { marginInline: 0 },
})

/** Says the level is a short sample, when this build has no full course for it. */
export const SampleNote = <M>(h: Html.H<M>, level: LevelId) =>
	COURSE.samples.has(level)
		? InlineNotice(h, {
				tone: "warning",
				style: styles.sampleNote,
				text: `The full ${LEVEL_NAMES[level]} course isn't in this build yet, so this shows a short sample. Rebuild after the course content is generated to see every lesson.`,
			})
		: null

/** Each mastery state as a badge tone (the same as on the Progress page). */
const MASTERY_TONE: Record<MasteryState, Tone> = {
	secure: "success",
	developing: "warning",
	emerging: "info",
	slipping: "danger",
	"not-started": "neutral",
}

/** `tried`: something was answered, so a lesson with nothing right so far isn't called "Not started". */
export const MasteryChip = <M>(h: Html.H<M>, state: MasteryState, tried = false) =>
	Badge(h, { tone: MASTERY_TONE[state], pill: true }).children(
		tried && state === "not-started" ? "Not yet" : MASTERY_LABEL[state],
	)

/** The mark on an optional computing extra: done whenever the child is keen, never behind. */
export const ExtraChip = <M>(h: Html.H<M>, inNote = false) =>
	Badge(h, {
		tone: "success",
		pill: true,
		style: [styles.extra, inNote && styles.extraInNote],
	}).children(EXTRA_LABEL)

/**
 * Common Core standards, each with the plain wording for parents and, folded under it, the official
 * Common Core wording (from the level's part; see engine/standards.ts).
 */
export const StandardsList = <M>(h: Html.H<M>, codes: ReadonlyArray<string>) => {
	if (codes.length === 0) return null
	return sx(h.ul, "std-list", styles.stdList)
		.attr("aria-label", "Standards")
		.children(
			codes.map((c) => {
				const s = standardInfo(c)
				const official = officialTextOf(s?.code ?? c)
				return sx(h.li, undefined, styles.box)
					.key(c)
					.children(
						CodeChip(h, s?.code ?? c).class("std-code"),
						" ",
						s?.text || sx(h.span, undefined, ps.muted).children("Not in the app's standards list."),
						official &&
							sx(h.details, "std-official", styles.official).children(
								sx(h.summary, undefined, ps.small, ps.muted, styles.officialSummary).children(
									"Official Common Core wording",
								),
								sx(h.p, undefined, ps.small, styles.officialText).children(official),
							),
					)
			}),
		)
}

/** New York State pre-K standards for a K1 or K2 lesson, then the heading for what they lead into. */
export const PrekList = <M>(h: Html.H<M>, codes: ReadonlyArray<string>) => [
	sx(h.h2, undefined, ps.subTitle).key("prek-title").children("Pre-K standards (New York State)"),
	sx(h.ul, "std-list", styles.stdList)
		.key("prek")
		.attr("aria-label", "Pre-K standards")
		.children(
			codes.map((c) => {
				let text = ""
				try {
					text = prekStandard(c).text
				} catch {
					text = ""
				}
				return sx(h.li, undefined, styles.box)
					.key(c)
					.children(
						CodeChip(h, c, "success").class("std-code"),
						" ",
						text || sx(h.span, undefined, ps.muted).children("Not in the app's pre-K list."),
					)
			}),
		),
	sx(h.h2, undefined, ps.subTitle)
		.key("cc-title")
		.children("Builds toward (Common Core Kindergarten)"),
]

/** A labelled row of word chips: materials, vocabulary, foundations. */
export const Chips = <M>(h: Html.H<M>, items: ReadonlyArray<string>, label: string) =>
	items.length === 0
		? null
		: sx(h.ul, undefined, styles.chips)
				.attr("aria-label", label)
				.children(items.map((t, i) => sx(h.li, undefined, styles.chip).key(String(i)).children(t)))

/**
 * Words to use, each with its meaning beside it. Any without one follow as chips, since the word is
 * all there is to say.
 */
export const WordList = <M>(
	h: Html.H<M>,
	words: ReadonlyArray<{ word: string; meaning: string | undefined }>,
) => [
	words.some((each) => each.meaning !== undefined) &&
		sx(h.dl, "word-list", styles.words)
			.key("word-list")
			.children(
				words.flatMap(({ word, meaning }) =>
					meaning === undefined
						? []
						: [
								sx(h.div, undefined, styles.word)
									.key(word)
									.children(
										sx(h.dt, undefined, styles.term).children(word),
										sx(h.dd, undefined, styles.meaning).children(meaning),
									),
							],
				),
			),
	Chips(
		h,
		words.filter((each) => each.meaning === undefined).map((each) => each.word),
		"Vocabulary",
	),
]

/** Folded sections; the first (or every one, when `open`) starts open. `level` is where their Markdown headings start. */
/** The math units of Grades 2 to 8 end their guide with a few problems for a child who wants more. */
export const HARDER_HEADING = "Harder problems, if your child wants them"

/** The address of a part of a guide: "day-2" for "Day 2: Practice", "learn" for the parent's own page. */
export const sectionId = (heading: string): string | undefined => {
	const day = /^Day (\d)\b/.exec(heading)
	if (day) return `day-${day[1]}`
	// Pre-K 3 and Pre-K 4 name day 1 another way. "Teach day 1" on Today leads here.
	if (heading === "Teach it" || heading === "Lesson script") return "day-1"
	if (isPrep(heading)) return "prep"
	if (heading === SLOW_READING_HEADING) return "slow-reading"
	if (heading === SLOW_MATH_HEADING) return "slow-math"
	if (heading === LOOKS_HEADING) return "quick-looks"
	if (heading === "Readiness check" || heading === "How to split it") return "year-end"
	if (heading === "How to run the check" || heading === "Unit check: How to run it") return "check"
	if (heading === "After Grade 8") return "after-grade-8"
	if (heading === HARDER_HEADING) return "harder"
	return heading === "Learn it yourself first" ? "learn" : undefined
}

function SectionBody<M>(h: Html.H<M>, text: string, level: number) {
	const key = practiceKey(text)
	if (!key) return Markdown(h, answerRuns(text), level)
	return h.div.children(
		Markdown(h, answerRuns(key.questions), level),
		sx(h.details, undefined, styles.section)
			.key("answers")
			.children(
				sx(h.summary, undefined, styles.summary).children("Check answers"),
				Markdown(h, answerRuns(key.answers), level),
			),
		key.after ? Markdown(h, answerRuns(key.after), level) : null,
	)
}

export const Sections = <M>(
	h: Html.H<M>,
	sections: ReadonlyArray<{ heading: string; markdown: string }>,
	name: string,
	{
		open = false,
		level = 3,
		anchor,
	}: { open?: boolean; level?: number; anchor?: (index: number) => string } = {},
) =>
	sections.length === 0
		? null
		: sx(h.div, "te-sections").children(
				sections.map((s, i) =>
					sx(h.details, undefined, ps.card, styles.section)
						.key(String(i))
						.attrs({
							id: anchor?.(i) ?? sectionId(s.heading),
							open: open || i === 0 ? "" : undefined,
						})
						.children(
							sx(h.summary, undefined, styles.summary).children(s.heading),
							SectionBody(h, fillText(s.markdown, name), level),
						),
				),
			)

const baseName = (p: string) => p.split("/").pop() ?? p

/** A lesson's own worksheet, as the content folders name it: k3-m01-l01.pdf, k1-u01-l1.pdf. */
const LESSON_PAGE = /^(?:pk|k\d|g\d)-[a-z]*\d+-l\d+[a-z]?\.pdf$/
/** A lesson's other pages say what they are after the lesson: g4-s03-l01-picture-to-label.pdf. */
const LESSON_START = /^(?:pk|k\d|g\d)-[a-z]*\d+-l\d+[a-z]?-/

/**
 * A file's name in plain words: "Number line 0 to 20" for k3-pr-number-line-0-20.pdf, "Practice
 * page" for a lesson's own worksheet. The file name still shows under it, small.
 */
export function fileLabel(path: string, index = 0, count = 1): string {
	const file = baseName(path)
	if (LESSON_PAGE.test(file)) return count > 1 ? `Practice page ${index + 1}` : "Practice page"
	const words = file
		.replace(/\.pdf$/i, "")
		.replace(LESSON_START, "")
		.replace(/^(?:pk|k\d|g\d)-(?:pr-)?/, "")
		.replace(/(\d+)-(\d+)/g, "$1 to $2")
		.replace(/[-_]+/g, " ")
		.trim()
	return words ? words[0]!.toUpperCase() + words.slice(1) : file
}

/** How many of the files are the lesson's own practice pages, which are numbered when there are more. */
const lessonPages = (paths: ReadonlyArray<string>) =>
	paths.filter((p) => LESSON_PAGE.test(baseName(p))).length

/** A manipulative named by its file id (rhyme-cards, k3-pr-ten-frame), in plain words. */
export const manipulativeLabel = (id: string) => (/[\s]/.test(id) ? id : fileLabel(`${id}.pdf`))

/**
 * How to print the PDFs, once on a page that links to any. The files don't say which of them have
 * cut-outs, and those printed on both sides would be cut up with their back.
 */
export const PrintNote = <M>(h: Html.H<M>) =>
	sx(h.p, undefined, ps.small, ps.muted, styles.printNote)
		.key("print-note")
		.children("Print at full size (100%), and on one side if you will cut it.")

/** The PDFs to print: links to the repo's files, or (in the single-file build) their names and paths. */
export const FileLinks = <M>(h: Html.H<M>, paths: ReadonlyArray<string>, label: string) =>
	paths.length === 0
		? null
		: [
				sx(h.ul, undefined, styles.files)
					.key(`${label}-list`)
					.attr("aria-label", label)
					.children(
						paths.map((p, i) =>
							sx(h.li, undefined, styles.box, styles.file)
								.key(p)
								.children(
									sx(h.span, undefined, styles.fileIcon).children(Icon(h, "print", { size: 20 })),
									h.span.children(
										SINGLE_FILE
											? sx(h.span, undefined, styles.fileLink).children(
													fileLabel(p, i, lessonPages(paths)),
												)
											: sx(h.a, undefined, styles.fileLink)
													.attrs({ href: repoHref(p), target: "_blank", rel: "noreferrer" })
													.children(fileLabel(p, i, lessonPages(paths))),
										sx(h.span, undefined, styles.fileName, ps.small, ps.muted).children(
											SINGLE_FILE ? p : baseName(p),
										),
									),
								),
						),
					),
				SINGLE_FILE &&
					sx(h.p, undefined, ps.small, ps.muted)
						.key(`${label}-note`)
						.children("These PDFs are in the repo's content folder; print them from there."),
			]

/**
 * The worksheets or manipulatives the family's agent added (course/family.ts), in plain words. They
 * are drawn when the family prints (`bun run printables:pdf`), so there is no file to link here.
 */
export const FamilyPages = <M>(
	h: Html.H<M>,
	pages: ReadonlyArray<PrintableSpec> | undefined,
	label: string,
	title: "section" | "sub",
	/** The lesson or unit they belong to, for the finished PDF. */
	owner?: string,
	/** The page has said how to print already. */
	noted = false,
) =>
	!pages?.length
		? null
		: [
				sx(h.h2, undefined, title === "section" ? ps.sectionTitle : ps.subTitle)
					.key("family-pages-title")
					.children(label),
				// only names: the one link under them opens them all
				sx(h.ul, undefined, styles.pageNames)
					.key("family-pages")
					.attr("aria-label", label)
					.children(pages.map((p, i) => h.li.key(String(i)).children(describeSpec(p)))),
				kidPagesHref(owner) !== null && !noted && PrintNote(h),
				kidPagesHref(owner) !== null &&
					h.p.key("family-pages-print").children(
						sx(h.a, undefined, ps.link)
							.attrs({ href: kidPagesHref(owner)!, target: "_blank", rel: "noopener" })
							.children("Open the pages to print (PDF)"),
					),
			]

/** Check items, each with its guidance, for the grown-up. */
export const Checks = <M>(h: Html.H<M>, items: ReadonlyArray<CheckItem>, name: string) =>
	items.length === 0
		? null
		: sx(h.div, "te-sections").children(
				items.map((c) =>
					sx(h.div, undefined, ps.card, styles.checkItem)
						.key(c.id)
						.children(CheckGuide(h, personalize(c, name, "parent"))),
				),
			)

/** A course page whose level, unit or lesson isn't in this course, with the way back. */
export const Missing = <M>(h: Html.H<M>, what: string, back: M) =>
	sx(h.div, undefined, ps.page).children(
		h.h1.children("Not found"),
		h.p.children(`That ${what} isn't in this course.`),
		Button(h, { tone: "primary" }).on("click", back).children("Back to the library"),
	)
