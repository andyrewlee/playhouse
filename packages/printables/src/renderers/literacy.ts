import { LETTER_PICTURES, WORDS, picture, type PictureName } from "@playhouse/art"
import { GLYPHS, wordWidth } from "../glyphs"
import {
	ACCENT,
	INK,
	MUTED,
	START,
	box,
	cutLine,
	dashedRect,
	drawGlyph,
	drawGuides,
	drawPrims,
	drawWord,
} from "../draw"
import { CONTENT_BOTTOM, CONTENT_TOP, CONTENT_W, MARGIN, PAGE_W, byPace, newPage } from "../page"
import { letterPicture, pick, rng, shuffle } from "../util"
import {
	SOUND_HINT,
	cap,
	chunk,
	fitU,
	glyphCentered,
	hasDescender,
	label,
	rowHeight,
	wordCentered,
	writingRow,
	type Renderer,
} from "./common"

// ------------------------------------------------------------------ letter-trace
export const letterTrace: Renderer<"letter-trace"> = (ctx, spec) => {
	const { doc } = ctx
	const up = spec.letter.toUpperCase()
	const lo = spec.letter.toLowerCase()
	const pic = spec.picture ?? letterPicture(lo, ctx)
	const word = spec.word ?? (pic ? WORDS[pic].word : "")
	const title = spec.case === "both" ? `${up} ${lo}` : spec.case === "upper" ? up : lo
	const sound = SOUND_HINT[lo] ?? ""
	newPage(
		ctx,
		spec,
		title,
		`Start at the green dot and follow the arrow. Trace with a finger first, then a crayon. Say the sound ${sound}. The empty space at the end is for writing on their own. Praise trying, not perfect lines.`,
	)

	// Model letters with hints on guides
	const models = spec.case === "both" ? [up, lo] : spec.case === "upper" ? [up] : [lo]
	const u = 50
	const desc = models.some((m) => hasDescender(m))
	const top = CONTENT_TOP + 8
	drawGuides(doc, MARGIN, top, 330, u, { descender: desc })
	let x = MARGIN + 24
	for (const m of models) {
		x += drawGlyph(doc, GLYPHS[m]!, x, top, u, "model", { hints: true }) + 50
	}
	// Picture and word
	if (pic) {
		drawPrims(doc, picture(pic), 470, top + 46, 100)
		if (word) {
			doc.font("Bold").fontSize(30)
			const first = word.charAt(0)
			const rest = word.slice(1)
			const w = doc.widthOfString(word)
			const wx = 470 - w / 2
			doc
				.fillColor(ACCENT)
				.text(first, wx, top + 100, { continued: true, lineBreak: false })
				.fillColor(INK)
				.text(rest, { lineBreak: false })
		}
	}

	// Practice rows
	let y = top + rowHeight(u, desc) + 50
	const ru = 34
	const rows: { item: string; models: number; blank?: number }[] = []
	if (spec.case === "both") {
		rows.push(
			{ item: up, models: 1 },
			{ item: lo, models: 1 },
			{ item: `${up}${lo}`, models: 0 },
			{ item: lo, models: 0 },
			{ item: `${up}${lo}`, models: 0, blank: 0.6 },
		)
	} else {
		const l = spec.case === "upper" ? up : lo
		rows.push(
			{ item: l, models: 1 },
			{ item: l, models: 0 },
			{ item: l, models: 0 },
			{ item: l, models: 0 },
			{ item: l, models: 0, blank: 0.65 },
		)
	}
	for (const r of rows) {
		const h = rowHeight(ru, hasDescender(r.item))
		if (y + h > CONTENT_BOTTOM) break
		writingRow(doc, MARGIN, y, CONTENT_W, ru, r.item, { models: r.models, blankFrac: r.blank })
		y += h + (hasDescender(r.item) ? 30 : 20)
	}
}

