/**
 * @playhouse/art: one shared set of simple, child-friendly pictures.
 *
 * Every picture is a list of primitives in a 100 x 100 box (y runs down, like SVG).
 * The printables package draws them into PDFs; the lessons app draws them as SVG.
 * Line-art mode (for colouring pages) turns every fill white, except "ink" details
 * such as eyes, and keeps the black outlines.
 */

export * from "./paint"
export * from "./prims"
export * from "./scenes"
export * from "./diagrams"
import { PALETTE, type Paint } from "./paint"
import { C, E, L, P, eye, regularPolygon, starPath, type Prim } from "./prims"
import { MORE_PICTURES_A, MORE_WORDS_A } from "./more-a"
import { MORE_PICTURES_B, MORE_WORDS_B } from "./more-b"
import { MORE_PICTURES_C, MORE_WORDS_C } from "./more-c"

const sunRays: Prim[] = Array.from({ length: 10 }, (_, i) => {
	const a = (i * Math.PI) / 5
	return L(
		50 + Math.cos(a) * 30,
		50 + Math.sin(a) * 30,
		50 + Math.cos(a) * 44,
		50 + Math.sin(a) * 44,
		"orange",
		5,
	)
})

const flowerPetals: Prim[] = Array.from({ length: 6 }, (_, i) => {
	const a = (i * Math.PI) / 3
	return C(50 + Math.cos(a) * 15, 38 + Math.sin(a) * 15, 10, "pink")
})

const wheel = (x: number, y: number): Prim[] => [C(x, y, 9, "ink"), C(x, y, 3.5, "gray", 2)]

