/** A week with a whole book: what to read, what to ask and listen for, and the next step of the long piece. */
import type { ReadingWeek } from "@playhouse/curriculum"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { Inline } from "../shared/Markdown"
import { sx } from "../sx"
import { styles, Text } from "./styles"

export const bookTitle = ({ book, week }: ReadingWeek): string => week.instead?.title ?? book.title

export const BookPart = <M>(h: Html.H<M>, { book, part, week }: ReadingWeek) => {
	const section = (id: string, title: string, ...body: ReadonlyArray<View.Content<M>>) =>
		h.section
			.key(id)
			.attr("aria-labelledby", id)
			.children(sx(h.h3, undefined, ps.sectionTitle).id(id).children(title), ...body)
	return [
		sx(h.p, undefined, styles.text).children(
			`By ${week.instead?.by ?? book.by}. Week ${part} of ${book.weeks.length} with this book.`,
		),
		!week.instead && part === 1 ? Text(h, book.why) : null,
		!week.instead && book.free
			? sx(h.p, undefined, styles.text)
					.key("free")
					.children(
						h.a
							.attr("href", book.free)
							.attr("target", "_blank")
							.attr("rel", "noreferrer")
							.children("Read the whole book free online"),
						", or borrow it from your library.",
					)
			: null,
		!week.instead && book.care
			? sx(h.p, undefined, styles.text).key("care").children(h.b("Good to know: "), book.care)
			: null,
		section(
			"book-read",
			"Read this week",
			Text(h, week.read),
			Text(h, "A little each day. Take turns reading aloud, or read it alone and tell each other."),
		),
		section(
			"book-talk",
			"Talk about it",
			Text(
				h,
				"Pick the ones that interest you. Ask, then wait. “What in the book makes you think so?” works after any answer.",
			),
			sx(h.ol, undefined, styles.problems).children(
				week.talk.map((t) =>
					sx(h.li, undefined, styles.answer)
						.key(t.ask)
						.children(
							h.b(...Inline(h, t.ask)),
							sx(h.p, undefined, styles.text).children("Listen for: ", ...Inline(h, t.listen)),
						),
				),
			),
		),
		section(
			"book-words",
			"Words to know",
			...(book.free === undefined
				? [Text(h, "Some are in this week's pages. Others are for talking about them.")]
				: []),
			sx(h.dl, undefined, styles.column).children(
				week.words.map((w) =>
					sx(h.div, undefined, styles.item)
						.key(w.word)
						.children(h.dt(h.b(w.word)), h.dd(w.means)),
				),
			),
		),
		section(
			"book-write",
			"The long piece",
			Text(h, book.piece.ask),
			sx(h.p, undefined, styles.text).children(h.b("This week: "), ...Inline(h, week.write)),
			h.details.key("good").children(
				sx(h.summary, undefined, styles.summary).children("What a good one has"),
				sx(h.ul, undefined, styles.good).children(
					book.piece.good.map((g) =>
						sx(h.li, undefined, styles.bullet)
							.key(g)
							.children(...Inline(h, g)),
					),
				),
			),
		),
	]
}
