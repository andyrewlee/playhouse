import { describe, expect, test } from "bun:test"
import {
	C,
	P,
	PICTURES,
	picture,
	place,
	sceneLabel,
	scenePicture,
	toSvg,
	transformPath,
	type PictureName,
	type Prim,
} from "../src/index"

const SCENE_KEYS = [
	"apples-1",
	"apples-2",
	"apples-3",
	"apples-4-line",
	"basket-2-ladybugs",
	"basket-5-flowers",
	"bear-medium",
	"bear-on-block",
	"bear-under-block",
	"bell-and-drum",
	"bell-ring",
	"boats-1",
	"boats-2",
	"boats-3",
	"boats-4",
	"boats-5",
	"body-pattern-clap-stomp",
	"book",
	"book-back-cover",
	"book-front-cover",
	"book-page-girl-with-ball",
	"book-upright",
	"book-upside-down",
	"bunny-behind-carrot",
	"bunny-in-front-carrot",
	"bus-1-plus-1",
	"cars-2",
	"cars-2-plus-1",
	"cars-3",
	"cars-4",
	"cars-5",
	"cars-garages-match",
	"cat-from-shapes",
	"cupcakes-3",
	"decoy-letter",
	"dog-and-cow",
	"dog-under-chair",
	"duck-and-car",
	"first-word-left",
	"last-word-right",
	"letter",
	"letter-first",
	"letter-first-initial",
	"letter-other",
	"letter-other-1",
	"line-across",
	"line-down",
	"line-horizontal",
	"page-corner",
	"page-picture",
	"page-words",
	"pattern-apple-banana-6",
	"plate-1-apple",
	"plate-1-cookie",
	"plate-2-apples",
	"plate-3-apples",
	"plate-4-apples",
	"plate-5-cookies",
	"plate-6-apples",
	"plate-empty",
	"plates-2-and-2",
	"plates-3-and-1",
	"print-line",
	"road-1-to-10",
	"rocket-outline",
	"scale-rock-leaf",
	"sign-letters",
	"square-2",
	"square-4",
	"square-6",
	"square-7",
	"square-8",
	"stars-2",
	"stars-6",
	"teddy-in-box",
	"teddy-on-box",
	"teddy-under-box",
	"thumbs-down",
	"turtle-piece-4",
	"umbrella-1",
	"umbrella-3",
	"words",
]

const realLookup = (k: string): Prim[] | null => (k in PICTURES ? picture(k as PictureName) : null)
const MARK = "purple"
/** A lookup whose `target` picture is one easy-to-count marker circle; nothing else is found. */
const marker =
	(...targets: string[]) =>
	(k: string): Prim[] | null =>
		targets.includes(k) ? [C(50, 50, 40, MARK)] : null
const marks = (prims: Prim[] | null): number =>
	(prims ?? []).filter((p) => p.t === "circle" && p.fill === MARK).length

describe("scenes", () => {
	test("every scene key draws a non-empty picture and a label, with or without the pictures", () => {
		expect(SCENE_KEYS.length).toBe(82)
		for (const k of SCENE_KEYS) {
			for (const lookup of [realLookup, () => null]) {
				const prims = scenePicture(k, lookup)
				expect(prims?.length ?? 0, k).toBeGreaterThan(0)
				expect(toSvg(prims!).startsWith("<svg"), k).toBe(true)
				expect(toSvg(prims!).includes("NaN"), k).toBe(false)
			}
			expect(sceneLabel(k), k).toBeTruthy()
		}
	})

	test("keys that aren't scenes return null", () => {
		for (const k of ["apple", "", "zigzag-wiggle", "fish-big"])
			expect(scenePicture(k, realLookup), k).toBeNull()
	})

	test("count scenes show exactly that many things", () => {
		const cases: [string, string, number][] = [
			["apples-1", "apple", 1],
			["apples-2", "apple", 2],
			["apples-3", "apple", 3],
			["apples-4-line", "apple", 4],
			["basket-2-ladybugs", "ladybug", 2],
			["basket-5-flowers", "flower", 5],
			["boats-1", "boat", 1],
			["boats-4", "boat", 4],
			["boats-5", "boat", 5],
			["cars-2", "car", 2],
			["cars-5", "car", 5],
			["cupcakes-3", "cupcake", 3],
			["plate-1-cookie", "cookie", 1],
			["plate-5-cookies", "cookie", 5],
			["plate-6-apples", "apple", 6],
			["plate-empty", "apple", 0],
			["stars-2", "star", 2],
			["stars-6", "star", 6],
			["umbrella-1", "umbrella", 1],
			["umbrella-3", "umbrella", 3],
			["cars-2-plus-1", "car", 3],
			["bus-1-plus-1", "bus", 2],
			["plates-2-and-2", "apple", 4],
			["plates-3-and-1", "apple", 4],
			["two-bells", "bell", 2],
			["cars-garages-match", "car", 2],
		]
		for (const [key, thing, n] of cases)
			expect(marks(scenePicture(key, marker(thing))), key).toBe(n)
	})

	test("missing parts still count right as placeholder circles", () => {
		const prims = scenePicture("boats-4", () => null)!
		expect(prims.filter((p) => p.t === "circle" && p.r > 10).length).toBe(4)
	})

	test("a pattern alternates its two pictures", () => {
		const prims = scenePicture("pattern-apple-banana-6", (k) =>
			k === "apple" ? [C(50, 50, 40, "red")] : k === "banana" ? [C(50, 50, 40, "yellow")] : null,
		)!
		const fills = prims.filter((p) => p.t === "circle").map((p) => (p as { fill: string }).fill)
		expect(fills).toEqual(["red", "yellow", "red", "yellow", "red", "yellow"])
	})

	test("position scenes use both pictures, and the lookup's teddy for a bear", () => {
		for (const k of [
			"bear-under-block",
			"teddy-in-box",
			"bunny-behind-carrot",
			"dog-under-chair",
		]) {
			const [a, , b] = k.split("-")
			expect(marks(scenePicture(k, marker(a === "bear" ? "teddy" : a!, b!))), k).toBe(2)
		}
	})

	test("labels say what the scene shows", () => {
		expect(sceneLabel("plate-3-apples")).toBe("3 apples on a plate")
		expect(sceneLabel("plate-1-cookie")).toBe("1 cookie on a plate")
		expect(sceneLabel("plate-5-cookies")).toBe("5 cookies on a plate")
		expect(sceneLabel("cars-2-plus-1")).toBe("2 cars plus 1 car")
		expect(sceneLabel("bear-under-block")).toBe("bear under the block")
		expect(sceneLabel("bunny-in-front-carrot")).toBe("bunny in front of the carrot")
		expect(sceneLabel("teddy-in-box")).toBe("teddy bear in the box")
		expect(sceneLabel("bell-and-drum")).toBe("a bell and a drum")
		expect(sceneLabel("bus-1-plus-1")).toBe("1 bus plus 1 bus")
		expect(sceneLabel("apple")).toBeNull()
	})
})