const BASE_PICTURES = {
	apple: [
		P(
			"M50 30 C62 20 82 28 80 48 C79 66 66 82 50 76 C34 82 21 66 20 48 C18 28 38 20 50 30 Z",
			"red",
		),
		L(50, 30, 53, 14, "brown", 4),
		P("M53 22 C60 10 74 12 73 17 C67 24 60 26 53 22 Z", "green"),
	],
	ball: [
		C(50, 50, 38, "blue"),
		P("M50 12 C32 30 32 70 50 88", "none"),
		P("M50 12 C68 30 68 70 50 88", "none"),
		P("M12 50 C30 42 70 42 88 50", "none"),
		C(36, 32, 5, "white", 0.5),
	],
	cat: [
		P("M22 42 L26 14 L44 28 Z", "orange"),
		P("M78 42 L74 14 L56 28 Z", "orange"),
		C(50, 52, 32, "orange"),
		eye(38, 46),
		eye(62, 46),
		P("M46 56 L54 56 L50 61 Z", "pink", 2),
		P("M50 61 Q45 68 41 63 M50 61 Q55 68 59 63", "none", 2.5),
		L(10, 54, 34, 58, "ink", 2),
		L(10, 64, 34, 62, "ink", 2),
		L(90, 54, 66, 58, "ink", 2),
		L(90, 64, 66, 62, "ink", 2),
	],
	dog: [
		E(20, 50, 10, 22, "brown"),
		E(80, 50, 10, 22, "brown"),
		C(50, 50, 32, "tan"),
		eye(38, 42),
		eye(62, 42),
		E(50, 62, 15, 11, "white", 2.5),
		E(50, 57, 5.5, 4, "ink", 1),
		P("M43 66 Q50 72 57 66", "none", 2.5),
		E(50, 72, 3.5, 4, "pink", 1.5),
	],
	sun: [
		...sunRays,
		C(50, 50, 24, "yellow"),
		eye(42, 46, 2.5),
		eye(58, 46, 2.5),
		P("M40 56 Q50 66 60 56", "none", 2.5),
	],
	cloud: [
		P(
			"M22 68 L78 68 C92 68 92 46 78 46 C78 28 56 24 50 38 C44 28 26 30 28 46 C14 46 12 68 22 68 Z",
			"white",
		),
	],
	star: [P(starPath(50, 52, 42, 18), "yellow")],
	heart: [
		P(
			"M50 84 C20 62 10 42 24 28 C36 18 50 26 50 36 C50 26 64 18 76 28 C90 42 80 62 50 84 Z",
			"red",
		),
	],
	fish: [
		P("M68 50 L92 32 L92 68 Z", "blue"),
		E(44, 50, 30, 20, "blue"),
		eye(30, 46),
		P("M52 36 Q60 50 52 64", "none", 2.5),
	],
	car: [
		P("M8 68 L8 54 L24 52 L36 34 L64 34 L76 52 L92 54 L92 68 Z", "red"),
		P("M39 38 L48 38 L48 51 L30 51 Z", "sky", 2.5),
		P("M52 38 L62 38 L71 51 L52 51 Z", "sky", 2.5),
		...wheel(28, 70),
		...wheel(72, 70),
	],
	house: [
		P("M22 50 L78 50 L78 88 L22 88 Z", "yellow"),
		P("M12 52 L50 16 L88 52 Z", "red"),
		P("M43 88 L43 64 L57 64 L57 88 Z", "brown"),
		P("M63 58 L73 58 L73 68 L63 68 Z", "sky", 2.5),
		P("M27 58 L37 58 L37 68 L27 68 Z", "sky", 2.5),
	],
	flower: [
		L(50, 50, 50, 94, "green", 4),
		E(62, 76, 11, 5, "green", 2.5),
		...flowerPetals,
		C(50, 38, 9, "yellow"),
	],
	tree: [P("M43 92 L57 92 L57 58 L43 58 Z", "brown"), C(50, 38, 30, "green")],
	balloon: [
		E(50, 38, 26, 32, "blue"),
		P("M46 73 L54 73 L50 69 Z", "blue", 2),
		P("M50 73 Q58 81 47 87 Q40 92 52 98", "none", 2),
		E(40, 26, 4, 7, "white", 0.5),
	],
	banana: [
		P("M10 34 C18 82 84 82 92 38 C76 62 26 64 10 34 Z", "yellow"),
		L(92, 38, 95, 29, "brown", 4),
	],
	duck: [
		E(56, 64, 32, 20, "yellow"),
		C(34, 36, 16, "yellow"),
		P("M20 32 L5 38 L20 44 Z", "orange", 2.5),
		eye(31, 32, 2.5),
		P("M46 60 Q60 78 78 62", "none", 2.5),
	],
	teddy: [
		C(33, 20, 9, "brown"),
		C(67, 20, 9, "brown"),
		E(50, 72, 23, 22, "brown"),
		E(50, 74, 12, 13, "tan", 2),
		C(50, 36, 19, "brown"),
		E(50, 43, 9, 6.5, "tan", 2),
		C(50, 41, 2.6, "ink", 0.5),
		eye(43, 32, 2.2),
		eye(57, 32, 2.2),
	],
	cup: [P("M72 36 C92 36 92 68 70 68", "none", 5), P("M26 22 L74 22 L68 84 L32 84 Z", "green")],
	butterfly: [
		E(30, 38, 20, 18, "purple"),
		E(70, 38, 20, 18, "purple"),
		E(33, 66, 14, 13, "pink"),
		E(67, 66, 14, 13, "pink"),
		E(50, 52, 4, 28, "ink"),
		L(50, 26, 40, 10, "ink", 2.5),
		L(50, 26, 60, 10, "ink", 2.5),
	],
	strawberry: [
		P("M18 32 C14 62 40 90 50 92 C60 90 86 62 82 32 Z", "red"),
		P("M18 32 L34 22 L44 30 L50 14 L56 30 L66 22 L82 32 L50 40 Z", "green", 2.5),
		C(36, 50, 2, "yellow", 0.8),
		C(60, 50, 2, "yellow", 0.8),
		C(48, 64, 2, "yellow", 0.8),
		C(38, 72, 2, "yellow", 0.8),
		C(62, 70, 2, "yellow", 0.8),
		C(50, 82, 2, "yellow", 0.8),
	],
	egg: [E(50, 54, 27, 35, "white")],
	gift: [
		P("M18 44 L82 44 L82 88 L18 88 Z", "red"),
		P("M44 44 L56 44 L56 88 L44 88 Z", "yellow", 2.5),
		P("M14 32 L86 32 L86 44 L14 44 Z", "red"),
		P("M44 32 L56 32 L56 44 L44 44 Z", "yellow", 2.5),
		P("M50 32 C40 12 26 20 38 32 Z", "yellow", 2.5),
		P("M50 32 C60 12 74 20 62 32 Z", "yellow", 2.5),
	],
	ladybug: [
		L(44, 20, 36, 8, "ink", 2.5),
		L(56, 20, 64, 8, "ink", 2.5),
		C(50, 28, 13, "ink"),
		C(50, 58, 30, "red"),
		L(50, 30, 50, 88, "ink", 3),
		C(37, 50, 5, "ink", 0.5),
		C(63, 50, 5, "ink", 0.5),
		C(38, 70, 5, "ink", 0.5),
		C(62, 70, 5, "ink", 0.5),
	],
	jar: [
		P("M28 30 L72 30 L76 88 L24 88 Z", "purple"),
		P("M34 50 L66 50 L67 70 L33 70 Z", "white", 2.5),
		P("M30 16 L70 16 L70 30 L30 30 Z", "brown"),
	],
	kite: [
		P("M50 76 Q40 84 50 90 Q60 96 50 100", "none", 2),
		P("M50 6 L80 40 L50 76 L20 40 Z", "orange"),
		L(50, 6, 50, 76, "ink", 2.5),
		L(20, 40, 80, 40, "ink", 2.5),
	],
	leaf: [
		P("M14 84 C14 42 50 14 88 14 C86 56 58 86 14 84 Z", "green"),
		P("M14 84 L72 30", "none", 2.5),
	],
	moon: [P("M58 10 A40 40 0 1 0 90 66 A32 32 0 1 1 58 10 Z", "yellow")],
	nest: [
		E(34, 48, 10, 13, "sky"),
		E(52, 44, 10, 13, "sky"),
		E(70, 49, 10, 13, "sky"),
		P("M10 54 C12 88 88 88 90 54 Z", "brown"),
		P("M18 64 L82 64 M22 74 L78 74", "none", 2),
	],
	octopus: [
		P("M28 52 Q20 70 30 88", "none", 7, "purple"),
		P("M41 54 Q36 76 44 92", "none", 7, "purple"),
		P("M59 54 Q64 76 56 92", "none", 7, "purple"),
		P("M72 52 Q80 70 70 88", "none", 7, "purple"),
		P("M20 56 C18 12 82 12 80 56 Z", "purple"),
		C(40, 40, 7, "white", 2),
		C(60, 40, 7, "white", 2),
		eye(40, 41, 3),
		eye(60, 41, 3),
	],
	pig: [
		P("M24 32 L26 10 L44 24 Z", "pink"),
		P("M76 32 L74 10 L56 24 Z", "pink"),
		C(50, 52, 33, "pink"),
		E(50, 62, 14, 10, "darkpink"),
		E(45, 62, 2.5, 4, "ink", 0.5),
		E(55, 62, 2.5, 4, "ink", 0.5),
		eye(37, 44),
		eye(63, 44),
	],
	crown: [
		P("M14 76 L14 28 L32 52 L50 20 L68 52 L86 28 L86 76 Z", "yellow"),
		C(32, 66, 4.5, "red", 2),
		C(50, 66, 4.5, "blue", 2),
		C(68, 66, 4.5, "red", 2),
	],
	rainbow: [
		P("M8 80 A42 42 0 0 1 92 80 L82 80 A32 32 0 0 0 18 80 Z", "red"),
		P("M18 80 A32 32 0 0 1 82 80 L74 80 A24 24 0 0 0 26 80 Z", "yellow"),
		P("M26 80 A24 24 0 0 1 74 80 L66 80 A16 16 0 0 0 34 80 Z", "green"),
		P("M34 80 A16 16 0 0 1 66 80 L58 80 A8 8 0 0 0 42 80 Z", "blue"),
	],
	umbrella: [
		P("M50 52 L50 84 Q50 92 42 92 Q36 92 36 86", "none", 4),
		P("M8 52 C8 16 92 16 92 52 Q81 44 71 52 Q60 44 50 52 Q40 44 29 52 Q19 44 8 52 Z", "blue"),
	],
	van: [
		P("M8 72 L8 32 Q8 24 16 24 L68 24 L90 46 L92 72 Z", "green"),
		P("M70 30 L84 46 L70 46 Z", "sky", 2.5),
		P("M16 32 L36 32 L36 46 L16 46 Z", "sky", 2.5),
		P("M42 32 L62 32 L62 46 L42 46 Z", "sky", 2.5),
		...wheel(26, 74),
		...wheel(74, 74),
	],
	watermelon: [
		P("M8 36 A42 42 0 0 0 92 36 Z", "green"),
		P("M15 36 A35 35 0 0 0 85 36 Z", "red"),
		E(34, 48, 2, 3.5, "ink", 0.5),
		E(50, 56, 2, 3.5, "ink", 0.5),
		E(66, 48, 2, 3.5, "ink", 0.5),
		E(42, 62, 2, 3.5, "ink", 0.5),
		E(58, 62, 2, 3.5, "ink", 0.5),
	],
	box: [
		P("M14 40 L62 40 L62 88 L14 88 Z", "brown"),
		P("M14 40 L36 22 L86 22 L62 40 Z", "tan"),
		P("M62 40 L86 22 L86 70 L62 88 Z", "brown"),
		P("M30 40 L52 22", "none", 2.5),
	],
	yoyo: [
		L(50, 6, 50, 30, "ink", 2),
		C(50, 6, 4, "white", 2),
		C(50, 58, 30, "red"),
		C(50, 58, 11, "yellow"),
	],
	zigzag: [P("M8 70 L24 30 L40 70 L56 30 L72 70 L88 30", "none", 8, "purple")],
	hat: [
		P("M10 70 Q50 82 90 70 L90 78 Q50 90 10 78 Z", "blue"),
		P("M28 72 L32 30 Q50 22 68 30 L72 72 Q50 78 28 72 Z", "blue"),
		P("M30 58 L70 58 L71 68 Q50 72 29 68 Z", "red", 2.5),
	],
	bus: [
		P("M6 74 L6 24 Q6 18 12 18 L88 18 Q94 18 94 24 L94 74 Z", "yellow"),
		P("M12 26 L30 26 L30 44 L12 44 Z", "sky", 2.5),
		P("M36 26 L54 26 L54 44 L36 44 Z", "sky", 2.5),
		P("M60 26 L78 26 L78 44 L60 44 Z", "sky", 2.5),
		P("M82 26 L90 26 L90 60 L82 60 Z", "sky", 2.5),
		L(6, 54, 78, 54, "ink", 2.5),
		...wheel(24, 76),
		...wheel(76, 76),
	],
	bed: [
		P("M10 30 L18 30 L18 84 L10 84 Z", "brown"),
		P("M18 56 L90 56 L90 76 L18 76 Z", "blue"),
		E(32, 50, 12, 7, "white", 2.5),
		P("M18 76 L90 76 L90 84 L18 84 Z", "brown"),
		L(86, 84, 86, 92, "ink", 4),
		L(14, 84, 14, 92, "ink", 4),
	],
	goat: [
		P("M36 26 L30 8 L42 22 Z", "gray"),
		P("M64 26 L70 8 L58 22 Z", "gray"),
		E(50, 46, 24, 28, "white"),
		E(22, 36, 10, 5, "white"),
		E(78, 36, 10, 5, "white"),
		eye(41, 40),
		eye(59, 40),
		E(50, 60, 4, 3, "ink", 0.5),
		P("M46 74 L50 92 L54 74 Z", "white", 2.5),
	],
	igloo: [
		P("M8 82 A42 42 0 0 1 92 82 Z", "white"),
		P("M38 82 L38 66 A12 12 0 0 1 62 66 L62 82 Z", "sky"),
		P("M14 66 L86 66 M24 52 L76 52 M36 40 L64 40", "none", 2),
	],
	queen: [
		P("M20 50 L20 24 L34 38 L50 16 L66 38 L80 24 L80 50 Z", "yellow"),
		C(50, 66, 20, "tan"),
		eye(43, 64, 2.4),
		eye(57, 64, 2.4),
		P("M44 72 Q50 77 56 72", "none", 2.5),
	],
	web: [
		P("M50 8 L50 92 M8 50 L92 50 M20 20 L80 80 M80 20 L20 80", "none", 2),
		P(regularPolygon(50, 50, 14, 8), "none", 2),
		P(regularPolygon(50, 50, 28, 8), "none", 2),
		P(regularPolygon(50, 50, 40, 8), "none", 2),
	],
	fox: [
		P("M20 40 L24 10 L42 26 Z", "orange"),
		P("M80 40 L76 10 L58 26 Z", "orange"),
		P("M18 36 Q50 20 82 36 Q80 64 50 86 Q20 64 18 36 Z", "orange"),
		P("M30 56 Q50 60 70 56 Q62 76 50 86 Q38 76 30 56 Z", "white", 2.5),
		eye(38, 46),
		eye(62, 46),
		C(50, 82, 4, "ink", 0.5),
	],
	bat: [
		P(
			"M50 40 C40 30 28 26 6 34 C14 42 14 52 12 60 C22 54 30 56 36 62 C40 54 46 52 50 56 C54 52 60 54 64 62 C70 56 78 54 88 60 C86 52 86 42 94 34 C72 26 60 30 50 40 Z",
			"purple",
		),
		eye(46, 46, 1.8),
		eye(54, 46, 1.8),
	],
	pen: [P("M20 84 L28 64 L76 16 L84 24 L36 72 Z", "blue"), P("M20 84 L28 64 L36 72 Z", "tan", 2.5)],
	mop: [
		L(60, 8, 44, 64, "brown", 6),
		P("M26 62 L62 62 L66 90 L22 90 Z", "white"),
		P("M30 70 L28 90 M40 70 L40 90 M50 70 L52 90 M60 70 L62 90", "none", 2),
	],
	rug: [
		P("M14 30 L86 30 L86 74 L14 74 Z", "red"),
		P("M22 38 L78 38 L78 66 L22 66 Z", "yellow", 2.5),
		P(
			"M14 34 L6 34 M14 44 L6 44 M14 54 L6 54 M14 64 L6 64 M86 34 L94 34 M86 44 L94 44 M86 54 L94 54 M86 64 L94 64",
			"none",
			2,
		),
	],
	pot: [
		P("M18 40 L82 40 L76 84 L24 84 Z", "gray"),
		P("M10 40 L90 40", "none", 5),
		P("M18 46 L6 46 M82 46 L94 46", "none", 5),
	],
	bib: [
		P("M30 20 A20 18 0 0 0 70 20 L82 60 A32 32 0 0 1 18 60 Z", "sky"),
		C(50, 58, 8, "yellow", 2),
	],
	lid: [P("M12 62 Q50 30 88 62 Z", "gray"), C(50, 38, 6, "ink"), L(10, 62, 90, 62, "ink", 4)],
	pin: [C(50, 30, 16, "red"), L(50, 46, 50, 92, "gray", 4)],
	net: [
		L(84, 92, 62, 54, "brown", 6),
		E(42, 36, 30, 22, "none"),
		P("M14 36 L70 36 M24 22 L60 50 M24 50 L60 22 M42 14 L42 58", "none", 1.5),
	],
	sock: [
		P("M34 10 L60 10 L60 60 L82 70 Q92 82 80 90 L44 88 Q30 86 34 70 Z", "green"),
		P("M34 22 L60 22", "none", 3),
	],
	cake: [
		P("M18 52 L82 52 L82 88 L18 88 Z", "pink"),
		P("M18 52 Q26 62 34 52 Q42 62 50 52 Q58 62 66 52 Q74 62 82 52", "none", 2.5),
		P("M47 52 L47 30 L53 30 L53 52 Z", "sky", 2),
		P("M50 28 Q44 20 50 12 Q56 20 50 28 Z", "orange", 2),
	],
	frog: [
		E(50, 60, 34, 24, "green"),
		C(34, 34, 11, "green"),
		C(66, 34, 11, "green"),
		C(34, 34, 5, "white", 2),
		C(66, 34, 5, "white", 2),
		eye(34, 34, 2.4),
		eye(66, 34, 2.4),
		P("M34 64 Q50 76 66 64", "none", 3),
	],
	snake: [
		P("M10 70 Q24 46 38 70 Q52 94 66 70 Q78 50 88 60", "none", 10, "green"),
		C(88, 60, 7, "green"),
		eye(90, 58, 1.6),
	],
	bee: [
		E(36, 32, 14, 10, "sky"),
		E(60, 30, 14, 10, "sky"),
		E(50, 58, 30, 20, "yellow"),
		P("M40 40 L40 76 M54 38 L54 78", "none", 6),
		eye(28, 54, 2.6),
		P("M80 58 L92 58", "none", 3),
	],
} satisfies Record<string, Prim[]>

