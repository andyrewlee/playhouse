/**
 * Where the pages' fonts come from. On a computer they are files beside this package. The server
 * runs where there are no files, so it hands over their bytes first (`useFonts`).
 *
 * Andika is for everything a child reads; DejaVu Sans is for grown-up notes and teacher's editions.
 */
export type FontSource = string | Uint8Array<ArrayBuffer>

export interface FontSources {
	readonly child: { readonly regular: FontSource; readonly bold: FontSource }
	readonly adult: { readonly regular: FontSource; readonly bold: FontSource }
}

export const FONT_FILES = {
	childRegular: "Andika-Regular.ttf",
	childBold: "Andika-Bold.ttf",
	adultRegular: "DejaVuSans.ttf",
	adultBold: "DejaVuSans-Bold.ttf",
} as const

let given: FontSources | undefined

/** Draws with these fonts from now on. */
export const useFonts = (fonts: FontSources): void => {
	given = fonts
}

const file = (name: string): string =>
	decodeURIComponent(new URL(`../assets/fonts/${name}`, import.meta.url).pathname)

export const fontSources = (): FontSources =>
	given ?? {
		child: { regular: file(FONT_FILES.childRegular), bold: file(FONT_FILES.childBold) },
		adult: { regular: file(FONT_FILES.adultRegular), bold: file(FONT_FILES.adultBold) },
	}
