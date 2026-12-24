import {
	LEVEL_NAMES,
	type Area,
	type LearnerProfile,
	type LevelId,
	type Milestone,
	type PrintableSpec,
} from "@playhouse/curriculum"
import { INK, MUTED, box, checkbox, drawPrims, type Doc } from "./draw"
import { CONTENT_W, MARGIN, PAGE_W, createDoc, newPage, type PageCtx } from "./page"
import { renderSpec } from "./renderers"
import { wordCentered } from "./renderers/common"
import { cardSheet } from "./renderers/flashcards"
import { wordWidth } from "./glyphs"
import { pictureByKey } from "./util"

const AREA_LABEL: Record<Area, string> = {
	literacy: "Language and literacy",
	math: "Math",
	science: "Science",
	history: "History and social studies",
	motor: "Body and hands",
	social: "Feelings and friends",
	world: "World and computers",
}

/** What the level-wide flashcards and progress checklist need to know about a level (print.ts fills it from the course). */
export interface LevelSheet {
	id: LevelId
	name: string
	summary: string
	/** The skills to tick on the progress checklist (course.ts courseMilestones). */
	milestones: Milestone[]
}

export function levelLabel(level: Pick<LevelSheet, "id">): string {
	return LEVEL_NAMES[level.id]
}

/** Collect a PDF document into a Buffer. */
export function finish(doc: Doc): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = []
		doc.on("data", (c: Buffer) => chunks.push(c))
		doc.on("end", () => resolve(Buffer.concat(chunks)))
		doc.on("error", reject)
		doc.end()
	})
}

// ------------------------------------------------------------------ flashcards per level
/** `sightWords` are the words the level's lessons teach (course.ts courseSightWords). */
export function levelFlashcardSpecs(
	level: Pick<LevelSheet, "id">,
	sightWords: string[] = [],
): PrintableSpec[] {
	const sight = [...new Set(sightWords)]
	const nums = (n: number) => Array.from({ length: n + 1 }, (_, i) => String(i))
	switch (level.id) {
		case "k1":
			return [
				{ kind: "flashcards", set: "letters-upper" },
				{ kind: "flashcards", set: "numbers", items: nums(10) },
				{
					kind: "flashcards",
					set: "shapes",
					items: [
						"circle",
						"square",
						"triangle",
						"rectangle",
						"oval",
						"hexagon",
						"heart",
						"diamond",
					],
				},
				{ kind: "flashcards", set: "colors" },
				{ kind: "flashcards", set: "feelings" },
			]
		case "k2":
			return [
				{ kind: "flashcards", set: "letters-lower" },
				{ kind: "flashcards", set: "letters-upper" },
				{ kind: "flashcards", set: "numbers", items: nums(20) },
				{ kind: "flashcards", set: "shapes" },
				...(sight.length
					? [{ kind: "flashcards", set: "sight-words", items: sight } as PrintableSpec]
					: []),
			]
		case "k3":
			return [
				...(sight.length
					? [{ kind: "flashcards", set: "sight-words", items: sight } as PrintableSpec]
					: []),
				{ kind: "flashcards", set: "letters-lower" },
				{ kind: "flashcards", set: "numbers", items: nums(20) },
				{ kind: "flashcards", set: "shapes" },
			]
		case "g1":
		case "g2":
			// Grade 1 counts and reads numerals to 120, Grade 2 to 1000: number cards to 20 for quick recall, plus the
			// lessons' own sight words.
			return [
				...(sight.length
					? [{ kind: "flashcards", set: "sight-words", items: sight } as PrintableSpec]
					: []),
				{ kind: "flashcards", set: "numbers", items: nums(20) },
			]
		case "g3":
		case "g4":
		case "g5":
		case "g6":
		case "g7":
		case "g8":
			// Older children: the lessons' own words, else shape names for geometry talk.
			return sight.length
				? [{ kind: "flashcards", set: "sight-words", items: sight }]
				: [{ kind: "flashcards", set: "shapes" }]
	}
}

/**
 * `computingWords` (the words the level's computing lessons teach) adds "Computer words" cards after
 * the level's sets: the word in model handwriting, with its picture when there is one (robot, bug).
 */
export async function renderLevelFlashcards(
	level: LevelSheet,
	profile?: LearnerProfile,
	sightWords: string[] = [],
	computingWords: string[] = [],
): Promise<Buffer> {
	const doc = createDoc(`${levelLabel(level)} flashcards`)
	levelFlashcardSpecs(level, sightWords).forEach((spec, i) =>
		renderSpec(
			{
				doc,
				level: level.id,
				profile,
				seed: `${level.id}-cards-${i}`,
				label: `${levelLabel(level)} · Flashcards`,
			},
			spec,
		),
	)
	computingWordCards(
		{
			doc,
			level: level.id,
			profile,
			seed: `${level.id}-cards-cs`,
			label: `${levelLabel(level)} · Flashcards`,
		},
		computingWords,
	)
	return finish(doc)
}

