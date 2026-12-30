import {
	CVC_PICTURES,
	LETTER_PICTURES,
	RHYME_PAIRS,
	WORDS,
	type MoodName,
	type Paint,
	type PictureName,
	type ShapeName,
} from "@playhouse/art"
import { cycle, distinct, makeRng, nearNumbers, pick, randInt, shuffle, type Rng } from "./rng"
import { gradeRounds, isGradeSpec, isMoving, type GameSpec } from "./gradegames"
import {
	ALPHABET,
	COMMON_SIGHT_WORDS,
	CVC_WORDS,
	LETTER_NAMES,
	LETTER_SOUNDS,
	keyword,
	keywordPicture,
	letterKey,
	pictureForWord,
	sayLetterSound,
	soundOut,
} from "./phonics"
import { plural } from "../course/plural"
import type { Choice, GenOptions, Pace, Round, Visual } from "./types"

export { nearNumbers } from "./rng"
export { plural }

export function roundCount(pace: Pace): number {
	return pace === "gentle" ? 5 : pace === "steady" ? 6 : 8
}

export function choiceCount(pace: Pace): number {
	return pace === "stretch" ? 4 : 3
}

const COUNTING_PICTURES: PictureName[] = [
	"apple",
	"ball",
	"star",
	"fish",
	"duck",
	"heart",
	"flower",
	"strawberry",
	"balloon",
	"car",
	"teddy",
	"butterfly",
	"ladybug",
]
const FILLS: Paint[] = ["red", "blue", "yellow", "green", "orange", "purple"]
const BASIC_SHAPES: ShapeName[] = [
	"circle",
	"square",
	"triangle",
	"rectangle",
	"oval",
	"star",
	"heart",
	"diamond",
]

const SHAPE_HINTS: Partial<Record<ShapeName, string>> = {
	sphere: "round like a ball",
	cube: "like a block",
	cylinder: "like a can",
	cone: "like an ice cream cone",
	hexagon: "it has six sides",
	diamond: "like a kite",
	oval: "like an egg",
}

const MOOD_SCENES: Record<MoodName, { scene: string; help: string }> = {
	happy: {
		scene: "You get to play at the park with a friend.",
		help: "Happy feelings make us want to smile and share.",
	},
	sad: {
		scene: "Your ice cream falls on the ground.",
		help: "It's okay to feel sad. A hug or a cuddle can help.",
	},
	angry: {
		scene: "Someone knocks down the tower you built.",
		help: "When we feel angry we can take a big belly breath.",
	},
	scared: {
		scene: "You hear a loud thunder boom at night.",
		help: "When we feel scared we can hold a grown-up's hand.",
	},
	calm: {
		scene: "You are snuggled up for a bedtime story.",
		help: "Calm feels slow and quiet, like smelling a flower.",
	},
	surprised: {
		scene: "You open a box and there's a puppy inside!",
		help: "Surprised is when something happens that we didn't expect.",
	},
}

// ------------------------------------------------------------------ helpers
function numChoice(n: number): Choice {
	return { id: `n${n}`, visual: { t: "text", text: String(n), size: "big" }, label: String(n) }
}

function numberChoices(rng: Rng, answer: number, k: number, min: number, max: number): Choice[] {
	return shuffle(rng, [answer, ...nearNumbers(rng, answer, k - 1, min, max)]).map(numChoice)
}

function letterDisplay(l: string, kase: "upper" | "lower"): string {
	return kase === "upper" ? l.toUpperCase() : l.toLowerCase()
}

function letterChoice(l: string, kase: "upper" | "lower"): Choice {
	const text = letterDisplay(l, kase)
	return {
		id: `l${text}`,
		visual: { t: "text", text, size: "huge" },
		label: `${kase === "upper" ? "big" : "little"} ${LETTER_NAMES[letterKey(l)]}`,
	}
}

function cleanLetters(letters: readonly string[]): string[] {
	const out = [...new Set(letters.map(letterKey).filter((l) => ALPHABET.includes(l)))]
	return out.length ? out : ["a"]
}

