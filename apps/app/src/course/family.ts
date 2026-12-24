/**
 * The family's own changes to the course (`FamilyEdits` in @playhouse/curriculum), laid over it before
 * anything reads it: data.ts lays them over the outline, and the level store (parts.ts) over each
 * level's part as it arrives.
 *
 * They are made by the parent's agent and kept by the server; account/Sync.ts brings the version
 * for the kid in use to this device before the app loads. A version that can't be read is left out.
 */
import { FAMILY_STORE_KEY } from "../account/Device"
import { isEmptyFamily, parseFamily, type FamilyEdits } from "@playhouse/curriculum"

/** The changes kept on this device, or null when there are none. */
export function loadFamily(): FamilyEdits | null {
	let raw: string | null = null
	try {
		raw = typeof localStorage === "undefined" ? null : localStorage.getItem(FAMILY_STORE_KEY)
	} catch {
		// Storage is off in this browser: the course as written.
	}
	if (raw === null) return null
	const read = parseFamily(raw)
	return read.ok && !isEmptyFamily(read.edits) ? read.edits : null
}

/** The family's changes for this run of the app. */
export const FAMILY: FamilyEdits | null = loadFamily()