export const PICTURES = {
	...BASE_PICTURES,
	...MORE_PICTURES_A,
	...MORE_PICTURES_B,
	...MORE_PICTURES_C,
}

export type PictureName = keyof typeof PICTURES
export const PICTURE_NAMES = Object.keys(PICTURES) as PictureName[]

/** The spoken word and facts about each picture, for sounds, rhymes and syllables. */
export const WORDS: Record<PictureName, { word: string; syllables: number }> = {
	apple: { word: "apple", syllables: 2 },
	ball: { word: "ball", syllables: 1 },
	cat: { word: "cat", syllables: 1 },
	dog: { word: "dog", syllables: 1 },
	sun: { word: "sun", syllables: 1 },
	cloud: { word: "cloud", syllables: 1 },
	star: { word: "star", syllables: 1 },
	heart: { word: "heart", syllables: 1 },
	fish: { word: "fish", syllables: 1 },
	car: { word: "car", syllables: 1 },
	house: { word: "house", syllables: 1 },
	flower: { word: "flower", syllables: 2 },
	tree: { word: "tree", syllables: 1 },
	balloon: { word: "balloon", syllables: 2 },
	banana: { word: "banana", syllables: 3 },
	duck: { word: "duck", syllables: 1 },
	teddy: { word: "teddy bear", syllables: 3 },
	cup: { word: "cup", syllables: 1 },
	butterfly: { word: "butterfly", syllables: 3 },
	strawberry: { word: "strawberry", syllables: 3 },
	egg: { word: "egg", syllables: 1 },
	gift: { word: "gift", syllables: 1 },
	ladybug: { word: "ladybug", syllables: 3 },
	jar: { word: "jar", syllables: 1 },
	kite: { word: "kite", syllables: 1 },
	leaf: { word: "leaf", syllables: 1 },
	moon: { word: "moon", syllables: 1 },
	nest: { word: "nest", syllables: 1 },
	octopus: { word: "octopus", syllables: 3 },
	pig: { word: "pig", syllables: 1 },
	crown: { word: "crown", syllables: 1 },
	rainbow: { word: "rainbow", syllables: 2 },
	umbrella: { word: "umbrella", syllables: 3 },
	van: { word: "van", syllables: 1 },
	watermelon: { word: "watermelon", syllables: 4 },
	box: { word: "box", syllables: 1 },
	yoyo: { word: "yo-yo", syllables: 2 },
	zigzag: { word: "zigzag", syllables: 2 },
	hat: { word: "hat", syllables: 1 },
	bus: { word: "bus", syllables: 1 },
	bed: { word: "bed", syllables: 1 },
	goat: { word: "goat", syllables: 1 },
	igloo: { word: "igloo", syllables: 2 },
	queen: { word: "queen", syllables: 1 },
	web: { word: "web", syllables: 1 },
	fox: { word: "fox", syllables: 1 },
	bat: { word: "bat", syllables: 1 },
	pen: { word: "pen", syllables: 1 },
	mop: { word: "mop", syllables: 1 },
	rug: { word: "rug", syllables: 1 },
	pot: { word: "pot", syllables: 1 },
	bib: { word: "bib", syllables: 1 },
	lid: { word: "lid", syllables: 1 },
	pin: { word: "pin", syllables: 1 },
	net: { word: "net", syllables: 1 },
	sock: { word: "sock", syllables: 1 },
	cake: { word: "cake", syllables: 1 },
	frog: { word: "frog", syllables: 1 },
	snake: { word: "snake", syllables: 1 },
	bee: { word: "bee", syllables: 1 },
	...MORE_WORDS_A,
	...MORE_WORDS_B,
	...MORE_WORDS_C,
}

