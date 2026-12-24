/**
 * Draw @playhouse/art primitives into an RGBA pixel buffer, for the PNG app icons. It follows
 * toSvgElements in @playhouse/art: fills first, then a centred stroke (ink, width 3 by default) with
 * round caps and joins. Paths support straight segments only (M, L, H, V, Z); the icon pictures
 * are chosen from the pictures drawn that way. Anti-aliased by supersampling. Build-time only.
 */
import { PALETTE, type Paint, type Prim } from "@playhouse/art"

type RGB = [number, number, number]

export function hexRgb(hex: string): RGB {
	const h = hex.replace("#", "")
	return [
		Number.parseInt(h.slice(0, 2), 16),
		Number.parseInt(h.slice(2, 4), 16),
		Number.parseInt(h.slice(4, 6), 16),
	]
}

function paintRgb(p: Paint | undefined, fallback: Paint): RGB | null {
	const name = p ?? fallback
	return name === "none" ? null : hexRgb(PALETTE[name])
}

/** Parse a straight-line path into polygons (100 x 100 space). Throws on curves and arcs. */
export function pathPolygons(d: string): { points: [number, number][]; closed: boolean }[] {
	const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []
	const out: { points: [number, number][]; closed: boolean }[] = []
	let cur: { points: [number, number][]; closed: boolean } | null = null
	let x = 0
	let y = 0
	let cmd = ""
	let i = 0
	const num = () => {
		const t = tokens[i++]
		const n = Number(t)
		if (t === undefined || Number.isNaN(n)) throw new Error(`bad path "${d}"`)
		return n
	}
	while (i < tokens.length) {
		const t = tokens[i]!
		if (/^[a-zA-Z]$/.test(t)) {
			cmd = t
			i++
			if (cmd === "Z" || cmd === "z") {
				if (cur) {
					cur.closed = true
					const start = cur.points[0]
					if (start) [x, y] = start
				}
				continue
			}
			if (!"MLHVmlhv".includes(cmd))
				throw new Error(`path command ${cmd} is not supported in icons`)
		}
		const rel = cmd === cmd.toLowerCase()
		switch (cmd.toUpperCase()) {
			case "M": {
				const nx = num() + (rel ? x : 0)
				const ny = num() + (rel ? y : 0)
				;[x, y] = [nx, ny]
				cur = { points: [[x, y]], closed: false }
				out.push(cur)
				cmd = rel ? "l" : "L" // further pairs are line-tos
				break
			}
			case "L": {
				const nx = num() + (rel ? x : 0)
				const ny = num() + (rel ? y : 0)
				;[x, y] = [nx, ny]
				cur?.points.push([x, y])
				break
			}
			case "H":
				x = num() + (rel ? x : 0)
				cur?.points.push([x, y])
				break
			case "V":
				y = num() + (rel ? y : 0)
				cur?.points.push([x, y])
				break
			default:
				throw new Error(`bad path "${d}"`)
		}
	}
	return out
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
	const dx = bx - ax
	const dy = by - ay
	const len = dx * dx + dy * dy
	const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len))
	return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

/** Non-zero winding, as SVG fills by default; every subpath is closed for filling. */
function insidePolys(px: number, py: number, polys: { points: [number, number][] }[]): boolean {
	let wind = 0
	for (const { points } of polys) {
		for (let k = 0; k < points.length; k++) {
			const [ax, ay] = points[k]!
			const [bx, by] = points[(k + 1) % points.length]!
			if (ay <= py) {
				if (by > py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) > 0) wind++
			} else if (by <= py && (bx - ax) * (py - ay) - (px - ax) * (by - ay) < 0) wind--
		}
	}
	return wind !== 0
}

interface Shape {
	/** Bounding box in picture space, stroke included. */
	box: [number, number, number, number]
	fill: RGB | null
	stroke: RGB | null
	inFill: (x: number, y: number) => boolean
	onStroke: (x: number, y: number) => boolean
}