function picChoice(p: PictureName): Choice {
	return { id: `p${p}`, visual: { t: "pic", name: p }, label: WORDS[p].word }
}

// Several drawings share a spoken name, such as the red and yellow bowls.
function onePerWord(pictures: readonly PictureName[]): PictureName[] {
	return [...new Map(pictures.map((pic) => [WORDS[pic].word, pic])).values()]
}
const rhymePictures = onePerWord(
	(Object.keys(WORDS) as PictureName[]).filter((p) => WORDS[p].syllables === 1),
)
const blendPictures = onePerWord(CVC_PICTURES)

const SAME_SOUND: string[][] = [["c", "k", "q"], ["x"]]
function soundClash(a: string, b: string): boolean {
	return a === b || SAME_SOUND.some((g) => g.includes(a) && g.includes(b))
}

// A three-year-old hears the word, so tea and key are both valid answers for bee.
// Keep every member of the cue's sound family out of the wrong choices.
const RHYME_FAMILIES = [
	["cat", "hat", "bat", "rat"],
	["dog", "frog", "log"],
	["tree", "bee", "key", "tea"],
	["cake", "snake", "lake", "rake"],
	["box", "fox", "ox"],
	["star", "car", "jar"],
	["moon", "balloon", "spoon"],
]
function rhymes(a: PictureName, b: PictureName): boolean {
	const first = WORDS[a].word
	const other = WORDS[b].word
	return (
		first.slice(-2) === other.slice(-2) ||
		RHYME_FAMILIES.some((family) => family.includes(first) && family.includes(other))
	)
}

