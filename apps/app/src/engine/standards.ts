import {
	ELEMENTARY_STANDARDS,
	KNOWLEDGE_STANDARDS,
	MATH_PRACTICES,
	PROGRAM_CODES,
	STANDARDS,
	type Standard,
} from "@playhouse/curriculum"

const BY_CODE = new Map<string, Standard>(
	[
		...STANDARDS,
		...ELEMENTARY_STANDARDS,
		...KNOWLEDGE_STANDARDS,
		...MATH_PRACTICES,
		...PROGRAM_CODES,
	].map((s) => [s.code, s]),
)

/** The standard's wording, or undefined for a code the app doesn't know. Never throws. */
export function standardInfo(code: string): Standard | undefined {
	return BY_CODE.get(code)
}

/**
 * The official Common Core wording, by code. It comes with each level's part (course/parts.ts), not in
 * the app's bundle, so it is here once that level has loaded, which is always true on a lesson page.
 */
const OFFICIAL = new Map<string, string>()

/** Keep the official wording a level's part carries. */
export function addOfficialText(texts: Readonly<Record<string, string>> | undefined): void {
	if (texts) for (const [code, text] of Object.entries(texts)) OFFICIAL.set(code, text)
}

/** The official Common Core wording for a code, or undefined (program code, or its level not loaded). */
export function officialTextOf(code: string): string | undefined {
	return OFFICIAL.get(code)
}
/** Sort codes in a stable, readable order: ELA, then Math, then program codes. */
export function sortCodes(codes: Iterable<string>): string[] {
	const rank = (c: string) => (c.startsWith("PK.") ? 2 : c.startsWith("K.") ? 1 : 0)
	return [...new Set(codes)].sort(
		(a, b) => rank(a) - rank(b) || a.localeCompare(b, "en", { numeric: true }),
	)
}
