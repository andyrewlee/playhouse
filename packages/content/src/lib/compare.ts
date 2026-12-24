/** Compare two built courses (or one level of each), for the format conversions. */
import type { Course } from "@playhouse/curriculum"

export interface CourseComparison {
	/** identical: same JSON text apart from generatedAt. same content: only object key order differs. */
	verdict: "identical" | "same content" | "different"
	/** JSON paths where the content differs, first 100. */
	differences: string[]
}

/**
 * With `ignore`, keys of that name are left out everywhere before comparing (`["source"]` when a conversion moves
 * the lesson files, so every lesson's source path changes on purpose).
 */
export function courseDifferences(
	before: Course,
	after: Course,
	levelId?: string,
	ignore: readonly string[] = [],
): CourseComparison {
	const pick = (c: Course): unknown =>
		without(levelId ? c.levels.find((l) => l.id === levelId) : { ...c, generatedAt: "" }, ignore)
	const a = pick(before)
	const b = pick(after)
	if (JSON.stringify(a, null, 1) === JSON.stringify(b, null, 1))
		return { verdict: "identical", differences: [] }
	const differences: string[] = []
	diff(a, b, "$", differences)
	return { verdict: differences.length ? "different" : "same content", differences }
}

function diff(a: unknown, b: unknown, path: string, out: string[]): void {
	if (out.length >= 100) return
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) out.push(`${path}: ${a.length} items, then ${b.length}`)
		for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], `${path}[${i}]`, out)
		return
	}
	if (
		a &&
		b &&
		typeof a === "object" &&
		typeof b === "object" &&
		!Array.isArray(a) &&
		!Array.isArray(b)
	) {
		const ra = a as Record<string, unknown>
		const rb = b as Record<string, unknown>
		for (const k of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
			if (!(k in ra)) out.push(`${path}.${k}: added`)
			else if (!(k in rb)) out.push(`${path}.${k}: removed`)
			else diff(ra[k], rb[k], `${path}.${k}`, out)
		}
		return
	}
	if (a !== b)
		out.push(
			`${path}: ${JSON.stringify(a)?.slice(0, 60)} became ${JSON.stringify(b)?.slice(0, 60)}`,
		)
}

function without(value: unknown, keys: readonly string[]): unknown {
	if (!keys.length) return value
	if (Array.isArray(value)) return value.map((v) => without(v, keys))
	if (value && typeof value === "object")
		return Object.fromEntries(
			Object.entries(value)
				.filter(([k]) => !keys.includes(k))
				.map(([k, v]) => [k, without(v, keys)]),
		)
	return value
}