/** A picture whose word starts with each letter's most common sound (x uses "box", which ends in /ks/). */
export const LETTER_PICTURES: Record<string, PictureName> = {
	a: "apple",
	b: "ball",
	c: "cat",
	d: "dog",
	e: "egg",
	f: "fish",
	g: "goat",
	h: "house",
	i: "igloo",
	j: "jar",
	k: "kite",
	l: "leaf",
	m: "moon",
	n: "nest",
	o: "octopus",
	p: "pig",
	q: "queen",
	r: "rainbow",
	s: "sun",
	t: "tree",
	u: "umbrella",
	v: "van",
	w: "web",
	x: "box",
	y: "yoyo",
	z: "zigzag",
}

/** Rhyming picture pairs. */
export const RHYME_PAIRS: [PictureName, PictureName][] = [
	["cat", "hat"],
	["cat", "bat"],
	["hat", "bat"],
	["dog", "frog"],
	["bee", "tree"],
	["cake", "snake"],
	["box", "fox"],
	["star", "car"],
	["star", "jar"],
	["car", "jar"],
	["moon", "balloon"],
]

/** Picture words that are consonant-vowel-consonant, for blending and building. */
export const CVC_PICTURES: PictureName[] = (Object.keys(WORDS) as PictureName[]).filter((p) =>
	/^[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvwxyz]$/.test(WORDS[p].word),
)

