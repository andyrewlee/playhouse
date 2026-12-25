/**
 * A course picture in Effect UI: the view functions behind every picture a lesson shows, in the
 * games, the course pages and the lesson player (islands/player).
 *
 *   Pic(h, { picture: "cat" })            a course Visual: picture, letter, numeral, dots, shape, token or text
 *   PictureArt(h, "cat", 0.6)             a picture key, drawn the best way the app can
 *   TokenArt(h, "circle-red")             a pattern token: a coloured shape, else a picture
 *   DotCard(h, 4, "ten-frame")            a dot card
 *   ArtSvg(h, prims, { label: "cat" })    @playhouse/art primitives as an <svg> (role img when it has a label)
 *
 * Styling: these elements keep the named classes the pictures have always had (`pic`, `pic-svg`,
 * `pic-emoji`, `pic-glyph`, `pic-word`, `pic-text`, `pic-many`, `pic-flip`, `pic-tag`), styled in
 * styles.css, because the lesson screens size them by where they sit (`.sp-cell .pic-emoji`, a
 * choice, a bin). They take no StyleX of their own; a caller sizes them through its own element.
 */
import {
	faceArt,
	PICTURES,
	paint,
	picture,
	sceneLabel,
	scenePicture,
	SHAPE_NAMES,
	shapeArt,
	type MoodName,
	type Paint,
	type PictureName,
	type Prim,
	type ShapeName,
} from "@playhouse/art"
import { modelArt, modelLabel, type Model, type Visual } from "@playhouse/curriculum"
import type { Html } from "effect/ui/html"
import { fallbackFor, wordFor } from "../../course/emoji"
import { myPicture } from "../../course/pictures"
import { plural } from "../../course/plural"

/** Shapes @playhouse/art draws. */
export const SHAPES: ReadonlySet<string> = new Set(SHAPE_NAMES)
/** Feelings faces @playhouse/art draws. */
export const MOODS: ReadonlySet<string> = new Set([
	"happy",
	"sad",
	"angry",
	"scared",
	"calm",
	"surprised",
])
/** Colours a pattern token may name. */
export const COLORS: ReadonlySet<string> = new Set([
	"red",
	"blue",
	"yellow",
	"green",
	"orange",
	"purple",
	"pink",
	"brown",
	"black",
	"white",
	"gray",
])

const NUMBER_WORDS = [
	"zero",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
	"twenty",
]

/** A number as it is said: "seven"; past twenty, its digits. */
export function numberWord(n: number): string {
	return NUMBER_WORDS[n] ?? String(n)
}

/** A number as it is written: "1,000,000", and "−4" with a true minus sign. */
export function digits(n: number | string): string {
	if (typeof n === "string") return n
	const text = String(n).replace("-", "−")
	return Number.isInteger(n) && Math.abs(n) >= 1000 ? text.replace(/\B(?=(\d{3})+$)/g, ",") : text
}

/** "0.2272727..., with the bar over 27" in the parts it is drawn from: 0.2, and 27 under a bar. */
export function barred(text: string): { lead: string; block: string } | undefined {
	const m = /^(−?\d+\.\d+)\.\.\., with the bar over (?:the )?(\d+)$/.exec(text)
	if (!m) return undefined
	const block = m[2]!
	let lead = m[1]!
	while (lead.endsWith(block)) lead = lead.slice(0, -block.length)
	return lead === m[1] ? undefined : { lead, block }
}

/** How many of its picture a visual shows, when it is a group to count: `{ picture: "apple", dots: 12 }`. */
export const groupOf = (v: Visual): number | undefined =>
	v.picture && v.dots !== undefined && v.dots > 1 ? v.dots : undefined

/**
 * The words under a picture: only when they say something the picture doesn't ("Book 1" on an egg).
 * None for a cat called "cat", so a picture never turns into a reading task by itself.
 */
export function captionOf(v: Visual): string | undefined {
	const drawn = v.picture ?? v.shape
	const words = v.text?.trim()
	if (!drawn || !words || groupOf(v)) return undefined
	const plain = (s: string) => s.toLowerCase().replace(/[-_]+/g, " ")
	return [drawn, v.picture ? wordFor(v.picture) : drawn].some((s) => plain(s) === plain(words))
		? undefined
		: words
}

