import type { LearnerProfile, LevelId, PrintableSpec } from "@playhouse/curriculum"
import { usePictures, type OwnPictures } from "./own-pictures"
import { finish } from "./pack"
import { answerKeywords, BLANK_SIDE, needsBlank } from "./answers-last"
import { blankSide, createDoc } from "./page"
import { renderSpec } from "./renderers"

/**
 * Draw pages from specs into one PDF: the child's pages, then every page of answers, starting on a
 * fresh sheet. A spec the renderers can't draw throws, naming the page.
 */
export async function renderPages(
	level: LevelId,
	label: string,
	pages: PrintableSpec[],
	opts: {
		profile?: LearnerProfile | undefined
		seed?: string
		title?: string
		/** The family's own pictures, for pages that show one ("my:rex"). */
		pictures?: OwnPictures | undefined
		/** The day the file says it was made. */
		date?: Date
	} = {},
): Promise<Buffer> {
	const doc = createDoc(opts.title ?? label, opts.date)
	if (opts.pictures) usePictures(doc, opts.pictures)
	let sides = 0
	doc.on("pageAdded", () => sides++)
	/** Draws something for page `i`, and says which page it was when it can't be drawn. */
	const drawing = (i: number, work: () => void) => {
		try {
			work()
		} catch (e) {
			throw new Error(
				`page ${i + 1} (${pages[i]!.kind}) can't be drawn: ${e instanceof Error ? e.message : String(e)}`,
			)
		}
	}
	const answers: (() => void)[] = []
	pages.forEach((spec, i) =>
		drawing(i, () =>
			renderSpec(
				{
					doc,
					level,
					profile: opts.profile,
					label,
					seed: `${opts.seed ?? label}-${i}`,
					answersLast: (draw) => void answers.push(() => drawing(i, draw)),
				},
				spec,
			),
		),
	)
	if (answers.length > 0) {
		const child = sides
		if (needsBlank(child)) blankSide(doc, BLANK_SIDE)
		doc.info.Keywords = answerKeywords({ child, answers: sides + 1 })
		for (const draw of answers) draw()
	}
	return finish(doc)
}
