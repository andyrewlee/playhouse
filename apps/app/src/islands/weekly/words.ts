/** Word work: one spelling, root or set of words a week, ten minutes a day, from content/words. */
import type { WordWeek } from "@playhouse/curriculum"
import { Badge } from "@playhouse/uicontext/Badge"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { sx } from "../sx"
import { styles, Text } from "./styles"

const Words = <M>(h: Html.H<M>, words: readonly string[], arrows = false) =>
	sx(h.ul, undefined, styles.words).children(
		words.map((w, i) =>
			h.li
				.key(`${i} ${w}`)
				.children(arrows && i > 0 ? h.span.attr("aria-hidden", "true").children("→ ") : null, w),
		),
	)

const Meanings = <M>(h: Html.H<M>, means: NonNullable<WordWeek["means"]>) =>
	sx(h.dl, undefined, styles.column).children(
		means.map((m) =>
			sx(h.div, undefined, styles.item)
				.key(m.word)
				.children(h.dt(h.b(m.word)), h.dd(m.means)),
		),
	)

const Story = <M>(h: Html.H<M>, story: NonNullable<WordWeek["story"]>) => [
	h.h4.children(story.title),
	sx(h.p, undefined, styles.story).children(story.text),
]

/** The five days of a week, each with what to do and what to look at. */
function days<M>(h: Html.H<M>, w: WordWeek, first: boolean) {
	return [
		{
			title: "Meet it",
			body: [
				Text(h, w.say),
				Text(h, "Read these together. Point under each word, and wait before you help."),
				Words(h, w.read),
			],
		},
		{
			title: w.means ? "What they mean" : "Build it",
			body: [
				...(w.means
					? [
							Text(
								h,
								"Cover the meanings. Your child says what each word means, then you look. Do the ones they missed again at the end, and use two of them in a sentence about today.",
							),
							Meanings(h, w.means),
						]
					: []),
				...(w.chain
					? [
							Text(
								h,
								"With letter cards or a pencil, your child makes the first word, then changes one part to make the next. Ask, “What changed?”",
							),
							Words(h, w.chain, true),
						]
					: []),
				Text(
					h,
					"These two are used all the time and don't sound quite the way they look, or not yet. Read them, say which part is odd, and write each one twice.",
				),
				Words(h, w.tricky),
			],
		},
		{
			title: "Write it",
			body: [
				Text(
					h,
					"Say a word, and use it in a sentence. Your child says it slowly and writes it, a part at a time. Fix a slip together right away.",
				),
				Words(h, w.spell),
				Text(h, `Then say this slowly, twice, for them to write: “${w.sentences[0] ?? ""}”`),
			],
		},
		{
			title: "Read it",
			body: w.story
				? [
						Text(
							h,
							"Your child reads this to you, twice. If a word is hard, ask for the sounds before you tell them. Then ask what the funniest part was.",
						),
						...Story(h, w.story),
					]
				: [Text(h, "Find five words with this week's spelling in a book your child is reading.")],
		},
		{
			title: "Check it",
			body: [
				Text(
					h,
					`Hide the list. Say day 3's eight words out of order, each one alone, then in a sentence, then alone again, because some words sound the same. ${first ? "" : "Add three from an earlier week. "}Six or more of the eight right? Go on. Fewer? Do this week again. That's how it sticks, and it isn't falling behind.`,
				),
				Text(h, `Then this sentence: “${w.sentences[1] ?? w.sentences[0] ?? ""}”`),
			],
		},
	]
}

/** The week, with today's day marked when it is the child's own. */
export const WordsWeek = <M>(
	h: Html.H<M>,
	w: WordWeek,
	today: number | undefined,
	first = false,
) => [
	sx(h.ol, undefined, styles.days).children(
		days(h, w, first).map((d, i) =>
			sx(h.li, undefined, styles.day)
				.key(d.title)
				.children(
					sx(h.div, undefined, styles.dayHead).children(
						sx(h.h3, undefined, styles.title).children(`Day ${i + 1}. ${d.title}`),
						i + 1 === today ? Badge(h, { tone: "info", pill: true }).children("Today") : null,
					),
					...d.body,
				),
		),
	),
	w.more && w.more.length > 0
		? h.section
				.attr("aria-labelledby", "more-to-read")
				.children(
					sx(h.h2, undefined, ps.sectionTitle).id("more-to-read").children("More to read"),
					Text(
						h,
						"The same spelling, for days 1, 2 and 3. If reading is slow, do these every week, and read each one again the next day. If it's easy, skip them and read a real book.",
					),
					...w.more.map((story) => h.article.key(story.title).children(...Story(h, story))),
				)
		: null,
]
