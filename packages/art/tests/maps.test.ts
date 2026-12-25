import { describe, expect, test } from "bun:test"
import {
	ALASKA,
	CONTINENTS,
	inside,
	US_REGIONS,
	type Continent,
	type LonLat,
	type UsRegion,
} from "../src/maps"

/** Well-known places by longitude and latitude, to a tenth of a degree or so, written down apart from the outlines. */
const CITIES: Record<Continent, Record<string, LonLat>> = {
	"North America": {
		Anchorage: [-149.9, 61.2],
		"Mexico City": [-99.1, 19.4],
		Winnipeg: [-97.1, 49.9],
		Atlanta: [-84.4, 33.7],
		Managua: [-86.2, 12.1],
		Denver: [-105, 39.7],
		"Middle of Greenland": [-40, 72],
		Merida: [-89.6, 20.97],
		Ottawa: [-75.7, 45.4],
	},
	"South America": {
		Bogota: [-74.1, 4.7],
		Brasilia: [-47.9, -15.8],
		Manaus: [-60, -3.1],
		"La Paz": [-68.1, -16.5],
		Cordoba: [-64.2, -31.4],
		Quito: [-78.5, -0.2],
		"Sao Paulo": [-46.6, -23.55],
	},
	Africa: {
		Cairo: [31.2, 30.04],
		Nairobi: [36.8, -1.3],
		Johannesburg: [28, -26.2],
		Kano: [8.5, 12],
		"Addis Ababa": [38.7, 9],
		Kinshasa: [15.3, -4.3],
		Timbuktu: [-3, 16.8],
		Antananarivo: [47.5, -18.9],
	},
	Europe: {
		Paris: [2.35, 48.86],
		Madrid: [-3.7, 40.4],
		Berlin: [13.4, 52.5],
		Moscow: [37.6, 55.75],
		Kyiv: [30.5, 50.45],
		Birmingham: [-1.9, 52.5],
		Belgrade: [20.5, 44.8],
		Milan: [9.2, 45.5],
		"Northern Sweden": [20.2, 67.85],
	},
	Asia: {
		Delhi: [77.2, 28.6],
		Beijing: [116.4, 39.9],
		Riyadh: [46.7, 24.7],
		Novosibirsk: [82.9, 55],
		Ankara: [32.9, 39.9],
		Tbilisi: [44.8, 41.7],
		Yakutsk: [129.7, 62],
		Tehran: [51.4, 35.7],
		Hanoi: [105.8, 21],
		"Middle of Borneo": [114, 1],
	},
	Australia: {
		"Alice Springs": [133.9, -23.7],
		Canberra: [149.1, -35.3],
		Kalgoorlie: [121.5, -30.7],
	},
	Antarctica: { "South Pole": [0, -89.9], Vostok: [106.8, -78.5] },
}
const AT_SEA: Record<string, LonLat> = {
	"Middle of the Atlantic": [-40, 30],
	"South Atlantic": [-15, -25],
	"Null Island": [0, 0],
	"Middle of the Pacific": [-150, 5],
	"West Pacific": [165, 25],
	"Indian Ocean": [80, -20],
	"Southern Ocean": [30, -60],
	"Bay of Bengal": [88, 13],
	"Gulf of Mexico": [-90, 25],
	"Hudson Bay": [-86, 60],
	"Arctic Ocean": [-150, 80],
	"Mediterranean Sea": [18, 35],
	"Black Sea": [34, 43.3],
	"Red Sea": [38, 21],
}