// ------------------------------------------------------------------ shapes and faces
/** Every shape there is a drawing for. */
export const SHAPE_NAMES = [
	"circle",
	"square",
	"triangle",
	"rectangle",
	"oval",
	"star",
	"heart",
	"diamond",
	"hexagon",
	"sphere",
	"cube",
	"cylinder",
	"cone",
	"trapezoid",
	"rhombus",
	"rectangular-prism",
] as const
export type ShapeName = (typeof SHAPE_NAMES)[number]

export function shapeArt(shape: ShapeName, fill: Paint = "blue"): Prim[] {
	switch (shape) {
		case "circle":
			return [C(50, 50, 38, fill)]
		case "square":
			return [P("M14 14 L86 14 L86 86 L14 86 Z", fill)]
		case "triangle":
			return [P("M50 10 L90 86 L10 86 Z", fill)]
		case "rectangle":
			return [P("M6 26 L94 26 L94 74 L6 74 Z", fill)]
		case "oval":
			return [E(50, 50, 42, 28, fill)]
		case "star":
			return [P(starPath(50, 52, 44, 19), fill)]
		case "heart":
			return [
				P(
					"M50 86 C18 62 8 42 22 26 C36 14 50 24 50 36 C50 24 64 14 78 26 C92 42 82 62 50 86 Z",
					fill,
				),
			]
		case "diamond":
			return [P("M50 6 L84 50 L50 94 L16 50 Z", fill)]
		case "hexagon":
			return [P(regularPolygon(50, 50, 42, 6, 0), fill)]
		case "sphere":
			return [
				C(50, 50, 40, fill),
				P("M10 50 A40 12 0 0 0 90 50", "none", 2),
				E(36, 34, 8, 5, "white", 0.5),
			]
		case "cube":
			return [
				P("M14 34 L62 34 L62 86 L14 86 Z", fill),
				P("M14 34 L38 14 L86 14 L62 34 Z", "white"),
				P("M62 34 L86 14 L86 66 L62 86 Z", fill),
			]
		case "trapezoid":
			return [P("M28 24 L72 24 L94 78 L6 78 Z", fill)]
		case "rhombus":
			// four sides of 60, leaning, so it isn't taken for a square on its corner
			return [P("M35 24 L95 24 L65 76 L5 76 Z", fill)]
		case "rectangular-prism":
			return [
				P("M5 42 L73 42 L73 82 L5 82 Z", fill),
				P("M5 42 L27 20 L95 20 L73 42 Z", "white"),
				P("M73 42 L95 20 L95 60 L73 82 Z", fill),
			]
		case "cylinder":
			return [P("M20 22 L20 78 A30 10 0 0 0 80 78 L80 22 Z", fill), E(50, 22, 30, 10, "white")]
		case "cone":
			return [
				P("M50 8 L82 78 A32 10 0 0 1 18 78 Z", fill),
				P("M18 78 A32 10 0 0 0 82 78", "none", 2),
			]
	}
}

