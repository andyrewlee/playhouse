import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { k3 } from "./k3-level"

// The K3 decodable books: one story world (books/story-world.md), and every word readable at the
// lesson where the book is read, using only what the scope and sequence has taught by then.
const K3 = join(import.meta.dir, "..", "..", "..", "content", "k3")

type Book = {
	id: string
	unit: string
	title: string
	sight_words: string[]
	pages: { text: string; picture_idea: string; picture?: string }[]
}
type ScopeLesson = { id: string; unit: string; order: number; title: string }

// The foundations lessons in teaching order, as the course runs them.
const foundationLessons: ScopeLesson[] = k3.units
	.filter((u) => /^k3-f\d\d$/.test(u.id))
	.flatMap((u) => u.lessons.map((l) => ({ id: l.id, unit: u.id, order: l.order, title: l.title })))
const unitTitle = new Map(k3.units.map((u) => [u.id, u.title]))

const books: Book[] = readdirSync(join(K3, "books"))
	.filter((f) => /^k3-book-f\d\d\.json$/.test(f))
	.sort()
	.map((f) => JSON.parse(readFileSync(join(K3, "books", f), "utf8")) as Book)

/** What the child can read after a lesson: short vowels, sight words and the later patterns. */
interface Taught {
	shortVowels: Set<string>
	openVowels: Set<string>
	silentE: Set<string>
	digraphs: Set<string>
	sEnding: boolean
	sight: Set<string>
}

const vowelsIn = (s: string) => [...new Set(s.match(/\b[aeiou]\b/g) ?? [])]

/** Reads what each foundations lesson teaches from its title and its unit's title in the scope. */
function teaches(l: ScopeLesson, t: Taught): void {
	const short = /^Short ([aeiou])$/.exec(unitTitle.get(l.unit) ?? "")
	if (short && l.order === 1) t.shortVowels.add(short[1]!)
	const title = l.title
	const sight = /^Sight words: (.+)$/.exec(title)
	if (sight) for (const w of sight[1]!.split(/,\s*/)) t.sight.add(w.trim().toLowerCase())
	const open = /^Vowels say their names: (.+)$/.exec(title)
	if (open)
		for (const w of open[1]!.split(/,\s*/))
			for (const v of w.match(/[aeiou]$/) ?? []) t.openVowels.add(v)
	const silent = /^Silent e with (.+?)(:|$)/.exec(title)
	if (silent) for (const v of vowelsIn(silent[1]!)) t.silentE.add(v)
	const digraph = /^Two letters, one sound: (.+)$/.exec(title)
	if (digraph) for (const d of digraph[1]!.match(/\b(sh|ch|th)\b/g) ?? []) t.digraphs.add(d)
	if (title.startsWith("Reading -s endings")) t.sEnding = true
}

function taughtThrough(lessonId: string): Taught {
	const t: Taught = {
		shortVowels: new Set(),
		openVowels: new Set(),
		silentE: new Set(),
		digraphs: new Set(),
		sEnding: false,
		sight: new Set(),
	}
	for (const l of foundationLessons) {
		teaches(l, t)
		if (l.id === lessonId) return t
	}
	throw new Error(`${lessonId} is not a foundations lesson in the scope`)
}

const ONSET = "bcdfghjklmnprstvwyz".split("")
const CODA = "bdfglmnptx".split("")
const SILENT_E_CONSONANT = "bdklmnptvz".split("")

/** Whether a lowercase word can be sounded out with what has been taught. */
function decodable(word: string, t: Taught): boolean {
	if (t.sEnding && word.length > 2 && word.endsWith("s") && decodable(word.slice(0, -1), t))
		return true
	const digraphs = [...t.digraphs]
	const onset = `(?:${[...digraphs, ...ONSET].join("|")})`
	const coda = `(?:${[...digraphs, ...CODA, ...(t.sEnding ? ["s"] : [])].join("|")})`
	const alt = (s: Set<string>) => (s.size ? `[${[...s].join("")}]` : "(?!)")
	const closed = new RegExp(`^${onset}?${alt(t.shortVowels)}${coda}$`)
	const open = new RegExp(`^${onset}${alt(t.openVowels)}$`)
	const vce = new RegExp(`^${onset}?${alt(t.silentE)}(?:${SILENT_E_CONSONANT.join("|")})e$`)
	return closed.test(word) || open.test(word) || vce.test(word)
}

const wordsOf = (text: string) =>
	text
		.split(/\s+/)
		.map((w) => w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ""))
		.filter(Boolean)