describe("place and transformPath", () => {
	test("place moves and scales a path's absolute commands, arc radii included", () => {
		const [p] = place(
			[P("M0 0 L100 100 Q50 0 100 0 C0 0 0 100 50 50 A10 20 0 0 1 60 60 Z", "red", 4)],
			50,
			50,
			0.5,
		)
		expect(p).toEqual({
			t: "path",
			d: "M25 25 L75 75 Q50 25 75 25 C25 25 25 75 50 50 A5 10 0 0 1 55 55 Z",
			fill: "red",
			sw: 2.83,
			stroke: undefined,
		})
	})

	test("place moves circles, ellipses and lines", () => {
		const out = place(
			[
				C(50, 50, 10, "red"),
				{ t: "ellipse", cx: 0, cy: 100, rx: 20, ry: 10, fill: "blue" },
				{ t: "line", x1: 0, y1: 0, x2: 100, y2: 50 },
			],
			20,
			30,
			0.2,
		)
		expect(out[0]).toMatchObject({ t: "circle", cx: 20, cy: 30, r: 2 })
		expect(out[1]).toMatchObject({ t: "ellipse", cx: 10, cy: 40, rx: 4, ry: 2 })
		expect(out[2]).toMatchObject({ t: "line", x1: 10, y1: 20, x2: 30, y2: 30 })
	})

	test("relative commands, H, V and implicit lines come out absolute", () => {
		const id = { sx: 1, sy: 1, dx: 0, dy: 0 }
		expect(transformPath("m10 10 l10 0 h5 v5 z", id)).toBe("M10 10 L20 10 L25 10 L25 15 Z")
		expect(transformPath("M0 0 10 0 10 10Z", id)).toBe("M0 0 L10 0 L10 10 Z")
		expect(transformPath("M1.5-2 L-3.25 4", id)).toBe("M1.5 -2 L-3.25 4")
	})

	test("a mirror flips an arc's sweep", () => {
		expect(transformPath("M0 0 A10 5 0 0 1 20 0", { sx: -1, sy: 1, dx: 100, dy: 0 })).toBe(
			"M100 0 A10 5 0 0 0 80 0",
		)
	})

	test("every picture's paths survive a round trip through place", () => {
		for (const [name, prims] of Object.entries(PICTURES)) {
			for (const p of prims as Prim[]) {
				if (p.t !== "path") continue
				const back = place(place([p], 50, 50, 0.5), 50, 50, 2)[0] as { d: string }
				const nums = (s: string) => (s.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
				// Relative commands come back absolute, so compare against the absolute form.
				const a = nums(transformPath(p.d, { sx: 1, sy: 1, dx: 0, dy: 0 }))
				const b = nums(back.d)
				expect(b.length, name).toBe(a.length)
				b.forEach((v, i) => expect(Math.abs(v - a[i]!), name).toBeLessThan(0.02))
			}
		}
	})
})
