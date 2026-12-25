/**
 * Pictures with parts to name: the "label" worksheet's diagrams and maps. All of them are drawn here for
 * Playhouse. A diagram is as wide as a worksheet (532 points), y runs down, and each part has the place it
 * is at and, when the number would cover it, a place beside it for the number.
 *
 * `sources` are the pages to check a diagram against. Some were read in full and some only through a search
 * summary; the words for each job also follow the vocabulary of the lesson that uses the diagram.
 */
import {
	ALASKA,
	CASPIAN,
	CONTINENTS,
	flat,
	HAWAII,
	outlinePath,
	US_REGIONS,
	usAlbers,
	type Continent,
	type UsRegion,
} from "./maps"
import type { Paint } from "./paint"
import { C, E, L, P, type Prim } from "./prims"

export type Spot = readonly [number, number]

export interface DiagramPart {
	readonly name: string
	/** The part itself. */
	readonly at: Spot
	/** Where its number goes, joined by a line; left out, the number sits on the part. */
	readonly tag?: Spot
	/** What it is or does, for the answer page. */
	readonly job: string
}

export interface Diagram {
	readonly title: string
	readonly h: number
	readonly prims: readonly Prim[]
	/** Words printed on the picture, centred: never the name of a part. */
	readonly texts?: readonly { readonly text: string; readonly at: Spot }[]
	readonly parts: readonly DiagramPart[]
	readonly sources: readonly string[]
}

export const DIAGRAM_W = 532
const W = DIAGRAM_W

const box = (x: number, y: number, w: number, h: number, fill: Paint, sw = 1.5): Prim =>
	P(`M${x} ${y} H${x + w} V${y + h} H${x} Z`, fill, sw)

const round = (n: number) => Math.round(n * 10) / 10

/** The point of an arrow that arrives at (x, y) travelling along `angle`. */
function head(x: number, y: number, angle: number, paint: Paint, size: number): Prim {
	const at = (turn: number, r: number) =>
		`${round(x + Math.cos(angle + turn) * r)} ${round(y + Math.sin(angle + turn) * r)}`
	return P(`M${round(x)} ${round(y)} L${at(2.65, size)} L${at(-2.65, size)} Z`, paint, 1, paint)
}

const arrow = (
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	paint: Paint = "ink",
	sw = 2.5,
): Prim[] => {
	const a = Math.atan2(y2 - y1, x2 - x1)
	const size = 6 + sw * 2
	return [
		L(
			x1,
			y1,
			round(x2 - Math.cos(a) * size * 0.7),
			round(y2 - Math.sin(a) * size * 0.7),
			paint,
			sw,
		),
		head(x2, y2, a, paint, size),
	]
}

const both = (x1: number, y1: number, x2: number, y2: number, paint: Paint): Prim[] => [
	...arrow((x1 + x2) / 2, (y1 + y2) / 2, x1, y1, paint, 2),
	...arrow((x1 + x2) / 2, (y1 + y2) / 2, x2, y2, paint, 2),
]

/** An arrow that bends towards (cx, cy). */
const bent = (
	x1: number,
	y1: number,
	cx: number,
	cy: number,
	x2: number,
	y2: number,
	paint: Paint = "ink",
	sw = 2.5,
): Prim[] => [
	P(`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`, "none", sw, paint),
	head(x2, y2, Math.atan2(y2 - cy, x2 - cx), paint, 6 + sw * 2),
]

const dashes = (x1: number, y1: number, x2: number, y2: number, paint: Paint, sw = 1.5): Prim[] => {
	const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 11))
	return Array.from({ length: n }, (_, i) =>
		L(
			round(x1 + ((x2 - x1) * i) / n),
			round(y1 + ((y2 - y1) * i) / n),
			round(x1 + ((x2 - x1) * (i + 0.55)) / n),
			round(y1 + ((y2 - y1) * (i + 0.55)) / n),
			paint,
			sw,
		),
	)
}

const cloud = (x: number, y: number, k: number, fill: Paint = "white"): Prim =>
	P(
		`M${x - 34 * k} ${y + 12 * k} C${x - 50 * k} ${y + 10 * k} ${x - 48 * k} ${y - 10 * k} ${x - 30 * k} ${y - 8 * k}
		C${x - 28 * k} ${y - 26 * k} ${x - 4 * k} ${y - 28 * k} ${x + 2 * k} ${y - 14 * k}
		C${x + 14 * k} ${y - 26 * k} ${x + 34 * k} ${y - 18 * k} ${x + 32 * k} ${y - 4 * k}
		C${x + 48 * k} ${y - 4 * k} ${x + 48 * k} ${y + 12 * k} ${x + 34 * k} ${y + 12 * k} Z`,
		fill,
		1.5,
	)

const sun = (x: number, y: number, r: number): Prim[] => [
	...Array.from({ length: 10 }, (_, i) => {
		const a = (i * Math.PI) / 5
		return L(
			round(x + Math.cos(a) * (r + 5)),
			round(y + Math.sin(a) * (r + 5)),
			round(x + Math.cos(a) * (r + 13)),
			round(y + Math.sin(a) * (r + 13)),
			"orange",
			2.5,
		)
	}),
	C(x, y, r, "yellow", 1.5),
]

const rain = (x: number, y: number, width: number, height: number, n: number): Prim[] =>
	Array.from({ length: n }, (_, i) => {
		const px = round(x + (width * (i + 0.5)) / n)
		const py = y + (i % 2) * 10
		return L(px, py, px - 5, py + height, "blue", 2)
	})

/** A leaf from its stalk at (x, y), pointing along `angle` (degrees, 0 is right, 90 is down). */
function leaf(x: number, y: number, angle: number, length: number, fill: Paint = "green"): Prim[] {
	const a = (angle * Math.PI) / 180
	const at = (along: number, side: number) =>
		`${round(x + Math.cos(a) * along * length - Math.sin(a) * side * length)} ${round(
			y + Math.sin(a) * along * length + Math.cos(a) * side * length,
		)}`
	return [
		P(
			`M${at(0, 0)} C${at(0.2, 0.42)} ${at(0.7, 0.34)} ${at(1, 0)} C${at(0.7, -0.34)} ${at(0.2, -0.42)} ${at(0, 0)} Z`,
			fill,
			1.5,
		),
		P(`M${at(0, 0)} L${at(0.85, 0)}`, "none", 1, "ink"),
	]
}

