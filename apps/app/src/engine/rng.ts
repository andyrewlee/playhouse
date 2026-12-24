/** Small seeded random number generator (mulberry32), so rounds are repeatable in tests. */
export type Rng = () => number

export function makeRng(seed: number): Rng {
	let a = seed >>> 0 || 1
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export function randInt(rng: Rng, min: number, max: number): number {
	return min + Math.floor(rng() * (max - min + 1))
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
	if (items.length === 0) throw new Error("pick from empty list")
	return items[Math.floor(rng() * items.length)] as T
}

export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
	const out = [...items]
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1))
		;[out[i], out[j]] = [out[j] as T, out[i] as T]
	}
	return out
}

/** Pick `n` distinct items from `pool` that are not in `exclude`. */
export function distinct<T>(
	rng: Rng,
	pool: readonly T[],
	n: number,
	exclude: readonly T[] = [],
): T[] {
	const ex = new Set(exclude)
	const unique = [...new Set(pool)].filter((x) => !ex.has(x))
	return shuffle(rng, unique).slice(0, n)
}

export function seedFrom(text: string): number {
	let h = 2166136261
	for (let i = 0; i < text.length; i++) {
		h ^= text.charCodeAt(i)
		h = Math.imul(h, 16777619)
	}
	return h >>> 0
}

/** Pick `k` distinct numbers in [min, max] other than `answer`, nearest first. */
export function nearNumbers(
	rng: Rng,
	answer: number,
	k: number,
	min: number,
	max: number,
): number[] {
	const pool: number[] = []
	for (let d = 1; pool.length < k * 2 && d <= max - min + 1; d++) {
		if (answer - d >= min) pool.push(answer - d)
		if (answer + d <= max) pool.push(answer + d)
	}
	return shuffle(rng, pool.slice(0, Math.max(k, Math.min(pool.length, k + 2)))).slice(0, k)
}

/** `n` items from `items`, each used before any repeats, never the same twice in a row. */
export function cycle<T>(rng: Rng, items: readonly T[], n: number): T[] {
	const out: T[] = []
	let bag: T[] = []
	while (out.length < n) {
		if (bag.length === 0) bag = shuffle(rng, items)
		const next = bag.shift() as T
		if (out.length > 0 && out[out.length - 1] === next && items.length > 1) {
			bag.push(next)
			continue
		}
		out.push(next)
	}
	return out
}
