/**
 * Fill the course's placeholders with the child's name from settings: {{child_name}} and
 * {{name_letters}}, plus the picture keys "letter-first-initial" and "letter-first" (the child's first
 * letter) and "decoy-letter", "letter-other" and "letter-other-1" (a letter not in the name) used by
 * the name lessons. With no name set, parent text says "your child" and child text says "your name".
 */
function letters(name: string): string[] {
	return [
		...new Set(
			name
				.toUpperCase()
				.replace(/[^A-Z]/g, "")
				.split(""),
		),
	]
}

export function fillText(
	text: string,
	name: string,
	audience: "parent" | "child" = "parent",
): string {
	const n = name.trim()
	const display = n ? n.toUpperCase() : audience === "parent" ? "your child" : "your name"
	const ls = letters(n)
	return text
		.replace(/\{\{\s*child_name\s*\}\}/g, n || display)
		.replace(/\{\{\s*name_letters\s*\}\}/g, ls.length ? ls.join(", ") : "the letters in their name")
}

function decoyFor(name: string): string {
	const used = new Set(letters(name))
	for (const c of "TPMSBKDXZ") if (!used.has(c)) return c
	return "Q"
}

/** Deep copy of a value with every string filled, and the name-letter picture keys turned into letters. */
export function personalize<T>(value: T, name: string, audience: "parent" | "child" = "child"): T {
	const walk = (v: unknown): unknown => {
		if (typeof v === "string") return fillText(v, name, audience)
		if (Array.isArray(v)) return v.map(walk)
		if (v && typeof v === "object") {
			const o = v as Record<string, unknown>
			if (o.picture === "letter-first-initial" || o.picture === "letter-first") {
				const { picture: _p, ...rest } = o
				return walk({ ...rest, letter: letters(name)[0] ?? "A" })
			}
			if (
				o.picture === "decoy-letter" ||
				o.picture === "letter-other" ||
				o.picture === "letter-other-1"
			) {
				const { picture: _p, ...rest } = o
				return walk({ ...rest, letter: decoyFor(name) })
			}
			const out: Record<string, unknown> = {}
			for (const [k, x] of Object.entries(o)) out[k] = walk(x)
			return out
		}
		return v
	}
	return walk(value) as T
}
