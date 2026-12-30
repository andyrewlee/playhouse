/** Distinguish two or three otherwise identical choices by their relative size. */
export function sizeLabel(label: string, size: number, alike: readonly number[]): string {
	if (alike.length < 2 || alike.length > 3 || new Set(alike).size !== alike.length) return label
	const word =
		size === Math.min(...alike) ? "small" : size === Math.max(...alike) ? "big" : "middle"
	return `the ${word} ${label}`
}
