import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
	normalizeStandard,
	type CourseLesson,
	type Screen,
	type Visual,
} from "@playhouse/curriculum"
import { roundTrip } from "../src/canonical/roundtrip"
import { screenProblems } from "../src/lib/screens"
import { REPO_ROOT } from "../src"
import { K3, k3 as level, k3Lessons, k3Report as report, k3Sources } from "./k3-level"

const lessons: CourseLesson[] = k3Lessons

const visualOk = (v: Visual) =>
	v.picture !== undefined ||
	v.letter !== undefined ||
	v.numeral !== undefined ||
	v.dots !== undefined ||
	v.shape !== undefined ||
	v.token !== undefined ||
	v.text !== undefined
const index = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n

/** Returns a problem description, or null when the screen can be played. */
function screenProblem(s: Screen): string | null {
	if (typeof s.say !== "string" || !s.say.trim()) return "empty say"
	switch (s.type) {
		case "show":
			return (Array.isArray(s.show) ? s.show : [s.show]).every(visualOk) ? null : "empty visual"
		case "listen":
		case "say-aloud":
		case "draw":
		case "done":
			return null
		case "choose": {
			if (s.options.length < 2 || !s.options.every(visualOk)) return "needs 2+ non-empty options"
			const as = Array.isArray(s.answer) ? s.answer : [s.answer]
			return as.length && as.every((a) => index(a, s.options.length))
				? null
				: "answer is not an option index"
		}
		case "count":
			return s.count >= 0 && !!s.picture && s.options.includes(s.answer) && s.answer === s.count
				? null
				: "count answer must be the count and one of the options"
		case "flash":
			return s.options.includes(s.answer) ? null : "answer not in options"
		case "sort":
			return s.bins.length >= 2 &&
				s.bins.every(visualOk) &&
				s.items.length > 0 &&
				s.items.every((i) => visualOk(i) && index(i.bin, s.bins.length))
				? null
				: "bad bins or items"
		case "build":
			if (s.firstPart !== undefined && !(s.twoColor && s.firstPart > 0 && s.firstPart < s.target))
				return "firstPart must split the target in two"
			return s.target > 0 &&
				s.target <= (s.container === "five-frame" ? 5 : s.container === "ten-frame" ? 10 : 20) &&
				!!s.item
				? null
				: "bad build target"
		case "trace":
			return s.glyph ? null : "empty glyph"
		case "order":
			return s.items.length >= 2 && s.items.every(visualOk) ? null : "needs 2+ items"
		case "pattern":
			return s.sequence.length > 0 && index(s.answer, s.options.length) ? null : "bad pattern"
		case "blend":
			return s.parts.length > 0 &&
				s.options.length >= 2 &&
				s.options.every(visualOk) &&
				index(s.answer, s.options.length)
				? null
				: "bad blend"
		case "build-word":
			return s.word && s.letters.length >= 1 ? null : "bad build-word"
		case "read-word":
			if (!s.word) return "empty word"
			if (s.options === undefined) return null
			return s.options.length >= 2 &&
				s.options.every(visualOk) &&
				s.answer !== undefined &&
				index(s.answer, s.options.length)
				? null
				: "bad read-word options"
		case "equation": {
			const result = s.op === "+" ? s.a + s.b : s.a - s.b
			const exact = s.unknown === "a" ? s.a : s.unknown === "b" ? s.b : result
			return result >= 0 && s.answer === exact && s.options.includes(s.answer)
				? null
				: "equation answer is wrong or not an option"
		}
		case "model":
			return null
		case "number-line": {
			const step = s.step ?? 1
			const lo = Math.min(s.from, s.to),
				hi = Math.max(s.from, s.to)
			const onLine = (m: number) => m >= lo && m <= hi && (m - s.from) % step === 0
			return s.from !== s.to &&
				step >= 1 &&
				s.missing.length > 0 &&
				s.missing.every(onLine) &&
				(!s.options || s.missing.every((m) => s.options!.includes(m)))
				? null
				: "bad number line"
		}
		case "place":
			return s.items.length > 0 &&
				s.answer.length === s.items.length &&
				s.answer.every((a) => index(a, s.spots.length))
				? null
				: "bad place"
		case "story":
			return s.pages.length > 0 && s.pages.every((p) => p.say.trim()) ? null : "empty story"
		case "program":
		case "debug":
		case "teach-robot":
		case "next-word":
			return screenProblems(s)[0] ?? null
	}
}

