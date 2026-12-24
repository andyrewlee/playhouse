/**
 * Training-wheel colours for new letter groups (after Mentava).
 *
 * When a word on a reading screen has a letter group the child is still learning (sh, ch, th, a
 * vowel team like ee or oo), the group is drawn as one highlighted unit, so the child sees it as
 * one sound without being told. The highlight is strongest when the group is new and fades as the
 * lesson that teaches it moves from emerging to developing, and it is gone once that lesson is
 * secure. Colour is never the only cue: the group is also underlined.
 *
 * A group is cued only once it has been taught: in the lesson that teaches it, in the lessons after
 * it in the plan, or once the child has played that lesson. Its teaching lessons are the phonics
 * lessons whose title names it ("Two letters, one sound: sh"), so a new lesson on a vowel team
 * starts cueing that team with no code change.
 *
 * Pure functions only.
 */
import type { CourseLesson, LevelId } from "@playhouse/curriculum"
import { reviewState, type Attempt, type MasteryState, type Seed } from "./mastery"

export type CueKind = "consonant" | "vowel"

/** Letter groups that make one sound, longest first within each kind. */
export const LETTER_GROUPS: { group: string; kind: CueKind }[] = [
	...["tch", "sh", "ch", "th", "wh", "ck", "ng", "ph"].map((group) => ({
		group,
		kind: "consonant" as const,
	})),
	...[
		"igh",
		"ee",
		"ea",
		"oo",
		"ai",
		"ay",
		"oa",
		"oe",
		"ue",
		"oi",
		"oy",
		"ou",
		"ow",
		"aw",
		"au",
	].map((group) => ({ group, kind: "vowel" as const })),
]

const KIND = new Map(LETTER_GROUPS.map((g) => [g.group, g.kind]))

export function cueKind(group: string): CueKind | undefined {
	return KIND.get(group.toLowerCase())
}

/** Words where a group doesn't make its usual sound, so a cue would mislead. */
const EXCEPTIONS: Record<string, string[]> = {
	said: ["ai"],
	says: ["ay"],
	again: ["ai"],
	does: ["oe"],
	shoe: ["oe"],
}

/** How strongly each taught group is cued, from 1 (new) down; a group not listed is plain. */
export type Cues = ReadonlyMap<string, number>

/** A piece of a word: plain letters, or a cued group with its strength. */
export interface CuePart {
	text: string
	group?: string
	strength?: number
}

/**
 * A word split into plain letters and cued groups, left to right, longest group first. Letters
 * that aren't letters (punctuation) stay plain.
 */
export function splitCues(word: string, cues: Cues): CuePart[] {
	if (cues.size === 0) return [{ text: word }]
	const lower = word.toLowerCase()
	const skip = EXCEPTIONS[lower.replace(/[^a-z]/g, "")] ?? []
	const groups = [...cues.keys()]
		.filter((g) => !skip.includes(g))
		.sort((a, b) => b.length - a.length)
	const out: CuePart[] = []
	let plain = ""
	for (let i = 0; i < word.length;) {
		const g = groups.find((x) => lower.startsWith(x, i))
		if (g) {
			if (plain) out.push({ text: plain })
			plain = ""
			out.push({ text: word.slice(i, i + g.length), group: g, strength: cues.get(g)! })
			i += g.length
		} else {
			plain += word[i]
			i++
		}
	}
	if (plain) out.push({ text: plain })
	return out
}

/** A line of text split into words and the spaces and marks between them. */
export function splitWords(text: string): string[] {
	return text.split(/([A-Za-z]+)/).filter((t) => t !== "")
}

const GROUP_TOKEN = new RegExp(
	`(?:^|[^a-z])(${LETTER_GROUPS.map((g) => g.group).join("|")})(?![a-z])`,
	"g",
)

/** The letter groups a lesson teaches, from its title ("Two letters, one sound: ch and th"). */
export function groupsTaught(lesson: Pick<CourseLesson, "title">): string[] {
	return [...lesson.title.toLowerCase().matchAll(GROUP_TOKEN)].map((m) => m[1]!)
}

