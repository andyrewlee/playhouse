/**
 * The StyleX plugin in the real builds: its CSS has to reach the CSS file that index.html links and
 * the service worker precaches (normal build), and the inlined <style> (single-file build).
 * Builds run in a child process into temp folders, so they don't touch dist/ or share StyleX state.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { TOKEN_NAMES, rootVars } from "../../../packages/ui/test/token-names"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

const APP = join(import.meta.dir, "..")
const out = mkdtempSync(join(tmpdir(), "playhouse-stylex-build-"))
const dist = join(out, "dist")
const single = join(out, "single")

const viteBuild = (outDir: string, ...args: string[]) => {
	const run = Bun.spawnSync(
		[process.execPath, "x", "vite", "build", "--logLevel", "error", "--outDir", outDir, ...args],
		{
			cwd: APP,
			// bun test sets NODE_ENV=test; a real build runs as production.
			env: { ...process.env, NODE_ENV: "production" },
			stdout: "pipe",
			stderr: "pipe",
		},
	)
	if (run.exitCode !== 0) throw new Error(`vite build failed:\n${run.stderr.toString()}`)
}

let css = ""
let html = ""
let sw = ""
let singleHtml = ""

afterAll(() => rmSync(out, { recursive: true, force: true }))

describe.skipIf(QUICK)("StyleX in the builds", () => {
	beforeAll(() => {
		viteBuild(dist)
		viteBuild(single, "--mode", "single")
		const cssFiles = readdirSync(join(dist, "assets")).filter((f) => f.endsWith(".css"))
		expect(cssFiles).toHaveLength(1)
		css = readFileSync(join(dist, "assets", cssFiles[0]!), "utf8")
		html = readFileSync(join(dist, "index.html"), "utf8")
		sw = readFileSync(join(dist, "sw.js"), "utf8")
		singleHtml = readFileSync(join(single, "index.html"), "utf8")
		// two whole builds, one after the other, on a computer that may be busy
	}, 600_000)

	test("the one CSS file is the one index.html links and the service worker precaches", () => {
		const name = readdirSync(join(dist, "assets")).find((f) => f.endsWith(".css"))!
		expect(html.includes(`assets/${name}`)).toBe(true)
		expect(sw.includes(`assets/${name}`)).toBe(true)
	})

	test("StyleX's layer sits above the reset and the named classes", () => {
		const first = (layer: string) => css.indexOf(`@layer ${layer}`)
		for (const layer of ["base", "components", "stylex"]) expect(first(layer)).toBeGreaterThan(-1)
		expect(first("base")).toBeLessThan(first("components"))
		expect(first("components")).toBeLessThan(first("stylex"))
	})

	test("the single-file build inlines the same CSS, with no stylesheet link", () => {
		expect(/<link [^>]*rel="stylesheet"/.test(singleHtml)).toBe(false)
		expect(singleHtml.includes("@layer stylex")).toBe(true)
	})

	test("the design tokens are defined once each in :root, a light and a dark value together", () => {
		const vars = rootVars(css)
		for (const name of TOKEN_NAMES) expect([name, vars.get(name)?.length]).toEqual([name, 1])
		// Kept as written: the minifier's stand-in for older browsers ignores the theme on <html>.
		expect(vars.get("--primary")?.[0]).toMatch(/^light-dark\(#[0-9a-f]+,\s*#[0-9a-f]+\)$/)
		expect(css).not.toContain("--lightningcss-light")
		expect(vars.get("--type-meta")?.[0]).toMatch(/^0?\.75rem$/)
	})
})
