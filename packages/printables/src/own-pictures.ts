/**
 * The family's own pictures on paper: a page names one as "my:rex", like a screen does. A document is
 * given the pictures before its pages are drawn. SVG is drawn as lines, PNG and JPEG as they are.
 */
import type { Doc } from "./draw"
import { drawSvg } from "./svg.js"

export interface OwnPicture {
	readonly type: string
	readonly bytes: Uint8Array
}
export type OwnPictures = ReadonlyMap<string, OwnPicture>

const PREFIX = "my:"
const byDoc = new WeakMap<Doc, OwnPictures>()

export function usePictures(doc: Doc, pictures: OwnPictures): void {
	byDoc.set(doc, pictures)
}

export const ownPictureName = (key: string): string | undefined =>
	key.startsWith(PREFIX) ? key.slice(PREFIX.length) : undefined

/** Draws one of the family's pictures as big as fits in a square of `size`, centred at (cx, cy). */
export function drawOwnPicture(doc: Doc, key: string, cx: number, cy: number, size: number): void {
	const picture = byDoc.get(doc)?.get(ownPictureName(key) ?? "")
	if (!picture) throw new Error(`there is no family picture "${key}"`)
	const [x, y] = [cx - size / 2, cy - size / 2]
	if (picture.type === "image/webp")
		throw new Error(
			`"${key}" is a WebP picture, which can't be printed: add it as SVG, PNG or JPEG`,
		)
	doc.save()
	try {
		if (picture.type === "image/svg+xml")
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
		else
			doc.image(Buffer.from(picture.bytes), x, y, {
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
