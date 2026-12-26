/** Keep small records as plain JSON and compress long histories only at rest.
 * The prefix cannot begin a JSON value. Old records and the sync API stay plain JSON.
 */
import { strFromU8, strToU8, zlibSync, unzlibSync } from "fflate"

const PREFIX = "z1:"

export function storedText(text: string): string {
	if (text.length < 256_000) return text
	const bytes = zlibSync(strToU8(text), { level: 1 })
	const packed = PREFIX + btoa(strFromU8(bytes, true))
	return packed.length < text.length ? packed : text
}

export function jsonText(stored: string): string {
	if (!stored.startsWith(PREFIX)) return stored
	return strFromU8(unzlibSync(strToU8(atob(stored.slice(PREFIX.length)), true)))
}
