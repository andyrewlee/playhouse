/**
 * What loads before the account is open. The course is laid out from the kid's version as its
 * modules load, so main.ts must not reach them until that version is on the device; otherwise a
 * first visit shows the course as written.
 */
import { expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { dirname, relative, resolve } from "node:path"

const early = (entry: string): ReadonlySet<string> => {
	const seen = new Set<string>()
	const scan = new Bun.Transpiler({ loader: "ts" })
	const visit = (file: string): void => {
		if (seen.has(file)) return
		seen.add(file)
		for (const { kind, path } of scan.scanImports(readFileSync(file, "utf8"))) {
			if (kind !== "import-statement" || !path.startsWith(".")) continue
			const next = resolve(dirname(file), path.endsWith(".ts") ? path : `${path}.ts`)
			if (existsSync(next)) visit(next)
		}
	}
	visit(entry)
	return new Set([...seen].map((file) => relative(import.meta.dir, file)))
}

test("the account opens before anything reads the course or the kid's version of it", () => {
	const files = [...early(resolve(import.meta.dir, "main.ts"))]
	expect(files).toContain("account/Account.ts")
	expect(files.filter((file) => file.startsWith("course/"))).toEqual([])
	expect(files.filter((file) => file.startsWith("islands/"))).toEqual([])
})