const flower = (x: number, y: number, r: number): Prim[] => [
	...Array.from({ length: 5 }, (_, i) => {
		const a = -Math.PI / 2 + (i * Math.PI * 2) / 5
		return C(round(x + Math.cos(a) * r), round(y + Math.sin(a) * r), round(r * 0.72), "pink", 1.5)
	}),
	C(x, y, round(r * 0.55), "yellow", 1.5),
]

const pod = (x: number, y: number, length: number): Prim[] => [
	P(
		`M${x} ${y} C${x + 13} ${y + length * 0.15} ${x + 13} ${y + length * 0.8} ${x} ${y + length} C${x - 13} ${
			y + length * 0.8
		} ${x - 13} ${y + length * 0.15} ${x} ${y} Z`,
		"lightgreen",
		1.5,
	),
	...[0.25, 0.5, 0.75].map((f) =>
		E(x, round(y + length * f), 5.5, round(length * 0.1), "brown", 1.2),
	),
]

const bean = (x: number, y: number, k: number): Prim =>
	P(
		`M${x - 16 * k} ${y} C${x - 18 * k} ${y - 16 * k} ${x + 16 * k} ${y - 18 * k} ${x + 18 * k} ${y - 2 * k}
		C${x + 19 * k} ${y + 12 * k} ${x + 6 * k} ${y + 13 * k} ${x + 2 * k} ${y + 7 * k}
		C${x - 3 * k} ${y + 3 * k} ${x - 6 * k} ${y + 12 * k} ${x - 10 * k} ${y + 11 * k}
		C${x - 15 * k} ${y + 10 * k} ${x - 16 * k} ${y + 6 * k} ${x - 16 * k} ${y} Z`,
		"brown",
		1.5,
	)

const stalk = (d: string, sw = 4): Prim => P(d, "none", sw, "green")
const root = (d: string, sw = 2): Prim => P(d, "none", sw, "brown")

// ---- land

const LANDFORMS: Diagram = {
	title: "Shapes of the land",
	h: 270,
	prims: [
		box(0, 0, W, 270, "sky", 1),
		P("M425 222 H532 V270 H425 Z", "blue", 1),
		// a far peak, then the land itself in one line
		P("M0 120 L30 78 L62 112 L62 200 L0 200 Z", "gray", 1.5),
		P(
			`M0 160 L28 128 L50 104 L70 66 L92 28 L112 58 L128 96 L150 140 C162 170 172 186 190 187 C206 187 212 160 222 142
			C236 116 268 114 284 140 C294 158 300 170 318 170 L372 170 L378 212 L394 212 L400 170 L428 171 C440 176 448 200 456 224
			L456 270 L0 270 Z`,
			"lightgreen",
			2,
		),
		P("M70 66 L92 28 L112 58 L104 66 L96 58 L86 70 L80 60 Z", "white", 1.5),
		P(
			"M464 270 C470 240 476 214 486 204 C496 196 508 206 512 222 C516 240 520 256 524 270 Z",
			"lightgreen",
			2,
		),
	],
	parts: [
		{ name: "mountain", at: [98, 100], job: "land that rises very high, often to a peak" },
		{ name: "valley", at: [190, 187], tag: [190, 230], job: "low land between hills or mountains" },
		{
			name: "hill",
			at: [253, 150],
			job: "raised land, lower than a mountain and often round on top",
		},
		{ name: "plain", at: [340, 170], tag: [340, 130], job: "a wide area of flat land" },
		{ name: "canyon", at: [386, 211], tag: [386, 244], job: "a deep valley with steep sides" },
		{ name: "island", at: [495, 210], tag: [495, 168], job: "land with water all around it" },
	],
	sources: ["https://education.nationalgeographic.org/resource/landform/"],
}

const WORLD = flat(-170, 88, W / 360)
const LAND: Record<Continent, Paint> = {
	Africa: "yellow",
	Antarctica: "white",
	Asia: "orange",
	Australia: "pink",
	Europe: "purple",
	"North America": "green",
	"South America": "tan",
}
const world = (lon: number, lat: number): Spot => {
	const [x, y] = WORLD([lon, lat])
	return [round(x), round(y)]
}
const [EQUATOR_Y, GREENWICH_X] = [world(0, 0)[1], world(0, 0)[0]]

const WORLD_MAP: Diagram = {
	title: "Continents and oceans",
	h: 263,
	prims: [
		box(0, 0, W, 263, "sky", 1),
		...Object.entries(CONTINENTS).flatMap(([name, outlines]) =>
			outlines.map((o) => P(outlinePath(o, WORLD), LAND[name as Continent], 0.8)),
		),
		P(outlinePath(CASPIAN, WORLD), "sky", 0.8),
		...dashes(0, EQUATOR_Y, W, EQUATOR_Y, "red"),
		...dashes(GREENWICH_X, 0, GREENWICH_X, 263, "red"),
		box(0, 0, W, 263, "none", 1.5),
	],
	texts: [
		{ text: "equator", at: world(-139, -7) },
		{ text: "prime meridian", at: world(43, -45) },
	],
	parts: [
		{
			name: "North America",
			at: world(-102, 46),
			job: "north of the equator, between the Pacific and the Atlantic",
		},
		{ name: "South America", at: world(-58, -12), job: "mostly south of the equator" },
		{ name: "Europe", at: world(24, 51), job: "joined to Asia, north of Africa" },
		{
			name: "Africa",
			at: world(21, 12),
			job: "crossed by both the equator and the prime meridian",
		},
		{ name: "Asia", at: world(95, 48), job: "the largest continent" },
		{ name: "Australia", at: world(134, -25), job: "the smallest continent" },
		{ name: "Antarctica", at: world(60, -79), job: "the continent around the South Pole" },
		{ name: "Pacific Ocean", at: world(-140, 18), job: "between Asia and the Americas" },
		{
			name: "Atlantic Ocean",
			at: world(-40, 28),
			job: "between the Americas and Europe and Africa",
		},
		{ name: "Indian Ocean", at: world(80, -20), job: "between Africa, Asia and Australia" },
		{ name: "Arctic Ocean", at: world(8, 79), job: "around the North Pole" },
		{ name: "Southern Ocean", at: world(105, -56), job: "all the way around Antarctica" },
	],
	sources: [
		"https://oceanservice.noaa.gov/facts/howmanyoceans.html",
		"https://education.nationalgeographic.org/resource/Continent/",
		"Outlines checked with 48 places on land and 14 at sea in packages/art/tests/maps.test.ts",
	],
}

