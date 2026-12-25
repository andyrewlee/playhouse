/**
 * A small Markdown renderer for the teacher's editions: the subset the level teams write.
 *
 * Blocks: headings, paragraphs, bullet and numbered lists (nested by indent), block quotes,
 * tables, rules and code fences (JSON/YAML data fences are skipped). Inline: **bold**, *italic*,
 * _italic_, `code` and [links](url) (shown as their text). A paragraph or quote that starts with
 * "Say:" is drawn in a shaded box, so the words to say aloud stand out.
 */
import type { Flow, Span } from "./teacher"
import { TE_LAYOUT } from "./teacher"
import { ACCENT, MUTED } from "./draw"

export type Block =
	| { t: "heading"; level: number; text: string }
	| { t: "para"; text: string }
	| { t: "say"; lines: string[] }
	| { t: "quote"; lines: string[] }
	| { t: "list"; items: { depth: number; mark: string; text: string }[] }
	| { t: "table"; header: string[]; rows: string[][] }
	| { t: "code"; text: string }
	| { t: "rule" }

const LIST = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const SAY = /^\s*(?:\*\*|__)?\s*(?:you\s+)?say\b\s*:?/i
const DATA_FENCES = new Set(["json", "json5", "yaml", "yml", "printable", "spec"])

function cells(line: string): string[] {
	let l = line.trim()
	if (l.startsWith("|")) l = l.slice(1)
	if (l.endsWith("|")) l = l.slice(0, -1)
	return l.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"))
}

/** Split Markdown into blocks. */
export function parseBlocks(md: string): Block[] {
	const lines = md.replace(/\r\n?/g, "\n").split("\n")
	const out: Block[] = []
	let i = 0
	while (i < lines.length) {
		const line = lines[i]!
		if (!line.trim()) {
			i++
			continue
		}
		// code fence
		const fence = /^\s*(```+|~~~+)\s*([\w-]*)/.exec(line)
		if (fence) {
			const close = fence[1]!
			const body: string[] = []
			i++
			while (i < lines.length && !lines[i]!.trim().startsWith(close)) body.push(lines[i++]!)
			i++
			if (!DATA_FENCES.has(fence[2]!.toLowerCase()) && body.join("").trim())
				out.push({ t: "code", text: body.join("\n") })
			continue
		}
		const h = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
		if (h) {
			out.push({ t: "heading", level: h[1]!.length, text: h[2]! })
			i++
			continue
		}
		if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
			out.push({ t: "rule" })
			i++
			continue
		}
		// table: a pipe row followed by a separator row
		if (
			line.includes("|") &&
			i + 1 < lines.length &&
			TABLE_SEP.test(lines[i + 1]!) &&
			lines[i + 1]!.includes("-")
		) {
			const header = cells(line)
			const rows: string[][] = []
			i += 2
			while (i < lines.length && lines[i]!.includes("|") && lines[i]!.trim())
				rows.push(cells(lines[i++]!))
			out.push({ t: "table", header, rows })
			continue
		}
		if (/^\s*>/.test(line)) {
			const q: string[] = []
			while (i < lines.length && /^\s*>/.test(lines[i]!)) {
				const t = lines[i++]!.replace(/^\s*>\s?/, "")
				if (t.trim()) q.push(t.trim())
				else if (q.length && q[q.length - 1] !== "") q.push("")
			}
			// Quote lines are usually separate turns of talk; keep them as lines.
			const qs = q.filter((l) => l !== "")
			if (qs.length)
				out.push(SAY.test(qs[0]!) ? { t: "say", lines: qs } : { t: "quote", lines: qs })
			continue
		}
		if (LIST.test(line)) {
			const items: { depth: number; mark: string; text: string }[] = []
			const base = LIST.exec(line)![1]!.length
			while (i < lines.length) {
				const l = lines[i]!
				const m = LIST.exec(l)
				if (m) {
					items.push({
						depth: Math.min(2, Math.max(0, Math.floor((m[1]!.length - base) / 2))),
						mark: m[2]!,
						text: m[3]!,
					})
					i++
				} else if (l.trim() && /^\s+/.test(l) && items.length && !/^\s*[|>#]/.test(l)) {
					items[items.length - 1]!.text += " " + l.trim() // continuation line
					i++
				} else if (
					!l.trim() &&
					i + 1 < lines.length &&
					LIST.exec(lines[i + 1]!) &&
					/^\s*/.exec(lines[i + 1]!)![0].length >= base
				) {
					i++ // a loose list: a blank line between items
				} else break
			}
			out.push({ t: "list", items })
			continue
		}
		// paragraph
		const para: string[] = []
		while (
			i < lines.length &&
			lines[i]!.trim() &&
			!LIST.test(lines[i]!) &&
			!/^\s*(>|#{1,6}\s|```|~~~)/.test(lines[i]!) &&
			!(lines[i]!.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!))
		) {
			para.push(lines[i++]!.trim())
		}
		// A paragraph keeps its lines: in the course they are verses, scripts and addresses.
		const text = para.join("\n")
		out.push(SAY.test(text) ? { t: "say", lines: para } : { t: "para", text })
	}
	return out
}

/**
 * Split inline Markdown into styled runs. Two underscores or more are a blank to write on, never bold,
 * and one is italic only right around its words.
 */
