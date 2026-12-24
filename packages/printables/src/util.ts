import {
	LETTER_PICTURES,
	PICTURES,
	WORDS,
	sceneLabel,
	scenePicture,
	toLineArt,
	type Paint,
	type PictureName,
	type Prim,
} from "@playhouse/art"
import type { Color } from "@playhouse/curriculum"
import type { PageCtx } from "./page"

/** Small deterministic random generator (mulberry32) seeded from a string. */
export function rng(seed: string): () => number {
	let h = 1779033703 ^ seed.length
	for (let i = 0; i < seed.length; i++) {
		h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
		h = (h << 13) | (h >>> 19)
	}
	let a = h >>> 0
	return () => {
		a = (a + 0x6d2b79f5) | 0
		let t = Math.imul(a ^ (a >>> 15), 1 | a)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export function int(r: () => number, min: number, max: number): number {
	return min + Math.floor(r() * (max - min + 1))
}

export function shuffle<T>(r: () => number, arr: T[]): T[] {
	const a = [...arr]
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1))
		;[a[i], a[j]] = [a[j]!, a[i]!]
	}
	return a
}

export function pick<T>(r: () => number, arr: T[]): T {
	return arr[Math.floor(r() * arr.length)]!
}

/** Objects that are easy to count (simple, compact silhouettes). */
export const COUNTABLE: PictureName[] = [
	"apple",
	"heart",
	"ball",
	"fish",
	"duck",
	"flower",
	"balloon",
	"strawberry",
	"cat",
	"leaf",
	"bee",
	"ladybug",
	"sun",
	"kite",
]

/** A picture for counting pages: the given one, else a profile favourite, else a seeded choice. */
export function countPicture(
	ctx: PageCtx,
	given: PictureName | undefined,
	r: () => number,
): PictureName {
	if (given) return given
	const fav = ctx.profile?.favoritePictures?.filter((p) => p in PICTURES)
	if (fav?.length) return pick(r, fav)
	return pick(r, COUNTABLE)
}

export function letterPicture(letter: string, ctx?: PageCtx): PictureName | undefined {
	const l = letter.toLowerCase()
	const fav = ctx?.profile?.favoritePictures?.find(
		(p) => p in WORDS && WORDS[p].word.startsWith(l) && l !== "x",
	)
	return fav ?? LETTER_PICTURES[l]
}

export const COLOR_HEX: Record<Color, string> = {
	red: "#E63946",
	blue: "#2E86DE",
	yellow: "#FFC93C",
	green: "#43AA5B",
	orange: "#F7882F",
	purple: "#8E5CC5",
	pink: "#F7A8C4",
	brown: "#9C6B3F",
	black: "#222222",
	white: "#FFFFFF",
}

/** Pictures whose natural main colour matches. */
export const NATURAL_COLOR: Partial<Record<Color, PictureName[]>> = {
	red: ["apple", "strawberry", "heart", "car", "ladybug", "yoyo"],
	blue: ["ball", "fish", "balloon", "umbrella", "hat"],
	yellow: ["sun", "banana", "duck", "crown", "bus"],
	green: ["tree", "cup", "leaf", "frog", "van", "sock"],
	orange: ["cat", "kite", "fox"],
	purple: ["jar", "octopus", "bat", "butterfly"],
	pink: ["pig", "cake"],
	brown: ["teddy", "box", "nest"],
	white: ["egg", "cloud", "goat", "igloo"],
}

/** Pictures that still look right in any colour. */
export const RECOLORABLE: PictureName[] = [
	"balloon",
	"ball",
	"heart",
	"car",
	"cup",
	"kite",
	"sock",
	"hat",
	"fish",
]

/** n pictures of a colour, as {name, recolor} pairs. */
export function picturesInColor(
	color: Color,
	n: number,
	r: () => number,
): { name: PictureName; recolor?: Paint }[] {
	const natural = shuffle(r, NATURAL_COLOR[color] ?? [])
	const out: { name: PictureName; recolor?: Paint }[] = natural
		.slice(0, n)
		.map((name) => ({ name }))
	const extra = shuffle(r, RECOLORABLE)
	while (out.length < n)
		out.push({ name: extra[out.length % extra.length]!, recolor: color as Paint })
	return out
}

export function slug(s: string): string {
	return s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
}

// ------------------------------------------------------------------ pictures by key
const BY_WORD = new Map<string, PictureName>(
	(Object.keys(WORDS) as PictureName[]).map((p) => [WORDS[p].word.toLowerCase(), p]),
)

/** The single picture for a key or its spoken word ("yo-yo", "Teddy"), or undefined. */
export function pictureName(key: string): PictureName | undefined {
	const k = key.trim().toLowerCase()
	if (k in PICTURES) return k as PictureName
	return (
		BY_WORD.get(k) ??
		BY_WORD.get(k.replace(/-/g, " ")) ??
		(k.replace(/[-\s]/g, "") in PICTURES ? (k.replace(/[-\s]/g, "") as PictureName) : undefined)
	)
}

/** Single pictures for scenes: the full PICTURES map, by key or word. */
export const pictureLookup = (name: string): Prim[] | null => {
	const p = pictureName(name)
	return p ? (PICTURES[p] as Prim[]) : null
}

/**
 * Draw any picture key the lessons use: a single picture from the full PICTURES map, else a compound
 * scene ("plate-3-apples", "bear-under-block") built from those pictures. Null when it is neither,
 * so the caller can leave it out instead of printing a placeholder.
 */
export function pictureByKey(key: string, opts: { lineArt?: boolean } = {}): Prim[] | null {
	const name = pictureName(key)
	const prims = name
		? (PICTURES[name] as Prim[])
		: scenePicture(key.trim().toLowerCase(), pictureLookup)
	if (!prims) return null
	return opts.lineArt ? toLineArt(prims) : prims
}

/** The words to print under a picture key: the picture's word, the scene's plain label, or the key itself. */
export function pictureWord(key: string): string {
	const name = pictureName(key)
	if (name) return WORDS[name].word
	return sceneLabel(key.trim().toLowerCase()) ?? key.replace(/-/g, " ")
}
