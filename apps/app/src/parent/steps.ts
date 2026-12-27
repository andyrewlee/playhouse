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

/**
 * An answer key often runs on in one line, where "1. 7. 2. 13." is easy to read as four answers. Each number of
 * a run that counts up from 1 becomes a bold "1)", so the item and its answer can't be mixed up. An item
 * starts the line or follows the end of a sentence: the 2 of "you have 10 and 2. 2. Six" is not one.
 */
export function answerRuns(markdown: string): string {
	return markdown
		.split("\n")
		.map((line) => {
			const at: RegExpExecArray[] = []
			let after = -1
			for (const m of line.matchAll(/(^|(?<=[.?!:;)*"”])\s)(\d{1,2})\.(?= \S)/g))
				if (Number(m[2]) === at.length + 1 && m.index !== after) {
					at.push(m)
					// a number right after an item's own is its answer: "2. 3. 3. Yes."
					after = m.index + m[0].length
				}
			if (at.length < 3) return line
			return at.reduceRight(
				(out, m) =>
					`${out.slice(0, m.index)}${m[1]}**${m[2]})**${out.slice(m.index + m[0].length)}`,
				line,
			)
		})
		.join("\n")
}

/** A practice key is one paragraph, sometimes a numbered list below its label.
 * Leave follow-up activities and teaching notes outside the disclosure. */
export function practiceKey(text: string) {
	const label = /^\*\*Answer key:\*\*/m.exec(text)
	if (!label) return null
	const tail = text.slice(label.index + label[0].length).trimStart()
	if (!tail || tail.startsWith("**")) return null
	const end = tail.search(/\n[ \t]*\n/)
	return {
		questions: text.slice(0, label.index).trimEnd(),
		answers: end < 0 ? tail : tail.slice(0, end),
		after: end < 0 ? "" : tail.slice(end).trimStart(),
	}
}
