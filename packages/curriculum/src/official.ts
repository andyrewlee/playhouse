/**
 * The official wording of the Common Core State Standards, Kindergarten to Grade 8, for Mathematics and for
 * English Language Arts & Literacy (including the Grades 6 to 8 standards for literacy in history/social studies,
 * science and technical subjects), copied from thecorestandards.org into ccss-official.json.
 *
 * The program's own lists (standards.ts, standards-g1.ts to standards-g8.ts) keep a shorter, plainer wording for
 * parents. This file is the reference they are checked against: every code a list or a lesson uses must be an
 * official code here, and every official code in the program's scope must be taught by a lesson (the tests in
 * packages/curriculum/tests/official.test.ts and packages/content/tests/official-coverage.test.ts).
 * See docs/standards-sources.md for where the text came from and how to refresh it.
 */
import data from "./ccss-official.json"

export interface OfficialStandard {
	/** Canonical code as the program writes it: "RF.1.2.c", "3.NF.A.2.b", "RH.6-8.7". */
	code: string
	/** "K", "1" to "8", or "6-8" for the literacy standards written for the Grades 6 to 8 band. */
	grade: string
	subject: "ELA" | "Math"
	/** The official wording of this item alone. For a lettered item, the stem is on the parent. */
	text: string
	/** The code of the stem a lettered item belongs to ("RF.1.2" for "RF.1.2.c"). */
	parent?: string
	/** Marked with an asterisk in the Language standards: a skill that needs attention in later grades too. */
	progressive?: boolean
}

export interface OfficialFootnote {
	id: string
	text: string
	page: string
}

export const OFFICIAL_SOURCE: string = data.source
export const OFFICIAL_FETCHED: string = data.fetched

/** Every official standard and stem, Kindergarten first, in the order the official pages list them. */
export const OFFICIAL_STANDARDS: ReadonlyArray<OfficialStandard> =
	data.standards as OfficialStandard[]

/** Footnotes of the official pages (domain-wide limits such as Grade 3 fractions with denominators 2, 3, 4, 6 and 8). */
export const OFFICIAL_FOOTNOTES: ReadonlyArray<OfficialFootnote> = data.footnotes

const BY_CODE = new Map(OFFICIAL_STANDARDS.map((s) => [s.code, s]))
const STEMS = new Set(OFFICIAL_STANDARDS.flatMap((s) => (s.parent ? [s.parent] : [])))

/**
 * The standards a lesson can be tagged with: every official item that has no lettered items under it.
 * A stem with lettered items ("RF.1.2") is taught through its items, so lessons name the items.
 */
export const OFFICIAL_LEAVES: ReadonlyArray<OfficialStandard> = OFFICIAL_STANDARDS.filter(
	(s) => !STEMS.has(s.code),
)

/** The official entry for a code, stems included, or undefined. */
export const officialStandard = (code: string): OfficialStandard | undefined => BY_CODE.get(code)

/** True for an official code a lesson may name (a leaf: not a stem with lettered items). */
export const isOfficialLeaf = (code: string): boolean => BY_CODE.has(code) && !STEMS.has(code)

/**
 * The full official wording a parent should read for a code: for a lettered item, its stem then the item
 * ("Know and apply grade-level phonics ... Decode regularly spelled one-syllable words."). Undefined for codes
 * that are not official (program codes, practices).
 */
export function officialText(code: string): string | undefined {
	const s = BY_CODE.get(code)
	if (!s) return undefined
	const stem = s.parent ? BY_CODE.get(s.parent) : undefined
	return stem ? `${stem.text} ${s.text}` : s.text
}

/** The thecorestandards.org page that holds a code: "https://www.thecorestandards.org/Math/Content/3/NF/". */
export function officialPage(code: string): string | undefined {
	const s = BY_CODE.get(code)
	if (!s) return undefined
	const head = code.split(".")
	if (s.subject === "Math")
		return `https://www.thecorestandards.org/Math/Content/${head[0]}/${head[1]}/`
	return `https://www.thecorestandards.org/ELA-Literacy/${head[0]}/${s.grade}/`
}
