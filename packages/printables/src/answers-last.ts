/**
 * Answers go at the end of a file, on a sheet of their own, so that on two-sided paper an answer key
 * is never on the back of a child's page. A file says in its keywords where its answers start, so a
 * unit's bundle can put every lesson's answers after every lesson's pages (bundle.ts).
 */
export interface AnswerPlace {
	/** How many pages are the child's; the pages after them come first in the file. */
	readonly child: number
	/** The first page of answers, 1 based. Between the two there may be a side left blank. */
	readonly answers: number
}

/** Said on a side left blank, so nobody thinks the page went missing. */
export const BLANK_SIDE = "This side is left blank. The answers start on the next sheet."

/** Whether the answers need a blank side first: when the child's last page has a free back. */
export const needsBlank = (childPages: number): boolean => childPages % 2 === 1

export const answerKeywords = (at: AnswerPlace): string =>
	`playhouse; child pages ${at.child}; answers from page ${at.answers}`

export function readAnswerKeywords(keywords: string | undefined): AnswerPlace | undefined {
	const m = /child pages (\d+); answers from page (\d+)/.exec(keywords ?? "")
	return m ? { child: Number(m[1]), answers: Number(m[2]) } : undefined
}
