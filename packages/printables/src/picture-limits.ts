/**
 * What a family's own picture may ask of whatever draws it. An agent can be told to add any file, and a
 * small one can hold a very big drawing: shapes that reuse shapes that reuse shapes, or a PNG that
 * unpacks to a thousand times its size. The server draws pages for many families, so such a picture is
 * refused when it is added, and again before it is drawn.
 */
import { inflateSync } from "node:zlib"

/** The most drawing in one picture: about one for each shape, letter or 50 characters of a path. */
const MOST_DRAWING = 10_000
/** How deep shapes may sit inside each other, or lead on to each other. */
const MOST_DEEP = 100
/** The widest and highest a PNG may be, in dots. */
const MOST_DOTS = 2048

interface Part {
	readonly tag: string
	readonly attributes: string
	readonly inside: Array<Part>
	letters: number
	total?: number
	height?: number
}

/** Every tag and the letters between them, read once from the start: broken files are read as far as they go. */
const partsOf = (svg: string): Part | undefined => {
	const root: Part = { tag: "", attributes: "", inside: [], letters: 0 }
	const open = [root]
	let at = 0
	while (at < svg.length) {
		const parent = open.at(-1)!
		const start = svg.indexOf("<", at)
		parent.letters += (start < 0 ? svg.length : start) - at
		if (start < 0) break
		if (svg.startsWith("<!--", start)) {
			const end = svg.indexOf("-->", start)
			if (end < 0) break
			at = end + 3
			continue
		}
		let end = start + 1
		let quote = ""
		for (; end < svg.length; end++) {
			const c = svg[end]!
			if (quote !== "") quote = c === quote ? "" : quote
			else if (c === '"' || c === "'") quote = c
			else if (c === ">") break
		}
		at = end + 1
		const within = svg.slice(start + 1, end)
		if (within.startsWith("/")) {
			if (open.length > 1) open.pop()
			continue
		}
		if (/^[?!]/u.test(within)) continue
		const tag = /^[^\s/]*/u.exec(within)![0]
		const part: Part = { tag, attributes: within.slice(tag.length), inside: [], letters: 0 }
		parent.inside.push(part)
		if (within.endsWith("/")) continue
		open.push(part)
		if (open.length > MOST_DEEP) return undefined
	}
	return root
}

const NAMED = /(?:href\s*=\s*["']\s*#|url\(\s*["']?\s*#)([^"')\s]+)/gu
const namedIn = (text: string) => Array.from(text.matchAll(NAMED), (each) => each[1]!)

/** How much drawing an SVG comes to with every reuse of a shape counted; Infinity when it is too deep. */
export const svgDrawing = (svg: string): number => {
	const plain = svg.replaceAll(/&#(?:x([0-9a-f]{1,6})|([0-9]{1,7}));/giu, (_, hex, dec) => {
		const code = hex === undefined ? Number(dec) : Number.parseInt(hex, 16)
		return code <= 0x10ffff ? String.fromCodePoint(code) : ""
	})
	const root = partsOf(plain)
	if (root === undefined) return Number.POSITIVE_INFINITY
	const byId = new Map<string, Part>()
	let count = 0
	let written = 0
	const styles: Array<string> = []
	const note = (part: Part) => {
		count++
		written += part.attributes.length
		const id = /(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/u.exec(part.attributes)
		const name = id?.[1] ?? id?.[2]
		if (name !== undefined && !byId.has(name)) byId.set(name, part)
		for (const each of part.inside) note(each)
	}
	note(root)
	for (const [style] of plain.matchAll(/<style[^>]*>[^<]*/gu)) styles.push(style)

	const measure = (part: Part, deep: number): number => {
		if (part.total !== undefined && deep + part.height! <= MOST_DEEP) return part.total
		if (deep > MOST_DEEP) return Number.POSITIVE_INFINITY
		// a shape that leads back to itself is drawn no further
		part.total = 0
		part.height = 0
		let total = 1 + part.attributes.length / 50 + (part.tag === "style" ? 0 : part.letters)
		let height = 0
		const add = (next: Part | undefined, times: number) => {
			if (next === undefined) return
			total += times * measure(next, deep + 1)
			height = Math.max(height, (next.height ?? 0) + 1)
		}
		for (const each of part.inside) add(each, 1)
		// a marker is drawn at every point of its line
		const points = part.attributes.includes("marker") ? 1 + part.attributes.length / 4 : 1
		for (const name of namedIn(part.attributes)) add(byId.get(name), points)
		part.total = total
		part.height = height
		return total
	}
	let total = measure(root, 0)
	// what a style names may be drawn for every shape
	const css = styles.join(" ")
	for (const name of new Set(namedIn(css))) {
		const part = byId.get(name)
		if (part !== undefined)
			total += measure(part, 1) * (css.includes("marker") ? count + written / 4 : count)
	}
	return total
}

const pngProblem = (bytes: Uint8Array): string | undefined => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	if (bytes.length < 33) return "it isn't a whole PNG"
	const [width, height] = [view.getUint32(16), view.getUint32(20)]
	if (width > MOST_DOTS || height > MOST_DOTS)
		return `it is ${width} by ${height} dots: make it ${MOST_DOTS} or fewer each way`
	const packed: Array<Uint8Array> = []
	for (let at = 8; at + 12 <= bytes.length;) {
		const size = view.getUint32(at)
		if (at + 12 + size > bytes.length) break
		if (String.fromCharCode(...bytes.subarray(at + 4, at + 8)) === "IDAT")
			packed.push(bytes.subarray(at + 8, at + 8 + size))
		at += 12 + size
	}
	try {
		// at most four colors of two bytes for each dot, and a little for each row
		inflateSync(Buffer.concat(packed), { maxOutputLength: (width * 8 + 16) * (height + 16) })
		return undefined
	} catch {
		return "its picture data can't be unpacked, or is far bigger than the picture"
	}
}

/** Why a picture can't be used, in words that end a sentence, or undefined when it can. */
export const pictureProblem = (type: string, bytes: Uint8Array): string | undefined => {
	if (type === "image/png") return pngProblem(bytes)
	if (type !== "image/svg+xml") return undefined
	const svg = new TextDecoder().decode(bytes)
	if (/<!ENTITY/iu.test(svg)) return "it defines its own entities: write the text out"
	if (/data:\s*image\/svg/iu.test(svg)) return "it has another SVG packed inside it"
	return svgDrawing(svg) > MOST_DRAWING
		? "it is too much to draw: use fewer shapes, letters and copies of shapes"
		: undefined
}
