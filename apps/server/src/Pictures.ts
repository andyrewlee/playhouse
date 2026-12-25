import { NotSaved } from "@playhouse/family/session"
import { pictureProblem } from "@playhouse/printables/picture-limits"
import type { PictureBytes } from "./FamilyStore.ts"

const MOST_BYTES = 256 * 1024
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/u

/** How each kind of picture file starts, so what is kept is what it says it is. */
const STARTS: Readonly<Record<string, (bytes: Uint8Array) => boolean>> = {
	"image/png": (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
	"image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
	"image/webp": (b) =>
		String.fromCharCode(...b.subarray(0, 4)) === "RIFF" &&
		String.fromCharCode(...b.subarray(8, 12)) === "WEBP",
}

export interface GivenPicture {
	readonly name: string
	readonly label: string
	readonly svg?: string | undefined
	readonly base64?: string | undefined
	readonly type?: string | undefined
}

/**
 * A picture an agent gave, checked. An SVG is shown only through an <img> (which runs no script and
 * loads nothing), and served with a policy that says the same, so it is kept as it came.
 */
export const readPicture = (
	given: GivenPicture,
): { readonly name: string; readonly picture: PictureBytes } => {
	const name = given.name.trim().toLowerCase().replace(/^my:/u, "")
	if (!NAME.test(name))
		throw new NotSaved(
			`"${given.name}" can't be a picture's name: use lowercase letters, numbers and dashes, 40 at most.`,
		)
	const label = given.label.trim()
	if (label === "" || label.length > 80)
		throw new NotSaved("Say what the picture shows in a word or two.")
	if ((given.svg === undefined) === (given.base64 === undefined))
		throw new NotSaved("Give either svg, or base64 with its type.")
	const keep = (type: string, bytes: Uint8Array<ArrayBuffer>) => {
		if (bytes.length > MOST_BYTES)
			throw new NotSaved(
				`That picture is ${Math.ceil(bytes.length / 1024)} KB. Make it ${MOST_BYTES / 1024} KB or smaller.`,
			)
		const problem = pictureProblem(type, bytes)
		if (problem !== undefined) throw new NotSaved(`That picture can't be used: ${problem}.`)
		return { name, picture: { label, type, bytes: bytes.slice().buffer } }
	}
	if (given.svg !== undefined) {
		const svg = given.svg.trim()
		if (!/^(?:<\?xml[^>]*>\s*)?<svg[\s>]/u.test(svg) || !svg.endsWith("</svg>"))
			throw new NotSaved("svg must be one whole <svg> element.")
		if (!svg.includes("http://www.w3.org/2000/svg"))
			throw new NotSaved('The <svg> needs xmlns="http://www.w3.org/2000/svg" to be drawn.')
		return keep("image/svg+xml", new TextEncoder().encode(svg))
	}
	let bytes: Uint8Array<ArrayBuffer>
	try {
		bytes = Uint8Array.from(atob((given.base64 ?? "").replace(/^data:[^,]*,/u, "")), (c) =>
			c.charCodeAt(0),
		)
	} catch {
		throw new NotSaved("base64 can't be read. Give the file's bytes as plain base64.")
	}
	const type = given.type ?? Object.keys(STARTS).find((each) => STARTS[each]?.(bytes))
	if (type === undefined || !STARTS[type]?.(bytes))
		throw new NotSaved("That isn't a PNG, JPEG or WebP picture.")
	return keep(type, bytes)
}
