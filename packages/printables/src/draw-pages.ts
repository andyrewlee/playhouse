import type { LearnerProfile, LevelId, PrintableSpec } from "@playhouse/curriculum"
import { usePictures, type OwnPictures } from "./own-pictures"
import { finish } from "./pack"
import { createDoc } from "./page"
import { renderSpec } from "./renderers"

/** Draw pages from specs into one PDF. A spec the renderers can't draw throws, naming the page. */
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
	pages.forEach((spec, i) => {
		try {
			renderSpec(
				{ doc, level, profile: opts.profile, label, seed: `${opts.seed ?? label}-${i}` },
				spec,
			)
		} catch (e) {
			throw new Error(
				`page ${i + 1} (${spec.kind}) can't be drawn: ${e instanceof Error ? e.message : String(e)}`,
			)
		}
	})
	return finish(doc)
}
