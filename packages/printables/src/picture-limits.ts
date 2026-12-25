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
/** The widest and highest a PNG, JPEG or WebP may be, in dots. */
const MOST_DOTS = 2048
/** How many times over a JPEG may draw itself. One that comes in slowly does so about ten times. */
const MOST_SCANS = 64

interface Part {
	readonly tag: string
	readonly attributes: string
	readonly inside: Array<Part>
	letters: number
	total?: number
	height?: number
}

/** What a style says. One inside another is read with it, and by itself. */
interface Written {
	readonly text: string
	readonly times: number
}

/**
 * Every tag and the letters between them, read once from the start: broken files are read as far as
 * they go. What is written in a style is added to `css`.
 */
const partsOf = (svg: string, css: Array<Written>): Part | undefined => {
	const root: Part = { tag: "", attributes: "", inside: [], letters: 0 }
	const open = [root]
	let styles = 0
	let at = 0
	while (at < svg.length) {
		const parent = open.at(-1)!
		const start = svg.indexOf("<", at)
		const write = (from: number, to: number) => {
			parent.letters += to - from
			if (styles > 0 && to > from) css.push({ text: svg.slice(from, to), times: styles })
		}
		write(at, start < 0 ? svg.length : start)
		if (start < 0) break
		if (svg.startsWith("<![CDATA[", start)) {
			const end = svg.indexOf("]]>", start)
			write(start + 9, end < 0 ? svg.length : end)
			if (end < 0) break
			at = end + 3
			continue
		}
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
			if (open.length > 1 && open.pop()!.tag === "style") styles--
			continue
		}
		if (/^[?!]/u.test(within)) continue
		const tag = /^[^\s/]*/u.exec(within)![0]
		const part: Part = { tag, attributes: within.slice(tag.length), inside: [], letters: 0 }
		parent.inside.push(part)
		if (within.endsWith("/")) continue
		open.push(part)
		if (tag === "style") styles++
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
	const css: Array<Written> = []
	const root = partsOf(plain, css)
	if (root === undefined) return Number.POSITIVE_INFINITY
	const byId = new Map<string, Part>()
	let count = 0
	let written = 0
	let classes = 0
	const note = (part: Part) => {
		count++
		written += part.attributes.length
		classes += /(?:^|\s)class\s*=\s*(?:"[^"]*"|'[^']*')/u.exec(part.attributes)?.[0].length ?? 0
		const id = /(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/u.exec(part.attributes)
		const name = id?.[1] ?? id?.[2]
		if (name !== undefined && !byId.has(name)) byId.set(name, part)
		for (const each of part.inside) note(each)
	}
	note(root)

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
	const markers = css.some(({ text }) => text.includes("marker"))
	for (const name of new Set(css.flatMap(({ text }) => namedIn(text)))) {
		const part = byId.get(name)
		if (part !== undefined) total += measure(part, 1) * (markers ? count + written / 4 : count)
	}
	// every rule is held against every shape, and against each of its classes
	let rules = 0
	for (const { text, times } of css) rules += (text.match(/[{,:;.#]/gu)?.length ?? 0) * times
	return total + (rules * (count + classes / 2)) / 500
}

const sizeProblem = (width: number, height: number): string | undefined =>
	width > MOST_DOTS || height > MOST_DOTS
		? `it is ${width} by ${height} dots: make it ${MOST_DOTS} or fewer each way`
		: undefined

/** A JPEG's size is in the header of its one frame, which comes before anything is drawn. */
const jpegProblem = (bytes: Uint8Array): string | undefined => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	let framed = false
	let scans = 0
	for (let at = 2; at + 4 <= bytes.length;) {
		const mark = bytes[at + 1]!
		// what is drawn lies between the marks, where an FF is always followed by one of these
		if (bytes[at] !== 0xff || mark === 0 || (mark >= 0xd0 && mark <= 0xd7) || mark === 0xff) {
			at++
			continue
		}
		if (mark === 0xd9) break
		const size = view.getUint16(at + 2)
		if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) {
			if (framed || at + 9 > bytes.length) return "it isn't a JPEG with one picture in it"
			framed = true
			const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)]
			if (width === 0 || height === 0) return "it doesn't say how big it is"
			const problem = sizeProblem(width, height)
			if (problem !== undefined) return problem
		}
		if (mark === 0xda && ++scans > MOST_SCANS)
			return "it draws itself too many times over: save it as an ordinary JPEG"
		at += 2 + size
	}
	return framed && scans > 0 ? undefined : "it isn't a whole JPEG"
}

/** A WebP says its size for the whole picture, and again for each frame: all of them are looked at. */
const webpProblem = (bytes: Uint8Array): string | undefined => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const three = (at: number) => view.getUint16(at, true) + bytes[at + 2]! * 65_536
	let drawn = false
	const look = (from: number, to: number): string | undefined => {
		for (let at = from; at + 20 <= to;) {
			const kind = String.fromCharCode(...bytes.subarray(at, at + 4))
			const size = view.getUint32(at + 4, true)
			const start = at + 8
			let problem: string | undefined
			if (kind === "VP8X") problem = sizeProblem(three(start + 4) + 1, three(start + 7) + 1)
			else if (kind === "VP8 ") {
				drawn = true
				problem = sizeProblem(
					view.getUint16(start + 6, true) & 0x3fff,
					view.getUint16(start + 8, true) & 0x3fff,
				)
			} else if (kind === "VP8L") {
				drawn = true
				const both = view.getUint32(start + 1, true)
				problem = sizeProblem((both & 0x3fff) + 1, ((both >>> 14) & 0x3fff) + 1)
			} else if (kind === "ANMF" && from === 12)
				problem =
					sizeProblem(three(start + 6) + 1, three(start + 9) + 1) ??
					look(start + 16, Math.min(to, start + size))
			if (problem !== undefined) return problem
			at = start + size + (size % 2)
		}
		return undefined
	}
	return look(12, bytes.length) ?? (drawn ? undefined : "it isn't a whole WebP")
}

const pngProblem = (bytes: Uint8Array): string | undefined => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	if (bytes.length < 33) return "it isn't a whole PNG"
	const [width, height] = [view.getUint32(16), view.getUint32(20)]
	const problem = sizeProblem(width, height)
	if (problem !== undefined) return problem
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
	if (type === "image/jpeg") return jpegProblem(bytes)
	if (type === "image/webp") return webpProblem(bytes)
	if (type !== "image/svg+xml") return undefined
	const svg = new TextDecoder().decode(bytes)
	if (/<!ENTITY/iu.test(svg)) return "it defines its own entities: write the text out"
	if (/data:\s*image\/svg/iu.test(svg)) return "it has another SVG packed inside it"
	return svgDrawing(svg) > MOST_DRAWING
		? "it is too much to draw: use fewer shapes, letters and copies of shapes"
		: undefined
}
