import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"
import { picture } from "@playhouse/art"
import { ICON_PICTURE, LAYOUTS, iconFiles, iconPng, iconSvg } from "./icons"
import { APP_NAME, APP_SHORT_NAME, THEME_COLOR, webManifest } from "./manifest"
import { MANIFEST_FILE, SW_FILE, buildVersion, levelFiles, precacheList, pwa } from "./plugin"
import { PNG_SIGNATURE, crc32, encodePng } from "./png"
import { pathPolygons, rasterize } from "./raster"
import { CACHE_PREFIX, levelOfFile, serviceWorkerSource, strategyFor } from "./sw"

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8")

/** Decode one of our own PNGs (8-bit RGBA, filter 0) back to pixels. */
function decode(png: Uint8Array): {
	width: number
	height: number
	px: (x: number, y: number) => number[]
} {
	expect([...png.subarray(0, 8)]).toEqual([...PNG_SIGNATURE])
	const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
	let at = 8
	let width = 0
	let height = 0
	const idat: Uint8Array[] = []
	while (at < png.length) {
		const len = view.getUint32(at)
		const type = String.fromCharCode(...png.subarray(at + 4, at + 8))
		const data = png.subarray(at + 8, at + 8 + len)
		expect(view.getUint32(at + 8 + len)).toBe(crc32(png.subarray(at + 4, at + 8 + len)))
		if (type === "IHDR") {
			width = view.getUint32(at + 8)
			height = view.getUint32(at + 12)
			expect([...data.subarray(8, 10)]).toEqual([8, 6])
		}
		if (type === "IDAT") idat.push(data)
		at += 12 + len
	}
	const raw = inflateSync(Buffer.concat(idat))
	const stride = width * 4 + 1
	return {
		width,
		height,
		px: (x, y) => [...raw.subarray(y * stride + 1 + x * 4, y * stride + 1 + x * 4 + 4)],
	}
}

describe("web app manifest", () => {
	test("uses the app's existing name and theme colour", () => {
		const m = webManifest()
		expect(html).toContain(`<title>${APP_NAME}</title>`)
		expect(html).toContain(
			`<meta name="theme-color" content="${THEME_COLOR}" media="(prefers-color-scheme: light)" />`,
		)
		expect(m.name).toBe(APP_NAME)
		expect(m.short_name).toBe(APP_SHORT_NAME)
		expect(m.short_name.length).toBeLessThanOrEqual(15)
		expect(m.theme_color).toBe(THEME_COLOR)
		expect(m.description).not.toMatch(/—/)
	})

	test("installable shape: standalone, relative start and scope, 192 and 512 PNGs and a maskable icon", () => {
		const m = webManifest()
		expect(m.display).toBe("standalone")
		expect(m.start_url).toBe("./")
		expect(m.scope).toBe("./")
		const sizes = m.icons
			.filter((i) => i.type === "image/png" && i.purpose === "any")
			.map((i) => i.sizes)
		expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]))
		expect(m.icons.some((i) => i.purpose === "maskable")).toBe(true)
		// Every icon the manifest names is one the build writes, and nothing points off the site.
		const files = new Set(iconFiles().map((f) => f.fileName))
		for (const icon of m.icons) {
			expect(files.has(icon.src)).toBe(true)
			expect(icon.src).not.toMatch(/^(https?:)?\/\//)
		}
	}, 30_000)
})