// ------------------------------------------------------------------ generators
export function generateRounds(spec: GameSpec, opts: GenOptions): Round[] {
	const n = roundCount(opts.pace)
	const k = choiceCount(opts.pace)
	if (isGradeSpec(spec)) return gradeRounds(spec, opts, n, k)
	// a moving game has no rounds of its own to tap: src/play has its engine
	if (isMoving(spec)) return []
	const rng = makeRng(opts.seed)

	switch (spec.kind) {
		case "letter-intro": {
			const l = letterKey(spec.letter)
			const U = l.toUpperCase()
			const shown = spec.case === "both" ? `${U}${l}` : spec.case === "upper" ? U : l
			const intro: Round = {
				prompt: `This is ${spec.case === "both" ? `big ${U} and little ${l}` : shown}. Tap it!`,
				say: `This is the letter ${LETTER_NAMES[l]}. ${sayLetterSound(l)} Tap the ${LETTER_NAMES[l]}!`,
				stimulus: { t: "pic", name: keywordPicture(l) },
				choices: [
					{
						id: "intro",
						visual: { t: "text", text: spec.case === "both" ? `${U} ${l}` : shown, size: "huge" },
						label: LETTER_NAMES[l] ?? U,
					},
				],
				answer: "intro",
				echo: sayLetterSound(l),
			}
			const rounds: Round[] = [intro]
			for (let i = 1; i < n; i++) {
				const kase: "upper" | "lower" =
					spec.case === "both" ? (i % 2 ? "upper" : "lower") : spec.case
				const others = distinct(rng, ALPHABET, k - 1, [l])
				const choices = shuffle(rng, [l, ...others]).map((x) => letterChoice(x, kase))
				rounds.push({
					prompt: `Find ${kase === "upper" ? "big" : "little"} ${letterDisplay(l, kase)}!`,
					say: `Can you find ${kase === "upper" ? "big" : "little"} ${LETTER_NAMES[l]}?`,
					choices,
					answer: letterChoice(l, kase).id,
					echo: sayLetterSound(l),
				})
			}
			return rounds
		}

		case "find-letter": {
			const letters = cleanLetters(spec.letters)
			return cycle(rng, letters, n).map((l) => {
				const others = distinct(rng, ALPHABET, k - 1, [l])
				const choices = shuffle(rng, [l, ...others]).map((x) => letterChoice(x, spec.case))
				return {
					prompt: `Find ${letterDisplay(l, spec.case)}!`,
					say: `Find the letter ${LETTER_NAMES[l]}.`,
					choices,
					answer: letterChoice(l, spec.case).id,
					echo: `${LETTER_NAMES[l]}!`,
				}
			})
		}

		case "letter-sound": {
			const letters = cleanLetters(spec.letters)
			return cycle(rng, letters, n).map((l) => {
				const local = letters.filter((x) => !soundClash(x, l))
				const others = distinct(
					rng,
					local.length >= k - 1 ? local : ALPHABET.filter((x) => !soundClash(x, l)),
					k - 1,
					[l],
				)
				return {
					prompt: `Which letter says "${LETTER_SOUNDS[l]}" as in ${keyword(l)}?`,
					say: `Which letter says ${LETTER_SOUNDS[l]}, like at the start of ${keyword(l)}?`,
					stimulus: { t: "pic", name: keywordPicture(l) },
					choices: shuffle(rng, [l, ...others]).map((x) => letterChoice(x, "lower")),
					answer: letterChoice(l, "lower").id,
					echo: sayLetterSound(l),
				}
			})
		}

		case "count": {
			const max = Math.max(1, Math.min(20, spec.max + (opts.pace === "stretch" ? 2 : 0)))
			const low = opts.pace === "gentle" ? 1 : Math.max(1, Math.floor(max / 3))
			const pics = spec.picture ? [spec.picture] : COUNTING_PICTURES
			const targets = cycle(
				rng,
				Array.from({ length: max - low + 1 }, (_, i) => low + i),
				n,
			)
			// Quick checks use the first three rounds. Include an empty set in
			// that sample when the lesson explicitly teaches zero.
			if (spec.includeZero) targets[randInt(rng, 0, 2)] = 0
			return targets.map((count) => {
				const pic = pick(rng, pics)
				const word = WORDS[pic].word
				return {
					prompt:
						count === 0
							? `The basket is empty. How many ${plural(word)} are in it?`
							: `How many ${plural(word)}? Tap each one to count.`,
					stimulus: { t: "group", pic, n: count },
					countable: count > 0,
					choices: numberChoices(rng, count, k, spec.includeZero || max === 1 ? 0 : 1, max),
					answer: `n${count}`,
					echo: `${count} ${plural(word, count)}!`,
				}
			})
		}

		case "subitize": {
			const max = Math.max(1, Math.min(10, spec.max))
			return cycle(
				rng,
				Array.from({ length: max }, (_, i) => i + 1),
				n,
			).map((count) => ({
				prompt: "How many dots? Look quickly, no counting!",
				stimulus: { t: "dots", n: count },
				choices: numberChoices(rng, count, k, max === 1 ? 0 : 1, max),
				answer: `n${count}`,
				echo: `${count}!`,
			}))
		}

		case "number-order": {
			const max = Math.max(3, Math.min(100, spec.max))
			const rounds: Round[] = []
			for (let i = 0; i < n; i++) {
				const start = randInt(rng, 1, max - 2)
				const seq = [start, start + 1, start + 2]
				const hole = opts.pace === "gentle" ? 2 : randInt(rng, 1, 2)
				const answer = seq[hole] as number
				rounds.push({
					prompt: hole === 2 ? "What number comes next?" : "What number is missing?",
					say:
						hole === 2
							? `${seq[0]}, ${seq[1]}... what comes next?`
							: `${seq[0]}, something, ${seq[2]}. What number is missing?`,
					stimulus: {
						t: "row",
						items: seq.map((x, j) =>
							j === hole ? { t: "blank" } : { t: "text", text: String(x), size: "big" },
						),
					},
					choices: numberChoices(rng, answer, k, 1, max),
					answer: `n${answer}`,
					echo: seq.join(", "),
				})
			}
			return rounds
		}

		case "find-color": {
			const colors = [...new Set(spec.colors)] as Paint[]
			const pool = [...new Set<Paint>([...colors, ...FILLS])]
			return cycle(rng, colors.length ? colors : FILLS, n).map((color) => {
				const shape = pick(rng, ["circle", "star", "heart"] as ShapeName[])
				const others = distinct(rng, pool, k - 1, [color])
				const choices = shuffle(rng, [color, ...others]).map((c) => ({
					id: `c${c}`,
					visual: { t: "shape", shape, fill: c } as Visual,
					label: `${c} ${shape}`,
				}))
				return {
					prompt: `Find ${color}!`,
					say: `Can you find the ${color} one?`,
					choices,
					answer: `c${color}`,
					echo: `${color}!`,
				}
			})
		}

		case "find-shape": {
			const shapes = [...new Set(spec.shapes)] as ShapeName[]
			const pool = [...new Set<ShapeName>([...shapes, ...BASIC_SHAPES])]
			return cycle(rng, shapes.length ? shapes : BASIC_SHAPES, n).map((shape) => {
				const others = distinct(rng, pool, k - 1, [shape])
				const choices = shuffle(rng, [shape, ...others]).map((s) => ({
					id: `s${s}`,
					visual: {
						t: "shape",
						shape: s,
						fill: pick(rng, FILLS),
						scale: 0.7 + rng() * 0.3,
					} as Visual,
					label: s,
				}))
				const hint = SHAPE_HINTS[shape]
				return {
					prompt: `Find the ${shape}!`,
					say: `Find the ${shape}${hint ? `. It's ${hint}` : ""}.`,
					choices,
					answer: `s${shape}`,
					echo: `That's a ${shape}!`,
				}
			})
		}

		case "big-small": {
			const sizes =
				opts.pace === "stretch"
					? [
							{ id: "big", scale: 1, word: "biggest" },
							{ id: "medium", scale: 0.68, word: "middle" },
							{ id: "small", scale: 0.4, word: "smallest" },
						]
					: [
							{ id: "big", scale: 1, word: "big" },
							{ id: "small", scale: 0.45, word: "small" },
						]
			return Array.from({ length: n }, (_, i) => {
				const pic = pick(rng, COUNTING_PICTURES)
				const target = sizes.filter((s) => s.id !== "medium")[i % 2] ?? sizes[0]!
				return {
					prompt: `Tap the ${target.word} ${WORDS[pic].word}!`,
					choices: shuffle(rng, sizes).map((s) => ({
						id: s.id,
						visual: { t: "pic", name: pic, scale: s.scale } as Visual,
						label: `${s.word} ${WORDS[pic].word}`,
					})),
					answer: target.id,
					echo: `That's the ${target.word} one!`,
				}
			})
		}

		case "feelings": {
			const moods = [...new Set(spec.moods)]
			const allMoods = Object.keys(MOOD_SCENES) as MoodName[]
			const list = moods.length ? moods : allMoods
			return cycle(rng, list, n).map((mood, i) => {
				const others = distinct(rng, [...list, ...allMoods], k - 1, [mood])
				const choices = shuffle(rng, [mood, ...others]).map((m) => ({
					id: `f${m}`,
					visual: { t: "face", mood: m } as Visual,
					label: m,
				}))
				if (i % 2 === 1) {
					const s = MOOD_SCENES[mood]
					return {
						prompt: `${s.scene} How might you feel?`,
						choices,
						answer: `f${mood}`,
						echo: `You might feel ${mood}. ${s.help}`,
					}
				}
				return {
					prompt: `Which face looks ${mood}?`,
					choices,
					answer: `f${mood}`,
					echo: `${mood}! ${MOOD_SCENES[mood].help}`,
				}
			})
		}

		case "pattern": {
			const template = spec.pattern.split("")
			const unitKeys = [...new Set(template)]
			return Array.from({ length: n }, () => {
				const mode = randInt(rng, 0, 2)
				let units: { id: string; visual: Visual; label: string }[]
				if (mode === 0) {
					const fills = distinct(rng, FILLS, unitKeys.length + 1)
					const shape = pick(rng, ["circle", "square", "star"] as ShapeName[])
					units = fills.map((f) => ({
						id: `u${f}`,
						visual: { t: "shape", shape, fill: f, scale: 0.8 },
						label: `${f} ${shape}`,
					}))
				} else if (mode === 1) {
					const shapes = distinct(
						rng,
						["circle", "square", "triangle", "star", "heart"] as ShapeName[],
						unitKeys.length + 1,
					)
					const fill = pick(rng, FILLS)
					units = shapes.map((s) => ({
						id: `u${s}`,
						visual: { t: "shape", shape: s, fill, scale: 0.8 },
						label: s,
					}))
				} else {
					const pics = distinct(
						rng,
						[
							"apple",
							"banana",
							"strawberry",
							"star",
							"heart",
							"fish",
							"duck",
							"ball",
						] as PictureName[],
						unitKeys.length + 1,
					)
					units = pics.map((p) => ({
						id: `u${p}`,
						visual: { t: "pic", name: p, scale: 0.85 },
						label: WORDS[p].word,
					}))
				}
				const unitFor = (key: string) => units[unitKeys.indexOf(key)]!
				const len = template.length * 2 + randInt(rng, 1, template.length)
				const seq = Array.from({ length: len }, (_, j) => unitFor(template[j % template.length]!))
				const answer = seq[seq.length - 1]!
				const shown = seq.slice(0, -1)
				const options = opts.pace === "stretch" ? units : units.slice(0, unitKeys.length)
				const choices = shuffle(rng, options.length >= 2 ? options : units)
				return {
					prompt: "What comes next in the pattern?",
					say: `Say the pattern with me: ${shown.map((u) => u.label).join(", ")}... What comes next?`,
					stimulus: { t: "row", items: [...shown.map((u) => u.visual), { t: "blank" }] },
					choices,
					answer: answer.id,
					echo: `${answer.label}! You finished the pattern.`,
				}
			})
		}

		case "rhyme": {
			const pairs = (spec.pairs.length ? spec.pairs : RHYME_PAIRS).filter(
				([a, b]) => a in WORDS && b in WORDS,
			)
			const usable = pairs.length ? pairs : RHYME_PAIRS
			const pool = rhymePictures
			return cycle(rng, usable, n).map(([a, b]) => {
				const flip = rng() < 0.5
				const [cue, ans] = flip ? [b, a] : [a, b]
				const others = distinct(
					rng,
					pool.filter((p) => !rhymes(p, cue) && p !== cue),
					k - 1,
					[ans],
				)
				return {
					prompt: `What rhymes with ${WORDS[cue].word}?`,
					say: `${WORDS[cue].word}. What rhymes with ${WORDS[cue].word}?`,
					stimulus: { t: "pic", name: cue },
					choices: shuffle(rng, [ans, ...others]).map(picChoice),
					answer: `p${ans}`,
					echo: `${WORDS[cue].word}, ${WORDS[ans].word}. They rhyme!`,
				}
			})
		}

		case "syllables": {
			const pics = spec.pictures.filter((p) => p in WORDS)
			const list = pics.length
				? pics
				: (["cat", "apple", "banana", "butterfly", "rainbow", "dog", "watermelon"] as PictureName[])
			return cycle(rng, list, n).map((p) => {
				const s = WORDS[p].syllables
				const pool = [1, 2, 3, 4].filter((x) => x !== s)
				const opts2 = shuffle(rng, [s, ...distinct(rng, pool, Math.min(k - 1, 3))])
				return {
					prompt: `Say "${WORDS[p].word}" and clap the parts. How many claps?`,
					say: `Let's clap ${WORDS[p].word}. How many claps?`,
					stimulus: { t: "pic", name: p },
					choices: opts2.map((x) => ({
						id: `c${x}`,
						visual: { t: "claps", n: x } as Visual,
						label: `${x} ${x === 1 ? "clap" : "claps"}`,
					})),
					answer: `c${s}`,
					echo: `${WORDS[p].word} has ${s} ${s === 1 ? "clap" : "claps"}!`,
				}
			})
		}

		case "beginning-sound": {
			const letters = cleanLetters(spec.letters).filter((l) => l !== "x")
			const list = letters.length ? letters : ["s", "a", "t", "p"]
			return cycle(rng, list, n).map((l, i) => {
				const pic = keywordPicture(l)
				const word = WORDS[pic].word
				const local = list.filter((x) => !soundClash(x, l))
				const others = distinct(
					rng,
					local.length >= k - 1 ? local : ALPHABET.filter((x) => x !== "x" && !soundClash(x, l)),
					k - 1,
					[l],
				)
				if (i % 2 === 1 && opts.pace !== "gentle") {
					return {
						prompt: `Which picture starts with "${LETTER_SOUNDS[l]}"?`,
						say: `Which one starts with ${LETTER_SOUNDS[l]}?`,
						stimulus: { t: "text", text: l, size: "big" },
						choices: shuffle(rng, [l, ...others]).map((x) =>
							picChoice(LETTER_PICTURES[x] ?? "apple"),
						),
						answer: `p${pic}`,
						echo: `${word} starts with ${LETTER_SOUNDS[l]}!`,
					}
				}
				return {
					prompt: `${word}: which letter does it start with?`,
					say: `${word}. ${word} starts with which sound?`,
					stimulus: { t: "pic", name: pic },
					choices: shuffle(rng, [l, ...others]).map((x) => letterChoice(x, "lower")),
					answer: letterChoice(l, "lower").id,
					echo: `${word} starts with ${LETTER_SOUNDS[l]}. That's the letter ${LETTER_NAMES[l]}!`,
				}
			})
		}

		case "cvc-blend": {
			const words = [...new Set(spec.words.map((w) => w.toLowerCase().trim()).filter(Boolean))]
			const list = words.length ? words : ["cat", "dog", "sun", "pig"]
			return cycle(rng, list, n).map((w) => {
				const pic = pictureForWord(w)
				const spaced = w.split("").join(" ")
				if (pic) {
					const others = distinct(
						rng,
						blendPictures.filter((p) => WORDS[p].word !== w),
						k - 1,
					)
					return {
						prompt: `Blend the sounds: ${spaced}. Which picture is it?`,
						say: `${soundOut(w)}. Blend it together. Which picture is it?`,
						stimulus: { t: "text", text: w, size: "word" },
						choices: shuffle(rng, [pic, ...others]).map(picChoice),
						answer: `p${pic}`,
						echo: `${soundOut(w)}... ${w}!`,
					}
				}
				const pool = [...list, ...CVC_WORDS].filter((x) => x !== w)
				const similar = pool.filter((x) => x[1] === w[1] || x[0] === w[0])
				const others = distinct(rng, similar.length >= k - 1 ? similar : pool, k - 1)
				return {
					prompt: `Listen: ${spaced}. Which word is it?`,
					say: `${soundOut(w)}. Which word is it?`,
					choices: shuffle(rng, [w, ...others]).map((x) => ({
						id: `w${x}`,
						visual: { t: "text", text: x, size: "word" } as Visual,
						label: x,
					})),
					answer: `w${w}`,
					echo: `${soundOut(w)}... ${w}!`,
				}
			})
		}

		case "sight-word": {
			const words = [...new Set(spec.words.map((w) => w.trim()).filter(Boolean))]
			const list = words.length ? words : ["the", "and", "I", "see"]
			const pool = [...new Set([...list, ...COMMON_SIGHT_WORDS])]
			return cycle(rng, list, n).map((w) => {
				const others = distinct(
					rng,
					pool.filter((x) => x.toLowerCase() !== w.toLowerCase()),
					k - 1,
				)
				return {
					prompt: `Find the word "${w}".`,
					say: `Find the word: ${w}.`,
					choices: shuffle(rng, [w, ...others]).map((x) => ({
						id: `w${x}`,
						visual: { t: "text", text: x, size: "word" } as Visual,
						label: x,
					})),
					answer: `w${w}`,
					echo: `${w}! You read it.`,
				}
			})
		}

		case "add": {
			const within = Math.max(2, Math.min(20, spec.within))
			return Array.from({ length: n }, () => {
				const a = randInt(rng, 1, within - 1)
				const b = randInt(rng, opts.pace === "gentle" ? 1 : 0, within - a)
				const pic = pick(rng, COUNTING_PICTURES)
				const word = WORDS[pic].word
				const sum = a + b
				const items: Visual[] = [
					{ t: "group", pic, n: a },
					{ t: "text", text: "+", size: "big" },
					{ t: "group", pic, n: b },
				]
				return {
					prompt: `${a} ${plural(word, a)} and ${b} more. How many in all?${opts.pace === "stretch" ? ` (${a} + ${b} = ?)` : ""}`,
					stimulus: { t: "row", items },
					countable: false,
					choices: numberChoices(rng, sum, k, 0, within + 1),
					answer: `n${sum}`,
					echo: `${a} plus ${b} makes ${sum}!`,
				}
			})
		}

		case "subtract": {
			const within = Math.max(2, Math.min(20, spec.within))
			return Array.from({ length: n }, () => {
				const a = randInt(rng, 2, within)
				const b = randInt(rng, 1, a - (opts.pace === "gentle" ? 1 : 0))
				const pic = pick(
					rng,
					["duck", "butterfly", "balloon", "fish", "ladybug", "bee"].filter(
						(p) => p in WORDS,
					) as PictureName[],
				)
				const word = WORDS[pic].word
				const left = a - b
				return {
					prompt: `${a} ${plural(word, a)}. ${b} ${b === 1 ? "goes" : "go"} away. How many are left?${opts.pace === "stretch" ? ` (${a} - ${b} = ?)` : ""}`,
					stimulus: { t: "group", pic, n: a, gone: b },
					choices: numberChoices(rng, left, k, 0, within),
					answer: `n${left}`,
					echo: `${a} take away ${b} is ${left}!`,
				}
			})
		}

		case "compare": {
			const max = Math.max(2, Math.min(20, spec.max))
			return Array.from({ length: n }, (_, i) => {
				const a = randInt(rng, 1, max)
				let b = randInt(rng, 1, max)
				while (b === a) b = randInt(rng, 1, max)
				const askMore = opts.pace === "gentle" ? true : i % 2 === 0
				const answerN = askMore ? Math.max(a, b) : Math.min(a, b)
				const useNumerals = opts.pace !== "gentle" && max <= 10 && i % 3 === 2
				if (useNumerals) {
					return {
						prompt: `Which number is ${askMore ? "bigger" : "smaller"}?`,
						choices: [a, b].map(numChoice),
						answer: `n${answerN}`,
						echo: `${answerN} is ${askMore ? "more" : "less"}!`,
					}
				}
				const pic = pick(rng, COUNTING_PICTURES)
				return {
					prompt: `Which group has ${askMore ? "more" : "fewer"}?`,
					choices: [a, b].map((x) => ({
						id: `n${x}`,
						visual: { t: "group", pic, n: x } as Visual,
						label: `${x} ${plural(WORDS[pic].word, x)}`,
					})),
					answer: `n${answerN}`,
					echo: `${Math.max(a, b)} is more than ${Math.min(a, b)}!`,
				}
			})
		}

		case "teen-numbers": {
			const nums = [...new Set(spec.numbers.filter((x) => x >= 11 && x <= 19))]
			const list = nums.length ? nums : [11, 12, 13, 14, 15, 16, 17, 18, 19]
			return cycle(rng, list, n).map((num, i) => {
				if (i % 2 === 1) {
					const others = nearNumbers(rng, num, k - 1, 11, 19)
					return {
						prompt: `Which one shows ${num}?`,
						stimulus: { t: "text", text: String(num), size: "big" },
						choices: shuffle(rng, [num, ...others]).map((x) => ({
							id: `f${x}`,
							visual: { t: "frames", n: x } as Visual,
							label: `ten and ${x - 10}`,
						})),
						answer: `f${num}`,
						echo: `${num} is ten and ${num - 10} more!`,
					}
				}
				return {
					prompt: `Ten and ${num - 10} more. What number is that?`,
					stimulus: { t: "frames", n: num },
					choices: shuffle(rng, [num, ...nearNumbers(rng, num, k - 1, 11, 19)]).map(numChoice),
					answer: `n${num}`,
					echo: `Ten and ${num - 10} makes ${num}!`,
				}
			})
		}

		case "count-by-tens": {
			return Array.from({ length: n }, () => {
				const start = randInt(rng, 1, 7)
				const seq = [start * 10, (start + 1) * 10, (start + 2) * 10]
				const answer = (start + 3) * 10
				const others = distinct(
					rng,
					[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter((x) => !seq.includes(x)),
					k - 1,
					[answer],
				)
				return {
					prompt: "Count by tens! What comes next?",
					say: `${seq.join(", ")}... what comes next?`,
					stimulus: {
						t: "row",
						items: [
							...seq.map((x) => ({ t: "text", text: String(x), size: "big" }) as Visual),
							{ t: "blank" },
						],
					},
					choices: shuffle(rng, [answer, ...others]).map(numChoice),
					answer: `n${answer}`,
					echo: `${[...seq, answer].join(", ")}!`,
				}
			})
		}
	}
}

// ------------------------------------------------------------------ answering a round
/**
 * One practice round's state as the child taps. A wrong tap dims that choice and asks again; after
 * SHOW_AFTER wrong taps the game shows the right answer, and the child still taps it herself to
 * finish (she always ends on success, and never "guesses then gets told" without doing it).
 * A round finished after the answer was shown counts as "not yet" for mastery.
 */
export interface TapState {
	misses: number
	wrong: string[]
	solved: boolean
	/** The right answer is being shown; the child must now tap it. */
	shown: boolean
	/**
	 * The question has been narrowed (docs/socratic-teaching.md section 3): only the choices in
	 * `keep` are left, the answer and one she has not tried, so the next try is a smaller question.
	 */
	narrowed: boolean
	keep: string[]
}

export const FRESH_TAP: TapState = {
	misses: 0,
	wrong: [],
	solved: false,
	shown: false,
	narrowed: false,
	keep: [],
}

/** Wrong taps before the answer is shown: re-ask, then narrow, then show. */
export const SHOW_AFTER = 3

/**
 * "right": solved. "again": a wrong tap, ask again. "narrow": a wrong tap, and now only the answer
 * and one other choice are left. "show": a wrong tap, and now the answer shows.
 * "ignored": the tap changes nothing (already solved, or a choice already dimmed or put away).
 *
 * The hint ladder: the first wrong tap asks again, the second narrows the choices to two, the
 * third shows the answer, and she taps it herself. When `choices` is not given, or no untried
 * choice is left to narrow to, the second wrong tap shows the answer.
 */
export type TapOutcome = "right" | "again" | "narrow" | "show" | "ignored"

export function tapChoice(
	state: TapState,
	answer: string,
	id: string,
	choices?: readonly string[],
): { state: TapState; outcome: TapOutcome } {
	if (state.solved || state.wrong.includes(id)) return { state, outcome: "ignored" }
	if (state.narrowed && !state.keep.includes(id)) return { state, outcome: "ignored" }
	if (id === answer) return { state: { ...state, solved: true }, outcome: "right" }
	const misses = state.misses + 1
	const wrong = [...state.wrong, id]
	if (state.shown) return { state: { ...state, misses, wrong }, outcome: "again" }
	const untried = (choices ?? []).filter((c) => c !== answer && !wrong.includes(c))
	if (misses === 1) return { state: { ...state, misses, wrong }, outcome: "again" }
	if (misses === 2 && untried.length > 0 && !state.narrowed) {
		return {
			state: { ...state, misses, wrong, narrowed: true, keep: [answer, untried[0]!] },
			outcome: "narrow",
		}
	}
	return { state: { ...state, misses, wrong, shown: true }, outcome: "show" }
}

/** The choices still on screen: all of them, or the two left after the question was narrowed. */
export function visibleChoices<T extends { id: string }>(
	state: TapState,
	choices: readonly T[],
): T[] {
	return state.narrowed && !state.solved
		? choices.filter((c) => state.keep.includes(c.id))
		: [...choices]
}

/** How a finished round counts: a shown answer is "not yet", even though she tapped it. */
export function roundResult(state: TapState): "correct" | "not-yet" | "open" {
	if (!state.solved) return "open"
	return state.shown ? "not-yet" : "correct"
}
