/** Short stories more than one grade uses. Every number a story is given is one that could be true. */
import { num, story, type Dice, type FreshProblem } from "./kit"

/** `each` in every one of `groups`. */
export const timesStory = (r: Dice, turn: number, groups: number, each: number): FreshProblem =>
	story(r, turn, [
		() =>
			num(
				`There are ${groups} bags with ${each} apples in each bag. How many apples are there?`,
				groups * each,
			),
		(r) =>
			num(
				`${r.name()} puts ${each} stickers on each of ${groups} pages. How many stickers is that?`,
				groups * each,
			),
		() =>
			num(
				`A garden has ${groups} rows of carrots with ${each} carrots in each row. How many carrots are there?`,
				groups * each,
			),
		() =>
			num(`${groups} boxes hold ${each} crayons each. How many crayons are there?`, groups * each),
		(r) =>
			num(
				`${r.name()} reads ${each} pages a day for ${groups} days. How many pages is that?`,
				groups * each,
			),
		() =>
			num(`A hall has ${groups} rows of ${each} chairs. How many chairs are there?`, groups * each),
	])

/** A total shared by so many: how many each gets. */
export const shareStory = (r: Dice, turn: number, groups: number, each: number): FreshProblem => {
	const all = groups * each
	return story(r, turn, [
		() =>
			num(
				`${groups} children share ${all} grapes equally. How many grapes does each child get?`,
				each,
			),
		() =>
			num(
				`${all} books go on ${groups} shelves, the same number on each shelf. How many books are on each shelf?`,
				each,
			),
		(r) =>
			num(
				`${r.name()} puts ${all} beads into ${groups} equal piles. How many beads are in each pile?`,
				each,
			),
		() =>
			num(
				`${all} chairs are set out in ${groups} equal rows. How many chairs are in each row?`,
				each,
			),
		(r) =>
			num(
				`${r.name()} plants ${all} seeds in ${groups} pots, the same number in each pot. How many seeds are in each pot?`,
				each,
			),
	])
}

/** A total put in groups of so many: how many groups. */
export const groupStory = (r: Dice, turn: number, groups: number, each: number): FreshProblem => {
	const all = groups * each
	return story(r, turn, [
		() => num(`${all} children make teams of ${each}. How many teams are there?`, groups),
		(r) =>
			num(`${r.name()} packs ${all} apples in bags of ${each}. How many bags is that?`, groups),
		(r) =>
			num(
				`${r.name()} has ${all} photos and puts ${each} on each page. How many pages is that?`,
				groups,
			),
		() => num(`${all} chairs are set out in rows of ${each}. How many rows are there?`, groups),
		() => num(`${all} crayons are packed in boxes of ${each}. How many boxes are there?`, groups),
	])
}