/** Words for a visual, for speech and for the button's accessible name. */
export function visualLabel(v: Visual): string {
	if (v.text) return v.text
	if (v.picture) {
		if (groupOf(v)) return `${v.dots} ${plural(wordFor(v.picture))}`
		return (
			(!(v.picture.trim().toLowerCase() in PICTURES) && sceneLabel(v.picture)) || wordFor(v.picture)
		)
	}
	if (v.letter) return v.letter
	if (v.numeral !== undefined) return String(v.numeral)
	if (v.dots !== undefined) return v.dots === 1 ? "1 dot" : `${v.dots} dots`
	if (v.shape) return v.shape.replace(/-/g, " ")
	if (v.model) return modelLabel(v.model)
	if (v.token) return v.token.replace(/[-_]+/g, " ")
	return "picture"
}

/** Dice-style dot positions for 1 to 6 in a 100 x 100 card. */
export const DICE: Readonly<Record<number, ReadonlyArray<readonly [number, number]>>> = {
	1: [[50, 50]],
	2: [
		[28, 28],
		[72, 72],
	],
	3: [
		[25, 25],
		[50, 50],
		[75, 75],
	],
	4: [
		[28, 28],
		[72, 28],
		[28, 72],
		[72, 72],
	],
	5: [
		[25, 25],
		[75, 25],
		[50, 50],
		[25, 75],
		[75, 75],
	],
	6: [
		[28, 22],
		[72, 22],
		[28, 50],
		[72, 50],
		[28, 78],
		[72, 78],
	],
}

/** The viewBox of a 100 x 100 picture drawn at `scale` (smaller pictures get more room around them). */
export function artViewBox(scale = 1): string {
	const pad = (1 - scale) * 50
	return `${-pad - 4} ${-pad - 4} ${108 + pad * 2} ${108 + pad * 2}`
}

/** One @playhouse/art primitive as an SVG element, with the same attributes as `toSvgElements`. */
export const ArtPrim = <M>(h: Html.H<M>, p: Prim, key: number) => {
	const sw = String(p.sw ?? 3)
	if (p.t === "line")
		return h.line.key(String(key)).attrs({
			x1: String(p.x1),
			y1: String(p.y1),
			x2: String(p.x2),
			y2: String(p.y2),
			stroke: paint(p.stroke ?? "ink"),
			"stroke-width": sw,
			"stroke-linecap": "round",
		})
	const common = {
		fill: paint(p.fill),
		stroke: paint(p.stroke ?? "ink"),
		"stroke-width": sw,
		"stroke-linejoin": "round",
		"stroke-linecap": "round",
	} as const
	if (p.t === "circle")
		return h.circle
			.key(String(key))
			.attrs({ cx: String(p.cx), cy: String(p.cy), r: String(p.r), ...common })
	if (p.t === "ellipse")
		return h.ellipse.key(String(key)).attrs({
			cx: String(p.cx),
			cy: String(p.cy),
			rx: String(p.rx),
			ry: String(p.ry),
			...common,
		})
	return h.path.key(String(key)).attrs({
		d: p.d,
		...common,
		"fill-opacity": p.opacity === undefined ? undefined : String(p.opacity),
	})
}

/**
 * @playhouse/art primitives as an `<svg>` builder: `role="img"` named by `label`, or hidden from screen
 * readers with no label. The caller adds its class: `ArtSvg(h, prims, { label }).class("pic-svg")`.
 */
export const ArtSvg = <M>(
	h: Html.H<M>,
	prims: ReadonlyArray<Prim>,
	options: { readonly label?: string | undefined; readonly scale?: number | undefined } = {},
) =>
	h.svg
		.attrs({
			viewBox: artViewBox(options.scale),
			role: options.label ? "img" : undefined,
			"aria-label": options.label,
			"aria-hidden": options.label ? undefined : "true",
		})
		.children(prims.map((p, i) => ArtPrim(h, p, i)))

