/**
 * What the lessons of reading, writing, science and history have to put in order or to sort, made fit for a
 * game: a word to spell from its letters, not too many things at once, and no more to read on each than can
 * be read while it moves.
 */
import { PICTURES } from "@playhouse/art"
import type { CourseLesson, Form, PlaySpec } from "@playhouse/curriculum"
import { shuffle, type Rng } from "../engine/rng"
import type { Item, Question } from "./questions"

/** Letters on each: on a card that holds still, and on something that goes by overhead. */
const LONGEST = { shown: 70, still: 48, passing: 16 } as const

export const longestIn = (form: Form, { you, things }: PlaySpec): number =>
	// one that is sorted by moving is shown above the game, where there is room to read it
	form === "sort" && things?.path !== "still"
		? LONGEST.shown
		: you === "body" || things?.path === "still"
			? LONGEST.still
			: LONGEST.passing

/** A word in the pieces it is built from: "sh" stays together where the lesson has it so. */
function pieces(word: string, tiles: readonly string[]): readonly string[] {
	const out: string[] = []
	for (let at = 0; at < word.length; at += out.at(-1)!.length) {
		const fits = tiles.filter((tile) => tile !== "" && word.startsWith(tile, at))
		out.push(fits.toSorted((a, b) => b.length - a.length)[0] ?? word[at]!)
	}
	return out
}

const A_LETTER_AT_A_TIME = /^[bcdfghjklmnprstvwz][aeiou][bdgkmnpt]$/

/** The words a lesson builds or reads, to spell: heard, and seen as their picture. */
export function spelled(lesson: CourseLesson): Question[] {
	return (lesson.interactive?.screens ?? []).flatMap((s): Question[] => {
		const builds = s.type === "build-word"
		// a word that is read a letter at a time is spelled so too
		if (!builds && !(s.type === "read-word" && A_LETTER_AT_A_TIME.test(s.word))) return []
		if (!(s.word in PICTURES)) return []
		const letters = pieces(s.word, builds ? s.letters : [])
		// the same letter twice could be got in two orders, and only one would count
		if (letters.length < 2 || new Set(letters).size < letters.length) return []
		return [
			{
				aim: "order",
				say: "Spell this word. Get its letters in order.",
				aloud: `Spell ${s.word}. Get its letters in order.`,
				show: { t: "course", v: { picture: s.word } },
				items: letters.map((letter): Item => ({
					visual: { t: "text", text: letter },
					label: letter,
				})),
			},
		]
	})
}

/**
 * A lesson's sort asked again from its places: get all that belong in one, and leave the rest. For the first
 * lessons of a subject, which have no others before them.
 */
export function placeByPlace(q: Question): Question[] {
	if (q.aim !== "sort") return []
	return q.bins.flatMap((bin, at): Question[] => {
		const inIt = q.items.filter((each) => each.bin === at)
		const others = q.items.filter((each) => each.bin !== at)
		return inIt.length < 2 || others.length < 1 || bin.label.length > NAMED
			? []
			: [{ aim: "every", say: `Get every one that goes here: ${bin.label}.`, fits: inIt, others }]
	})
}
/** The longest name of a place that is said in a sentence. */
const NAMED = 34

/** More than this to carry in one round is a chore. */
const SORTED = 6
/** Some of a long sort, with something for every place. */
export function fewAtOnce(q: Question, rng: Rng): Question {
	if (q.aim !== "sort" || q.items.length <= SORTED) return q
	const all = shuffle(rng, q.items)
	const one = q.bins.flatMap((_, bin) => all.find((each) => each.bin === bin) ?? [])
	const rest = all.filter((each) => !one.includes(each))
	return { ...q, items: shuffle(rng, [...one, ...rest].slice(0, SORTED)) }
}