// ------------------------------------------------------------------ letter-find
const LOOKALIKES: Record<string, string> = {
	A: "HVNKR",
	B: "DPRE",
	C: "GOQU",
	D: "BOPQ",
	E: "FBLH",
	F: "EPTI",
	G: "CQOS",
	H: "NAMK",
	I: "LTJ",
	J: "ILU",
	K: "XRH",
	L: "IJE",
	M: "NWH",
	N: "MHZ",
	O: "QCD",
	P: "BRF",
	Q: "OGC",
	R: "PBK",
	S: "ZCG",
	T: "IFL",
	U: "VJC",
	V: "UYW",
	W: "MVN",
	X: "KYZ",
	Y: "VXT",
	Z: "SNX",
	a: "doeq",
	b: "dph",
	c: "oea",
	d: "bqa",
	e: "ca",
	f: "tl",
	g: "qpy",
	h: "nb",
	i: "lj",
	j: "iy",
	k: "hx",
	l: "it",
	m: "nw",
	n: "mhu",
	o: "ca",
	p: "qbd",
	q: "pgd",
	r: "nv",
	s: "zc",
	t: "fl",
	u: "vn",
	v: "uwy",
	w: "mv",
	x: "kz",
	y: "vg",
	z: "sx",
}

export const letterFind: Renderer<"letter-find"> = (ctx, spec) => {
	const { doc } = ctx
	const target = spec.case === "upper" ? spec.letter.toUpperCase() : spec.letter.toLowerCase()
	const r = rng(ctx.seed + target)
	newPage(
		ctx,
		spec,
		`Find ${target}`,
		`Say "${target}" together, then color every ${target}. Count how many you found. Look-alike letters are there on purpose.`,
	)
	// Target badge
	box(doc, MARGIN, CONTENT_TOP - 4, 110, 100, { fill: "#FFF4D6", stroke: "#E0B000" })
	glyphCentered(doc, target, MARGIN + 55, CONTENT_TOP + 8, 36, "model")
	const pic = letterPicture(target, ctx)
	if (pic) drawPrims(doc, picture(pic), MARGIN + 175, CONTENT_TOP + 46, 90)
	label(doc, "Color every", MARGIN + 240, CONTENT_TOP + 22, 28)
	glyphCentered(doc, target, MARGIN + 470, CONTENT_TOP + 10, 22, "model", false, ACCENT)

	const cols = byPace(ctx, 4, 5, 6)
	const rows = byPace(ctx, 4, 5, 5)
	const n = cols * rows
	const targets = Math.round(n * 0.35)
	const pool = (LOOKALIKES[target] ?? "").split("")
	const others = spec.case === "upper" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "abcdefghijklmnopqrstuvwxyz"
	const cells: string[] = []
	for (let i = 0; i < n; i++)
		cells.push(
			i < targets
				? target
				: r() < 0.7 && pool.length
					? pick(r, pool)
					: pick(r, others.replace(target, "").split("")),
		)
	const grid = shuffle(r, cells)
	const top = CONTENT_TOP + 120
	const cw = CONTENT_W / cols
	const ch = (CONTENT_BOTTOM - top) / rows
	const radius = Math.min(cw, ch) * 0.42
	const u = radius * 0.5
	grid.forEach((l, i) => {
		const cx = MARGIN + cw * (i % cols) + cw / 2
		const cy = top + ch * Math.floor(i / cols) + ch / 2
		doc.save().lineWidth(2).circle(cx, cy, radius).stroke("#B0B8C2").restore()
		const lower = l === l.toLowerCase()
		const ty = lower ? cy - u * 1.5 - (hasDescender(l) ? -u * 0.4 : 0) : cy - u
		glyphCentered(doc, l, cx, ty, u, "model")
	})
}

