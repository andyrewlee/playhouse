/**
 * The app icons, drawn from @playhouse/art at build time: one SVG and PNGs for the manifest and for
 * iOS (which needs a PNG apple-touch-icon). No outside images.
 */
import { picture, toSvgElements, type PictureName } from "@playhouse/art"
import { THEME_COLOR } from "./manifest"
import { encodePng } from "./png"
import { rasterize, type IconLayout } from "./raster"

/** The picture on the icon. It must use straight-line paths only (see raster.ts). */
export const ICON_PICTURE: PictureName = "teddy"

export const ICON_BACKGROUND = THEME_COLOR

/** "any": a rounded square with the picture large. "maskable": full bleed, picture in the safe zone. */
export const LAYOUTS: Record<"any" | "maskable" | "apple", IconLayout> = {
	any: { background: ICON_BACKGROUND, radius: 22, scale: 0.84 },
	// The maskable safe zone is a centred circle 80% across; the picture sits well inside it.
	maskable: { background: ICON_BACKGROUND, radius: 0, scale: 0.62 },
	// iOS rounds the corners itself and wants no transparency.
	apple: { background: ICON_BACKGROUND, radius: 0, scale: 0.78 },
}

export function iconSvg(layout: IconLayout = LAYOUTS.any): string {
	const s = layout.scale
	const t = 50 - 50 * s
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">`,
		`<rect width="100" height="100" rx="${layout.radius}" fill="${layout.background}"/>`,
		`<g transform="translate(${t} ${t}) scale(${s})">${toSvgElements(picture(ICON_PICTURE))}</g>`,
		`</svg>`,
	].join("")
}

export function iconPng(size: number, layout: IconLayout = LAYOUTS.any): Uint8Array {
	return encodePng(size, size, rasterize(picture(ICON_PICTURE), size, layout))
}

export interface IconFile {
	/** Path under the build output, e.g. "icons/icon-192.png". */
	fileName: string
	source: string | Uint8Array
}

/** Every icon file the build writes. */
export function iconFiles(): IconFile[] {
	return [
		{ fileName: "icons/icon.svg", source: iconSvg(LAYOUTS.any) },
		{ fileName: "icons/icon-192.png", source: iconPng(192, LAYOUTS.any) },
		{ fileName: "icons/icon-512.png", source: iconPng(512, LAYOUTS.any) },
		{ fileName: "icons/maskable-512.png", source: iconPng(512, LAYOUTS.maskable) },
		{ fileName: "icons/apple-touch-icon.png", source: iconPng(180, LAYOUTS.apple) },
	]
}
