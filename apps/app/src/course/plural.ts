/** Words that don't take an s. */
const IRREGULAR: Readonly<Record<string, string>> = {
	child: "children",
	deer: "deer",
	fish: "fish",
	foot: "feet",
	goose: "geese",
	knife: "knives",
	leaf: "leaves",
	man: "men",
	mouse: "mice",
	person: "people",
	sheep: "sheep",
	tooth: "teeth",
	wolf: "wolves",
	woman: "women",
}

/** A word for `n` things: "mice", "boxes", "fire trucks". */
export function plural(word: string, n = 2): string {
	if (n === 1) return word
	const at = word.lastIndexOf(" ") + 1
	const last = word.slice(at)
	if (IRREGULAR[last]) return word.slice(0, at) + IRREGULAR[last]
	if (/(s|x|sh|ch)$/.test(word)) return `${word}es`
	if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`
	return `${word}s`
}