/** How strong the cue is for a mastery state: full when new, fading, then none once secure. */
export function strengthFor(mastery: MasteryState, box: number): number {
	switch (mastery) {
		case "not-started":
		case "emerging":
			return 1
		case "slipping":
			return 0.6
		case "developing":
			return box >= 3 ? 0.35 : 0.6
		case "secure":
			return 0
	}
}

/**
 * The cue strength of every taught group for a child: from the mastery of the lessons that teach
 * it (the strongest cue among them, so a group stays supported until every one is secure). A group
 * counts as taught once the current lesson is its teaching lesson or comes after it in `order`, or
 * once the child has any row on a teaching lesson.
 */
export function cueLevels(opts: {
	/** Lessons that may teach groups (phonics lessons). */
	teaching: readonly Pick<CourseLesson, "id" | "title" | "level">[]
	/** Every lesson id in the order a family meets them, across the levels. */
	order: readonly string[]
	attempts: Attempt[]
	/** The lesson being played, if it is in the course. */
	current?: string
	seeds?: Readonly<Record<string, Seed>>
}): Map<string, number> {
	const pos = new Map(opts.order.map((id, k) => [id, k]))
	const at = opts.current !== undefined ? (pos.get(opts.current) ?? -1) : -1
	const tried = new Set(opts.attempts.map((a) => a.skill_id))
	const out = new Map<string, number>()
	for (const lesson of opts.teaching) {
		const groups = groupsTaught(lesson)
		if (groups.length === 0) continue
		const k = pos.get(lesson.id) ?? Number.POSITIVE_INFINITY
		if (!tried.has(lesson.id) && !(at >= 0 && k <= at)) continue
		const r = reviewState(
			opts.attempts,
			lesson.id,
			lesson.level as LevelId,
			opts.seeds?.[lesson.id],
		)
		const s = strengthFor(r.mastery, r.box)
		for (const g of groups) out.set(g, Math.max(out.get(g) ?? 0, s))
	}
	for (const [g, s] of out) if (s <= 0) out.delete(g)
	return out
}

// ---------------------------------------------------------------- colours

type RGB = [number, number, number]

/**
 * The cue colours: dark text on a pale tint, set together so they read the same on any page or
 * tile, light or dark. Blue for consonant groups, brown-orange for vowel teams: a pair that stays
 * apart for the common kinds of colour blindness, with a different underline for each as well.
 */
export const CUE_PALETTE: Record<CueKind, { text: string; tint: string }> = {
	consonant: { text: "#0b4a8f", tint: "#e2efff" },
	vowel: { text: "#7a3300", tint: "#ffead6" },
}

/** What a fading cue fades to: the plain word's dark text, on white. */
export const PLAIN_TEXT = "#222222"
export const PLAIN_TINT = "#ffffff"

function rgb(hex: string): RGB {
	const n = Number.parseInt(hex.slice(1), 16)
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function hex([r, g, b]: RGB): string {
	return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`
}

/** `a` at weight `t` (0 to 1) with `b`. */
export function mix(a: string, b: string, t: number): string {
	const x = rgb(a)
	const y = rgb(b)
	return hex([0, 1, 2].map((i) => x[i]! * t + y[i]! * (1 - t)) as RGB)
}

/** The text and background of a cue at a strength (1 is new; lower fades toward plain). */
export function cueColors(kind: CueKind, strength: number): { color: string; background: string } {
	const t = Math.max(0, Math.min(1, strength))
	const p = CUE_PALETTE[kind]
	return { color: mix(p.text, PLAIN_TEXT, t), background: mix(p.tint, PLAIN_TINT, t) }
}

function luminance(hexColor: string): number {
	const [r, g, b] = rgb(hexColor).map((c) => {
		const s = c / 255
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
	}) as RGB
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The WCAG contrast ratio of two colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
	return (hi + 0.05) / (lo + 0.05)
}