// ------------------------------------------------------------------ beginning-sound
export const beginningSound: Renderer<"beginning-sound"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + spec.letters.join(""))
	const lower = ctx.level !== "k1"
	newPage(
		ctx,
		spec,
		"First sound",
		"Say the picture's name slowly and stretch the first sound (sssun). Circle the letter that makes that sound.",
	)
	const rows = byPace(ctx, 3, 4, 5)
	const letters = spec.letters.map((l) => l.toLowerCase()).filter((l) => LETTER_PICTURES[l])
	const chosen = shuffle(r, letters.length ? letters : ["s", "a", "t", "m"])
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / rows
	const alphabet = "abcdefghijklmnoprstuvwz".split("")
	for (let i = 0; i < rows; i++) {
		const l = chosen[i % chosen.length]!
		const pic = letterPicture(l, ctx) ?? LETTER_PICTURES[l]!
		const cy = CONTENT_TOP + rowH * i + rowH / 2
		const size = Math.min(rowH * 0.82, 110)
		drawPrims(doc, picture(pic), MARGIN + 70, cy, size)
		const distract = shuffle(
			r,
			[...new Set([...letters, ...alphabet])].filter((x) => x !== l),
		).slice(0, 2)
		const choices = shuffle(r, [l, ...distract])
		choices.forEach((c, j) => {
			const cx = MARGIN + 230 + j * 125
			const rad = Math.min(rowH * 0.4, 50)
			doc.save().lineWidth(2).circle(cx, cy, rad).stroke("#B0B8C2").restore()
			const ch = lower ? c : c.toUpperCase()
			const u = rad * 0.45
			glyphCentered(doc, ch, cx, lower ? cy - u * 1.5 : cy - u, u, "model")
		})
		if (i < rows - 1)
			doc
				.save()
				.lineWidth(0.8)
				.moveTo(MARGIN, cy + rowH / 2)
				.lineTo(PAGE_W - MARGIN, cy + rowH / 2)
				.stroke("#E5E7EB")
				.restore()
	}
}

// ------------------------------------------------------------------ name-trace
export const nameTrace: Renderer<"name-trace"> = (ctx, spec) => {
	const { doc } = ctx
	const raw = ctx.profile?.name?.trim()
	// Keep the family's spelling and casing; just make sure each part starts with a capital.
	const name = raw
		? raw
				.split(/([\s-]+)/)
				.map((part) => cap(part))
				.join("")
		: ""
	newPage(
		ctx,
		spec,
		"My name",
		name
			? "Trace the name together, starting at each green dot. Then try the last row alone. Capital first, then lowercase."
			: "Write the name on the top row in yellow highlighter (capital first, then lowercase). Your child traces over it, then copies it below.",
	)
	const top = CONTENT_TOP + 6
	if (name) {
		const u = fitU(name, CONTENT_W - 40, 46)
		const desc = hasDescender(name)
		drawGuides(doc, MARGIN, top, CONTENT_W, u, { descender: desc })
		drawWord(doc, name, MARGIN + 20, top, u, "model", { hints: true })
		let y = top + rowHeight(u, desc) + 34
		const ru = fitU(name, CONTENT_W - 40, 34)
		const rh = rowHeight(ru, desc)
		while (y + rh <= CONTENT_BOTTOM) {
			drawGuides(doc, MARGIN, y, CONTENT_W, ru, { descender: desc })
			const last = y + rh * 2 + 30 > CONTENT_BOTTOM
			if (!last) {
				// Repeat the name along the row when it fits (short names), so the row is not mostly empty.
				const w = wordWidth(name) * ru
				for (let x = MARGIN + 20; x + w <= MARGIN + CONTENT_W - 10; x += w + ru * 1.6)
					drawWord(doc, name, x, y, ru, "trace")
			} else drawWord(doc, name.charAt(0), MARGIN + 20, y, ru, "faint")
			y += rh + 30
		}
	} else {
		const u = 38
		let y = top
		while (y + rowHeight(u, true) <= CONTENT_BOTTOM) {
			drawGuides(doc, MARGIN, y, CONTENT_W, u, { descender: true })
			y += rowHeight(u, true) + 26
		}
	}
}