const USA = usAlbers(262, 174, 690)
const usa = (lon: number, lat: number): Spot => {
	const [x, y] = USA([lon, lat])
	return [round(x), round(y)]
}
const REGION_PAINT: Record<UsRegion, Paint> = {
	West: "tan",
	Midwest: "lightgreen",
	Northeast: "pink",
	South: "yellow",
}
const alaska = (point: readonly [number, number]): Spot => {
	const [x, y] = flat(-170, 72, 4.4, 0.47)(point)
	return [round(x + 12), round(y + 262)]
}

const US_MAP: Diagram = {
	title: "Regions of the United States",
	h: 364,
	prims: [
		...Object.entries(US_REGIONS).map(([name, outline]) =>
			P(outlinePath(outline, USA), REGION_PAINT[name as UsRegion], 1.8),
		),
		box(2, 254, 100, 108, "none", 1),
		P(outlinePath(ALASKA, alaska), "tan", 1.5),
		box(108, 298, 82, 64, "none", 1),
		...HAWAII.map(([lon, lat, size]) =>
			C(
				round(118 + (lon + 160.2) * 12.5),
				round(308 + (22.4 - lat) * 9),
				round(size * 5.5),
				"tan",
				1.2,
			),
		),
	],
	texts: [
		{ text: "Alaska", at: [52, 351] },
		{ text: "Hawaii", at: [136, 349] },
	],
	parts: [
		{
			name: "West",
			at: usa(-113.5, 40.5),
			job: "13 states, the Rockies to the Pacific plus Alaska and Hawaii",
		},
		{
			name: "Midwest",
			at: usa(-94.5, 42),
			job: "12 states, from Ohio across to the Dakotas, Nebraska and Kansas",
		},
		{
			name: "South",
			at: usa(-91, 33.5),
			job: "16 states and Washington, D.C., from Delaware to Texas",
		},
		{
			name: "Northeast",
			at: usa(-75.3, 42.2),
			job: "9 states, from Pennsylvania and New Jersey up to Maine",
		},
	],
	sources: [
		"https://www2.census.gov/econ2012/Reference_materials/htm%20files/cendiv.htm",
		"https://www.census.gov/programs-surveys/popest/about/glossary/geo-terms.html",
	],
}

// ---- living things

const BEAN_LIFE: Diagram = {
	title: "The life of a bean plant",
	h: 340,
	prims: [
		// seed
		bean(266, 42, 1.5),
		// sprout
		root("M424 122 C420 134 428 142 422 154 M423 136 L412 146 M424 140 L434 150"),
		stalk("M424 118 C426 100 420 92 426 78", 4),
		bean(422, 116, 0.8),
		...leaf(426, 80, -150, 24, "lightgreen"),
		...leaf(426, 80, -30, 24, "lightgreen"),
		// young plant
		root("M378 296 C374 308 382 316 378 330 M378 300 L364 314 M378 302 L392 316"),
		stalk("M378 298 C382 270 374 250 378 224"),
		...leaf(379, 272, 200, 34),
		...leaf(379, 264, -20, 34),
		...leaf(377, 242, 215, 30),
		...leaf(377, 236, -35, 30),
		// plant with flowers
		root("M156 296 C152 308 160 316 156 330 M156 300 L142 314 M156 302 L170 316"),
		stalk("M156 298 C162 266 150 240 156 200"),
		...leaf(157, 276, 200, 36),
		...leaf(157, 268, -15, 36),
		...leaf(155, 240, 205, 34),
		...flower(156, 196, 9),
		...flower(184, 232, 8),
		stalk("M156 246 L178 236", 2.5),
		// pod with new seeds
		...pod(104, 74, 78),
		stalk("M104 74 C104 64 110 60 116 58", 3),
		// round and round
		...bent(306, 44, 366, 52, 392, 84),
		...bent(442, 168, 446, 210, 416, 240),
		...bent(330, 306, 270, 322, 206, 306),
		...bent(120, 244, 96, 214, 100, 176),
		...bent(126, 80, 160, 46, 226, 42),
	],
	texts: [{ text: "again and again", at: [286, 146] }],
	parts: [
		{
			name: "seed",
			at: [266, 42],
			tag: [266, 82],
			job: "a tiny new plant with stored food, waiting for water",
		},
		{
			name: "sprout",
			at: [424, 98],
			tag: [478, 100],
			job: "birth, when the root and the shoot come out",
		},
		{
			name: "young plant",
			at: [400, 262],
			tag: [450, 280],
			job: "growth, on food it makes in its leaves",
		},
		{
			name: "plant with flowers",
			at: [164, 192],
			tag: [206, 178],
			job: "grown up, with flowers where seeds begin",
		},
		{
			name: "pod with new seeds",
			at: [98, 112],
			tag: [54, 112],
			job: "reproduction, since each seed can grow into a new plant",
		},
	],
	sources: [
		"https://extension.oregonstate.edu/catalog/em-9900-reproductive-plant-parts",
		"https://extension.oregonstate.edu/catalog/em-9904-vegetative-plant-parts",
	],
}

