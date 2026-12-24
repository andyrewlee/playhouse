import { describe, expect, test } from "bun:test"
import { ATTEMPTS_KEY as APP_ATTEMPTS_KEY } from "../src/engine/mastery"
import { SETTINGS_KEY as APP_SETTINGS_KEY } from "../src/engine/settings"
import { ATTEMPTS_KEY, SETTINGS_KEY, levelPreload, preloadScript } from "./preload"

const FILES = { k1: "assets/level-k1-a.js", k2: "assets/level-k2-b.js", k3: "assets/level-k3-c.js" }

/** Runs the script over a stored settings and attempt log; returns the links it added. */
function run(stored: Record<string, string>): string[] {
	const added: { rel: string; href: string }[] = []
	const localStorage = { getItem: (k: string) => stored[k] ?? null }
	const document = {
		createElement: () => ({ rel: "", href: "" }),
		head: { appendChild: (el: { rel: string; href: string }) => void added.push(el) },
	}
	new Function("localStorage", "document", preloadScript(FILES))(localStorage, document)
	return added.map((l) => `${l.rel} ${l.href}`)
}

describe("the head start on the family's levels", () => {
	test("reads the same storage the app writes", () => {
		expect(SETTINGS_KEY).toBe(APP_SETTINGS_KEY)
		expect(ATTEMPTS_KEY).toBe(APP_ATTEMPTS_KEY)
	})

	test("preloads the current level and the levels of tried lessons, once each, and only built ones", () => {
		const attempts = [
			{ skill_id: "k1-u01-l1" },
			{ skill_id: "k1-u02-l3" },
			{ skill_id: "g9-m01-l01" },
			{ skill_id: "review" },
			{},
		]
		expect(
			run({
				[SETTINGS_KEY]: JSON.stringify({ current: { level: "k2" } }),
				[ATTEMPTS_KEY]: JSON.stringify(attempts),
			}),
		).toEqual(["modulepreload ./assets/level-k2-b.js", "modulepreload ./assets/level-k1-a.js"])
	})

	test("does nothing on a first visit, and never throws on bad storage", () => {
		expect(run({})).toEqual([])
		expect(run({ [SETTINGS_KEY]: "{not json" })).toEqual([])
		expect(
			run({ [SETTINGS_KEY]: JSON.stringify({ current: { level: "k3" } }), [ATTEMPTS_KEY]: "oops" }),
		).toEqual(["modulepreload ./assets/level-k3-c.js"])
	})

	test("the plugin adds the script only when the build has level files", () => {
		const p = levelPreload()
		expect(p.apply).toBe("build")
		const hook = p.transformIndexHtml as unknown as {
			order: string
			handler: (
				html: string,
				ctx: { bundle?: Record<string, unknown> },
			) => { tag: string; children?: string; attrs?: { src: string } }[]
		}
		expect(hook.order).toBe("post")
		const tags = hook.handler("", {
			bundle: { "assets/index-x.js": {}, "assets/level-k1-a.js": {} },
		})
		expect(tags.map((t) => t.tag)).toEqual(["script"])
		// a file, not inline: the page's policy blocks inline code (infra SecurityHeaders)
		expect(tags[0]!.children).toBeUndefined()
		const emitted: { fileName: string; source: string }[] = []
		const emit = p.generateBundle as unknown as (
			this: { emitFile: (file: { fileName: string; source: string }) => void },
			options: object,
			bundle: Record<string, unknown>,
		) => void
		emit.call({ emitFile: (file) => void emitted.push(file) }, {}, { "assets/level-k1-a.js": {} })
		expect(emitted[0]!.source).toContain('"k1":"assets/level-k1-a.js"')
		expect(tags[0]!.attrs!.src).toBe(`./${emitted[0]!.fileName}`)
		expect(hook.handler("", { bundle: { "assets/index-x.js": {} } })).toEqual([])
	})
})