export type MoodName = "happy" | "sad" | "angry" | "scared" | "calm" | "surprised"
const MOOD_FILL: Record<MoodName, Paint> = {
	happy: "yellow",
	sad: "sky",
	angry: "red",
	scared: "purple",
	calm: "lightgreen",
	surprised: "orange",
}

export function faceArt(mood: MoodName): Prim[] {
	const base: Prim[] = [C(50, 50, 42, MOOD_FILL[mood])]
	const eyesDot = [eye(36, 42, 4), eye(64, 42, 4)]
	const eyesWide = [
		C(36, 42, 8, "white", 3),
		C(64, 42, 8, "white", 3),
		eye(36, 42, 3.5),
		eye(64, 42, 3.5),
	]
	switch (mood) {
		case "happy":
			return [...base, ...eyesDot, P("M30 60 Q50 80 70 60", "none", 4)]
		case "sad":
			return [
				...base,
				...eyesDot,
				P("M30 30 L42 26 M70 30 L58 26", "none", 3.5),
				P("M32 72 Q50 58 68 72", "none", 4),
				E(68, 54, 3, 5, "blue", 1.5),
			]
		case "angry":
			return [
				...base,
				...eyesDot,
				P("M26 28 L44 36 M74 28 L56 36", "none", 5),
				P("M34 72 Q50 62 66 72", "none", 4),
			]
		case "scared":
			return [
				...base,
				...eyesWide,
				P("M32 70 L38 66 L44 70 L50 66 L56 70 L62 66 L68 70", "none", 3.5),
			]
		case "calm":
			return [
				...base,
				P("M28 44 Q36 50 44 44 M56 44 Q64 50 72 44", "none", 3.5),
				P("M38 64 Q50 72 62 64", "none", 3.5),
			]
		case "surprised":
			return [...base, ...eyesWide, E(50, 68, 7, 9, "ink", 3)]
	}
}

