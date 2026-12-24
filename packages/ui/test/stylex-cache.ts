/**
 * Compiles StyleX for the tests, in Node, and keeps the results for every test process.
 *
 * Node, because Bun 1.4.2 miscompiles StyleX's media query parser once it has run hot: from about
 * the thirtieth file on it refuses valid queries ("Invalid media query syntax"). Vite runs in Node,
 * so the builds never see it.
 *
 *   node packages/ui/test/stylex-cache.ts      compiles every source file that isn't kept yet
 *
 * StyleX names things from a file's path and its own source, so the path, the source, the options
 * and the compiler's version are the whole key.
 */
import { createHash } from "node:crypto"
import { existsSync, globSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { REPO_ROOT, stylexOptions } from "../src/stylex-options.ts"

const OPTIONS = stylexOptions({ dev: false })
const CACHE = join(REPO_ROOT, "node_modules/.cache/stylex-test")
/** The compiler's version, pinned exactly in this package's own package.json. */
const { devDependencies = {}, dependencies = {} } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Record<string, Record<string, string>>
const version = devDependencies["@stylexjs/unplugin"] ?? dependencies["@stylexjs/unplugin"]
const SALT = `${version}:${JSON.stringify(OPTIONS)}`

/** Where a file's compiled code is kept. */
export const keptAt = (code: string, path: string): string =>
	join(CACHE, createHash("sha256").update(`${SALT}\0${path}\0${code}`).digest("hex"))

export const usesStylex = (code: string): boolean => code.includes("stylex")

const compileAll = async (): Promise<void> => {
	const { unpluginFactory } = await import("@stylexjs/unplugin")
	const stylex = unpluginFactory(OPTIONS, { framework: "vite" } as never) as unknown as {
		transform: (code: string, id: string) => Promise<{ code: string } | null | undefined>
	}
	mkdirSync(CACHE, { recursive: true })
	for (const name of globSync("{apps,packages}/*/{src,app,test,pwa}/**/*.ts", { cwd: REPO_ROOT })) {
		if (name.includes("node_modules")) continue
		const path = join(REPO_ROOT, name)
		const code = readFileSync(path, "utf8")
		if (!usesStylex(code) || existsSync(keptAt(code, path))) continue
		let out: string
		try {
			out = (await stylex.transform(code, path))?.code ?? code
		} catch (error) {
			// a test that needs this file says so; the others can still run
			console.error(`${name}: ${error instanceof Error ? error.message : String(error)}`)
			continue
		}
		// written aside and moved into place, so another process never reads half a file
		const aside = `${keptAt(code, path)}.${process.pid}`
		writeFileSync(aside, out)
		renameSync(aside, keptAt(code, path))
	}
}

if (import.meta.main) await compileAll()
