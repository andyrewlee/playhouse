/**
 * Test preload: compiles StyleX in this repo's own source files as bun loads them, because
 * `stylex.create` throws at runtime when it was not compiled. Registered from bunfig.toml in
 * packages/ui and apps/app. Files without a StyleX import pass through unchanged.
 */
import { plugin } from "bun"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { keptAt, usesStylex } from "./stylex-cache"

const COMPILER = fileURLToPath(new URL("./stylex-cache.ts", import.meta.url))

const kept = (code: string, path: string): string | undefined => {
	try {
		return readFileSync(keptAt(code, path), "utf8")
	} catch {
		return undefined
	}
}

let ran = false
const compiled = (code: string, path: string): string => {
	if (!usesStylex(code)) return code
	const found = kept(code, path)
	if (found !== undefined) return found
	if (!ran) {
		ran = true
		Bun.spawnSync(["node", COMPILER], { stdout: "ignore", stderr: "inherit" })
	}
	const now = kept(code, path)
	if (now === undefined) throw new Error(`StyleX could not compile ${path}`)
	return now
}

const LOADERS = { ".ts": "ts", ".tsx": "tsx", ".js": "js", ".jsx": "jsx" } as const

plugin({
	name: "playhouse-stylex",
	setup(build) {
		// Only the repo's own sources: never anything under node_modules.
		build.onLoad(
			{ filter: /\/(?:apps|packages)\/[^/]+\/(?:src|app|test|pwa)\/.+\.[jt]sx?$/ },
			async ({ path }) => {
				const code = await Bun.file(path).text()
				const ext = path.slice(path.lastIndexOf(".")) as keyof typeof LOADERS
				return { contents: compiled(code, path), loader: LOADERS[ext] }
			},
		)
	},
})