const picSvg = <M>(h: Html.H<M>, prims: ReadonlyArray<Prim>, label: string, scale?: number) =>
	ArtSvg(h, prims, { label, scale }).class("pic-svg")

/** A dot card: dice dots up to 6 (or scattered), a ten frame past 6. */
export const DotCard = <M>(
	h: Html.H<M>,
	n: number,
	layout: "dice" | "random" | "ten-frame" = "dice",
) => {
	if (layout === "ten-frame" || n > 6)
		return h.svg
			.class("pic-svg")
			.attrs({ viewBox: "0 0 104 44", role: "img", "aria-label": `${n} dots` })
			.children(
				Array.from({ length: 10 }, (_, i) => {
					const x = 2 + (i % 5) * 20
					const y = 2 + Math.floor(i / 5) * 20
					return h.g.key(String(i)).children(
						h.rect.attrs({
							x: String(x),
							y: String(y),
							width: "20",
							height: "20",
							fill: "#fff",
							stroke: "#222",
							"stroke-width": "2",
						}),
						i < n &&
							h.circle.attrs({
								cx: String(x + 10),
								cy: String(y + 10),
								r: "7",
								fill: "#E63946",
							}),
					)
				}),
			)
	const scatter: ReadonlyArray<readonly [number, number]> = [
		[22, 30],
		[70, 20],
		[48, 55],
		[80, 70],
		[25, 78],
		[58, 85],
	]
	const pts = layout === "random" ? scatter.slice(0, n) : (DICE[n] ?? [])
	return h.svg
		.class("pic-svg")
		.attrs({ viewBox: "0 0 100 100", role: "img", "aria-label": `${n} dots` })
		.children(
			h.rect.attrs({
				x: "2",
				y: "2",
				width: "96",
				height: "96",
				rx: "16",
				fill: "#fff",
				stroke: "#222",
				"stroke-width": "3",
			}),
			pts.map(([x, y], i) =>
				h.circle.key(String(i)).attrs({ cx: String(x), cy: String(y), r: "9", fill: "#E63946" }),
			),
		)
}

/** A picture key: @playhouse/art when it draws it, then a mood face, shape or scene, then an emoji, then the word. */
export const PictureArt = <M>(h: Html.H<M>, name: string, scale?: number) => {
	const key = name.trim().toLowerCase()
	const label = wordFor(key)
	const mine = myPicture(key)
	if (mine !== undefined)
		return h.img
			.class("pic-svg", "pic-mine")
			.attrs({ src: mine, alt: label, draggable: "false" })
			.style({ transform: scale !== undefined && scale !== 1 ? `scale(${scale})` : undefined })
	if (key in PICTURES) return picSvg(h, picture(key as PictureName), label, scale)
	if (MOODS.has(key)) return picSvg(h, faceArt(key as MoodName), label, scale)
	if (SHAPES.has(key)) return picSvg(h, shapeArt(key as ShapeName), label, scale)
	const scene = scenePicture(key, (k) => (k in PICTURES ? picture(k as PictureName) : null))
	if (scene) return picSvg(h, scene, sceneLabel(key) ?? label, scale)
	const f = fallbackFor(key)
	if (!f) return h.span.class("pic-word").children(label)
	const size = (scale ?? 1) * (f.scale ?? 1)
	const many = f.count > 1
	return h.span
		.class("pic-emoji", many && "pic-many", f.flip && "pic-flip")
		.attrs({ role: "img", "aria-label": label })
		.style({
			fontSize:
				size !== 1
					? `calc(var(--tap, 96px) * ${(0.8 * size * (many ? 0.45 : 1)).toFixed(2)})`
					: undefined,
		})
		.children(
			Array.from({ length: f.count }, (_, i) => h.span.key(String(i)).children(f.emoji)),
			f.numeral !== undefined && h.span.key("n").class("pic-tag").children(String(f.numeral)),
			f.second && h.span.key("w").class("pic-tag").children(f.second.word),
			f.second && h.span.key("e").children(f.second.emoji),
		)
}

