/** Drawing primitives and small helpers shared by every picture file. */
import type { Paint } from "./paint"

export type Prim =
	| {
			t: "circle"
			cx: number
			cy: number
			r: number
			fill: Paint
			stroke?: Paint | undefined
			sw?: number | undefined
	  }
	| {
			t: "ellipse"
			cx: number
			cy: number
			rx: number
			ry: number
			fill: Paint
			stroke?: Paint | undefined
			sw?: number | undefined
	  }
	| {
			t: "path"
			d: string
			fill: Paint
			stroke?: Paint | undefined
			sw?: number | undefined
			/** How much its fill covers, from 0 to 1: a see-through sheet. All of it when left out. */
			opacity?: number | undefined
	  }
	| { t: "line"; x1: number; y1: number; x2: number; y2: number; stroke?: Paint; sw?: number }

export const C = (cx: number, cy: number, r: number, fill: Paint, sw?: number): Prim => ({
	t: "circle",
	cx,
	cy,
	r,
	fill,
	sw,
})
export const E = (
	cx: number,
	cy: number,
	rx: number,
	ry: number,
	fill: Paint,
	sw?: number,
): Prim => ({ t: "ellipse", cx, cy, rx, ry, fill, sw })
export const P = (d: string, fill: Paint, sw?: number, stroke?: Paint): Prim => ({
	t: "path",
	d,
	fill,
	sw,
	stroke,
})
export const L = (
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	stroke: Paint = "ink",
	sw = 3,
): Prim => ({ t: "line", x1, y1, x2, y2, stroke, sw })
export const eye = (x: number, y: number, r = 3.2): Prim => C(x, y, r, "ink", 0.5)

export function starPath(cx: number, cy: number, R: number, r: number, points = 5): string {
	const pts: string[] = []
	for (let i = 0; i < points * 2; i++) {
		const a = -Math.PI / 2 + (i * Math.PI) / points
		const rr = i % 2 === 0 ? R : r
		pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`)
	}
	return `M${pts.join(" L")} Z`
}

export function regularPolygon(
	cx: number,
	cy: number,
	r: number,
	n: number,
	rot = -Math.PI / 2,
): string {
	const pts: string[] = []
	for (let i = 0; i < n; i++) {
		const a = rot + (i * 2 * Math.PI) / n
		pts.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`)
	}
	return `M${pts.join(" L")} Z`
}