export function parseInline(text: string, base: { bold?: boolean; italic?: boolean } = {}): Span[] {
	const s = text
		.replace(/<br\s*\/?>/gi, " ")
		.replace(/<\/?[a-z][^>]*>/gi, "")
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/\\([*_`|\\[\]<>])/g, "$1")
	const re =
		/(\*\*)(?=\S)([\s\S]+?)(?<=\S)\1|(?<![\w*])(?:(\*)(?=\S)([\s\S]+?)(?<=\S)\*|_(?=[^_\s])([^_]*)(?<=[^_\s])_)(?![\w*])|`([^`]+)`/g
	const out: Span[] = []
	let last = 0
	for (let m = re.exec(s); m; m = re.exec(s)) {
		if (m.index > last) out.push({ text: s.slice(last, m.index), ...base })
		if (m[1]) out.push(...parseInline(m[2]!, { ...base, bold: true }))
		else if (m[3] || m[5]) out.push(...parseInline(m[4] ?? m[5]!, { ...base, italic: true }))
		else out.push({ text: m[6]!, ...base })
		last = m.index + m[0].length
	}
	if (last < s.length) out.push({ text: s.slice(last), ...base })
	// Merge neighbours with the same style.
	const merged: Span[] = []
	for (const sp of out) {
		const prev = merged[merged.length - 1]
		if (prev && !!prev.bold === !!sp.bold && !!prev.italic === !!sp.italic) prev.text += sp.text
		else merged.push({ ...sp })
	}
	return merged
}

/** Plain text of inline Markdown (for table cells and measuring). */
export function plain(text: string): string {
	return parseInline(text)
		.map((s) => s.text)
		.join("")
}

/** Fill {{child_name}} and other {{placeholders}}. */
export function fillPlaceholders(md: string, childName?: string): string {
	return md.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) =>
		k === "child_name" || k === "name" ? childName?.trim() || "your child" : k.replace(/_/g, " "),
	)
}

/** Draw Markdown into a flowing document. Headings inside a section start at h3. */
export function renderMarkdown(
	f: Flow,
	md: string,
	o: { childName?: string | undefined; size?: number } = {},
): void {
	const size = o.size ?? TE_LAYOUT.BODY
	const blocks = parseBlocks(fillPlaceholders(md, o.childName))
	blocks.forEach((b, bi) => {
		switch (b.t) {
			case "heading":
				if (b.level <= 3) f.h3(plain(b.text), 48)
				else {
					f.space(4)
					f.rich(parseInline(b.text, { bold: true }), { size })
					f.space(2)
				}
				break
			case "para":
				for (const line of b.text.split("\n")) f.rich(parseInline(line), { size })
				f.space(6)
				break
			case "say":
				f.callout(
					b.lines.map((l) => parseInline(l.replace(/^([-*+])\s+/, "• "))),
					{ size },
				)
				break
			case "quote":
				f.callout(
					b.lines.map((l) =>
						parseInline(l.replace(/^([-*+])\s+/, "• ").replace(/^#{1,6}\s+(.*)$/, "**$1**")),
					),
					{ size, fill: "#F4F5F7", bar: "#B8BEC6" },
				)
				break
			case "list": {
				let n = 0
				for (const it of b.items) {
					const numbered = /\d/.test(it.mark)
					const indent = it.depth * 16
					const markW = numbered ? (it.mark.length > 2 ? 24 : 18) : 14
					let text = it.text
					let mark = numbered ? it.mark.replace(")", ".") : it.depth ? "◦" : "•"
					const box = /^\[( |x|X)\]\s+/.exec(text)
					if (box) {
						mark = box[1] === " " ? "☐" : "☑"
						text = text.slice(box[0].length)
					}
					const spans = parseInline(text)
					const h = f.measureSpans(spans, { size, indent: indent + markW })
					f.ensure(Math.min(h, size * 3))
					f.doc
						.font(numbered ? "Bold" : "Regular")
						.fontSize(size)
						.fillColor(numbered ? ACCENT : "#222222")
						.text(mark, TE_LAYOUT.ML + indent, f.y, { width: markW, lineBreak: false })
					f.rich(spans, { size, indent: indent + markW })
					f.space(2.5)
					n++
				}
				void n
				f.space(4)
				break
			}
			case "table": {
				const cols = Math.max(b.header.length, ...b.rows.map((r) => r.length))
				const header = Array.from({ length: cols }, (_, c) => plain(b.header[c] ?? ""))
				const rows = b.rows.map((r) => Array.from({ length: cols }, (_, c) => plain(r[c] ?? "")))
				// Column widths by content, with a floor so short columns stay readable.
				const weight = header.map((hd, c) =>
					Math.max(hd.length, ...rows.map((r) => Math.min(60, r[c]!.length)), 4),
				)
				const total = weight.reduce((a, w) => a + w, 0)
				const floor = Math.min(60, TE_LAYOUT.W / cols)
				let widths = weight.map((w) => Math.max(floor, (w / total) * TE_LAYOUT.W))
				const k = TE_LAYOUT.W / widths.reduce((a, w) => a + w, 0)
				widths = widths.map((w) => w * k)
				f.table(header, widths, rows, { size: Math.max(10, size - 1) })
				break
			}
			case "code":
				f.callout(
					b.text
						.split("\n")
						.filter((l) => l.trim())
						.map((l) => [{ text: l }]),
					{ size: 10, fill: "#F4F5F7", bar: MUTED },
				)
				break
			case "rule":
				if (bi > 0 && bi < blocks.length - 1) {
					f.space(4)
					f.ensure(10)
					f.doc
						.moveTo(TE_LAYOUT.ML, f.y)
						.lineTo(TE_LAYOUT.ML + TE_LAYOUT.W, f.y)
						.lineWidth(0.5)
						.strokeColor(TE_LAYOUT.RULE)
						.stroke()
					f.space(8)
				}
				break
		}
	})
}