const COMPUTING_TIP =
	'Cut out the cards. Use the words while you play robot: "Give me the steps." "Is there a bug?" "Let\'s repeat it." Read a card and ask what it means.'

/** "Computer words" cards, six to a page. */
export function computingWordCards(ctx: PageCtx, words: string[]): number {
	let pages = 0
	for (let i = 0; i < words.length; i += 6) {
		cardSheet(
			ctx,
			"Computer words",
			COMPUTING_TIP,
			["PK.CS"],
			words.slice(i, i + 6),
			(word, cx, y, cw, ch) => {
				const pic = pictureByKey(word)
				const u = Math.min(30, (cw - 40) / Math.max(1, wordWidth(word)))
				if (pic) {
					drawPrims(ctx.doc, pic, cx, y + ch * 0.36, Math.min(96, ch * 0.5))
					wordCentered(ctx.doc, word, cx, y + ch * 0.66, Math.min(u, 26), "model")
				} else {
					wordCentered(ctx.doc, word, cx, y + ch / 2 - u * 1.4, u, "model")
				}
			},
		)
		pages++
	}
	return pages
}

// ------------------------------------------------------------------ progress checklist
export async function renderChecklist(
	level: LevelSheet,
	profile?: LearnerProfile,
): Promise<Buffer> {
	const doc = createDoc(`${levelLabel(level)} progress checklist`)
	const ctx: PageCtx = {
		doc,
		level: level.id,
		profile,
		seed: level.id,
		label: `${levelLabel(level)} · Progress checklist`,
	}
	const colW = 56
	const skillW = CONTENT_W - colW * 4
	const startPage = (first: boolean) => {
		newPage(
			ctx,
			null,
			`${level.name} progress checklist`,
			"Check in about every 10 weeks. Watch during play instead of quizzing. Mark ✓ for most of the time, ~ for sometimes, and leave blank for not yet.",
			{
				codes: [],
				noName: false,
				titleSize: 24,
			},
		)
		let y = 124
		if (first && level.summary) {
			doc
				.font("Adult")
				.fontSize(10.5)
				.fillColor(INK)
				.text(level.summary, MARGIN, y, { width: CONTENT_W })
			y = doc.y + 8
		}
		doc.font("AdultBold").fontSize(10).fillColor(MUTED)
		for (let i = 0; i < 4; i++) {
			const x = MARGIN + skillW + i * colW
			doc.text(`Check ${i + 1}`, x, y, { width: colW, align: "center", lineBreak: false })
			doc
				.save()
				.lineWidth(0.6)
				.moveTo(x + 8, y + 26)
				.lineTo(x + colW - 8, y + 26)
				.stroke(MUTED)
				.restore()
			doc
				.font("Adult")
				.fontSize(10)
				.text("date", x, y + 28, { width: colW, align: "center", lineBreak: false })
				.font("AdultBold")
				.fontSize(10)
		}
		return y + 42
	}
	let y = startPage(true)
	const areas: Area[] = ["literacy", "math", "science", "history", "motor", "social", "world"]
	for (const area of areas) {
		const ms = level.milestones.filter((m) => m.area === area)
		if (!ms.length) continue
		if (y > 660) y = startPage(false)
		box(doc, MARGIN, y, CONTENT_W, 20, { fill: "#FFF4D6", stroke: "#FFF4D6", r: 4, lw: 0.5 })
		doc
			.font("AdultBold")
			.fontSize(11.5)
			.fillColor(INK)
			.text(AREA_LABEL[area], MARGIN + 6, y + 5, { lineBreak: false })
		y += 26
		for (const m of ms) {
			doc.font("AdultBold").fontSize(10.5)
			const h1 = doc.heightOfString(m.skill, { width: skillW - 10 })
			doc.font("Adult").fontSize(10)
			const checkText = `${m.check}${m.standards.length ? `  (${m.standards.join(", ")})` : ""}`
			const h2 = doc.heightOfString(checkText, { width: skillW - 10 })
			const h = Math.max(24, h1 + h2 + 6)
			if (y + h > 712) y = startPage(false)
			doc
				.font("AdultBold")
				.fontSize(10.5)
				.fillColor(INK)
				.text(m.skill, MARGIN, y, { width: skillW - 10 })
			doc
				.font("Adult")
				.fontSize(10)
				.fillColor(MUTED)
				.text(checkText, MARGIN, y + h1 + 1, { width: skillW - 10 })
			for (let i = 0; i < 4; i++)
				checkbox(doc, MARGIN + skillW + i * colW + colW / 2 - 8, y + 2, 16)
			y += h + 4
			doc
				.save()
				.lineWidth(0.5)
				.moveTo(MARGIN, y - 2)
				.lineTo(PAGE_W - MARGIN, y - 2)
				.stroke("#E5E7EB")
				.restore()
		}
		y += 6
	}
	if (!level.milestones.length) {
		doc
			.font("Adult")
			.fontSize(12)
			.fillColor(MUTED)
			.text("No milestones are defined for this level yet.", MARGIN, y)
	}
	return finish(doc)
}