// ------------------------------------------------------------------ rhyme-match
export const rhymeMatch: Renderer<"rhyme-match"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + "rhyme")
	newPage(
		ctx,
		spec,
		"Rhyme time",
		"Say both names out loud: cat, hat. Do they sound the same at the end? Draw a line between pictures that rhyme.",
	)
	const n = Math.min(spec.pairs.length, byPace(ctx, 3, 4, 5))
	const pairs = spec.pairs.slice(0, n)
	const right = shuffle(
		r,
		pairs.map((p) => p[1]),
	)
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / Math.max(n, 3)
	pairs.forEach(([a], i) => {
		const cy = CONTENT_TOP + rowH * i + rowH / 2
		const size = Math.min(rowH * 0.72, 110)
		drawPrims(doc, picture(a), MARGIN + 80, cy - 10, size)
		label(doc, WORDS[a].word, MARGIN, cy + size / 2 - 8, 22, { width: 160, align: "center" })
		doc.circle(MARGIN + 190, cy, 7).fill(INK)
		const b = right[i]!
		drawPrims(doc, picture(b), PAGE_W - MARGIN - 80, cy - 10, size)
		label(doc, WORDS[b].word, PAGE_W - MARGIN - 160, cy + size / 2 - 8, 22, {
			width: 160,
			align: "center",
		})
		doc.circle(PAGE_W - MARGIN - 190, cy, 7).fill(INK)
	})
}

// ------------------------------------------------------------------ syllable-clap
export const syllableClap: Renderer<"syllable-clap"> = (ctx, spec) => {
	const { doc } = ctx
	newPage(
		ctx,
		spec,
		"Clap the parts",
		"Say the word and clap each part (ba-na-na = 3 claps). Color one circle for each clap.",
	)
	const n = Math.min(spec.pictures.length, byPace(ctx, 3, 4, 5))
	const rowH = (CONTENT_BOTTOM - CONTENT_TOP) / Math.max(n, 3)
	spec.pictures.slice(0, n).forEach((p, i) => {
		const cy = CONTENT_TOP + rowH * i + rowH / 2
		drawPrims(doc, picture(p), MARGIN + 60, cy, Math.min(rowH * 0.8, 110))
		label(doc, WORDS[p].word, MARGIN + 130, cy - 16, 28)
		for (let k = 0; k < 4; k++)
			doc
				.save()
				.lineWidth(2.5)
				.circle(MARGIN + 316 + k * 60, cy, 24)
				.stroke(INK)
				.restore()
	})
}

// ------------------------------------------------------------------ cvc-build
const WORD_TO_PICTURE = new Map<string, PictureName>(
	(Object.keys(WORDS) as PictureName[]).map((p) => [WORDS[p].word, p]),
)

export const cvcBuild: Renderer<"cvc-build"> = (ctx, spec) => {
	const { doc } = ctx
	const r = rng(ctx.seed + spec.words.join(""))
	for (const words of chunk(spec.words, byPace(ctx, 3, 4, 4))) {
		newPage(
			ctx,
			spec,
			"Build the word",
			"Say the word slowly: c-a-t. Find the letter for each sound, cut it out and glue it in a box. Then blend: cat!",
		)
		const area = 470 - CONTENT_TOP
		const rowH = area / Math.max(words.length, 3)
		const cell = Math.min(70, rowH * 0.8)
		words.forEach((w, i) => {
			const cy = CONTENT_TOP + rowH * i + rowH / 2
			const pic = WORD_TO_PICTURE.get(w)
			if (pic) drawPrims(doc, picture(pic), MARGIN + 70, cy, Math.min(rowH * 0.85, 100))
			else {
				dashedRect(doc, MARGIN + 25, cy - cell / 2 - 6, 90, cell + 12)
				label(doc, "draw it", MARGIN + 25, cy - 8, 12, {
					width: 90,
					align: "center",
					font: "Regular",
					color: MUTED,
				})
			}
			for (let k = 0; k < w.length; k++)
				box(doc, MARGIN + 190 + k * (cell + 14), cy - cell / 2, cell, cell, { r: 8, lw: 2.5 })
			if (!pic) wordCentered(doc, w, MARGIN + 470, cy - 18, 14, "trace")
		})
		cutLine(doc, 488)
		const tiles = shuffle(
			r,
			words.flatMap((w) => w.split("")),
		)
		const tile = Math.min(62, (CONTENT_W - 10) / Math.min(tiles.length, 8) - 8)
		const perRow = Math.floor(CONTENT_W / (tile + 8))
		tiles.forEach((t, i) => {
			const x = MARGIN + (i % perRow) * (tile + 8)
			const y = 508 + Math.floor(i / perRow) * (tile + 12)
			dashedRect(doc, x, y, tile, tile, "#8A9099", 6)
			glyphCentered(doc, t, x + tile / 2, y + tile / 2 - tile * 0.32 * 1.5, tile * 0.32, "model")
		})
	}
}

