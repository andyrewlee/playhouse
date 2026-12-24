/**
 * Vite plugin for the installable, offline web app. In a normal production build it writes the
 * manifest, the icons and the service worker (with the list of built files to precache) into
 * dist/, and links the manifest and icons from index.html. vite.config.ts leaves it out of the
 * "single" build, which stays one self-contained file with no service worker.
 */
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { runnerImport, type Plugin } from "vite"
import { webManifest } from "./manifest.ts"
import { levelOfFile, serviceWorkerSource } from "./sw.ts"

export const MANIFEST_FILE = "manifest.webmanifest"
export const SW_FILE = "sw.js"

/** The camera games' tracker: big, and only for those who play with the camera. Kept once it is used. */
const isTracker = (file: string) => /(^|\/)camera-[^/]*\.js$/.test(file)

/**
 * Files to precache: the page (as "./") and every built file except source maps, the worker, the
 * camera's tracker and the levels' parts, which the worker keeps as the app loads them (see sw.ts).
 */
export function precacheList(fileNames: string[]): string[] {
	const files = fileNames
		.filter(
			(f) =>
				f !== SW_FILE &&
				f !== "index.html" &&
				!f.endsWith(".map") &&
				!levelOfFile(f) &&
				!isTracker(f),
		)
		.sort()
	return ["./", ...files]
}

/** Each level's part, by level id: what a new worker fetches for the levels an older one kept. */
export function levelFiles(fileNames: string[]): Record<string, string> {
	const out: Record<string, string> = {}
	for (const f of [...fileNames].sort()) {
		const level = levelOfFile(f)
		if (level) out[level] = f
	}
	return out
}

/** A short version id from the built files' names and contents, so any change makes a new worker. */
export function buildVersion(files: { name: string; content: string | Uint8Array }[]): string {
	const h = createHash("sha256")
	for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
		h.update(f.name)
		h.update("\u0000")
		h.update(f.content)
		h.update("\u0000")
	}
	return h.digest("hex").slice(0, 16)
}

/**
 * The icons are drawn from @playhouse/art, whose TypeScript sources Node cannot load on its own when
 * Vite loads this config, so icons.ts is imported through Vite's module runner at build time.
 */
async function loadIcons(): Promise<typeof import("./icons")> {
	const path = fileURLToPath(new URL("./icons.ts", import.meta.url))
	const { module } = await runnerImport<typeof import("./icons")>(path, {
		logLevel: "error",
		environments: { inline: { resolve: { noExternal: ["@playhouse/art"] } } },
	})
	return module
}

export function pwa(): Plugin {
	return {
		name: "playhouse-pwa",
		apply: "build",
		transformIndexHtml: () => [
			{ tag: "link", attrs: { rel: "manifest", href: `./${MANIFEST_FILE}` }, injectTo: "head" },
			{
				tag: "link",
				attrs: { rel: "icon", href: "./icons/icon.svg", type: "image/svg+xml" },
				injectTo: "head",
			},
			{
				tag: "link",
				attrs: { rel: "apple-touch-icon", href: "./icons/apple-touch-icon.png" },
				injectTo: "head",
			},
		],
		generateBundle: {
			order: "post",
			async handler(_options, bundle) {
				const { iconFiles } = await loadIcons()
				const emitted: { name: string; content: string | Uint8Array }[] = []
				const emit = (fileName: string, source: string | Uint8Array) => {
					this.emitFile({ type: "asset", fileName, source })
					emitted.push({ name: fileName, content: source })
				}
				for (const icon of iconFiles()) emit(icon.fileName, icon.source)
				emit(MANIFEST_FILE, `${JSON.stringify(webManifest(), null, 2)}\n`)
				const built = Object.values(bundle).map((f) => ({
					name: f.fileName,
					content: f.type === "chunk" ? f.code : f.source,
				}))
				const all = [...new Map([...built, ...emitted].map((f) => [f.name, f])).values()]
				const names = all.map((f) => f.name)
				const source = serviceWorkerSource({
					version: buildVersion(all),
					precache: precacheList(names),
					levels: levelFiles(names),
				})
				this.emitFile({ type: "asset", fileName: SW_FILE, source })
			},
		},
	}
}