const PLANT: Diagram = {
	title: "The parts of a plant",
	h: 350,
	prims: [
		P("M0 238 C120 230 220 244 330 236 L330 350 L0 350 Z", "tan", 1.5),
		root(
			"M166 236 C160 262 172 292 164 336 M166 252 C146 262 128 268 112 292 M166 262 C186 270 206 276 220 300",
			4,
		),
		root(
			"M165 284 C150 294 142 304 138 322 M167 292 C182 300 188 312 192 328 M128 272 L110 270 M206 280 L224 280",
			2.2,
		),
		stalk("M166 238 C172 180 160 120 166 62", 7),
		...leaf(167, 206, 195, 74),
		...leaf(168, 206, -8, 74),
		...leaf(167, 152, -10, 62),
		stalk("M166 124 C146 118 130 110 122 104", 4),
		...pod(121, 102, 62),
		...flower(166, 46, 15),
		// the stem, cut across and seen close up
		...dashes(170, 82, 398, 28, "ink", 1.2),
		...dashes(170, 90, 398, 162, "ink", 1.2),
		C(430, 95, 74, "lightgreen", 2.5),
		...Array.from({ length: 8 }, (_, i) => {
			const a = (i * Math.PI) / 4 + Math.PI / 8
			const [x, y] = [430 + Math.cos(a) * 50, 95 + Math.sin(a) * 50]
			return [
				C(round(x), round(y), 12, "white", 1.2),
				C(round(x - Math.cos(a) * 4), round(y - Math.sin(a) * 4), 4.5, "blue", 1),
				C(round(x + Math.cos(a) * 5.5), round(y + Math.sin(a) * 5.5), 3.5, "orange", 1),
			]
		}).flat(),
	],
	texts: [{ text: "cut across, close up", at: [430, 188] }],
	parts: [
		{ name: "flower", at: [152, 44], tag: [96, 40], job: "makes seeds" },
		{ name: "leaf", at: [206, 145], tag: [272, 146], job: "makes food from sunlight" },
		{ name: "seed", at: [121, 133], tag: [62, 122], job: "can grow into a new plant" },
		{
			name: "stem",
			at: [167, 226],
			tag: [262, 226],
			job: "holds the plant up and carries water and food",
		},
		{
			name: "roots",
			at: [140, 270],
			tag: [60, 300],
			job: "take in water and hold the plant in the soil",
		},
		{
			name: "tubes",
			at: [476, 114],
			tag: [510, 210],
			job: "carry water up, and food to where it's needed",
		},
	],
	sources: [
		"https://extension.oregonstate.edu/catalog/em-9904-vegetative-plant-parts",
		"https://extension.oregonstate.edu/catalog/em-9900-reproductive-plant-parts",
	],
}

const mitochondrion = (x: number, y: number, k = 1): Prim[] => [
	E(x, y, 19 * k, 9.5 * k, "orange", 1.5),
	P(
		`M${x - 13 * k} ${y - 2 * k} l${4 * k} ${6 * k} l${4 * k} ${-9 * k} l${4 * k} ${9 * k} l${4 * k} ${-9 * k} l${4 * k} ${
			9 * k
		} l${4 * k} ${-6 * k}`,
		"none",
		1.2,
	),
]
const chloroplast = (x: number, y: number): Prim[] => [
	E(x, y, 21, 12, "green", 1.5),
	...[-10, 0, 10].flatMap((dx) => [
		L(x + dx - 3.5, y - 3, x + dx + 3.5, y - 3, "ink", 1.4),
		L(x + dx - 3.5, y + 1, x + dx + 3.5, y + 1, "ink", 1.4),
		L(x + dx - 3.5, y + 5, x + dx + 3.5, y + 5, "ink", 1.4),
	]),
]

const PLANT_CELL: Diagram = {
	title: "A plant cell",
	h: 330,
	prims: [
		P(
			"M110 14 H422 Q436 14 436 28 V302 Q436 316 422 316 H110 Q96 316 96 302 V28 Q96 14 110 14 Z",
			"green",
			2,
		),
		P(
			"M120 27 H412 Q423 27 423 38 V292 Q423 303 412 303 H120 Q109 303 109 292 V38 Q109 27 120 27 Z",
			"lightgreen",
			2.5,
		),
		P(
			`M196 92 C230 66 340 62 374 96 C396 130 392 214 368 238 C330 262 236 262 206 236 C188 200 184 128 196 92 Z`,
			"sky",
			2,
		),
		C(156, 82, 32, "purple", 2),
		C(162, 88, 9, "darkpink", 1.2),
		...chloroplast(150, 160),
		...chloroplast(152, 222),
		...chloroplast(376, 56),
		...chloroplast(352, 280),
		...mitochondrion(270, 48),
		...mitochondrion(230, 280),
		...mitochondrion(402, 256, 0.8),
		...mitochondrion(140, 270, 0.9),
	],
	parts: [
		{
			name: "nucleus",
			at: [140, 72],
			tag: [48, 60],
			job: "holds the cell's instructions, its DNA",
		},
		{ name: "chloroplast", at: [136, 160], tag: [48, 160], job: "uses light to make sugar" },
		{
			name: "mitochondrion",
			at: [130, 270],
			tag: [48, 268],
			job: "turns energy from food into a form the cell can use",
		},
		{
			name: "cell wall",
			at: [430, 80],
			tag: [486, 60],
			job: "stiff outer layer that protects the cell and holds its shape",
		},
		{
			name: "vacuole",
			at: [340, 160],
			tag: [486, 160],
			job: "stores water and helps keep the cell firm",
		},
		{
			name: "cell membrane",
			at: [423, 226],
			tag: [486, 262],
			job: "controls what goes in and out",
		},
	],
	sources: [
		"https://medlineplus.gov/genetics/understanding/basics/cell/",
		"https://micro.magnet.fsu.edu/cells/plantcell.html",
	],
}

const ANIMAL_CELL: Diagram = {
	title: "An animal cell",
	h: 300,
	prims: [
		P(
			`M266 18 C340 8 424 60 426 142 C430 226 360 288 276 284 C186 288 104 232 106 152 C106 72 184 22 266 18 Z`,
			"tan",
			3,
		),
		C(262, 146, 50, "purple", 2),
		C(272, 156, 14, "darkpink", 1.2),
		...mitochondrion(158, 172),
		...mitochondrion(196, 222),
		...mitochondrion(352, 96),
		...mitochondrion(350, 212),
		...mitochondrion(268, 56, 0.9),
	],
	parts: [
		{
			name: "nucleus",
			at: [240, 130],
			tag: [48, 60],
			job: "holds the cell's instructions, its DNA",
		},
		{
			name: "cell membrane",
			at: [425, 160],
			tag: [486, 160],
			job: "controls what goes in and out",
		},
		{
			name: "mitochondrion",
			at: [184, 222],
			tag: [48, 250],
			job: "turns energy from food into a form the cell can use",
		},
	],
	sources: [
		"https://medlineplus.gov/genetics/understanding/basics/cell/",
		"https://micro.magnet.fsu.edu/cells/plantcell.html",
	],
}

