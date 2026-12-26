import { jsonText } from "@playhouse/family/storage"
/**
 * Reads what this device kept, whatever is there. An old version, another program or a save cut
 * short can leave something of another kind under a key, and one such value must not stop every page.
 */
const read = (key: string): unknown => {
	try {
		return JSON.parse(jsonText(localStorage.getItem(key) ?? "null"))
	} catch {
		return null
	}
}

/** What was kept by name: the entries `good` knows, and none when it isn't a record at all. */
export function keptRecord<A>(
	key: string,
	good: (entry: unknown) => entry is A,
): Record<string, A> {
	const kept = read(key)
	if (typeof kept !== "object" || kept === null || Array.isArray(kept)) return {}
	return Object.fromEntries(
		Object.entries(kept).filter((entry): entry is [string, A] => good(entry[1])),
	)
}

/** What was kept as a list: the rows `good` knows. */
export function keptList<A>(key: string, good: (row: unknown) => row is A): A[] {
	const kept = read(key)
	return Array.isArray(kept) ? kept.filter(good) : []
}

/** Whether a value is a record with these fields, each of the kind named. */
export const hasFields = (value: unknown, fields: Readonly<Record<string, string>>): boolean =>
	typeof value === "object" &&
	value !== null &&
	Object.entries(fields).every(
		([name, kind]) => typeof (value as Record<string, unknown>)[name] === kind,
	)
