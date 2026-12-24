/**
 * A tiny Grade 1 level in the shared content format, held in memory: one unit with one lesson tagged with grade 1
 * codes, a times and a divided-by equation screen, a unit check and a readiness check. Tests use it to prove a grade
 * level imports, builds and is counted without any real content/g1 folder.
 */
import { dirname } from "node:path"
import { snapshotFiles, type ContentFiles } from "../src/lib/files"

export const MEM_ROOT = "/mem"

/** An in-memory tree from absolute file paths to their text, with every parent directory listed. */
export function memFiles(files: Record<string, string>): ContentFiles {
	const dirs = new Map<string, Set<string>>()
	for (const path of Object.keys(files)) {
		let child = path
		let dir = dirname(child)
		while (child !== dir) {
			const set = dirs.get(dir) ?? new Set<string>()
			set.add(child.slice(dir === "/" ? 1 : dir.length + 1))
			dirs.set(dir, set)
			child = dir
			dir = dirname(dir)
		}
	}
	return snapshotFiles({
		files: new Map(Object.entries(files)),
		dirs: new Map([...dirs].map(([d, s]) => [d, [...s].sort()])),
	})
}

const G1 = `${MEM_ROOT}/content/g1`
const UNIT = `${G1}/units/m01-adding-and-sharing`

const level = {
	id: "g1",
	name: "Grade 1",
	ages: "6 to 7",
	summary: "Common Core Grade 1 ELA and Math",
	guide: ["scope-and-sequence.md"],
	readiness: [
		{
			id: "g1-exit-01",
			prompt: "Ask your child to add 8 and 5 and tell you how they know.",
			lookFor: "13, by making ten or counting on.",
			ifNotYet: "Play the make-ten game for a week, then ask again.",
			standards: ["1.OA.C.6"],
			lessons: ["g1-m01-l01"],
		},
	],
}

const unit = {
	id: "g1-m01",
	number: 1,
	title: "Adding and Sharing",
	lessons: ["g1-m01-l01"],
	guide: ["unit-overview.md"],
	checks: [
		{
			id: "g1-m01-check-01",
			prompt: "Put out 9 blocks and 4 more. How many in all?",
			lookFor: "13, said with a reason.",
			ifNotYet: "Revisit g1-m01-l01.",
			standards: ["1.OA.A.1"],
			lessons: ["g1-m01-l01"],
		},
	],
}

export const G1_SCREENS = [
	{ type: "show", say: "Let's put things in groups.", show: { numeral: 12 } },
	{
		type: "equation",
		say: "3 rows of 4 apples. How many apples?",
		a: 3,
		b: 4,
		op: "×",
		options: [7, 12, 15],
		answer: 12,
		picture: "apple",
	},
	{
		type: "equation",
		say: "Share 12 apples into 3 equal groups. How many in each?",
		a: 12,
		b: 3,
		op: "÷",
		options: [3, 4, 5],
		answer: 4,
	},
	{ type: "equation", say: "9 plus 4?", a: 9, b: 4, op: "+", options: [12, 13, 14], answer: 13 },
	{ type: "done", say: "Great thinking!" },
]

const lesson = {
	id: "g1-m01-l01",
	order: 1,
	title: "Groups of Apples",
	strand: "math",
	standards: ["1.OA.A.1", "1.OA.C.6"],
	objective: "Add within 20 and see equal groups.",
	durationMin: 15,
	manipulatives: ["counters"],
	checks: [
		{
			id: "g1-m01-l01-check-01",
			prompt: "What is 9 plus 4?",
			lookFor: "13.",
			ifNotYet: "Count on from 9 with fingers.",
			standards: ["1.OA.C.6"],
		},
	],
	interactive: { screenMin: 5, screens: G1_SCREENS },
}

const teacherEdition = `# Groups of Apples

## Hands-on

Make 3 rows of 4 counters. Ask: "How do you know there are 12?" Then: "Teddy says 10. Is Teddy right?"
`

/** The files of the tiny Grade 1 level, with `screens` in place of the lesson's screens when given. */
export function gradeFiles(screens: readonly object[] = G1_SCREENS): Record<string, string> {
	return {
		[`${G1}/level.json`]: JSON.stringify(level),
		[`${G1}/scope-and-sequence.md`]: "# Scope and sequence\n\n## Unit 1\n\nAdding and sharing.\n",
		[`${UNIT}/unit.json`]: JSON.stringify(unit),
		[`${UNIT}/unit-overview.md`]:
			"# Adding and Sharing\n\n## About this unit\n\nAdding within 20.\n",
		[`${UNIT}/lessons/g1-m01-l01-groups-of-apples.json`]: JSON.stringify({
			...lesson,
			interactive: { screenMin: 5, screens },
		}),
		[`${UNIT}/lessons/g1-m01-l01-groups-of-apples.md`]: teacherEdition,
	}
}
