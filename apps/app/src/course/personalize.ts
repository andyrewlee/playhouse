/**
 * Fill the course's placeholders with the child's name from settings: {{child_name}} and
 * {{name_letters}}, plus the picture keys "letter-first-initial" and "letter-first" (the child's first
 * letter) and "decoy-letter", "letter-other" and "letter-other-1" (a letter not in the name) used by
 * the name lessons. With no name set, parent text says "your child" and child text says "your name".
 */
/** Letters that are not a plain letter with a mark on it, as English writes them. */
const PLAIN: Readonly<Record<string, string>> = {
	Ø: "O",
	Æ: "AE",
	Œ: "OE",
	Ł: "L",
	Đ: "D",
	Ð: "D",
	Þ: "TH",
	ẞ: "SS",
}

/**
 * The letters of a name, each once, as the letter lessons teach them: Élise starts with E. Keep letters
 * from other scripts in place, including in mixed-script names.
 */
function letters(name: string): string[] {
	const own = name.toUpperCase().match(/\p{L}\p{M}*/gu) ?? []
	const plain = own.flatMap((l) => (PLAIN[l] ?? l.normalize("NFD")).match(/[A-Z]/g) ?? [l])
	return [...new Set(plain)]
}

/** The made-up children on the name lessons' cards. A child with one of these names meets another. */
const CARD_NAMES = ["Zelda", "Bruno", "Olive"]
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const textOf = (v: unknown) =>
	v && typeof v === "object" && "text" in v && typeof v.text === "string" ? v.text : ""

/**
 * Name cards to choose from: the child's own, and never a second one with the same name on it, or a
 * made-up one with the same first letter: "Which card starts with your first letter?" has one answer.
 */
function ownNameOnce(cards: unknown[], name: string): unknown[] {
	if (!name.trim() || !cards.some((c) => /^\{\{\s*child_name\s*\}\}$/.test(textOf(c)))) return cards
	const first = letters(name)[0]
	const alike = (n: string) =>
		sameName(n, name) || (CARD_NAMES.includes(n) && letters(n)[0] === first)
	const other = CARD_NAMES.find((n) => !alike(n) && !cards.some((c) => sameName(textOf(c), n)))
	return cards.map((c) => (alike(textOf(c)) ? { ...(c as object), text: other } : c))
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
		.replace(/\{\{\s*child_name\s*\}\}/g, () => n || display)
		.replace(/\{\{\s*name_letters\s*\}\}/g, ls.length ? ls.join(", ") : "the letters in their name")
}

function decoyFor(name: string): string {
	const own = letters(name)
	const first = own[0]
	const used = new Set(own)
	// For other scripts avoid lookalikes like Latin T and Cyrillic Т, even in mixed names.
	const alphabet = "TPMSBKDXZQACEFGHIJLNORUVWY"
	const order = first && !/[A-Z]/.test(first) ? "Q" + alphabet : alphabet
	for (const c of order) if (!used.has(c)) return c
	return first === "Q" ? "T" : "Q"
}

/** Deep copy of a value with every string filled, and the name-letter picture keys turned into letters. */
export function personalize<T>(value: T, name: string, audience: "parent" | "child" = "child"): T {
	const walk = (v: unknown): unknown => {
		if (typeof v === "string") return fillText(v, name, audience)
		if (Array.isArray(v)) return ownNameOnce(v, name).map(walk)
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