/** The earliest foundations lesson in the book's unit that reads it in the app (a story screen with its title). */
function bookLesson(book: Book): string | undefined {
	const ids = k3.units
		.filter((u) => u.id === book.unit)
		.flatMap((u) => u.lessons)
		.filter((l) =>
			(l.interactive?.screens ?? []).some((s) => s.type === "story" && s.say.endsWith(book.title)),
		)
		.map((l) => l.id)
		.sort()
	return ids[0]
}

const bible = readFileSync(join(K3, "books", "story-world.md"), "utf8")
const castSection = bible.split(/^## Characters$/m)[1]?.split(/^## /m)[0] ?? ""
const cast = [...castSection.matchAll(/^- \*\*([A-Z][A-Za-z ]+)\*\*/gm)].map((m) => m[1]!)
const named = (book: Book, name: string) =>
	new RegExp(`\\b${name}\\b`).test([book.title, ...book.pages.map((p) => p.text)].join(" "))

describe("K3 decodable books are readable at their lesson", () => {
	test("there are eight books, each read in a lesson of its own unit", () => {
		expect(books.map((b) => b.id)).toEqual(
			[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `k3-book-f${String(n).padStart(2, "0")}`),
		)
		for (const b of books) expect(bookLesson(b), b.id).toBeDefined()
	})

	test("the scope teaches every pattern the check relies on", () => {
		const end = taughtThrough(foundationLessons.at(-1)!.id)
		expect([...end.shortVowels].sort()).toEqual(["a", "e", "i", "o", "u"])
		expect([...end.silentE].sort()).toEqual(["a", "i", "o", "u"])
		expect(end.openVowels.size).toBeGreaterThan(0)
		expect([...end.digraphs].sort()).toEqual(["ch", "sh", "th"])
		expect(end.sEnding).toBe(true)
		expect(end.sight.has("the")).toBe(true)
	})

	test("the word check accepts taught patterns and refuses untaught ones", () => {
		const f03 = taughtThrough("k3-f03-l05")
		expect(decodable("cat", f03)).toBe(true)
		expect(decodable("pat", f03)).toBe(true)
		for (const w of ["pig", "in", "fast", "cats", "cake", "ship", "car", "egg", "go"])
			expect(decodable(w, f03), w).toBe(false)
		const f10 = taughtThrough("k3-f10-l06")
		for (const w of ["ship", "chips", "this", "lake", "home", "go", "them"])
			expect(decodable(w, f10), w).toBe(true)
		for (const w of ["stop", "car", "rain", "boat"]) expect(decodable(w, f10), w).toBe(false)
	})

	test("every word in every book is decodable or a sight word already taught", () => {
		const problems: string[] = []
		for (const b of books) {
			const lesson = bookLesson(b)
			if (!lesson) continue
			const t = taughtThrough(lesson)
			const listed = new Set(b.sight_words.map((w) => w.toLowerCase()))
			for (const w of b.sight_words)
				if (!t.sight.has(w.toLowerCase()))
					problems.push(`${b.id}: sight word "${w}" is not taught by ${lesson}`)
			const used = new Set<string>()
			for (const text of [b.title, ...b.pages.map((p) => p.text)]) {
				for (const raw of wordsOf(text)) {
					const w = raw.toLowerCase()
					used.add(w)
					if (/[^a-z]/.test(w))
						problems.push(`${b.id}: "${raw}" has a character that is not a letter`)
					else if (!decodable(w, t) && !listed.has(w))
						problems.push(
							`${b.id}: "${raw}" is not decodable at ${lesson} and is not one of its taught sight words`,
						)
				}
			}
			for (const w of listed)
				if (!used.has(w)) problems.push(`${b.id}: sight word "${w}" is listed but not used`)
		}
		expect(problems).toEqual([])
	})
})

describe("K3 books share one story world", () => {
	test("the bible names a small cast", () => {
		expect(cast.length).toBeGreaterThanOrEqual(5)
		expect(cast.length).toBeLessThanOrEqual(8)
	})

	test("every character is named in at least two books", () => {
		for (const c of cast)
			expect(books.filter((b) => named(b, c)).length, c).toBeGreaterThanOrEqual(2)
	})

	test("every book after the first brings back at least two friends from earlier books", () => {
		for (let i = 1; i < books.length; i++) {
			const earlier = cast.filter((c) => books.slice(0, i).some((b) => named(b, c)))
			const back = earlier.filter((c) => named(books[i]!, c))
			expect(back.length, books[i]!.id).toBeGreaterThanOrEqual(2)
		}
	})

	test("every book but the last ends with a picture that hints at the next", () => {
		for (const b of books.slice(0, -1))
			expect(b.pages.at(-1)!.picture_idea.length, b.id).toBeGreaterThan(60)
	})
})