// ---- matter and waves

const WAVE_Y = 150
const WAVE_A = 74
const WAVE_L = 200
const wave = Array.from({ length: 101 }, (_, i) => {
	const x = 16 + i * 5
	return `${x} ${round(WAVE_Y - WAVE_A * Math.sin(((x - 16) / WAVE_L) * 2 * Math.PI))}`
}).join(" L")
const CREST_1 = 16 + WAVE_L / 4
const CREST_2 = CREST_1 + WAVE_L

const WAVE: Diagram = {
	title: "The parts of a wave",
	h: 280,
	prims: [
		...dashes(6, WAVE_Y, 526, WAVE_Y, "ink", 1.8),
		P(`M${wave}`, "none", 4, "blue"),
		// crest to crest, and resting line to crest
		...dashes(CREST_1, WAVE_Y - WAVE_A - 6, CREST_1, 38, "gray"),
		...dashes(CREST_2, WAVE_Y - WAVE_A - 6, CREST_2, 38, "gray"),
		...both(CREST_1, 44, CREST_2, 44, "red"),
		...both(CREST_2, WAVE_Y - 2, CREST_2, WAVE_Y - WAVE_A + 4, "purple"),
	],
	parts: [
		{
			name: "wavelength",
			at: [(CREST_1 + CREST_2) / 2, 44],
			tag: [(CREST_1 + CREST_2) / 2, 16],
			job: "from one crest to the next",
		},
		{
			name: "crest",
			at: [466, WAVE_Y - WAVE_A],
			tag: [466, 34],
			job: "the highest point of the wave",
		},
		{
			name: "amplitude",
			at: [CREST_2, 124],
			tag: [CREST_2 + 23, 128],
			job: "from the resting line up to a crest",
		},
		{
			name: "trough",
			at: [166, WAVE_Y + WAVE_A],
			tag: [166, 262],
			job: "the lowest point of the wave",
		},
		{
			name: "resting line",
			at: [506, WAVE_Y],
			tag: [506, 206],
			job: "where everything would be with no wave",
		},
	],
	sources: [
		"https://openstax.org/books/physics/pages/13-2-wave-properties-speed-amplitude-frequency-and-period",
		"https://openstax.org/books/university-physics-volume-1/pages/16-1-traveling-waves",
	],
}

const R = 9
/** Particles let fall into a box one at a time, so that they touch but keep no pattern. */
function settled(x: number, width: number, floor: number, n: number): Prim[] {
	const placed: [number, number][] = []
	let seed = 11
	const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647
	for (let i = 0; i < n; i++) {
		let best: [number, number] = [0, -Infinity]
		for (let t = 0; t < 14; t++) {
			const px = x + R + 1 + next() * (width - 2 * R - 2)
			let py = floor - R - 1
			for (const [qx, qy] of placed) {
				const dx = Math.abs(qx - px)
				if (dx < 2 * R) py = Math.min(py, qy - Math.sqrt(4 * R * R - dx * dx))
			}
			if (py > best[1]) best = [px, py]
		}
		placed.push(best)
	}
	return placed.map(([px, py]) => C(round(px), round(py), R, "blue", 1.2))
}
const jar = (x: number): Prim => P(`M${x} 20 V190 H${x + 150} V20`, "none", 3)
const STATES: Diagram = {
	title: "Solid, liquid and gas",
	h: 240,
	prims: [
		...Array.from({ length: 30 }, (_, i) =>
			C(35 + (i % 6) * 18, 178 - Math.floor(i / 6) * 18, R, "blue", 1.2),
		),
		...settled(191, 150, 189, 34),
		...(
			[
				[396, 44, -14, -8],
				[470, 64, 12, 12],
				[418, 120, 14, -10],
				[498, 146, -8, -16],
				[392, 170, 16, 4],
			] as const
		).flatMap(([x, y, dx, dy]) => [
			...arrow(x, y, x + dx * 1.9, y + dy * 1.9, "red", 1.5),
			C(x, y, R, "blue", 1.2),
		]),
		jar(16),
		jar(191),
		jar(366),
		P("M366 20 H516", "none", 3),
	],
	parts: [
		{ name: "solid", at: [91, 218], job: "particles close together, jiggling in place" },
		{ name: "liquid", at: [266, 218], job: "particles touching, but sliding past each other" },
		{ name: "gas", at: [441, 218], job: "particles far apart, flying around" },
	],
	sources: [
		"https://www.acs.org/content/dam/acsorg/msc/downloads/chapter-1/ch1-student-reading.pdf",
	],
}

// ---- Earth

