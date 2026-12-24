/**
 * A check's instructions are one string: "You need: a teddy. 1. Say hello. 2. Hide it." Each numbered step reads
 * better on a line of its own. Only a run that counts up from 1 is split, so "Count to 3. Then stop." stays whole.
 */
export function stepLines(text: string): string {
	const at: number[] = []
	for (const m of text.matchAll(/(^|\s)(\d{1,2})\. (?=\S)/g))
		if (Number(m[2]) === at.length + 1) at.push(m.index + m[1]!.length)
	if (at.length < 2) return text
	return [0, ...at]
		.map((from, i) => text.slice(from, at[i] ?? text.length).trim())
		.filter(Boolean)
		.join("\n")
}
