/**
 * The web app manifest, so the lessons can be added to a home screen and open like an app.
 * Names follow index.html and the app's README ("Playhouse"). This file must not import
 * @playhouse/art (see plugin.ts), so the icon drawing lives in icons.ts.
 */
export const APP_NAME = "Playhouse"
export const APP_SHORT_NAME = "Playhouse"
/** The app's page colour (index.html theme-color) and the icons' background. */
export const THEME_COLOR = "#fafafa"

export interface ManifestIcon {
	src: string
	sizes: string
	type: string
	purpose: "any" | "maskable"
}

export interface WebManifest {
	name: string
	short_name: string
	description: string
	lang: string
	dir: "ltr"
	start_url: string
	scope: string
	display: "standalone"
	background_color: string
	theme_color: string
	icons: ManifestIcon[]
}

export function webManifest(): WebManifest {
	return {
		name: APP_NAME,
		short_name: APP_SHORT_NAME,
		description:
			"Lessons, games, activities, worksheets and quick checks from pre-K to Grade 8, that your own agent can fit to your kid.",
		lang: "en",
		dir: "ltr",
		// Relative to the manifest, so the app works from any folder it is served from.
		start_url: "./",
		scope: "./",
		display: "standalone",
		background_color: THEME_COLOR,
		theme_color: THEME_COLOR,
		icons: [
			{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
			{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
			{ src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
			{ src: "icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
		],
	}
}
