/** Addresses of the course pages, without the leading "#/". */

/** A lesson's page: its teacher's edition. Its screen part is this plus "/play". */
export function lessonPath(id: string): string {
	return `lesson/${encodeURIComponent(id)}`
}