/** A pattern token such as "circle-red" or "red": a coloured shape, else a picture, else the word. */
export const TokenArt = <M>(h: Html.H<M>, token: string, scale?: number) => {
	const parts = token.toLowerCase().split(/[-_\s]+/)
	const shape = parts.find((p) => SHAPES.has(p))
	const color = parts.find((p) => COLORS.has(p))
	if (shape || color)
		return picSvg(
			h,
			shapeArt((shape ?? "circle") as ShapeName, (color ?? "blue") as Paint),
			token.replace(/[-_]+/g, " "),
			scale,
		)
	return PictureArt(h, token, scale)
}

/** A math tool (curriculum models.ts): a fraction bar, a number line, a clock. `room` shows an array's empty grid. */
export const ModelArt = <M>(
	h: Html.H<M>,
	model: Model,
	room?: { readonly rows: number; readonly columns: number },
) => {
	const art = modelArt(model, room)
	return h.svg
		.class("pic-svg", "pic-model", art.w > art.h * 2 && "pic-wide")
		.attrs({ viewBox: `0 0 ${art.w} ${art.h}`, role: "img", "aria-label": modelLabel(model) })
		.children(
			art.prims.map((prim, i) => ArtPrim(h, prim, i)),
			art.texts.map((t, i) =>
				h.svgText
					.key(`t${i}`)
					.attrs({
						x: String(t.x),
						y: String(t.y),
						"font-size": String(t.size),
						"font-weight": "700",
						"text-anchor": "middle",
						"dominant-baseline": "central",
						fill: "#222",
					})
					.children(t.text),
			),
		)
}

/** Up to this many letters a text is shown big, like a word card; longer ones are set as reading text. */
const SHORT_TEXT = 14

/** A group to count: rows of five, every picture the same size, so two groups can be matched up. */
const PictureGroup = <M>(h: Html.H<M>, name: string, n: number) =>
	h.span
		.class("pic-group")
		.attrs({ role: "img", "aria-label": `${n} ${plural(wordFor(name))}` })
		.children(
			Array.from({ length: n }, (_, i) =>
				h.span.key(String(i)).attr("aria-hidden", "true").children(PictureArt(h, name)),
			),
		)

/** What a course Visual shows, without its frame. */
const PicInner = <M>(h: Html.H<M>, v: Visual) => {
	const words = captionOf(v)
	return words === undefined
		? PicArt(h, v)
		: h.span
				.class("pic-captioned")
				.children(PicArt(h, v), h.span.class("pic-caption").children(words))
}

const PicArt = <M>(h: Html.H<M>, v: Visual) => {
	const scale = v.size !== undefined ? Math.max(0.4, Math.min(1, v.size)) : undefined
	const many = groupOf(v)
	if (v.picture && many) return PictureGroup(h, v.picture, many)
	if (v.picture) return PictureArt(h, v.picture, scale)
	if (v.letter) return h.span.class("pic-glyph").children(v.letter)
	if (v.numeral !== undefined) return h.span.class("pic-glyph").children(digits(v.numeral))
	if (v.dots !== undefined) return DotCard(h, v.dots)
	if (v.shape)
		return SHAPES.has(v.shape)
			? picSvg(h, shapeArt(v.shape as ShapeName), v.shape, scale)
			: h.span.class("pic-word").children(v.shape)
	if (v.model) return ModelArt(h, v.model)
	if (v.token) return TokenArt(h, v.token, scale)
	if (v.text) {
		const bar = barred(v.text)
		return h.span
			.class("pic-text", v.text.length > SHORT_TEXT && "pic-line")
			.children(
				bar
					? [
							`${v.text.replace(/, with.*/, "")} = ${bar.lead}`,
							h.span.class("pic-bar").children(bar.block),
						]
					: v.text,
			)
	}
	return h.span.class("pic-word").children("?")
}

/**
 * A course Visual, as a lesson screen shows it: a `<span class="pic">` around the picture, letter,
 * numeral, dots, shape, token or text. A turned shape (a triangle on its point) is still that
 * shape; only the drawing turns.
 */
export const Pic = <M>(h: Html.H<M>, v: Visual) =>
	h.span
		.class("pic")
		.style({ transform: v.rotate ? `rotate(${v.rotate}deg)` : undefined })
		.children(PicInner(h, v))