const STATES: Record<UsRegion, Record<string, LonLat>> = {
	West: {
		Seattle: [-122.2, 47.6],
		"Los Angeles": [-118.2, 34.05],
		Denver: [-105, 39.7],
		Albuquerque: [-106.65, 35.1],
		"Cheyenne, Wyoming": [-104.8, 41.1],
		"Billings, Montana": [-108.5, 45.8],
		Phoenix: [-112.1, 33.4],
	},
	Midwest: {
		"St. Louis, Missouri": [-90.3, 38.6],
		"Cincinnati, Ohio": [-84.5, 39.2],
		"Wichita, Kansas": [-97.3, 37.7],
		"Bismarck, North Dakota": [-100.8, 46.8],
		Minneapolis: [-93.3, 45],
		"Lansing, Michigan": [-84.55, 42.7],
		"Marquette, Michigan": [-87.6, 46.4],
		"Indianapolis, Indiana": [-86.2, 39.8],
		"Youngstown, Ohio": [-80.65, 41.1],
	},
	Northeast: {
		"Pittsburgh, Pennsylvania": [-80, 40.44],
		"Philadelphia, Pennsylvania": [-75.2, 40],
		"Trenton, New Jersey": [-74.7, 40.2],
		"Albany, New York": [-73.75, 42.65],
		"Bangor, Maine": [-68.8, 44.8],
		"Worcester, Massachusetts": [-71.8, 42.3],
	},
	South: {
		"Oklahoma City": [-97.5, 35.5],
		Dallas: [-96.8, 32.8],
		"Amarillo, Texas": [-101.8, 35.2],
		"Memphis, Tennessee": [-89.95, 35.1],
		"Lexington, Kentucky": [-84.5, 38.04],
		"Charleston, West Virginia": [-81.6, 38.35],
		"Frederick, Maryland": [-77.4, 39.4],
		"Dover, Delaware": [-75.55, 39.15],
		"Washington, D.C.": [-77.04, 38.9],
		"Orlando, Florida": [-81.4, 28.5],
		"Little Rock, Arkansas": [-92.3, 34.7],
		"Laredo, Texas": [-99.3, 27.7],
	},
}

const where = <K extends string>(p: LonLat, all: Record<K, readonly (readonly LonLat[])[]>): K[] =>
	(Object.keys(all) as K[]).filter((k) => all[k].some((outline) => inside(p, outline)))
const REGIONS = Object.fromEntries(
	Object.entries(US_REGIONS).map(([k, outline]) => [k, [outline]]),
) as Record<UsRegion, LonLat[][]>

describe("the outline maps", () => {
	test("cities are on their own continent, and the open sea is on none", () => {
		for (const [continent, cities] of Object.entries(CITIES))
			for (const [city, p] of Object.entries(cities))
				expect([city, where(p, CONTINENTS)]).toEqual([city, [continent as Continent]])
		for (const [place, p] of Object.entries(AT_SEA))
			expect([place, where(p, CONTINENTS)]).toEqual([place, []])
	})

	test("cities are in their own Census region", () => {
		for (const [region, cities] of Object.entries(STATES))
			for (const [city, p] of Object.entries(cities))
				expect([city, where(p, REGIONS)]).toEqual([city, [region as UsRegion]])
		for (const p of [
			[-79.4, 43.7], // Toronto
			[-106.1, 28.6], // Chihuahua
			[-87, 43.5], // Lake Michigan
			[-90, 27], // Gulf of Mexico
		] as const)
			expect([p, where(p, REGIONS)]).toEqual([p, []])
		expect(inside([-149.9, 61.4], ALASKA)).toBe(true)
	})

	test("the regions' shares of the land are about right", () => {
		// a degree of longitude shrinks with the cosine of the latitude
		const area = (outline: readonly LonLat[]) =>
			Math.abs(
				outline.reduce((sum, [x1, y1], i) => {
					const [x2, y2] = outline[(i + 1) % outline.length]!
					return sum + (x2 - x1) * (Math.sin((y1 * Math.PI) / 180) + Math.sin((y2 * Math.PI) / 180))
				}, 0),
			)
		const of = Object.fromEntries(
			Object.entries(US_REGIONS).map(([k, outline]) => [k, area(outline)]),
		) as Record<UsRegion, number>
		const all = Object.values(of).reduce((a, b) => a + b, 0)
		const share = (k: UsRegion) => Math.round((of[k] / all) * 100)
		// roughly 1.2, 0.9, 0.75 and 0.16 million square miles of the 48 states
		expect(share("West")).toBeGreaterThanOrEqual(38)
		expect(share("West")).toBeLessThanOrEqual(41)
		expect(share("South")).toBeGreaterThanOrEqual(28)
		expect(share("South")).toBeLessThanOrEqual(31)
		expect(share("Midwest")).toBeGreaterThanOrEqual(24)
		expect(share("Midwest")).toBeLessThanOrEqual(27)
		expect(share("Northeast")).toBeGreaterThanOrEqual(5)
		expect(share("Northeast")).toBeLessThanOrEqual(6)
	})
})