const BEACH: Diagram = {
	title: "Four systems at the beach",
	h: 320,
	prims: [
		box(0, 0, W, 320, "sky", 1),
		...sun(60, 48, 20),
		cloud(200, 56, 1.1),
		// the sea, then the shore and its rock
		P("M0 196 H372 V320 H0 Z", "blue", 1.5),
		P(
			"M40 214 q12 -8 24 0 M120 232 q12 -8 24 0 M70 262 q12 -8 24 0 M190 212 q12 -8 24 0",
			"none",
			2,
			"white",
		),
		P("M206 320 C250 280 290 214 340 200 C400 186 470 184 532 176 V320 Z", "tan", 2),
		P("M400 320 L412 262 L440 236 L474 246 L500 232 L532 240 V320 Z", "gray", 2),
		// a palm, a crab and a gull
		P("M438 188 C446 150 440 116 456 84 L466 86 C454 118 458 152 452 187 Z", "brown", 1.5),
		...leaf(460, 86, 200, 52),
		...leaf(460, 86, 158, 50),
		...leaf(460, 86, 335, 50),
		...leaf(460, 86, 20, 50),
		...leaf(460, 86, 270, 40),
		E(346, 222, 14, 9, "red", 1.5),
		P("M334 218 L324 208 M358 218 L368 208 M336 228 L328 236 M356 228 L364 236", "none", 2, "red"),
		C(323, 206, 4.5, "red", 1.2),
		C(369, 206, 4.5, "red", 1.2),
		C(341, 219, 1.6, "ink", 0.5),
		C(351, 219, 1.6, "ink", 0.5),
		P("M300 92 q12 -14 22 0 q10 -14 22 0", "none", 2.5),
	],
	parts: [
		{ name: "atmosphere", at: [262, 130], job: "the air around the Earth, with its clouds" },
		{ name: "hydrosphere", at: [110, 288], job: "all of Earth's water, here the sea" },
		{ name: "geosphere", at: [468, 286], job: "Earth's rock, sand, soil and land" },
		{
			name: "biosphere",
			at: [450, 140],
			tag: [506, 140],
			job: "everything alive, here the tree, the crab and the gull",
		},
	],
	sources: ["https://education.nationalgeographic.org/resource/earths-systems/"],
}

const moon = (x: number, y: number): Prim[] => [
	C(x, y, 17, "black", 1.5),
	// the half that faces the sun, on the left
	P(`M${x} ${y - 17} A17 17 0 0 0 ${x} ${y + 17} Z`, "white", 1.5),
]
const MOON: Diagram = {
	title: "The moon's trip around Earth",
	h: 330,
	prims: [
		...[40, 100, 165, 230, 290].flatMap((y) => arrow(8, y, 74, y, "orange", 3)),
		C(300, 165, 118, "none", 1.2),
		C(300, 165, 27, "blue", 2),
		P("M300 138 A27 27 0 0 1 300 192 Z", "ink", 1),
		P(
			"M284 152 C290 146 298 150 296 158 C292 166 288 172 284 166 C280 160 280 156 284 152 Z",
			"green",
			1,
		),
		...moon(182, 165),
		...moon(300, 283),
		...moon(418, 165),
		...moon(300, 47),
		// which way it goes round, seen from above the North Pole
		...bent(200, 232, 214, 252, 236, 264, "ink", 2.5),
		...bent(400, 98, 386, 78, 364, 66, "ink", 2.5),
	],
	texts: [
		{ text: "sunlight", at: [46, 314] },
		{ text: "seen from above the North Pole", at: [404, 16] },
	],
	parts: [
		{
			name: "new moon",
			at: [182, 165],
			tag: [132, 165],
			job: "between Earth and the sun, with its lit half facing away from us",
		},
		{
			name: "first quarter",
			at: [300, 283],
			tag: [360, 300],
			job: "a quarter of the way around, so we see half of the lit side",
		},
		{
			name: "full moon",
			at: [418, 165],
			tag: [474, 165],
			job: "on the side away from the sun, so we see all of the lit side",
		},
		{
			name: "third quarter",
			at: [300, 47],
			tag: [240, 30],
			job: "three quarters of the way around, so we see the other half",
		},
		{
			name: "Earth",
			at: [306, 165],
			tag: [350, 128],
			job: "the moon goes around it in about a month",
		},
	],
	sources: [
		"https://science.nasa.gov/moon/moon-phases/",
		"https://aa.usno.navy.mil/faq/moon_phases",
		"https://itu.physics.uiowa.edu/labs/observational/moon-and-telescopes-i/part-1-lunar-phases",
	],
}

const rockFrame = (x: number, y: number, fill: Paint): Prim =>
	P(
		`M${x - 44} ${y + 20} C${x - 54} ${y - 6} ${x - 34} ${y - 30} ${x - 6} ${y - 30} C${x + 26} ${y - 34} ${x + 50} ${
			y - 14
		} ${x + 46} ${y + 12} C${x + 42} ${y + 32} ${x - 30} ${y + 34} ${x - 44} ${y + 20} Z`,
		fill,
		2,
	)
const ROCKS: Diagram = {
	title: "The rock cycle",
	h: 370,
	prims: [
		// igneous: crystals
		rockFrame(130, 60, "gray"),
		...(
			[
				[104, 58],
				[124, 42],
				[126, 72],
				[148, 56],
				[158, 74],
			] as const
		).map(([x, y], i) =>
			P(
				`M${x - 7} ${y} L${x - 1} ${y - 7} L${x + 7} ${y - 2} L${x + 3} ${y + 7} Z`,
				i % 2 ? "pink" : "white",
				1,
			),
		),
		// sediment: loose bits
		...Array.from({ length: 21 }, (_, i) =>
			C(
				368 + (i % 7) * 13 + (Math.floor(i / 7) % 2) * 6,
				80 - Math.floor(i / 7) * 12 - (i % 3) * 2,
				5 + (i % 3),
				i % 2 ? "tan" : "brown",
				1,
			),
		),
		// sedimentary: flat layers
		rockFrame(442, 216, "tan"),
		P("M400 204 H482 M396 218 H486 M402 231 H480", "none", 2, "brown"),
		// metamorphic: bent bands
		rockFrame(266, 306, "lightgreen"),
		P(
			`M224 304 q14 -14 28 0 t28 0 t26 -2 M226 319 q14 -14 28 0 t28 0 t22 -2 M238 290 q10 -10 20 0 t20 0 t20 0`,
			"none",
			2,
			"green",
		),
		// melted rock
		P(
			"M40 216 C48 200 60 212 74 204 C92 196 106 210 124 204 C140 202 142 238 122 246 C96 254 60 252 46 242 C38 236 36 224 40 216 Z",
			"orange",
			2,
		),
		C(74, 226, 6, "yellow", 1),
		C(100, 232, 5, "yellow", 1),
		C(94, 216, 4, "yellow", 1),
		// round the outside, and two ways across
		...arrow(190, 60, 350, 60),
		...arrow(436, 106, 446, 172),
		...arrow(400, 250, 324, 290),
		...arrow(208, 296, 128, 256),
		...arrow(90, 192, 112, 104),
	],
	texts: [
		{ text: "breaks into bits", at: [270, 44] },
		{ text: "pressed and glued", at: [364, 138] },
		{ text: "heat and squeezing", at: [436, 288] },
		{ text: "melts", at: [150, 292] },
		{ text: "cools", at: [72, 146] },
		{ text: "Any rock can melt,", at: [252, 164] },
		{ text: "be squeezed or break up.", at: [252, 186] },
	],
	parts: [
		{
			name: "igneous rock",
			at: [164, 84],
			tag: [196, 104],
			job: "melted rock that cooled and hardened",
		},
		{ name: "sediment", at: [448, 66], tag: [500, 66], job: "bits of rock, sand, mud and shell" },
		{
			name: "sedimentary rock",
			at: [484, 226],
			tag: [516, 250],
			job: "bits pressed and glued together in layers",
		},
		{
			name: "metamorphic rock",
			at: [266, 336],
			tag: [266, 358],
			job: "rock changed by heat and pressure without melting",
		},
		{ name: "melted rock", at: [44, 232], tag: [20, 262], job: "magma, or lava at the surface" },
	],
	sources: ["https://ugc.berkeley.edu/background-content/rock-cycle/"],
}

