/**
 * "How to teach" in Effect UI: the short course for a grown-up who has never taught (its words are
 * TEACHING in @playhouse/curriculum, which a family's agent reads too), then how the app's screen
 * time and progress work, and where the printables are for the chosen level.
 *
 * The level comes from the shared settings atom (../atoms.ts), so the Model is empty. The one
 * message is a press on a link in "On this page": it scrolls to that section and moves focus to
 * its heading, so the next Tab carries on from there, without changing the hash the router owns.
 */
import * as stylex from "@stylexjs/stylex"
import { Schema } from "effect"
import { Component, UiSchema, type View } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { TEACHING } from "@playhouse/curriculum"
import { ps } from "../../components/parentStyles"
import { courseLevel } from "../../course/data"
import { DAILY_CAP_MIN, LESSON_CAP_MIN } from "../../engine/screentime"
import { Settings } from "../atoms"
import { Markdown } from "../shared/Markdown"
import { sx } from "../sx"

const enc = encodeURIComponent

/** The guide's sections, in order: the id in `help-<id>` and the heading. */
const APP_SECTIONS = [
	["screens", "Screen time"],
	["progress", "Checks, reviews and progress"],
	["printables", "Printables"],
] as const
export const HELP_SECTIONS: ReadonlyArray<readonly [string, string]> = [
	...TEACHING.map((c) => [c.id, c.title] as const),
	...APP_SECTIONS,
]

export const HelpPageMessage = UiSchema.TaggedEnum({
	ClickedSection: { id: Schema.String },
})

/** Each section, and its heading, so a link can scroll to one and focus the other. */
export const SectionRef = Html.ref("Help.section", "section")
export const HeadingRef = Html.ref("Help.heading", "h2")

const silent = () => Component.noop

const styles = stylex.create({
	lead: { fontSize: "1.1rem", marginBottom: 14 },
	h2: { marginTop: 26 },
	list: { paddingLeft: 20, listStyleType: "disc", lineHeight: 1.55 },
	item: { marginBottom: 6 },
	toc: { margin: 0, paddingLeft: 24, listStyleType: "decimal", lineHeight: 1.9 },
	units: { listStyle: "none", padding: 0, lineHeight: 1.55 },
})

type Content = View.Input<typeof HelpPageMessage.Type>

export const HelpPage = Html.component({
	name: "HelpPage",
	props: Schema.Struct({}),
	model: Schema.Null,
	message: HelpPageMessage,
	reads: { settings: Settings },
}).make({
	init: () => null,
	update: {
		ClickedSection: ($, { id }) =>
			$.run(HtmlCommand.scrollIntoView(SectionRef.at(id), silent, { block: "start" })).run(
				HtmlCommand.focus(HeadingRef.at(id), silent, { preventScroll: true }),
			),
	},
	view: (h) => {
		const lv = courseLevel(h.reads.settings.current.level)
		const b = (text: string) => h.b(text)
		const code = (text: string) => h.code(text)
		const a = (href: string, text: string) => h.a.attr("href", href).children(text)
		const list = (...items: ReadonlyArray<ReadonlyArray<Content>>) =>
			sx(h.ul, undefined, styles.list).children(
				items.map((children, i) =>
					sx(h.li, undefined, styles.item)
						.key(String(i))
						.children(...children),
				),
			)
		const section = (id: string, ...children: ReadonlyArray<Content>) => {
			const title = HELP_SECTIONS.find(([s]) => s === id)?.[1] ?? id
			return h.section
				.ref(SectionRef.at(id))
				.attrs({ id: `help-${id}`, "aria-labelledby": `h-${id}` })
				.children(
					// tabindex -1: a link in "On this page" can move focus here, and Tab never stops on it.
					sx(h.h2, undefined, styles.h2)
						.ref(HeadingRef.at(id))
						.attrs({ id: `h-${id}`, tabindex: "-1" })
						.children(title),
					...children,
				)
		}
		return sx(h.div, undefined, ps.page).children(
			h.h1("How to teach"),
			sx(h.p, undefined, styles.lead).children(
				"For parents who have never taught. Read the first three parts before you start. The rest will be here when you need it.",
			),
			sx(h.nav, undefined, ps.card)
				.attr("aria-label", "On this page")
				.children(
					sx(h.ol, undefined, styles.toc).children(
						HELP_SECTIONS.map(([id, title]) =>
							sx(h.li, undefined, styles.item)
								.key(id)
								.children(
									h.a
										.attr("href", `#help-${id}`)
										// The hash belongs to the router: scroll and focus instead of following the link.
										.on("click", HelpPageMessage.ClickedSection({ id }), { preventDefault: true })
										.children(title),
								),
						),
					),
				),

			...TEACHING.map((c) => section(c.id, Markdown(h, c.markdown, 3))),

			section(
				"screens",
				list(
					[
						`Lessons happen at the table, not on the screen. The screen part is short: at most ${LESSON_CAP_MIN.k1} minutes a lesson in Pre-K 3, ${LESSON_CAP_MIN.k3} in Kindergarten and ${LESSON_CAP_MIN.g3} in Grade 3.`,
					],
					[
						`Per day: about ${DAILY_CAP_MIN.k1} minutes at 3, ${DAILY_CAP_MIN.k2} at 4, ${DAILY_CAP_MIN.k3} at 5 and ${DAILY_CAP_MIN.g3} in Grade 3. The app stops gently when the limit is reached.`,
					],
					[
						"The WHO advises no more than 1 hour of screen time a day for ages 2 to 4, and less is better.",
					],
					[
						"Sit beside your child. Keep screens off an hour before bed, and don't use a screen to calm them.",
					],
					[
						'Every lesson ends on a calm "All done" screen that never starts another. A wiggle break reminder is in Settings.',
					],
					["No ads, purchases, streaks or characters who beg your child to keep playing."],
				),
			),

			section(
				"progress",
				h.p.children(
					"After the off-screen part, one tap on the lesson page (",
					b("Got it on own"),
					", ",
					b("With a little help"),
					" or ",
					b("Not yet"),
					") records how it went. A skill is ",
					b("secure"),
					" when your child gets it on their own on most recent tries, on different days, in more than one way (hands-on, app or everyday). Skills that aren't secure yet come back in review a day, a few days and a week later.",
				),
				h.p.children(
					"Each unit ends with a check you do as a game, not a test. ",
					a("#/progress", "Progress"),
					" shows it all, and you can export it as ",
					code("progress.local.json"),
					". Only your family and the agents you connect can see it.",
				),
			),

			section(
				"printables",
				h.p.children(
					"Each lesson page has a ",
					b("Printables"),
					" section with its pages, and each unit page lists the ",
					b("manipulatives to print"),
					" (letter cards, ten frames, counters and more). With the program's files on a computer, ",
					code("bun run printables:pdf"),
					" makes every unit's teacher's edition and student pages.",
				),
				lv && sx(h.h3, undefined, ps.subTitle).children(`${lv.name} units`),
				lv &&
					sx(h.ul, "printable-units", styles.units).children(
						lv.units.map((u) => {
							const pages = u.lessons.reduce((n, l) => n + l.printablePdfs.length, 0)
							return sx(h.li, undefined, styles.item)
								.key(u.id)
								.children(
									a(`#/unit/${enc(u.id)}`, `Unit ${u.number}: ${u.title}`),
									sx(h.span, undefined, ps.small, ps.muted).children(
										` · ${pages} lesson ${pages === 1 ? "page" : "pages"}, ${u.manipulativePdfs.length} to make`,
									),
								)
						}),
					),
			),
		)
	},
})