// ------------------------------------------------------------------ sight-words
export const sightWords: Renderer<"sight-words"> = (ctx, spec) => {
	const { doc } = ctx
	const perPage = byPace(ctx, 2, 3, 3)
	const pages = Math.max(1, Math.ceil(spec.words.length / perPage))
	for (const words of chunk(spec.words, Math.ceil(spec.words.length / pages))) {
		newPage(
			ctx,
			spec,
			"Words I know",
			"Read the word together and point to each letter. Trace it, then write it on the empty line. Look for it in a book today.",
		)
		const slot = (CONTENT_BOTTOM - CONTENT_TOP) / Math.max(words.length, 2.6)
		words.forEach((w, i) => {
			const y = CONTENT_TOP + 6 + slot * i
			const u = Math.min(32, (CONTENT_W - 24) / (wordWidth(w) * 3 + 6))
			const desc = hasDescender(w)
			const top = y + 4
			// big word + traces on one row
			drawGuides(doc, MARGIN, top, CONTENT_W, u, { descender: desc })
			const ww = wordWidth(w) * u
			drawWord(doc, w, MARGIN + 12, top, u, "model", { color: ACCENT })
			let x = MARGIN + 12 + ww + u * 2
			while (x + ww < MARGIN + CONTENT_W - 6) {
				drawWord(doc, w, x, top, u, "trace")
				x += ww + u * 2
			}
			// blank row
			drawGuides(doc, MARGIN, top + rowHeight(u, desc) + 22, CONTENT_W, u, { descender: desc })
		})
	}
}

// ------------------------------------------------------------------ read-sentences
export const readSentences: Renderer<"read-sentences"> = (ctx, spec) => {
	const { doc } = ctx
	for (const sentences of chunk(spec.sentences, byPace(ctx, 2, 3, 3))) {
		newPage(
			ctx,
			spec,
			"Read and draw",
			"Point under each word as you read, left to right. Then draw a picture that shows the sentence.",
		)
		const slot = (CONTENT_BOTTOM - CONTENT_TOP) / Math.max(sentences.length, 2)
		sentences.forEach((s, i) => {
			const y = CONTENT_TOP + slot * i
			doc.font("Bold").fontSize(30).fillColor(INK)
			const words = s.split(/\s+/)
			let x = MARGIN + 6
			for (const w of words) {
				const ww = doc.widthOfString(w)
				if (x + ww > PAGE_W - MARGIN) break
				doc.text(w, x, y, { lineBreak: false })
				doc.circle(x + ww / 2, y + 42, 3.5).fill(START)
				doc.fillColor(INK)
				x += ww + doc.widthOfString(" ") * 1.4
			}
			dashedRect(doc, MARGIN, y + 56, CONTENT_W, slot - 72)
		})
	}
}

// ------------------------------------------------------------------ draw-write
export const drawWrite: Renderer<"draw-write"> = (ctx, spec) => {
	const { doc } = ctx
	newPage(
		ctx,
		spec,
		"Draw and write",
		"Read the question aloud. Your child draws first, then says a sentence. Help them stretch each word's sounds and write what they hear; invented spelling is fine.",
	)
	doc
		.font("Bold")
		.fontSize(26)
		.fillColor(INK)
		.text(spec.prompt, MARGIN, CONTENT_TOP - 8, { width: CONTENT_W, align: "center" })
	const boxTop = CONTENT_TOP + 60
	box(doc, MARGIN, boxTop, CONTENT_W, 330, { lw: 2.5, stroke: "#9AA5B1" })
	const u = 24
	let y = boxTop + 360
	drawGuides(doc, MARGIN, y, CONTENT_W, u, { descender: true })
	if (spec.starter) drawWord(doc, spec.starter, MARGIN + 12, y, u, "trace")
	y += rowHeight(u, true) + 18
	drawGuides(doc, MARGIN, y, CONTENT_W, u, { descender: true })
}