describe("icons drawn from @playhouse/art", () => {
	test("the SVG is the art picture on the theme colour, with no outside references", () => {
		const svg = iconSvg()
		expect(svg.startsWith("<svg")).toBe(true)
		expect(svg).toContain(`fill="${THEME_COLOR}"`)
		expect(svg.replace(' xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(/href|https?:|url\(/)
	})

	test("PNGs decode to the right size; corners of the rounded icon are clear, the maskable one is full bleed", () => {
		const any = decode(iconPng(64, LAYOUTS.any))
		expect([any.width, any.height]).toEqual([64, 64])
		expect(any.px(0, 0)[3]).toBe(0)
		expect(any.px(32, 2)[3]).toBe(255)
		const mask = decode(iconPng(64, LAYOUTS.maskable))
		expect(mask.px(0, 0)).toEqual([0xfa, 0xfa, 0xfa, 255])
		// Something of the picture is drawn in the middle (not just background).
		const mid = mask.px(32, 32)
		expect(mid.slice(0, 3)).not.toEqual([0xff, 0xf8, 0xec])
	})

	test("the icon picture uses only shapes the rasterizer draws", () => {
		expect(() => rasterize(picture(ICON_PICTURE), 8, LAYOUTS.any, 1)).not.toThrow()
		expect(pathPolygons("M10 10 L20 10 L20 20 Z")[0]).toEqual({
			points: [
				[10, 10],
				[20, 10],
				[20, 20],
			],
			closed: true,
		})
		expect(pathPolygons("M0 0 h10 v10")[0]!.points).toEqual([
			[0, 0],
			[10, 0],
			[10, 10],
		])
		expect(() => pathPolygons("M0 0 C1 1 2 2 3 3")).toThrow()
	})

	test("encodePng checks its input", () => {
		expect(() => encodePng(2, 2, new Uint8Array(3))).toThrow()
		expect(decode(encodePng(1, 1, new Uint8Array([1, 2, 3, 4]))).px(0, 0)).toEqual([1, 2, 3, 4])
	})
})

describe("service worker routes", () => {
	const scope = "https://lessons.example/"
	const route = (path: string, init: { method?: string; mode?: string } = {}) =>
		strategyFor(
			{ url: new URL(path, scope).href, method: init.method ?? "GET", mode: init.mode },
			scope,
		)

	test("hashed assets cache first, the page network first, the rest network first", () => {
		expect(route("/assets/index-abc123.js")).toBe("asset")
		expect(route("/assets/index-abc123.css")).toBe("asset")
		expect(route("/")).toBe("page")
		expect(route("/index.html")).toBe("page")
		expect(route("/anything", { mode: "navigate" })).toBe("page")
		expect(route("/manifest.webmanifest")).toBe("network")
		expect(route("/icons/icon-192.png")).toBe("network")
	})

	test("leaves alone other origins, other methods, the health check and the worker itself", () => {
		expect(
			strategyFor({ url: "https://elsewhere.example/assets/x.js", method: "GET" }, scope),
		).toBe("none")
		expect(route("/assets/x.js", { method: "POST" })).toBe("none")
		expect(route("/healthz")).toBe("none")
		expect(route("/sw.js")).toBe("none")
	})

	test("respects a sub-folder scope", () => {
		const sub = "https://example.org/lessons/"
		expect(
			strategyFor({ url: "https://example.org/lessons/assets/a.js", method: "GET" }, sub),
		).toBe("asset")
		expect(strategyFor({ url: "https://example.org/other/assets/a.js", method: "GET" }, sub)).toBe(
			"none",
		)
	})
})

describe("precache list and version", () => {
	test("the page first, every built file, never the worker or source maps", () => {
		const list = precacheList([
			"index.html",
			"assets/a.js",
			"sw.js",
			"assets/a.js.map",
			"icons/icon.svg",
			MANIFEST_FILE,
		])
		expect(list).toEqual(["./", "assets/a.js", "icons/icon.svg", "manifest.webmanifest"])
		expect(SW_FILE).toBe("sw.js")
	})

	test("each level's part is left for the worker to keep as the app loads it", () => {
		const names = [
			"index.html",
			"assets/index-a1.js",
			"assets/level-k1-Ab_9.js",
			"assets/level-g5-x-Y.js",
			"assets/levels-x.js",
		]
		expect(precacheList(names)).toEqual(["./", "assets/index-a1.js", "assets/levels-x.js"])
		expect(levelFiles(names)).toEqual({
			k1: "assets/level-k1-Ab_9.js",
			g5: "assets/level-g5-x-Y.js",
		})
		expect(levelOfFile("/lessons/assets/level-g12-Q.js")).toBe("g12")
		expect(levelOfFile("assets/index-a1.js")).toBeUndefined()
	})

	test("the version changes with any file's content", () => {
		const a = buildVersion([
			{ name: "assets/a.js", content: "1" },
			{ name: "index.html", content: "x" },
		])
		expect(
			buildVersion([
				{ name: "index.html", content: "x" },
				{ name: "assets/a.js", content: "1" },
			]),
		).toBe(a)
		expect(
			buildVersion([
				{ name: "assets/a.js", content: "2" },
				{ name: "index.html", content: "x" },
			]),
		).not.toBe(a)
	})
})

describe("the generated service worker", () => {
	type Listener = (event: {
		waitUntil: (p: Promise<unknown>) => void
		respondWith: (p: Promise<Response>) => void
		request: Request
	}) => void

	function boot(network: (req: Request) => Promise<Response>, levels: Record<string, string> = {}) {
		const listeners = new Map<string, Listener>()
		const stores = new Map<string, Map<string, Response>>()
		const keyOf = (r: Request | string) => (typeof r === "string" ? r : r.url)
		const store = (name: string) => {
			let s = stores.get(name)
			if (!s) stores.set(name, (s = new Map()))
			return {
				addAll: async (reqs: Request[]) => {
					for (const r of reqs) s!.set(r.url, await network(r))
				},
				put: async (r: Request | string, res: Response) => void s!.set(keyOf(r), res),
				keys: async () => [...s!.keys()].map((url) => new Request(url)),
			}
		}
		const caches = {
			open: async (name: string) => store(name),
			keys: async () => [...stores.keys()],
			delete: async (name: string) => stores.delete(name),
			match: async (r: Request | string) => {
				for (const s of stores.values()) {
					const hit = s.get(keyOf(r))
					if (hit) return hit.clone()
				}
				return undefined
			},
		}
		const self = {
			registration: { scope: "https://lessons.example/" },
			clients: { claim: async () => {} },
			addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
		}
		const source = serviceWorkerSource({ version: "v2", precache: ["./", "assets/a.js"], levels })
		new Function("self", "caches", "fetch", source)(self, caches, network)
		const fire = async (type: string, request = new Request("https://lessons.example/")) => {
			let waited: Promise<unknown> | undefined
			let response: Promise<Response> | undefined
			listeners.get(type)!({
				waitUntil: (p) => void (waited = p),
				respondWith: (p) => void (response = p),
				request,
			})
			await waited
			return response
		}
		return { fire, stores }
	}

	const ok = (body: string) => async () => new Response(body, { status: 200 })

	test("install precaches the app shell; activate drops older versions", async () => {
		const { fire, stores } = boot(ok("built"))
		stores.set(`${CACHE_PREFIX}v1`, new Map())
		stores.set("someone-else", new Map())
		await fire("install")
		expect([...stores.get(`${CACHE_PREFIX}v2`)!.keys()]).toEqual([
			"https://lessons.example/",
			"https://lessons.example/assets/a.js",
		])
		await fire("activate")
		expect([...stores.keys()].sort()).toEqual([`${CACHE_PREFIX}v2`, "someone-else"])
	})

	test("an update fetches the new parts of the levels the old version kept, and no others", async () => {
		const { fire, stores } = boot(ok("built"), {
			k1: "assets/level-k1-new.js",
			k3: "assets/level-k3-new.js",
			g2: "assets/level-g2-new.js",
		})
		stores.set(
			`${CACHE_PREFIX}v1`,
			new Map([
				["https://lessons.example/assets/level-k1-old.js", new Response("k1")],
				["https://lessons.example/assets/level-g9-old.js", new Response("gone")],
				["https://lessons.example/assets/a-old.js", new Response("a")],
			]),
		)
		stores.set(
			"someone-else",
			new Map([["https://lessons.example/assets/level-g2-x.js", new Response("x")]]),
		)
		await fire("install")
		expect([...stores.get(`${CACHE_PREFIX}v2`)!.keys()]).toEqual([
			"https://lessons.example/",
			"https://lessons.example/assets/a.js",
			"https://lessons.example/assets/level-k1-new.js",
		])
	})

	test("a level's part is kept the first time the app loads it, and served offline after", async () => {
		let online = true
		const { fire } = boot(async (req) => {
			if (!online) throw new TypeError("offline")
			// A same-origin answer, as a browser marks it (the worker keeps only those).
			return Object.defineProperty(new Response(`net:${new URL(req.url).pathname}`), "type", {
				value: "basic",
			})
		})
		await fire("install")
		const first = await fire("fetch", new Request("https://lessons.example/assets/level-k2-h.js"))
		expect(await first!.text()).toBe("net:/assets/level-k2-h.js")
		online = false
		const again = await fire("fetch", new Request("https://lessons.example/assets/level-k2-h.js"))
		expect(await again!.text()).toBe("net:/assets/level-k2-h.js")
	})

	test("offline, the page and its assets come from the cache", async () => {
		let online = true
		const { fire } = boot(async (req) => {
			if (!online) throw new TypeError("offline")
			return new Response(`net:${new URL(req.url).pathname}`)
		})
		await fire("install")
		online = false
		const page = await fire("fetch", new Request("https://lessons.example/"))
		expect(await page!.text()).toBe("net:/")
		const asset = await fire("fetch", new Request("https://lessons.example/assets/a.js"))
		expect(await asset!.text()).toBe("net:/assets/a.js")
		expect(await fire("fetch", new Request("https://elsewhere.example/x.js"))).toBeUndefined()
	})

	test("online, the page comes from the network", async () => {
		let n = 0
		const { fire } = boot(async () => new Response(`page ${++n}`))
		await fire("install")
		const page = await fire("fetch", new Request("https://lessons.example/index.html"))
		expect(await page!.text()).toBe("page 3")
	})
})

describe("vite build wiring", () => {
	test("the plugin links the manifest and icons from index.html, at build time only", () => {
		const p = pwa()
		expect(p.apply).toBe("build")
		const tags = (p.transformIndexHtml as unknown as () => { attrs: Record<string, string> }[])()
		expect(tags.map((t) => [t.attrs.rel, t.attrs.href])).toEqual([
			["manifest", "./manifest.webmanifest"],
			["icon", "./icons/icon.svg"],
			["apple-touch-icon", "./icons/apple-touch-icon.png"],
		])
	})

	test("the single-file build has no service worker; the normal build does", async () => {
		const config = (await import("../vite.config.ts")).default as unknown as (env: {
			mode: string
			command: string
		}) => { plugins: unknown[] }
		const names = (mode: string) =>
			(
				config({ mode, command: "build" }).plugins.flat(3) as ({ name?: string } | null | false)[]
			).map((p) => (p ? p.name : undefined))
		expect(names("single")).not.toContain("playhouse-pwa")
		expect(names("production")).toContain("playhouse-pwa")
	})
})
