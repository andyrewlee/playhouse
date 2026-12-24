import stylex from "@stylexjs/unplugin"
import { defineConfig, type PluginOption } from "vite"
import { viteSingleFile } from "vite-plugin-singlefile"
import { CSS_TARGET, stylexOptions } from "@playhouse/ui/stylex-options"
import { THEME_SCRIPT } from "@playhouse/ui/theme-script"
import { printables } from "./printables-plugin.ts"
import { pwa } from "./pwa/plugin.ts"
import { levelPreload } from "./pwa/preload.ts"

/** Lowest first, as src/styles.css says. */
const LAYERS = "@layer base, components, stylex;"

// `vite build` makes a static site in dist/ (served by worker.ts on Cloudflare).
// `vite build --mode single` inlines everything into dist-single/index.html,
// a page that works when opened on its own with no server.
// Only the normal build gets the manifest, icons and offline service worker (pwa/plugin.ts), and the
// head start on the family's levels (pwa/preload.ts).
export default defineConfig(({ mode, command }) => {
	const single = mode === "single"
	const plugins: PluginOption[] = [
		// StyleX first; its CSS joins the app's CSS asset.
		stylex.vite(stylexOptions({ dev: command === "serve" })),
		{
			name: "playhouse-theme",
			transformIndexHtml: () => [
				{ tag: "script", children: THEME_SCRIPT, injectTo: "head-prepend" },
				// The dev server adds StyleX's sheet before the app's, which would put its layer under
				// the reset. The build has one sheet, which starts with this same line (styles.css).
				...(command === "serve"
					? [{ tag: "style", children: LAYERS, injectTo: "head-prepend" } as const]
					: []),
			],
		},
	]
	if (single) plugins.push(viteSingleFile())
	else plugins.push(pwa(), levelPreload(), printables())
	return {
		base: "./",
		plugins,
		build: {
			outDir: single ? "dist-single" : "dist",
			emptyOutDir: true,
			assetsInlineLimit: single ? 100_000_000 : 4096,
			cssCodeSplit: !single,
			sourcemap: false,
			cssTarget: CSS_TARGET,
		},
	}
})
