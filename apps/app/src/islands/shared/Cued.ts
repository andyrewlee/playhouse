/**
 * Words and tiles drawn with training-wheel colours for the letter groups the child is learning
 * (engine/cues.ts), as Effect UI view functions, for the lesson player (islands/player) and the course pages.
 *
 *   CuedWord(h, "ship", cues)        a word, its taught groups (sh) highlighted
 *   CuedText(h, "The ship.", cues)   a line of text (a story page), word by word
 *   CuedTile(h, "sh", cues)          a letter or sound tile; a whole taught group is one highlight
 *   childCues(lessonId)              the cues for a lesson being played, from the child's record
 *
 * A cued word is read by screen readers as the whole word; the coloured pieces are only for the
 * eye. Colour is never the only cue: each group is underlined too. The groups keep the named
 * `cue` classes styled in styles.css (shared with the lesson screens), and their colours inline.
 */
import { LEVEL_IDS } from "@playhouse/curriculum"
import type { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import {
	cueColors,
	cueKind,
	cueLevels,
	splitCues,
	splitWords,
	type CueKind,
	type Cues,
} from "../../engine/cues"
import { loadAttempts, type Attempt, type Seed } from "../../engine/mastery"
import { levelSeeds, planOrder } from "../../parent/plan"
import { strandOf } from "../../parent/strands"
import { sx } from "../sx"

/** The cues for a lesson being played, from the child's record on this device. */
export function childCues(
	lessonId: string,
	attempts: Attempt[] = loadAttempts(),
): Map<string, number> {
	const plan = LEVEL_IDS.flatMap((lv) => planOrder(lv))
	const teaching = plan.filter((l) => strandOf(l) === "phonics")
	const seeds: Record<string, Seed> = {}
	for (const lv of LEVEL_IDS) Object.assign(seeds, levelSeeds(lv, attempts))
	return cueLevels({ teaching, order: plan.map((l) => l.id), attempts, current: lessonId, seeds })
}

/** One highlighted group: its colours inline, its kind's underline from styles.css. */
const CueGroup = <M>(h: Html.H<M>, text: string, group: string, strength: number, key: string) => {
	const kind: CueKind = cueKind(group) ?? "consonant"
	const { color, background } = cueColors(kind, strength)
	return h.span
		.key(key)
		.class("cue", `cue-${kind}`)
		.attr("data-cue", group)
		.style({ color, backgroundColor: background })
		.children(text)
}

/** A word with its taught letter groups highlighted; the plain word when none is taught. */
export const CuedWord = <M>(h: Html.H<M>, word: string, cues: Cues, key = word) => {
	const parts = splitCues(word, cues)
	if (!parts.some((p) => p.group)) return word
	return h.span
		.key(key)
		.class("cue-word")
		.children(
			sx(h.span, "sr-only", ps.srOnly).children(word),
			h.span
				.attr("aria-hidden", "true")
				.children(
					parts.map((p, i) =>
						p.group ? CueGroup(h, p.text, p.group, p.strength ?? 1, String(i)) : p.text,
					),
				),
		)
}

/** A line of text (a story page) with each word's taught groups highlighted. */
export const CuedText = <M>(h: Html.H<M>, text: string, cues: Cues) =>
	cues.size === 0
		? [text]
		: splitWords(text).map((t, i) => (/[A-Za-z]/.test(t) ? CuedWord(h, t, cues, String(i)) : t))

/** A letter or sound tile: a tile that is a whole taught group (sh) is highlighted as one. */
export const CuedTile = <M>(h: Html.H<M>, label: string, cues: Cues) => {
	const strength = cues.get(label.toLowerCase())
	if (strength === undefined) return label
	return CueGroup(h, label, label.toLowerCase(), strength, label)
}