describe("content/k3 in the canonical format", () => {
	test("imports units and lessons", () => {
		expect(level.id).toBe("k3")
		expect(level.units.length).toBeGreaterThan(0)
		expect(lessons.length).toBeGreaterThan(0)
		for (const u of level.units) {
			expect(u.id).toBeTruthy()
			expect(u.title).toBeTruthy()
			for (const l of u.lessons) expect(l.unitId).toBe(u.id)
		}
	})

	test("lessons have id, title, objective, a canonical standard and a teacher's edition", () => {
		const bad: string[] = []
		for (const l of lessons) {
			if (!l.id || !l.title || !l.objective) bad.push(`${l.id}: missing id, title or objective`)
			if (!l.standards.length) bad.push(`${l.id}: no standards`)
			for (const c of l.standards)
				if (normalizeStandard(c) !== c) bad.push(`${l.id}: ${c} is not canonical`)
			if (
				!l.teacherEdition.length ||
				l.teacherEdition.some((s) => !s.heading || !s.markdown.trim())
			)
				bad.push(`${l.id}: empty teacher's edition section`)
			if (l.level !== "k3") bad.push(`${l.id}: level ${l.level}`)
		}
		expect(bad).toEqual([])
	})

	test("every interactive screen is playable and each lesson ends with done", () => {
		const bad: string[] = []
		for (const l of lessons) {
			const screens = l.interactive?.screens ?? []
			if (!screens.length) {
				bad.push(`${l.id}: no screens`)
				continue
			}
			if (screens[screens.length - 1]!.type !== "done") bad.push(`${l.id}: last screen is not done`)
			screens.forEach((s, i) => {
				const p = screenProblem(s)
				if (p) bad.push(`${l.id} screen ${i} (${s.type}): ${p}`)
			})
		}
		expect(bad).toEqual([])
	})

	test("printable PDFs exist", () => {
		const missing = [
			...lessons.flatMap((l) => l.printablePdfs),
			...level.units.flatMap((u) => u.manipulativePdfs),
		].filter((p) => !existsSync(join(REPO_ROOT, p)))
		expect(missing).toEqual([])
		for (const p of lessons.flatMap((l) => l.printablePdfs))
			expect(p.startsWith("content/k3/")).toBe(true)
	})

	test("ids are unique", () => {
		const ids = [...level.units.map((u) => u.id), ...lessons.map((l) => l.id)]
		expect(new Set(ids).size).toBe(ids.length)
		const checkIds = [
			...lessons.flatMap((l) => l.checks),
			...level.units.flatMap((u) => u.checks),
			...level.readiness,
		].map((c) => c.id)
		expect(new Set(checkIds).size).toBe(checkIds.length)
	})

	test("check items carry a prompt, what to look for and a next step", () => {
		for (const c of lessons.flatMap((l) => l.checks)) {
			expect(c.prompt).toBeTruthy()
			expect(c.lookFor).toBeTruthy()
			expect(c.ifNotYet).toBeTruthy()
		}
	})

	test("sources point at real files", () => {
		for (const l of lessons) expect(existsSync(join(REPO_ROOT, l.source))).toBe(true)
	})

	test("imports with no warnings", () => {
		expect(report.warnings).toEqual([])
	})

	test("the canonical writer carries K3 through and back unchanged", () => {
		const { warnings, comparison } = roundTrip(level)
		expect(warnings).toEqual([])
		expect(comparison.differences).toEqual([])
	})

	test("trace screens draw one character, so a word or a teen number is traced a character at a time", () => {
		const traces = lessons.flatMap((l) =>
			(l.interactive?.screens ?? []).filter((s) => s.type === "trace"),
		)
		expect(traces.length).toBeGreaterThan(40)
		for (const s of traces) if (s.type === "trace") expect(Array.from(s.glyph)).toHaveLength(1)
		const teen = lessons
			.find((l) => l.id === "k3-m08-l06")!
			.interactive!.screens.filter((s) => s.type === "trace")
		expect(teen.map((s) => (s.type === "trace" ? s.glyph : "")).join("")).toBe("111315171920")
		expect(teen[2]!.say).toBe("Thirteen is a 1 and a 3. Trace the 1.")
	})

	const all = lessons.flatMap((l) => (l.interactive?.screens ?? []).map((s) => ({ id: l.id, s })))
	const find = <T extends Screen["type"]>(
		type: T,
		id: string,
		pred: (s: Extract<Screen, { type: T }>) => boolean = () => true,
	) =>
		all.find((x) => x.id === id && x.s.type === type && pred(x.s as Extract<Screen, { type: T }>))
			?.s as Extract<Screen, { type: T }> | undefined

	test("tap-shape keeps a turned shape's rotation", () => {
		const turned = all.filter(
			(x) => x.s.type === "choose" && x.s.options.some((o) => o.rotate),
		).length
		expect(turned).toBeGreaterThan(20)
		const s = find("choose", "k3-r08-l01", (c) =>
			c.options.some((o) => o.shape === "triangle" && o.rotate === 180),
		)
		expect(s).toBeDefined()
		// An upright shape (rotation 0) gets no rotate field.
		expect(s!.options.find((o) => o.shape === "circle")?.rotate).toBeUndefined()
	})

	test("count-and-choose arrays and dice keep their layout", () => {
		expect(find("count", "k3-m02-l05", (c) => c.count === 12 && c.picture === "egg")).toMatchObject(
			{ arrangement: "array", columns: 4 },
		)
		expect(find("count", "k3-m02-l01", (c) => c.count === 5)).toMatchObject({ arrangement: "dice" })
		// "Quick look! The dots will hide." with dice is a flash card.
		expect(find("flash", "k3-m01-l04", (c) => c.dots === 3)).toMatchObject({
			layout: "dice",
			answer: 3,
		})
	})

	test("build-on-frame keeps double ten frames and two-colour counters", () => {
		expect(find("build", "k3-m02-l06", (b) => b.target === 15)).toMatchObject({
			container: "double-ten-frame",
		})
		expect(find("build", "k3-m09-l02", (b) => b.target === 14)).toMatchObject({
			container: "double-ten-frame",
			twoColor: true,
		})
		const fixed = find("build", "k3-m05-l01", (b) => b.target === 8)
		expect(fixed).toMatchObject({ container: "ten-frame", twoColor: true, firstPart: 5 })
		expect(find("build", "k3-m05-l03", (b) => b.target === 6)).toMatchObject({ twoColor: true })
		expect(find("build", "k3-m05-l03", (b) => b.target === 6)?.firstPart).toBeUndefined()
	})

	test("missing-number equations keep the unknown's place and the total-first form", () => {
		expect(find("equation", "k3-m09-l03", (e) => e.a === 10 && e.b === 3)).toMatchObject({
			unknown: "b",
			resultFirst: true,
			answer: 3,
			op: "+",
			picture: "cookie",
		})
		expect(find("equation", "k3-m05-l05", (e) => e.unknown === "a")).toMatchObject({
			resultFirst: true,
		})
		expect(find("equation", "k3-m05-l06", (e) => e.a === 6)).toMatchObject({
			unknown: "b",
			answer: 4,
		})
		expect(find("equation", "k3-m07-l04", (e) => e.op === "-" && !!e.resultFirst)).toMatchObject({
			a: 6,
			b: 4,
			answer: 2,
			resultFirst: true,
		})
		// A word problem's "7 = 4 + ?" is an equation screen too, with the story as the prompt.
		const wp = find("equation", "k3-m05-l03", (e) => e.say.includes("ducks"))
		expect(wp).toMatchObject({ a: 4, b: 3, answer: 3, unknown: "b", resultFirst: true })
	})

	test("count-down and skip-count sequences are number lines with a step", () => {
		expect(
			find("number-line", "k3-m02-l03", (n) => n.missing.includes(3) && n.from > n.to),
		).toMatchObject({ from: 5, to: 0, missing: [3] })
		const tens = find("number-line", "k3-m08-l02", (n) => n.missing.includes(30))
		expect(tens).toMatchObject({ from: 10, to: 40, step: 10 })
		expect(tens!.options).toContain(30)
		expect(find("number-line", "k3-m08-l03", (n) => n.missing.includes(23))).toMatchObject({
			from: 3,
			to: 33,
			step: 10,
		})
	})
})

