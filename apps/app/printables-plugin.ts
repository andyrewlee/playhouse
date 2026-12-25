/**
 * The printed pages the lessons link to, served at /printables/<level>/...: copied beside the built
 * app, and read from content/ while developing. Only PDFs a lesson or unit names, or a guide links to, are served.
 */
import { createReadStream, readdirSync, readFileSync } from "node:fs"
import { cp, mkdir } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import type { Plugin } from "vite"

const ROOT = join(import.meta.dirname, "../..")
const PARTS = join(ROOT, "packages/content/generated/app")
const IS_PDF = /^content\/([\w./-]+\.pdf)$/u
/** A link in a guide, such as [Print its page](/printables/g3/printables/checks/g3-m01-on-your-own.pdf). */
const LINKED = /\]\(\/printables\/([\w./-]+\.pdf)\)/gu

/** Every PDF the course names, as its path under content/. */
export const namedPdfs = (): ReadonlySet<string> => {
	const found = new Set<string>()
	const look = (value: unknown): void => {
		if (typeof value === "string") {
			const path = IS_PDF.exec(value)?.[1]
			if (path !== undefined && !path.includes("..")) found.add(path)
			for (const [, linked] of value.matchAll(LINKED))
				if (linked !== undefined && !linked.includes("..")) found.add(linked)
		} else if (typeof value === "object" && value !== null) Object.values(value).forEach(look)
	}
	for (const name of readdirSync(PARTS))
		if (/^level-.+\.json$/u.test(name)) look(JSON.parse(readFileSync(join(PARTS, name), "utf8")))
	return found
}

export const printables = (): Plugin => {
	let out = ""
	return {
		name: "playhouse-printables",
		configResolved: (config) => {
			out = resolve(config.root, config.build.outDir, "printables")
		},
		configureServer: (server) => {
			let named: ReadonlySet<string> | undefined
			server.middlewares.use("/printables/", (request, response, next) => {
				const path = decodeURIComponent((request.url ?? "").split("?")[0] ?? "").replace(/^\//u, "")
				named ??= namedPdfs()
				if (!named.has(path)) return next()
				response.setHeader("content-type", "application/pdf")
				createReadStream(join(ROOT, "content", path)).pipe(response)
			})
		},
		writeBundle: async () => {
			for (const path of namedPdfs()) {
				await mkdir(dirname(join(out, path)), { recursive: true })
				await cp(join(ROOT, "content", path), join(out, path))
			}
		},
	}
}
