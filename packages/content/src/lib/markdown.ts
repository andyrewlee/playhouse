import { parse as parseYaml } from "yaml"
import type { TeacherSection } from "@playhouse/curriculum"

export interface ParsedMarkdown {
	frontMatter: Record<string, unknown>
	body: string
}

/** Split a Markdown file into YAML front matter and body. */
export function parseFrontMatter(text: string): ParsedMarkdown {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
	if (!m) return { frontMatter: {}, body: text }
	return { frontMatter: (parseYaml(m[1]!) ?? {}) as Record<string, unknown>, body: m[2]! }
}

/** Split a Markdown body into sections at headings of the given level (default ##). */
export function splitSections(body: string, level = 2): TeacherSection[] {
	const marker = "#".repeat(level) + " "
	const out: TeacherSection[] = []
	let current: TeacherSection | null = null
	let inFence = false
	for (const line of body.split(/\r?\n/)) {
		if (line.startsWith("```")) inFence = !inFence
		if (!inFence && line.startsWith(marker)) {
			if (current) out.push(trim(current))
			current = { heading: line.slice(marker.length).trim(), markdown: "" }
			continue
		}
		if (current) current.markdown += line + "\n"
	}
	if (current) out.push(trim(current))
	return out
}

function trim(s: TeacherSection): TeacherSection {
	return { heading: s.heading, markdown: s.markdown.trim() }
}

/** Parse JSON leniently: strips // comments and trailing commas that authors sometimes leave. */
export function parseLooseJson<T = unknown>(text: string): T {
	try {
		return JSON.parse(text) as T
	} catch {
		const cleaned = text
			.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/g, (_m, str) => str ?? "")
			.replace(/,(\s*[}\]])/g, "$1")
		return JSON.parse(cleaned) as T
	}
}
