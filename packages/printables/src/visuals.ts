/**
 * Draws a screen's visual (a picture, a letter, a shape, dots, a math tool...) on paper. Apart from
 * computing.ts, which reads the course from disk: the server draws families' pages with this, and a
 * Worker has no disk.
 */
import { PALETTE, SHAPE_NAMES, shapeArt, type Paint, type ShapeName } from "@playhouse/art"
import { modelLabel, type Direction, type Visual } from "@playhouse/curriculum"
import { ACCENT, arrow, dotPattern, drawModel, drawPrims, tenFrame, type Doc } from "./draw"
import { drawOwnPicture, ownPictureName } from "./own-pictures"
import { label } from "./renderers/common"
import { pictureByKey, pictureWord } from "./util"

export const DX: Record<Direction, [number, number]> = {
	up: [0, -1],
	down: [0, 1],
	left: [-1, 0],
	right: [1, 0],
}

const SHAPES: ReadonlySet<string> = new Set(SHAPE_NAMES)
const isPaint = (c: string): c is Paint => c in PALETTE

/**
 * The words that go under a picture or a shape: only when they say something it doesn't ("Book 1" on an
 * egg, none for a cat called "cat"), the same rule as the screens (captionOf in the app's Pic.ts).
 * drawVisual leaves them to whoever lays out the page, who knows how much room there is.
 */
export function captionOf(v: {
	[K in "picture" | "shape" | "text" | "dots"]?: Visual[K] | undefined
}) {
	const drawn = v.picture ?? v.shape
	const words = v.text?.trim()
	if (!drawn || !words || (v.picture && (v.dots ?? 0) > 1)) return undefined
	const plain = (s: string) => s.toLowerCase().replace(/[-_]+/g, " ")
	const names = v.picture
		? [v.picture, ownPictureName(v.picture) ?? pictureWord(v.picture)]
		: [drawn]
	return names.some((name) => plain(name) === plain(words)) ? undefined : words
}

/** The word for a visual or step, for answer keys: its name, the words under it, picture word, arrow or shape. */
export function visualWord(
	v: Omit<Visual, "text"> & { text?: string | undefined; arrow?: Direction; name?: string },
): string {
	if (v.name) return v.name
	const caption = captionOf(v)
	if (caption) return caption
	if (v.arrow) return v.arrow
	if (v.picture)
		return v.dots !== undefined && v.dots > 1
			? `${v.dots} x ${pictureWord(v.picture)}`
			: pictureWord(v.picture)
	if (v.text) return v.text
	if (v.shape) return v.shape.replace(/-/g, " ")
	if (v.token) return v.token.replace(/-/g, " ")
	if (v.numeral !== undefined) return String(v.numeral)
	if (v.letter) return v.letter
	if (v.model) return modelLabel(v.model)
	if (v.dots !== undefined) return v.dots === 1 ? "1 dot" : `${v.dots} dots`
	return ""
}

/** Draw a screen's visual centered at (cx, cy) in a square of `size`. Returns false when there was nothing to draw. */
export function drawVisual(
	doc: Doc,
	v: Omit<Visual, "text"> & { text?: string | undefined; arrow?: Direction },
	cx: number,
	cy: number,
	size: number,
): boolean {
	const s = size * Math.min(1, Math.max(0.4, v.size ?? 1))
	const turned = (draw: () => void) => {
		if (!v.rotate) return draw()
		doc.save().rotate(v.rotate, { origin: [cx, cy] })
		draw()
		doc.restore()
	}
	if (v.arrow) {
		arrow(doc, cx, cy, DX[v.arrow][0], DX[v.arrow][1], s * 0.75, ACCENT)
		return true
	}
	if (v.picture && v.dots !== undefined && v.dots > 1) {
		// a group to count: rows of five
		const across = Math.min(5, v.dots)
		const rows = Math.ceil(v.dots / 5)
		const cell = s / Math.max(across, rows)
		for (let i = 0; i < v.dots; i++) {
			const x = cx + ((i % 5) - (across - 1) / 2) * cell
			const y = cy + (Math.floor(i / 5) - (rows - 1) / 2) * cell
			drawVisual(doc, { picture: v.picture }, x, y, cell * 0.9)
		}
		return true
	}
	if (v.picture) {
		if (ownPictureName(v.picture) !== undefined) {
			turned(() => drawOwnPicture(doc, v.picture!, cx, cy, s))
			return true
		}
		const prims = pictureByKey(v.picture)
		if (prims) {
			turned(() => drawPrims(doc, prims, cx, cy, s))
			return true
		}
	}
	if (v.model) {
		turned(() => drawModel(doc, v.model!, cx, cy, s, s))
		return true
	}
	const shapeOf = (name: string, color: Paint) =>
		SHAPES.has(name) ? shapeArt(name as ShapeName, color) : null
	if (v.shape) {
		const prims = shapeOf(v.shape, "blue")
		if (prims) {
			turned(() => drawPrims(doc, prims, cx, cy, s))
			return true
		}
	}
	if (v.token) {
		const [shape = "circle", color = "blue"] = v.token.split("-")
		const prims = shapeOf(shape, isPaint(color) ? color : "blue")
		if (prims) {
			turned(() => drawPrims(doc, prims, cx, cy, s * 0.8))
			return true
		}
	}
	if (v.dots !== undefined) {
		if (v.dots <= 6) dotPattern(doc, cx, cy, s, v.dots)
		else {
			// 7 to 20 as ten frames, one above the other.
			const frames = Math.ceil(v.dots / 10)
			const cell = Math.min(s / 5, s / (frames * 2 + (frames - 1) * 0.4)) * 0.95
			const h = frames * cell * 2 + (frames - 1) * cell * 0.4
			for (let f = 0; f < frames; f++) {
				tenFrame(
					doc,
					cx - cell * 2.5,
					cy - h / 2 + f * cell * 2.4,
					cell,
					Math.min(10, v.dots - f * 10),
					{ dot: PALETTE.blue },
				)
			}
		}
		return true
	}
	const text = v.numeral !== undefined ? String(v.numeral) : (v.letter ?? v.text)
	if (text) {
		// Words wrap inside the visual's square; single numbers and letters are drawn big.
		const short = text.length <= 3
		const big = short ? Math.min(60, s * 0.6) : Math.min(32, s * 0.3)
		const lines = short ? 1 : Math.min(2, text.split(/\s+/).length)
		label(doc, text, cx - s / 2, cy - (big * 1.2 * lines) / 2, big, { width: s, align: "center" })
		return true
	}
	return false
}