function shapeOf(p: Prim): Shape {
	const sw = p.sw ?? 3
	const h = sw / 2
	if (p.t === "line") {
		return {
			box: [
				Math.min(p.x1, p.x2) - h,
				Math.min(p.y1, p.y2) - h,
				Math.max(p.x1, p.x2) + h,
				Math.max(p.y1, p.y2) + h,
			],
			fill: null,
			stroke: paintRgb(p.stroke, "ink"),
			inFill: () => false,
			onStroke: (x, y) => segDist(x, y, p.x1, p.y1, p.x2, p.y2) <= h,
		}
	}
	const fill = paintRgb(p.fill, "none")
	const stroke = paintRgb(p.stroke, "ink")
	if (p.t === "circle") {
		return {
			box: [p.cx - p.r - h, p.cy - p.r - h, p.cx + p.r + h, p.cy + p.r + h],
			fill,
			stroke,
			inFill: (x, y) => Math.hypot(x - p.cx, y - p.cy) <= p.r,
			onStroke: (x, y) => Math.abs(Math.hypot(x - p.cx, y - p.cy) - p.r) <= h,
		}
	}
	if (p.t === "ellipse") {
		const norm = (x: number, y: number) => Math.hypot((x - p.cx) / p.rx, (y - p.cy) / p.ry)
		return {
			box: [p.cx - p.rx - h, p.cy - p.ry - h, p.cx + p.rx + h, p.cy + p.ry + h],
			fill,
			stroke,
			inFill: (x, y) => norm(x, y) <= 1,
			// Distance along the ray from the centre: close enough for strokes this thin.
			onStroke: (x, y) => {
				const n = norm(x, y)
				const r = Math.hypot(x - p.cx, y - p.cy)
				return n === 0 ? false : Math.abs(r - r / n) <= h
			},
		}
	}
	const polys = pathPolygons(p.d)
	const pts = polys.flatMap((q) => q.points)
	const xs = pts.map((q) => q[0])
	const ys = pts.map((q) => q[1])
	return {
		box: [Math.min(...xs) - h, Math.min(...ys) - h, Math.max(...xs) + h, Math.max(...ys) + h],
		fill,
		stroke,
		inFill: (x, y) => insidePolys(x, y, polys),
		onStroke: (x, y) =>
			polys.some(({ points, closed }) => {
				const n = closed ? points.length : points.length - 1
				for (let k = 0; k < n; k++) {
					const [ax, ay] = points[k]!
					const [bx, by] = points[(k + 1) % points.length]!
					if (segDist(x, y, ax, ay, bx, by) <= h) return true
				}
				return false
			}),
	}
}

export interface IconLayout {
	/** Background colour (#rrggbb). */
	background: string
	/** Corner radius of the background square, in the 100 x 100 icon space (0 = full bleed). */
	radius: number
	/** The picture's size as a share of the icon (it stays centred). */
	scale: number
}

/**
 * Draw `prims` (a 100 x 100 picture) centred on a background into a size x size RGBA buffer.
 * Outside a rounded background the pixels are transparent.
 */
export function rasterize(
	prims: Prim[],
	size: number,
	layout: IconLayout,
	samples = 4,
): Uint8Array {
	const shapes = prims.map(shapeOf)
	const bg = hexRgb(layout.background)
	const n = size * samples
	// Sub-sample colours and coverage, in icon space: px = (i + 0.5) / n * 100.
	const rgb = new Float32Array(n * n * 3)
	const alpha = new Uint8Array(n * n)
	const unit = 100 / n
	const r = layout.radius
	for (let j = 0; j < n; j++) {
		for (let i = 0; i < n; i++) {
			const x = (i + 0.5) * unit
			const y = (j + 0.5) * unit
			if (r > 0) {
				const cx = Math.min(Math.max(x, r), 100 - r)
				const cy = Math.min(Math.max(y, r), 100 - r)
				if (Math.hypot(x - cx, y - cy) > r) continue
			}
			const k = j * n + i
			alpha[k] = 1
			rgb.set(bg, k * 3)
		}
	}
	// Picture space -> icon space: icon = 50 + (pic - 50) * scale.
	const s = layout.scale
	for (const sh of shapes) {
		const [x0, y0, x1, y1] = sh.box
		const i0 = Math.max(0, Math.floor(((50 + (x0 - 50) * s) / 100) * n))
		const i1 = Math.min(n - 1, Math.ceil(((50 + (x1 - 50) * s) / 100) * n))
		const j0 = Math.max(0, Math.floor(((50 + (y0 - 50) * s) / 100) * n))
		const j1 = Math.min(n - 1, Math.ceil(((50 + (y1 - 50) * s) / 100) * n))
		for (let j = j0; j <= j1; j++) {
			for (let i = i0; i <= i1; i++) {
				const k = j * n + i
				if (!alpha[k]) continue
				const px = 50 + ((i + 0.5) * unit - 50) / s
				const py = 50 + ((j + 0.5) * unit - 50) / s
				if (sh.fill && sh.inFill(px, py)) rgb.set(sh.fill, k * 3)
				if (sh.stroke && sh.onStroke(px, py)) rgb.set(sh.stroke, k * 3)
			}
		}
	}
	const out = new Uint8Array(size * size * 4)
	const per = samples * samples
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			let cr = 0
			let cg = 0
			let cb = 0
			let ca = 0
			for (let sy = 0; sy < samples; sy++) {
				for (let sx = 0; sx < samples; sx++) {
					const k = (y * samples + sy) * n + x * samples + sx
					if (!alpha[k]) continue
					ca++
					cr += rgb[k * 3]!
					cg += rgb[k * 3 + 1]!
					cb += rgb[k * 3 + 2]!
				}
			}
			const o = (y * size + x) * 4
			if (ca > 0) {
				out[o] = Math.round(cr / ca)
				out[o + 1] = Math.round(cg / ca)
				out[o + 2] = Math.round(cb / ca)
				out[o + 3] = Math.round((ca / per) * 255)
			}
		}
	}
	return out
}