describe("K3 content: unit checks, activities and lesson hands-on", () => {
	test("every unit has check items with a prompt, what to look for and standards", () => {
		for (const u of level.units) {
			expect(u.checks.length).toBeGreaterThan(0)
			for (const c of u.checks) {
				expect(c.prompt).toBeTruthy()
				expect(c.lookFor).toBeTruthy()
				expect(c.ifNotYet).toBeTruthy()
				expect(c.standards.length).toBeGreaterThan(0)
			}
			expect(u.guide.some((g) => g.heading.startsWith("Unit check:"))).toBe(true)
		}
	})

	test("every unit has hands-on activities, each naming its standards", () => {
		for (const u of level.units) {
			const acts = u.activities.filter((a) => a.heading !== "About these activities")
			expect(acts.length).toBeGreaterThanOrEqual(7)
			for (const a of acts)
				expect(a.markdown).toMatch(/\b(?:RL|RI|RF|W|SL|L)\.K\.\d|\bK\.(?:CC|OA|NBT|MD|G)\./)
		}
		expect(report.warnings.filter((w) => /activit/i.test(w))).toEqual([])
	})

	test("the readiness check is imported and the units' checks don't leak into it", () => {
		expect(level.readiness.length).toBeGreaterThan(50)
		expect(level.readiness.every((c) => c.id.startsWith("k3-ready"))).toBe(true)
	})

	test("lessons keep their hands-on activities and check items", () => {
		for (const l of lessons) {
			expect(l.teacherEdition.some((s) => /hands-on/i.test(s.heading))).toBe(true)
			expect(l.checks.length).toBeGreaterThan(0)
		}
	})
})

