import type { PrintableKind, PrintableSpec } from "@playhouse/curriculum"
import type { PageCtx } from "../page"
import type { Renderer } from "./common"
import {
	beginningSound,
	cvcBuild,
	drawWrite,
	letterFind,
	letterTrace,
	nameTrace,
	readSentences,
	rhymeMatch,
	sightWords,
	syllableClap,
} from "./literacy"
import {
	addPage,
	comparePage,
	countCircle,
	hundredChart,
	measure,
	numberTrace,
	subtractPage,
	teenNumbers,
	tenFramePage,
} from "./math"
import {
	coloring,
	colorSort,
	cutting,
	drawMe,
	feelings,
	lines,
	pattern,
	shapeSort,
	shapeTrace,
	sizeMatch,
} from "./visual"
import { flashcards } from "./flashcards"
import { fresh } from "./fresh"
import { crossword } from "./crossword"
import { label } from "./label"
import { questions } from "./questions"
import { manipulative } from "./manipulatives"

/** One renderer for every PrintableSpec kind. TypeScript fails the build if a kind is missing. */
export const RENDERERS: { [K in PrintableKind]: Renderer<K> } = {
	"letter-trace": letterTrace,
	"letter-find": letterFind,
	"beginning-sound": beginningSound,
	"number-trace": numberTrace,
	"count-circle": countCircle,
	"ten-frame": tenFramePage,
	lines,
	"shape-trace": shapeTrace,
	"color-sort": colorSort,
	"shape-sort": shapeSort,
	"size-match": sizeMatch,
	pattern,
	feelings,
	coloring,
	"name-trace": nameTrace,
	"rhyme-match": rhymeMatch,
	"syllable-clap": syllableClap,
	"cvc-build": cvcBuild,
	"sight-words": sightWords,
	"read-sentences": readSentences,
	add: addPage,
	subtract: subtractPage,
	compare: comparePage,
	"teen-numbers": teenNumbers,
	"hundred-chart": hundredChart,
	measure,
	"draw-write": drawWrite,
	cutting,
	"draw-me": drawMe,
	flashcards,
	manipulative,
	questions,
	fresh,
	label,
	crossword,
}

export function renderSpec(ctx: PageCtx, spec: PrintableSpec): void {
	const r = RENDERERS[spec.kind] as Renderer<typeof spec.kind>
	r(ctx, spec as never)
}
