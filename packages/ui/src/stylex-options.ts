import { fileURLToPath } from "node:url"

/** The repo root. StyleX names variables from a file's path below it, so every compile uses the same root. */
export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url))

/**
 * Browsers that know light-dark(). For older ones the minifier rewrites it into a form that needs
 * color-scheme set in a stylesheet, and the app sets it on <html> as it opens (theme-script.ts).
 */
export const CSS_TARGET = ["chrome123", "edge123", "firefox120", "safari17.5", "ios17.5"]
const v = (major: number, minor = 0) => (major << 16) | (minor << 8)
const targets = {
	chrome: v(123),
	edge: v(123),
	firefox: v(120),
	safari: v(17, 5),
	ios_saf: v(17, 5),
}

/**
 * StyleX compile options shared by the Vite build (apps/app/vite.config.ts) and the bun test
 * preload (test/stylex-preload.ts), so tests and the app make the same class and variable names.
 * StyleX writes its rules into cascade layers under "stylex", which apps/app/src/styles.css places
 * above the reset and the lesson screens' named classes.
 */
export const stylexOptions = ({ dev }: { dev: boolean }) => ({
	dev,
	useCSSLayers: { prefix: "stylex" },
	// Vite minifies its own CSS before StyleX appends to it, so StyleX minifies its part itself.
	lightningcssOptions: { minify: !dev, targets },
	unstable_moduleResolution: { type: "commonJS" as const, rootDir: REPO_ROOT },
})
