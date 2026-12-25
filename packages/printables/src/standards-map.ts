import type { ManipulativeKind, PrintableKind, PrintableSpec } from "@playhouse/curriculum"
import type { PageCtx } from "./page"

/** The Common Core (and program) codes each kind of worksheet builds toward. */
export const KIND_CODES: Record<PrintableKind, string[]> = {
	"letter-trace": ["RF.K.1d", "L.K.1a", "PK.MOTOR"],
	"letter-find": ["RF.K.1d"],
	"beginning-sound": ["RF.K.2d", "RF.K.3a"],
	"number-trace": ["K.CC.3", "K.CC.4b", "PK.MOTOR"],
	"count-circle": ["K.CC.4a", "K.CC.4b", "K.CC.5"],
	"ten-frame": ["K.CC.5", "K.CC.3", "K.OA.4"],
	lines: ["PK.MOTOR", "L.K.1a"],
	"shape-trace": ["K.G.2", "K.G.5", "PK.MOTOR"],
	"color-sort": ["K.MD.3", "L.K.5a"],
	"shape-sort": ["K.G.2", "K.MD.3"],
	"size-match": ["K.MD.1", "K.MD.2", "L.K.5b"],
	pattern: ["K.MD.3", "PK.EF"],
	feelings: ["SL.K.6", "PK.SEL"],
	coloring: ["PK.MOTOR", "SL.K.4"],
	"name-trace": ["L.K.1a", "RF.K.1b", "PK.MOTOR"],
	"rhyme-match": ["RF.K.2a"],
	"syllable-clap": ["RF.K.2b"],
	"cvc-build": ["RF.K.2d", "L.K.2c", "L.K.2d"],
	"sight-words": ["RF.K.3c", "L.K.1a"],
	questions: [],
	fresh: [],
	label: [],
	crossword: [],
	"read-sentences": ["RF.K.4", "RF.K.1a", "RF.K.1c", "RF.K.3c"],
	add: ["K.OA.1", "K.OA.2", "K.OA.5"],
	subtract: ["K.OA.1", "K.OA.2", "K.OA.5"],
	compare: ["K.CC.6", "K.CC.7"],
	"teen-numbers": ["K.NBT.1", "K.CC.3"],
	"hundred-chart": ["K.CC.1", "K.CC.2", "K.CC.3"],
	measure: ["K.MD.1", "K.MD.2"],
	"draw-write": ["W.K.2", "W.K.3", "L.K.2d"],
	cutting: ["PK.MOTOR"],
	"draw-me": ["SL.K.5", "W.K.2", "PK.SEL"],
	flashcards: ["RF.K.1d", "K.CC.3"],
	manipulative: ["K.CC.4b"],
}

/** Codes for each manipulative, since one kind covers many different tools. */
export const MANIPULATIVE_CODES: Record<ManipulativeKind, string[]> = {
	"ten-frame-mat": ["K.CC.4b", "K.CC.5", "K.OA.4"],
	"five-frame-mat": ["K.CC.4b", "K.CC.5"],
	"number-cards": ["K.CC.3", "K.CC.4b", "K.CC.6"],
	"dot-cards": ["K.CC.4b", "K.CC.5", "K.CC.6"],
	"letter-tiles": ["RF.K.1d", "RF.K.3a", "L.K.2d"],
	"word-cards": ["RF.K.3c"],
	counters: ["K.CC.4a", "K.CC.4b"],
	"pattern-blocks": ["K.G.5", "K.G.6"],
	"shape-cards": ["K.G.2", "K.G.4"],
	"number-line": ["K.CC.2", "K.CC.4c"],
	"hundred-chart": ["K.CC.1", "K.CC.2"],
	"dice-net": ["K.CC.4b", "PK.MOTOR"],
	"feelings-wheel": ["SL.K.6", "PK.SEL"],
	"story-sequence-cards": ["RL.K.2", "W.K.3"],
	"picture-sort-cards": ["K.MD.3", "L.K.5a"],
	"part-part-whole-mat": ["K.OA.3", "K.OA.1"],
	"sound-boxes": ["RF.K.2d", "RF.K.3a"],
}

const FLASH_CODES: Record<string, string[]> = {
	"letters-upper": ["RF.K.1d"],
	"letters-lower": ["RF.K.1d", "RF.K.3a"],
	numbers: ["K.CC.3", "K.CC.4b"],
	shapes: ["K.G.2", "K.G.3"],
	colors: ["L.K.5a", "L.K.6"],
	feelings: ["SL.K.6", "PK.SEL"],
	"sight-words": ["RF.K.3c"],
}

export function codesFor(spec: { kind: string } | null, ctx: PageCtx): string[] {
	if (!spec) return ctx.standards ?? []
	let base = KIND_CODES[spec.kind as PrintableKind] ?? []
	if (spec.kind === "flashcards")
		base = FLASH_CODES[(spec as Extract<PrintableSpec, { kind: "flashcards" }>).set] ?? base
	if (spec.kind === "manipulative")
		base =
			MANIPULATIVE_CODES[(spec as Extract<PrintableSpec, { kind: "manipulative" }>).item] ?? base
	return [...new Set([...base, ...(ctx.standards ?? [])])]
}
