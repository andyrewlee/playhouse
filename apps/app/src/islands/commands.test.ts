/**
 * Every Command a page can run is provided somewhere: one that isn't takes its page down when it is
 * first used, and the types don't say so.
 */
import { expect, test } from "bun:test"
import { Glob } from "bun"
import { join } from "node:path"

const SRC = join(import.meta.dir, "..")

test("every Command has its layer provided", async () => {
	const texts: string[] = []
	for await (const path of new Glob("**/*.ts").scan(SRC))
		if (!path.endsWith(".test.ts")) texts.push(await Bun.file(join(SRC, path)).text())
	const all = texts.join("\n")
	const names = [...all.matchAll(/class (\w+) extends Command\.Service/gu)].map((m) => m[1]!)
	expect(names.length).toBeGreaterThan(20)
	expect(names.filter((name) => !new RegExp(`\\b${name}\\.layer\\b`, "u").test(all))).toEqual([])
})