describe("K3 checks, vocabulary and books (what K3's Python checks did)", () => {
	test("a unit check covers every Common Core standard its lessons teach with 2+ items, and nothing else", () => {
		// PK.CS is only checked in the computing unit; other units just touch on it.
		for (const u of level.units) {
			const taught = new Set(u.lessons.flatMap((l) => l.standards))
			const count = new Map<string, number>()
			for (const c of u.checks) for (const s of c.standards) count.set(s, (count.get(s) ?? 0) + 1)
			const computing = u.lessons.every((l) => l.standards.includes("PK.CS"))
			const thin = [...taught].filter(
				(s) => (computing || s !== "PK.CS") && (count.get(s) ?? 0) < 2,
			)
			expect({
				unit: u.id,
				thin,
				outside: [...count.keys()].filter((s) => !taught.has(s)),
			}).toEqual({ unit: u.id, thin: [], outside: [] })
		}
	})

	test("unit check items name the lessons they check, and those lessons are in the unit", () => {
		for (const f of readdirSync(join(K3, "units"))) {
			const unit = JSON.parse(readFileSync(join(K3, "units", f, "unit.json"), "utf8")) as {
				lessons: string[]
				checks: { id: string; lessons?: string[] }[]
			}
			const named = unit.checks.filter((c) => c.lessons?.length)
			expect(named.length, f).toBeGreaterThanOrEqual(unit.checks.length / 2)
			for (const c of named) for (const id of c.lessons!) expect(unit.lessons, c.id).toContain(id)
		}
	})

	test("every vocabulary word keeps its meaning for a child", () => {
		let words = 0
		for (const [id, src] of k3Sources)
			for (const v of src.vocabulary ?? []) {
				words++
				expect(typeof v === "object" && v.meaning.length > 0, `${id} ${JSON.stringify(v)}`).toBe(
					true,
				)
			}
		expect(words).toBeGreaterThan(500)
	})

	test("each story screen reads a decodable book exactly as books/ has it (the mini-book PDFs are made from books/)", () => {
		type Book = { id: string; title: string; pages: { text: string; picture?: string }[] }
		const books: Book[] = readdirSync(join(K3, "books"))
			.filter((f) => f.endsWith(".json"))
			.map((f) => JSON.parse(readFileSync(join(K3, "books", f), "utf8")) as Book)
		const stories = lessons.flatMap((l) =>
			(l.interactive?.screens ?? []).filter((s) => s.type === "story").map((s) => ({ l, s })),
		)
		expect(stories.length).toBeGreaterThanOrEqual(books.length)
		for (const { l, s } of stories) {
			if (s.type !== "story") continue
			const book = books.find((b) => s.say.endsWith(b.title))
			expect(book, `${l.id}: ${s.say}`).toBeDefined()
			expect(s.pages, l.id).toEqual(
				book!.pages.map((p) => ({
					say: p.text,
					...(p.picture ? { picture: p.picture } : {}),
					text: p.text,
				})),
			)
		}
	})
})
