/**
 * The family's own pictures on paper: a page names one as "my:rex", like a screen does. A document is
 * given the pictures before its pages are drawn. SVG is drawn as lines, PNG and JPEG as they are.
 */
import type { Doc } from "./draw"
import { pictureProblem, svgDrawing } from "./picture-limits"
import { drawSvg } from "./svg.js"

export interface OwnPicture {
	readonly type: string
	readonly bytes: Uint8Array
}
export type OwnPictures = ReadonlyMap<string, OwnPicture>

const PREFIX = "my:"
/** The most drawing the family's pictures may come to in one document, each time they are shown. */
const MOST_IN_ALL = 40_000

/** pdfkit's own way to open a picture once and draw it many times, which its types leave out. */
interface Opener {
	readonly openImage: (bytes: Buffer) => unknown
}

interface Kept {
	readonly pictures: OwnPictures
	/** What was looked at and opened once, for each time it is shown again. */
	readonly ready: Map<string, { readonly drawing: number; readonly opened?: unknown }>
	drawn: number
}
const byDoc = new WeakMap<Doc, Kept>()

export function usePictures(doc: Doc, pictures: OwnPictures): void {
	byDoc.set(doc, { pictures, ready: new Map(), drawn: 0 })
}

/** A picture that may be drawn, checked and opened the first time it is asked for. */
const readyIn = (doc: Doc, kept: Kept, key: string, picture: OwnPicture) => {
	const known = kept.ready.get(key)
	if (known !== undefined) return known
	const problem = pictureProblem(picture.type, picture.bytes)
	if (problem !== undefined) throw new Error(problem)
	const made =
		picture.type === "image/svg+xml"
			? { drawing: svgDrawing(new TextDecoder().decode(picture.bytes)) }
			: { drawing: 1, opened: (doc as unknown as Opener).openImage(Buffer.from(picture.bytes)) }
	kept.ready.set(key, made)
	return made
}

export const ownPictureName = (key: string): string | undefined =>
	key.startsWith(PREFIX) ? key.slice(PREFIX.length) : undefined

/** Draws one of the family's pictures as big as fits in a square of `size`, centred at (cx, cy). */
export function drawOwnPicture(doc: Doc, key: string, cx: number, cy: number, size: number): void {
	const kept = byDoc.get(doc)
	const picture = kept?.pictures.get(ownPictureName(key) ?? "")
	if (!kept || !picture) throw new Error(`there is no family picture "${key}"`)
	const [x, y] = [cx - size / 2, cy - size / 2]
	if (picture.type === "image/webp")
		throw new Error(
			`"${key}" is a WebP picture, which can't be printed: add it as SVG, PNG or JPEG`,
		)
	doc.save()
	try {
		const { drawing, opened } = readyIn(doc, kept, key, picture)
		kept.drawn += drawing
		if (kept.drawn > MOST_IN_ALL)
			throw new Error("these pages show too many detailed pictures: use fewer, or simpler ones")
		if (picture.type === "image/svg+xml") {
			const links = doc.page.annotations.length
			drawSvg(doc, new TextDecoder().decode(picture.bytes), x, y, {
				width: size,
				height: size,
				assumePt: true,
				preserveAspectRatio: "xMidYMid meet",
				fontCallback: () => "Bold",
				// nothing outside the picture itself is ever read
				imageCallback: () => "",
				warningCallback: () => undefined,
			})
			// a picture is a picture: a link in it would lead off the page to who knows where
			doc.page.annotations.length = links
		} else
			doc.image(opened as never, x, y, {
				fit: [size, size],
				align: "center",
				valign: "center",
			})
	} catch (e) {
		throw new Error(
			`the picture "${key}" can't be printed: ${e instanceof Error ? e.message : String(e)}`,
		)
	} finally {
		doc.restore()
	}
}
