/**
 * The copied uicontext files are exactly what uicontext.lock.json says: no file
 * the lock doesn't list, none missing, and nothing in them that reaches the network, stores data or
 * talks to an agent in the page (the app's privacy rules).
 */
import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const root = join(import.meta.dir, "..")
const lock = JSON.parse(readFileSync(join(root, "uicontext.lock.json"), "utf8")) as {
	source: string
	commit: string
	license: string
	items: string[]
	resolved: string[]
	files: string[]
}

const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name)
		return statSync(path).isDirectory() ? walk(path) : [relative(root, path)]
	})

describe("the copied uicontext files", () => {
	test("are pinned to one commit of checkfu/uicontext, with its MIT licence beside them", () => {
		expect(lock.source).toBe("https://github.com/checkfu/uicontext")
		expect(lock.commit).toMatch(/^[0-9a-f]{40}$/)
		expect(lock.license).toBe("MIT")
		expect(readFileSync(join(root, "LICENSE"), "utf8")).toContain("MIT License")
		for (const item of lock.items) expect(lock.resolved).toContain(item)
	})

	test("are exactly the files the lock lists", () => {
		expect(walk(join(root, "src")).sort()).toEqual([...lock.files].sort())
	})

	test("make no network calls, keep no data and expose nothing to agents", () => {
		const banned = [
			/\bfetch\s*\(/,
			/XMLHttpRequest/,
			/WebSocket/,
			/sendBeacon/,
			/EventSource/,
			/modelContext/,
			/localStorage|sessionStorage|indexedDB/,
			/\beval\s*\(/,
			/new Function\b/,
			/\bimport\s*\(/,
		]
		// The frame keeps its panes' widths and the theme its choice: how this browser is laid out,
		// nothing about the family.
		const keepsLayout = new Set(["src/AppShell.ts", "src/AppTheme.ts"])
		for (const file of lock.files) {
			const code = readFileSync(join(root, file), "utf8")
				.split("\n")
				.filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
				.join("\n")
			for (const pattern of banned) {
				if (keepsLayout.has(file) && pattern.source.startsWith("localStorage")) continue
				expect({ file, found: pattern.test(code) }).toEqual({ file, found: false })
			}
		}
	})

	test("import only effect, StyleX and each other", () => {
		for (const file of lock.files) {
			const code = readFileSync(join(root, file), "utf8")
			for (const [, from] of code.matchAll(/from "([^"]+)"/g)) {
				const ok =
					from!.startsWith(".") ||
					from === "effect" ||
					from!.startsWith("effect/ui") ||
					from === "@stylexjs/stylex"
				expect({ file, from, ok }).toEqual({ file, from, ok: true })
			}
		}
	})
})
