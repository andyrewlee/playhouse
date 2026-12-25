/**
 * The safe Markdown reader behind the teacher's edition and the lesson questions: it turns text into
 * plain data (blocks, and inline pieces), so whatever draws it never sees raw HTML. Any HTML in the
 * source stays plain text. It reads headings, paragraphs, bullet and numbered lists, block quotes,
 * tables, rules, bold, italic, inline code and links (http, https, mailto and relative links only).
 * A paragraph keeps its line ends ("\n"): in the course they are verses, scripts and addresses.
 *
 * The Effect UI pages draw it with islands/shared/Markdown.ts, the lesson player's questions panel
 * (islands/player/Panels.ts) included.
 */

/** A link's address if it is safe to follow, else null (javascript:, data:, //host and any other scheme). */
export function safeHref(href: string): string | null {
	const h = href.trim()
	// a browser drops these from an address, so what follows them could be a scheme after all
	if (Array.from(h).some((letter) => letter < " " || letter === "\u007f")) return null
	if (/^(https?:|mailto:)/i.test(h)) return h
	if (/^[a-z][a-z0-9+.-]*:/i.test(h)) return null
	if (h.startsWith("//")) return null
	return h
}

/** One piece of a line: plain text, `code`, **bold**, *italic*, or a [link](href) (href null when unsafe). */
export type Inline =
	| string
	| { readonly kind: "code"; readonly text: string }
	| { readonly kind: "strong" | "em"; readonly children: ReadonlyArray<Inline> }
	| {
			readonly kind: "link"
			readonly href: string | null
			readonly text: string
			readonly children: ReadonlyArray<Inline>
	  }

/**
 * Inline Markdown: `code`, **bold**, *italic* / _italic_, [text](href). Two underscores or more are a
 * blank to write on, never bold, and one is italic only right around its words. A backslash before a
 * mark ("\_") keeps it as it is. Italic may stand inside bold: "**Using *then* for everything.**"
 */
export function inlineTokens(text: string): Inline[] {
	const out: Inline[] = []
	const say = (words: string) => {
		if (typeof out.at(-1) === "string") out.push(`${out.pop() as string}${words}`)
		else if (words !== "") out.push(words)
	}
	const re =
		/(`[^`]+`)|(\*\*(?:[^*]|\*[^*\s](?:[^*]*[^*\s])?\*)+\*\*)|(\*[^*\s][^*]*\*|(?<!\w)_(?=[^_\s])[^_]*(?<=[^_\s])_(?!\w))|(\[[^\]]+\]\([^)\s]+\))|\\[_*`[\]<>\\]/g
	let last = 0
	let m: RegExpExecArray | null
	while ((m = re.exec(text))) {
		if (m.index > last) say(text.slice(last, m.index))
		const tok = m[0]
		if (m[1]) out.push({ kind: "code", text: tok.slice(1, -1) })
		else if (m[2]) out.push({ kind: "strong", children: inlineTokens(tok.slice(2, -2)) })
		else if (m[3]) out.push({ kind: "em", children: inlineTokens(tok.slice(1, -1)) })
		else if (m[4]) {
			const lm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!
			out.push({
				kind: "link",
				href: safeHref(lm[2]!),
				text: lm[1]!,
				children: inlineTokens(lm[1]!),
			})
		} else say(tok.slice(1))
		last = m.index + tok.length
	}
	if (last < text.length) say(text.slice(last))
	return out
}

export type Block =
	| { kind: "h"; level: number; text: string }
	| { kind: "p"; text: string }
	/** `under` holds the lists set in beneath an item, by the item's place. */
	| { kind: "ul" | "ol"; items: string[]; under?: Record<number, Block[]> }
	| { kind: "quote"; text: string }
	| { kind: "table"; head: string[]; rows: string[][] }
	| { kind: "hr" }

function cells(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((c) => c.trim())
}

export function parseBlocks(md: string): Block[] {
	const lines = md.replace(/\r\n?/g, "\n").split("\n")
	const blocks: Block[] = []
	let i = 0
	while (i < lines.length) {
		const line = lines[i]!
		if (!line.trim()) {
			i++
			continue
		}
		const h = /^(#{1,6})\s+(.*)$/.exec(line)
		if (h) {
			blocks.push({ kind: "h", level: h[1]!.length, text: h[2]!.trim() })
			i++
			continue
		}
		if (/^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line)) {
			blocks.push({ kind: "hr" })
			i++
			continue
		}
		if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]!)) {
			const head = cells(line)
			const rows: string[][] = []
			i += 2
			while (i < lines.length && /^\s*\|/.test(lines[i]!)) rows.push(cells(lines[i++]!))
			blocks.push({ kind: "table", head, rows })
			continue
		}
		if (/^\s*>/.test(line)) {
			const buf: string[] = []
			while (i < lines.length && /^\s*>/.test(lines[i]!))
				buf.push(lines[i++]!.replace(/^\s*>\s?/, ""))
			blocks.push({ kind: "quote", text: buf.join("\n").trim() })
			continue
		}
		const bullet = /^\s*[-*+]\s+/
		const num = /^\s*\d+[.)]\s+/
		if (bullet.test(line) || num.test(line)) {
			const re = bullet.test(line) ? bullet : num
			const items: string[] = []
			const setIn = (l: string) => l.length - l.trimStart().length
			const edge = setIn(line)
			const inner: Record<number, string[]> = {}
			while (i < lines.length && lines[i]!.trim()) {
				const l = lines[i]!
				const marked = bullet.test(l) || num.test(l)
				const lower = inner[items.length - 1]
				// two spaces in from this list's own marks is a list under the item above, with the lines that follow it
				if (marked ? setIn(l) >= edge + 2 : lower) {
					if (lower) lower.push(l)
					else inner[items.length - 1] = [l]
				} else if (re.test(l)) items.push(l.replace(re, ""))
				else if (marked) items.push(l.replace(bullet, "").replace(num, ""))
				else if (items.length) {
					const end = / {2}$/.test(lines[i - 1]!) ? "\n" : " "
					items.push(items.pop()!.trimEnd() + end + l.trim())
				}
				i++
			}
			const under = Object.fromEntries(
				Object.entries(inner).map(([at, of]) => [at, parseBlocks(of.join("\n"))]),
			)
			blocks.push({
				kind: re === bullet ? "ul" : "ol",
				items,
				...(Object.keys(under).length > 0 && { under }),
			})
			continue
		}
		const buf: string[] = []
		while (
			i < lines.length &&
			lines[i]!.trim() &&
			!/^(#{1,6})\s/.test(lines[i]!) &&
			!/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]!) &&
			!/^\s*>/.test(lines[i]!)
		) {
			buf.push(lines[i++]!.trim())
		}
		blocks.push({ kind: "p", text: buf.join("\n") })
	}
	return blocks
}