const SEAFLOOR: Diagram = {
	title: "How the seafloor moves",
	h: 300,
	prims: [
		box(0, 60, 450, 90, "sky", 1),
		// hot rock below, and the melted rock that rises from it
		box(0, 146, W, 154, "orange", 1),
		P("M176 300 C188 240 192 200 196 108 H204 C208 200 212 240 224 300 Z", "red", 1.5),
		// one plate goes left; the other goes right and dives
		P("M0 128 L150 128 L198 104 L198 142 L150 168 L0 172 Z", "gray", 2),
		P(
			"M202 104 L250 128 L392 130 C424 136 456 176 484 240 L446 258 C424 212 404 180 384 174 L250 168 L202 142 Z",
			"gray",
			2,
		),
		// seafloor of the same age on each side has the same color
		...(
			[
				["yellow", 0, 28],
				["lightgreen", 28, 64],
				["purple", 64, 112],
			] as const
		).flatMap(([paint, from, to]) => {
			const y = (d: number) => round(Math.min(128, 104 + d * 0.5))
			return [1, -1].map((side) => {
				const x = (d: number) => 200 + side * (2 + d)
				const knee = from < 48 && to > 48 ? `L${x(48)} ${y(48)} ` : ""
				const kneeBack = from < 48 && to > 48 ? `L${x(48)} ${y(48) + 13} ` : ""
				return P(
					`M${x(from)} ${y(from)} ${knee}L${x(to)} ${y(to)} L${x(to)} ${y(to) + 13} ${kneeBack}L${x(from)} ${y(from) + 13} Z`,
					paint,
					1.2,
				)
			})
		}),
		// the land beside the trench
		P(
			"M404 134 C420 116 428 78 446 62 L470 40 L488 58 L532 50 V190 H462 C446 162 426 142 404 134 Z",
			"tan",
			2,
		),
		...arrow(116, 152, 52, 152, "ink", 3),
		...arrow(290, 152, 354, 152, "ink", 3),
		...arrow(200, 262, 200, 190, "ink", 3),
	],
	texts: [{ text: "sea", at: [60, 90] }],
	parts: [
		{
			name: "mid-ocean ridge",
			at: [200, 103],
			tag: [200, 36],
			job: "where two plates move apart and new seafloor is made",
		},
		{
			name: "youngest seafloor",
			at: [216, 116],
			tag: [270, 78],
			job: "right beside the ridge, on both sides",
		},
		{
			name: "older seafloor",
			at: [298, 134],
			tag: [336, 90],
			job: "farther from the ridge, after moving away for longer",
		},
		{ name: "trench", at: [402, 130], tag: [390, 32], job: "where one plate dives under another" },
		{
			name: "melted rock",
			at: [208, 236],
			tag: [280, 262],
			job: "rises, cools and becomes new seafloor",
		},
	],
	sources: [
		"https://oceanexplorer.noaa.gov/facts/mid-ocean-ridge.html",
		"https://oceanexplorer.noaa.gov/edu/learning/player/lesson02/l2text.htm",
		"https://www.whoi.edu/know-your-ocean/ocean-topics/seafloor-below/",
	],
}

const tree = (x: number, y: number): Prim[] => [
	box(x - 3, y - 4, 6, 18, "brown", 1.2),
	C(x, y - 16, 15, "green", 1.5),
]
const WATER: Diagram = {
	title: "The water cycle",
	h: 340,
	prims: [
		box(0, 0, W, 340, "sky", 1),
		...sun(50, 46, 20),
		// the ground, with water in it, and the sea
		P(
			`M532 340 V150 C510 146 500 100 478 72 L462 54 L440 84 C424 112 404 130 380 150 C340 176 280 190 226 208
			C210 214 200 226 190 246 L150 340 Z`,
			"lightgreen",
			2,
		),
		P("M478 72 L462 54 L440 84 L452 80 L460 90 L470 78 L480 88 Z", "white", 1.5),
		P("M532 270 C450 262 340 268 262 280 C230 286 200 296 176 306 L160 340 H532 Z", "tan", 1.5),
		P(
			"M532 296 C450 288 340 292 266 300 C230 306 200 314 172 322 L166 334 C240 326 330 316 420 318 C470 320 500 322 532 324 Z",
			"blue",
			1.2,
		),
		P("M0 220 H204 C194 236 186 260 172 290 L150 340 H0 Z", "blue", 1.5),
		P(
			"M430 110 C420 140 380 160 330 184 C290 202 240 208 204 222 L206 232 C250 220 300 214 344 194 C392 172 434 146 436 112 Z",
			"blue",
			1,
		),
		...tree(272, 186),
		...tree(304, 178),
		...tree(336, 168),
		cloud(250, 58, 1.15),
		cloud(408, 40, 1.15, "gray"),
		...rain(384, 58, 60, 24, 7),
		...arrow(66, 212, 66, 142, "red", 3),
		...arrow(98, 212, 98, 142, "red", 3),
		...arrow(130, 212, 130, 142, "red", 3),
		...bent(112, 120, 140, 70, 188, 62, "red", 3),
		...arrow(304, 144, 304, 100, "red", 3),
		...arrow(452, 200, 452, 280, "ink", 2.5),
		...arrow(300, 58, 344, 50, "ink", 2.5),
	],
	texts: [{ text: "sea", at: [60, 280] }],
	parts: [
		{
			name: "evaporation",
			at: [66, 170],
			tag: [28, 170],
			job: "liquid water turns into gas, using the sun's energy",
		},
		{
			name: "condensation",
			at: [250, 54],
			tag: [250, 16],
			job: "water vapor turns back into drops and makes a cloud",
		},
		{
			name: "precipitation",
			at: [394, 76],
			tag: [354, 98],
			job: "water falls as rain, snow, sleet or hail",
		},
		{
			name: "transpiration",
			at: [304, 126],
			tag: [258, 132],
			job: "water leaves plants through their leaves",
		},
		{
			name: "river",
			at: [404, 157],
			tag: [506, 200],
			job: "gravity pulls water downhill to the sea",
		},
		{
			name: "groundwater",
			at: [380, 306],
			tag: [300, 254],
			job: "water that soaked into the ground",
		},
	],
	sources: [
		"https://www.noaa.gov/jetstream/atmosphere/hydro",
		"https://www.noaa.gov/jetstream/max-what-cycle",
		"https://www.weather.gov/lot/hydrology_education_watercycle",
	],
}