// ------------------------------------------------------------------ rendering helpers
/** Swap fills to white for colouring pages; keep ink details and outlines. */
export function toLineArt(prims: Prim[]): Prim[] {
	return prims.map((p) => {
		if (p.t === "line") return { ...p, stroke: "ink" }
		const fill = p.fill === "ink" || p.fill === "none" ? p.fill : "white"
		const stroke = p.stroke && p.stroke !== "none" ? "ink" : p.stroke
		return { ...p, fill, stroke } as Prim
	})
}

export function paint(p: Paint): string {
	return p === "none" ? "none" : PALETTE[p]
}

/** An SVG fragment (no <svg> wrapper) for a 100 x 100 viewBox. */
export function toSvgElements(prims: Prim[]): string {
	return prims
		.map((p) => {
			const sw = p.sw ?? 3
			if (p.t === "line")
				return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${paint(p.stroke ?? "ink")}" stroke-width="${sw}" stroke-linecap="round"/>`
			const stroke = paint(p.stroke ?? "ink")
			const common = `fill="${paint(p.fill)}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"`
			if (p.t === "circle") return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" ${common}/>`
			if (p.t === "ellipse")
				return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" ${common}/>`
			const see = p.opacity === undefined ? "" : ` fill-opacity="${p.opacity}"`
			return `<path d="${p.d}" ${common}${see}/>`
		})
		.join("")
}

export function toSvg(prims: Prim[], size = 100): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${toSvgElements(prims)}</svg>`
}

export function picture(name: PictureName, opts: { lineArt?: boolean | undefined } = {}): Prim[] {
	const prims = PICTURES[name] as Prim[]
	return opts.lineArt ? toLineArt(prims) : prims
}
