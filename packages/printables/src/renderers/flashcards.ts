import {
	LETTER_PICTURES,
	WORDS,
	faceArt,
	picture,
	shapeArt,
	type MoodName,
	type ShapeName,
} from "@playhouse/art"
import type { Color } from "@playhouse/curriculum"
import { INK, cutLineV, dotPattern, drawPrims, tenFrame } from "../draw"
import { wordWidth } from "../glyphs"
import { CONTENT_W, MARGIN, PAGE_H, PAGE_W, pageChrome, type PageCtx } from "../page"
import { codesFor } from "../standards-map"
import { COLOR_HEX } from "../util"
import { chunk, label, wordCentered, type Renderer, type SpecOf } from "./common"

const DEFAULT_ITEMS: Record<SpecOf<"flashcards">["set"], string[]> = {
	"letters-upper": "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
	"letters-lower": "abcdefghijklmnopqrstuvwxyz".split(""),
	numbers: Array.from({ length: 11 }, (_, i) => String(i)),
	shapes: [
		"circle",
		"square",
		"triangle",
		"rectangle",
		"oval",
		"heart",
		"diamond",
		"hexagon",
		"sphere",
		"cube",
		"cylinder",
		"cone",
	],
	colors: ["red", "blue", "yellow", "green", "orange", "purple", "pink", "brown", "black", "white"],
	feelings: ["happy", "sad", "angry", "scared", "calm", "surprised"],
	"sight-words": [],
}

const TITLES: Record<SpecOf<"flashcards">["set"], string> = {
	"letters-upper": "Letter cards",
	"letters-lower": "Letter cards",
	numbers: "Number cards",
	shapes: "Shape cards",
	colors: "Color cards",
	feelings: "Feeling cards",
	"sight-words": "Word cards",
}

const TIPS: Record<SpecOf<"flashcards">["set"], string> = {
	"letters-upper":
		"Cut out the cards. Play games, not drills: hide them around the room, match them to toys, or turn two over to find a pair.",
	"letters-lower":
		"Cut out the cards. Say the sound, not just the name. Play I Spy with a card: find something that starts with that sound.",
	numbers:
		"Cut out the cards. Put them in order, match each card to that many toys, or pick two and ask which is more.",
	shapes:
		"Cut out the cards. Go on a shape hunt around the house with a card in hand. Flat shapes vs solid shapes for the last cards.",
	colors:
		"Cut out the cards. Sort toys onto the matching color card, or play Simon Says: touch something blue.",
	feelings:
		"Cut out the cards. Act out a feeling for your child to guess, then swap. Talk about what helps when you feel that way.",
	"sight-words":
		"Cut out the cards. Read them in a quick game: hide them, flip them, or lay three out and ask your child to hand you one.",
}

export const flashcards: Renderer<"flashcards"> = (ctx, spec) => {
	const items = spec.items?.length ? spec.items : DEFAULT_ITEMS[spec.set]
	if (!items.length) return
	for (const page of chunk(items, 6)) cardPage(ctx, spec, page)
}

function cardPage(ctx: PageCtx, spec: SpecOf<"flashcards">, items: string[]): void {
	cardSheet(
		ctx,
		TITLES[spec.set],
		TIPS[spec.set],
		codesFor(spec, ctx),
		items,
		(item, cx, y, cw, ch) => card(ctx, spec.set, item, cx, y, cw, ch),
	)
}

/** One page of six cut-apart cards, 2 across and 3 down; `draw` fills each card. */
export function cardSheet(
	ctx: PageCtx,
	title: string,
	tip: string,
	codes: string[],
	items: string[],
	draw: (item: string, cx: number, y: number, cw: number, ch: number) => void,
): void {
	const { doc } = ctx
	doc.addPage({ size: "LETTER", margin: 0 })
	pageChrome(ctx, tip, codes)
	label(doc, title, MARGIN, 54, 24, { color: "#6B7280" })
	const top = 88
	const bottom = 712
	const cw = CONTENT_W / 2
	const ch = (bottom - top) / 3
	// cut lines
	cutLineV(doc, MARGIN + cw, top, bottom)
	for (let r = 0; r <= 3; r++) {
		doc
			.save()
			.lineWidth(1)
			.dash(5, { space: 5 })
			.moveTo(MARGIN, top + r * ch)
			.lineTo(PAGE_W - MARGIN, top + r * ch)
			.stroke("#A0A7B0")
			.undash()
			.restore()
	}
	cutLineV(doc, MARGIN, top, bottom)
	cutLineV(doc, PAGE_W - MARGIN, top, bottom)
	items.slice(0, 6).forEach((item, i) => {
		const cx = MARGIN + cw * (i % 2) + cw / 2
		const y = top + ch * Math.floor(i / 2)
		draw(item, cx, y, cw, ch)
	})
	void PAGE_H
}

function card(
	ctx: PageCtx,
	set: SpecOf<"flashcards">["set"],
	item: string,
	cx: number,
	y: number,
	cw: number,
	ch: number,
): void {
	const { doc } = ctx
	switch (set) {
		case "letters-upper":
		case "letters-lower": {
			const ch0 = item
			const lower = set === "letters-lower"
			const u = 44
			const pic = LETTER_PICTURES[ch0.toLowerCase()]
			wordCentered(doc, ch0, cx - (pic ? 40 : 0), y + (lower ? 6 : 40), u, "model")
			if (pic) {
				drawPrims(doc, picture(pic), cx + 80, y + ch / 2 - 10, 70)
				label(doc, WORDS[pic].word, cx + 20, y + ch / 2 + 30, 16, {
					width: 120,
					align: "center",
					font: "Regular",
				})
			}
			break
		}
		case "numbers": {
			const n = Number(item)
			wordCentered(doc, item, cx - 62, y + ch / 2 - 44, 44 * (item.length > 1 ? 0.8 : 1), "model")
			if (n <= 6) dotPattern(doc, cx + 68, y + ch / 2, 110, n)
			else if (n <= 10) tenFrame(doc, cx + 4, y + ch / 2 - 26, 26, n)
			else {
				tenFrame(doc, cx + 4, y + ch / 2 - 50, 22, 10)
				tenFrame(doc, cx + 4, y + ch / 2 + 6, 22, n - 10)
			}
			break
		}
		case "shapes": {
			drawPrims(doc, shapeArt(item as ShapeName, "blue"), cx, y + ch / 2 - 18, 130)
			label(doc, item, cx - cw / 2, y + ch - 46, 28, { width: cw, align: "center" })
			break
		}
		case "colors": {
			const hex = COLOR_HEX[item as Color] ?? "#999999"
			doc
				.save()
				.lineWidth(3)
				.circle(cx, y + ch / 2 - 18, 62)
				.fillAndStroke(hex, INK)
				.restore()
			label(doc, item, cx - cw / 2, y + ch - 46, 28, { width: cw, align: "center" })
			break
		}
		case "feelings": {
			drawPrims(doc, faceArt(item as MoodName), cx, y + ch / 2 - 18, 130)
			label(doc, item, cx - cw / 2, y + ch - 46, 28, { width: cw, align: "center" })
			break
		}
		case "sight-words": {
			const u = Math.min(34, (cw - 40) / Math.max(1, wordWidth(item)))
			wordCentered(doc, item, cx, y + ch / 2 - u * 1.4, u, "model")
			break
		}
	}
}