const FRONT: Diagram = {
	title: "A cold front from the side",
	h: 300,
	prims: [
		box(0, 0, W, 268, "pink", 1),
		// the cold wedge, steep at its nose
		P("M0 60 C120 70 220 110 270 170 C292 200 300 236 302 268 H0 Z", "sky", 1),
		P("M0 60 C120 70 220 110 270 170 C292 200 300 236 302 268", "none", 3.5, "blue"),
		box(0, 268, W, 32, "green", 1.5),
		// a tall cloud where the warm air is pushed up, with its rain
		P(
			`M262 128 C236 124 238 98 258 94 C246 70 268 54 288 60 C292 34 328 28 340 48 C366 40 384 62 370 82
			C390 92 384 124 360 126 Z`,
			"gray",
			2,
		),
		...rain(300, 136, 66, 92, 8),
		...arrow(60, 214, 176, 214, "blue", 5),
		...bent(470, 226, 400, 226, 392, 150, "red", 5),
		// a house ahead of the front
		box(490, 244, 30, 24, "white", 1.5),
		P("M484 244 L505 226 L526 244 Z", "brown", 1.5),
	],
	parts: [
		{ name: "cold air", at: [100, 160], job: "dense, so it stays low and pushes in underneath" },
		{ name: "warm air", at: [486, 120], job: "less dense, so it is pushed up" },
		{
			name: "front",
			at: [215, 121],
			tag: [180, 44],
			job: "the boundary where the two air masses meet",
		},
		{ name: "cloud", at: [318, 80], job: "forms where damp warm air rises and cools" },
		{
			name: "rain",
			at: [340, 196],
			tag: [340, 252],
			job: "falls along the front, where the air is rising",
		},
	],
	sources: [
		"https://www.weather.gov/lmk/basic-fronts",
		"https://courses.ems.psu.edu/meteo3/node/2014",
	],
}

// 1,250 + 2,200 + 2,900 km of a radius of about 6,370: the crust is too thin to draw to scale
const EARTH_R = 142
const km = (n: number) => round((n / 6370) * EARTH_R)
const wedge = (r: number, fill: Paint): Prim =>
	P(`M190 152 L190 ${152 - r} A${r} ${r} 0 0 1 ${190 + r} 152 Z`, fill, 1.5)
const EARTH: Diagram = {
	title: "Inside the Earth",
	h: 310,
	prims: [
		C(190, 152, EARTH_R, "blue", 5),
		P(
			"M82 112 C96 74 136 50 160 62 C172 78 146 92 150 112 C146 134 124 130 118 152 C108 160 84 140 82 112 Z",
			"green",
			1.5,
		),
		P(
			"M140 178 C166 168 196 184 194 206 C186 236 172 262 160 262 C148 238 134 206 140 178 Z",
			"green",
			1.5,
		),
		wedge(EARTH_R, "brown"),
		wedge(EARTH_R - 5, "orange"),
		wedge(km(1250 + 2200), "yellow"),
		wedge(km(1250), "white"),
	],
	texts: [
		{ text: "The outside is really", at: [430, 250] },
		{ text: "much thinner than this.", at: [430, 270] },
	],
	parts: [
		{
			name: "crust",
			at: [288, 54],
			tag: [400, 34],
			job: "the thin, solid outside that we live on",
		},
		{
			name: "mantle",
			at: [266, 88],
			tag: [430, 84],
			job: "the thickest layer, hot rock about 2,900 km thick",
		},
		{
			name: "outer core",
			at: [230, 122],
			tag: [430, 134],
			job: "liquid metal, about 2,200 km thick",
		},
		{
			name: "inner core",
			at: [202, 142],
			tag: [400, 184],
			job: "solid metal at the center, about 1,250 km thick",
		},
	],
	sources: ["https://pubs.usgs.gov/gip/dynamic/inside.html"],
}

const ALL = {
	landforms: LANDFORMS,
	"world-map": WORLD_MAP,
	"us-regions": US_MAP,
	"bean-life-cycle": BEAN_LIFE,
	"plant-parts": PLANT,
	"plant-cell": PLANT_CELL,
	"animal-cell": ANIMAL_CELL,
	wave: WAVE,
	"states-of-matter": STATES,
	"earth-systems": BEACH,
	"moon-phases": MOON,
	"rock-cycle": ROCKS,
	seafloor: SEAFLOOR,
	"water-cycle": WATER,
	"cold-front": FRONT,
	"earth-layers": EARTH,
} satisfies Record<string, Diagram>

export type DiagramName = keyof typeof ALL
export const DIAGRAMS: Readonly<Record<DiagramName, Diagram>> = ALL
export const DIAGRAM_NAMES = Object.keys(ALL) as DiagramName[]
