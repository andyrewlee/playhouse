/** Which picture keys can be drawn: a single picture, by key or word, or a scene made of them. */
import { PICTURES, WORDS, scenePicture, type PictureName, type Prim } from "@playhouse/art"

const byWord = new Map<string, PictureName>(
	(Object.keys(WORDS) as PictureName[]).map((name) => [WORDS[name].word.toLowerCase(), name]),
)
const single = (key: string): Prim[] | null => {
	const name = key in PICTURES ? (key as PictureName) : byWord.get(key)
	return name ? (PICTURES[name] as Prim[]) : null
}

export function pictureExists(key: string): boolean {
	const k = key.trim().toLowerCase()
	return single(k) !== null || scenePicture(k, single) !== null
}
