/** Lines, boxes, dots and labels the math drawings are made of (figures.ts, solids.ts). */
import type { Paint, Prim } from "@playhouse/art"

export interface Text {
	readonly x: number
	readonly y: number
	readonly size: number
	readonly text: string
}
export interface Drawing {
	readonly w: number
	readonly h: number
	readonly prims: readonly Prim[]
	readonly texts: readonly Text[]
}

export const n2 = (n: number) => Number(n.toFixed(2))
/** Negative numbers with a true minus sign (U+2212): −3, not -3. */
export const signed = (text: string) => text.replace(/(?<![\w-])-(?=\.?\d)/g, "\u2212")
export const line = (
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	sw = 2,
	stroke?: Paint,
): Prim => ({
	t: "line",
	x1: n2(x1),
	y1: n2(y1),
	x2: n2(x2),
	y2: n2(y2),
	sw,
	...(stroke === undefined ? {} : { stroke }),
})
export const path = (d: string, fill: Paint | "none", sw = 2): Prim =>
	({ t: "path", d, fill, sw }) as Prim
export const box = (x: number, y: number, w: number, h: number, fill: Paint, sw = 2) =>
	path(
		`M${n2(x)} ${n2(y)} L${n2(x + w)} ${n2(y)} L${n2(x + w)} ${n2(y + h)} L${n2(x)} ${n2(y + h)} Z`,
		fill,
		sw,
	)
export const dot = (cx: number, cy: number, r: number, fill: Paint, sw = 1.4): Prim => ({
	t: "circle",
	cx: n2(cx),
	cy: n2(cy),
	r,
	fill,
	sw,
})
/** About how wide a text is. */
export const wide = (text: string, size: number) => text.length * size * 0.58
export const long = (texts: readonly string[], most: number) => texts.some((t) => t.length > most)
