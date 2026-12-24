/**
 * Copies uicontext components (github.com/checkfu/uicontext) into this package, by hand and on
 * purpose: no shadcn CLI, nothing downloaded or run. Give it a local checkout of uicontext at the
 * commit to pin and the items to copy; it follows each item's registry dependencies, copies every
 * file the items need into src/ unchanged, and writes uicontext.lock.json with the commit and items.
 *
 *   bun packages/uicontext/scripts/vendor.ts <checkout> [item ...]
 *
 * With no items it re-copies the items already in the lock file, so an update is: check out the new
 * commit, run this, read the diff. Our own changes never go in src/.
 */
import { $ } from "bun"
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const here = join(import.meta.dir, "..")
const lockPath = join(here, "uicontext.lock.json")

interface RegistryFile {
	path: string
}
interface RegistryItem {
	name: string
	files?: RegistryFile[]
	registryDependencies?: string[]
	dependencies?: string[]
}
export interface Lock {
	source: string
	commit: string
	license: string
	items: string[]
	resolved: string[]
	files: string[]
}

const [checkout, ...asked] = process.argv.slice(2)
if (!checkout) {
	console.error("usage: bun packages/uicontext/scripts/vendor.ts <uicontext checkout> [item ...]")
	process.exit(1)
}

const commit = (await $`git -C ${checkout} rev-parse HEAD`.text()).trim()
const registry = JSON.parse(readFileSync(join(checkout, "registry.json"), "utf8")) as {
	items: RegistryItem[]
}
const byName = new Map(registry.items.map((item) => [item.name, item]))

const previous: Lock | null = existsSync(lockPath)
	? JSON.parse(readFileSync(lockPath, "utf8"))
	: null
const items = [...new Set([...(previous?.items ?? []), ...asked])].sort()

const resolved = new Set<string>()
const visit = (name: string) => {
	if (resolved.has(name)) return
	const item = byName.get(name)
	if (!item) throw new Error(`uicontext has no item named ${name} at ${commit}`)
	resolved.add(name)
	for (const dep of item.registryDependencies ?? []) {
		const short = dep.replace(/^checkfu\/uicontext\//, "").replace(/#.*$/, "")
		if (short.includes("/") || short.startsWith("http"))
			throw new Error(`${name} depends on ${dep}, outside uicontext`)
		visit(short)
	}
	for (const pkg of item.dependencies ?? []) {
		const bare = pkg.replace(/@[^@]*$/, "") || pkg
		if (!["effect", "@stylexjs/stylex"].includes(bare))
			throw new Error(`${name} needs the package ${pkg}; add it on purpose`)
	}
}
for (const name of items) visit(name)

const files = new Set<string>()
for (const name of resolved)
	for (const file of byName.get(name)!.files ?? [])
		if (file.path.startsWith("src/")) files.add(file.path)

rmSync(join(here, "src"), { recursive: true, force: true })
for (const file of files) {
	const to = join(here, file)
	mkdirSync(dirname(to), { recursive: true })
	copyFileSync(join(checkout, file), to)
}
copyFileSync(join(checkout, "LICENSE"), join(here, "LICENSE"))

const lock: Lock = {
	source: "https://github.com/checkfu/uicontext",
	commit,
	license: "MIT",
	items,
	resolved: [...resolved].sort(),
	files: [...files].sort(),
}
writeFileSync(lockPath, `${JSON.stringify(lock, null, "\t")}\n`)
console.log(
	`Copied ${files.size} files for ${resolved.size} items (${items.length} asked) at ${commit}.`,
)
