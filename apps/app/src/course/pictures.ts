/**
 * The family's own pictures: "my:rex" in a lesson is the drawing their agent put in Playhouse as
 * "rex". The list is kept on this device with the kid's version of the course (account/Sync.ts) and
 * read once, as the course is. The app only ever shows one through <img>, where nothing in it runs.
 */
import type { Picture } from "@playhouse/family/api"
import { readDevice } from "../account/Device"

const PREFIX = "my:"

const read = (): ReadonlyMap<string, Picture> =>
	typeof localStorage === "undefined"
		? new Map()
		: new Map((readDevice()?.pictures ?? []).map((p) => [p.name, p]))

let mine = read()
/** Reads the list again, for tests. */
export const readPictures = (): void => {
	mine = read()
}

const nameOf = (key: string): string | null => {
	const name = key.trim().toLowerCase()
	return name.startsWith(PREFIX) ? name.slice(PREFIX.length) : null
}

/** What to call it when it is read out, or undefined for one of the course's own pictures. */
export const myWordFor = (key: string): string | undefined => {
	const name = nameOf(key)
	return name === null ? undefined : (mine.get(name)?.label ?? name.replaceAll(/[-_]+/g, " "))
}

/** Its address, a new one for each version, so a browser never shows an old drawing. */
export const myPicture = (key: string): string | undefined => {
	const name = nameOf(key)
	return name === null
		? undefined
		: `/api/pictures/${encodeURIComponent(name)}?v=${mine.get(name)?.version ?? 0}`
}
