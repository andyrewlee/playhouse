import type { StandardCode } from "./types"

/**
 * A New York State Prekindergarten Learning Standard (2019).
 *
 * Common Core has no pre-K standards. New York wrote its pre-K set to lead straight into its Next Generation
 * Learning Standards, which are New York's revision of Common Core, so each pre-K standard here names the
 * Common Core Kindergarten standards it grows into. K1 and K2 lessons are tagged with these; K3 uses Common Core K.
 *
 * Descriptions are short summaries in our own words, not the official text. The full document is
 * "Resource Guides for School Success: The Prekindergarten Early Learning Standards" (NYSED, 2019; revised
 * web edition 2021). The document's lettered indicators are folded into their standard: PK.MATH.3 covers 3a
 * (one-to-one counting) and 3b (the last number said tells how many). docs/standards-sources.md has the link.
 */
export interface PrekStandard {
	/** Our code, e.g. "PK.ELAL.2" or "PK.MATH.3". The numbering follows the NYS document's ELA and math lists. */
	code: string
	subject: "ELA" | "Math"
	domain: string
	text: string
	/** The code New York uses for it, e.g. "PKRF.2" or "NY-PK.CC.3". */
	ny: string
	/**
	 * Common Core Kindergarten codes (canonical long form) this standard leads into. A Kindergarten skill can
	 * grow out of a pre-K one without being part of it (sounding out vowels grows out of consonant sounds).
	 */
	leadsTo: StandardCode[]
}

const ela = (
	n: number,
	domain: string,
	ny: string,
	text: string,
	leadsTo: StandardCode[],
): PrekStandard => ({
	code: `PK.ELAL.${n}`,
	subject: "ELA",
	domain,
	ny,
	text,
	leadsTo,
})
const math = (
	n: string,
	domain: string,
	ny: string,
	text: string,
	leadsTo: StandardCode[],
): PrekStandard => ({
	code: `PK.MATH.${n}`,
	subject: "Math",
	domain,
	ny,
	text,
	leadsTo,
})

const RF = "Reading Foundations"
const R = "Reading"
const W = "Writing"
const SL = "Speaking and Listening"
const L = "Language"
const CC = "Counting and Cardinality"
const OA = "Operations and Algebraic Thinking"
const MD = "Measurement and Data"
const G = "Geometry"

export const PREK_STANDARDS: PrekStandard[] = [
	// ---------------- Reading Foundations
	ela(
		1,
		RF,
		"PKRF.1",
		"Shows how print works: holds a book the right way, follows print left to right, knows print carries meaning and starts naming letters, especially those in their own name.",
		["RF.K.1.a", "RF.K.1.b", "RF.K.1.c", "RF.K.1.d"],
	),
	ela(
		2,
		RF,
		"PKRF.2",
		"Hears the parts of spoken language: notices rhymes, claps syllables and starts to pick out first sounds.",
		["RF.K.2.a", "RF.K.2.b", "RF.K.2.c", "RF.K.2.d", "RF.K.2.e"],
	),
	ela(
		3,
		RF,
		"PKRF.3",
		"Begins to link letters with their sounds: says the main sound of some consonants.",
		["RF.K.3.a", "RF.K.3.b", "RF.K.3.c", "RF.K.3.d"],
	),
	ela(
		4,
		RF,
		"PKRF.4",
		"Acts like a reader: pretends to read familiar books and uses the pictures to tell the story.",
		["RF.K.4"],
	),
	// ---------------- Reading
	ela(
		5,
		R,
		"PKR.1",
		"With help, talks about a book read aloud and joins in shared reading with interest.",
		["RL.K.1", "RI.K.1", "RL.K.10", "RI.K.10"],
	),
	ela(6, R, "PKR.2", "With help, retells a familiar story or the main facts of a book.", [
		"RL.K.2",
		"RI.K.2",
	]),
	ela(
		7,
		R,
		"PKR.3",
		"With help, asks and answers questions about the characters, places and events in a story.",
		["RL.K.3", "RI.K.3"],
	),
	ela(8, R, "PKR.4", "Shows interest in new words heard in books and asks what they mean.", [
		"RL.K.4",
		"RI.K.4",
	]),
	ela(
		9,
		R,
		"PKR.5",
		"Notices different kinds of books, such as storybooks, poems and books of facts.",
		["RL.K.5", "RI.K.5"],
	),
	ela(10, R, "PKR.6", "With help, says what the author and the illustrator of a book each do.", [
		"RL.K.6",
		"RI.K.6",
	]),
	ela(11, R, "PKR.7", "With help, says how the pictures go with the words in a book.", [
		"RL.K.7",
		"RI.K.7",
		"RI.K.8",
	]),
	ela(
		12,
		R,
		"PKR.9",
		"With help, connects a book to their own life, to other books and to the world.",
		["RL.K.9", "RI.K.9"],
	),
	// ---------------- Writing
	ela(13, W, "PKW.1", "Draws, dictates or makes marks to share a preference or opinion.", [
		"W.K.1",
	]),
	ela(14, W, "PKW.2", "Draws, dictates or makes marks to tell about a topic.", ["W.K.2"]),
	ela(15, W, "PKW.3", "Draws, dictates or makes marks to tell about an event or story.", ["W.K.3"]),
	ela(
		16,
		W,
		"PKW.4",
		"Responds to a book, an author or something they lived through by acting it out, making art or making up a short poem or song.",
		["W.K.5"],
	),
	ela(
		17,
		W,
		"PKW.6",
		"Asks questions and joins shared research and exploring to answer them, then shares what was found (for example, testing which things float and sink).",
		["W.K.6", "W.K.7"],
	),
	ela(
		18,
		W,
		"PKW.7",
		"With help, recalls experiences or talks about information gathered to answer a question.",
		["W.K.8"],
	),
	// ---------------- Speaking and Listening
	ela(
		19,
		SL,
		"PKSL.1",
		"Takes part in back-and-forth conversations: listens, takes turns and stays on the topic.",
		["SL.K.1.a", "SL.K.1.b"],
	),
	ela(
		20,
		SL,
		"PKSL.2",
		"Takes in stories and information in many forms: shared read-alouds, short videos and stories told aloud.",
		["SL.K.2"],
	),
	ela(
		21,
		SL,
		"PKSL.3",
		"Tells who is speaking: in a conversation, in a story read aloud or on a recording.",
		["SL.K.3"],
	),
	ela(
		22,
		SL,
		"PKSL.4",
		"Describes familiar people, places, things and events, adding detail with prompting.",
		["SL.K.4"],
	),
	ela(
		23,
		SL,
		"PKSL.5",
		"Makes something to show an idea: a drawing, a piece of art, a building or some writing.",
		["SL.K.5"],
	),
	ela(
		24,
		SL,
		"PKSL.6",
		"Expresses thoughts, feelings and ideas so others can understand, through talk, art, music or movement.",
		["SL.K.6"],
	),
	// ---------------- Language
	ela(
		25,
		L,
		"PKL.1",
		"Uses growing grammar in speech (nouns, verbs, plurals, question words and position words, in fuller sentences) and starts to print some upper- and lowercase letters.",
		["L.K.1.a", "L.K.1.b", "L.K.1.c", "L.K.1.d", "L.K.1.e", "L.K.1.f"],
	),
	ela(
		26,
		L,
		"PKL.2",
		"Begins to notice the conventions of writing, such as capital letters, and tries writing letters for sounds.",
		["L.K.2.a", "L.K.2.b", "L.K.2.c", "L.K.2.d"],
	),
	ela(27, L, "PKL.4", "Works out and uses new words met in play, talk and books.", [
		"L.K.4.a",
		"L.K.4.b",
	]),
	ela(
		28,
		L,
		"PKL.5",
		"Explores how words relate: sorts everyday things into categories and knows common opposites, like hot and cold.",
		["L.K.5.a", "L.K.5.b", "L.K.5.c", "L.K.5.d"],
	),
	ela(29, L, "PKL.6", "Uses words learned from conversations and books.", ["L.K.6"]),
	// ---------------- Counting and Cardinality (New York's pre-K math list has no PK.MATH.5)
	math("1", CC, "NY-PK.CC.1", "Counts aloud to 20.", ["K.CC.A.1", "K.CC.A.2"]),
	math("2", CC, "NY-PK.CC.2", "Matches a numeral from 0 to 5 to a group with that many objects.", [
		"K.CC.A.3",
	]),
	math(
		"3",
		CC,
		"NY-PK.CC.3",
		"Links numbers to amounts up to 10: says one number for each object while counting, and knows the last number said is how many, however the objects are arranged.",
		["K.CC.B.4.a", "K.CC.B.4.b", "K.CC.B.4.c"],
	),
	math(
		"4a",
		CC,
		"NY-PK.CC.4a",
		'Answers "how many?" for up to 10 objects in a line, a rectangle or a circle, or up to 5 scattered.',
		["K.CC.B.5"],
	),
	math("4b", CC, "NY-PK.CC.4b", "Given a number from 1 to 10, counts out that many objects.", [
		"K.CC.B.5",
	]),
	math(
		"6",
		CC,
		"NY-PK.CC.5",
		"Tells whether one group has more, fewer or the same as another (groups up to 5).",
		["K.CC.C.6", "K.CC.C.7"],
	),
	math(
		"7",
		CC,
		"NY-PK.CC.6",
		'Uses "first" and "last" to say where something is in a line or an order.',
		[],
	),
	// ---------------- Operations and Algebraic Thinking
	math(
		"8",
		OA,
		"NY-PK.OA.1",
		"Explores putting together and taking apart small groups of objects to add and subtract.",
		["K.OA.A.1", "K.OA.A.2", "K.OA.A.3", "K.OA.A.4", "K.OA.A.5"],
	),
	math("9", OA, "NY-PK.OA.2", "Copies and extends simple repeating patterns.", []),
	// ---------------- Measurement and Data
	math(
		"10",
		MD,
		"NY-PK.MD.1",
		"Names measurable things about objects, such as long, heavy or tall, and compares two objects.",
		["K.MD.A.1", "K.MD.A.2"],
	),
	math("11", MD, "NY-PK.MD.2", "Sorts objects into groups and counts how many are in each.", [
		"K.MD.B.3",
	]),
	// ---------------- Geometry
	math(
		"12",
		G,
		"NY-PK.G.1",
		"Finds shapes in the world around them and uses position words like above, below and next to.",
		["K.G.A.1"],
	),
	math("13", G, "NY-PK.G.2", "Names shapes whatever their size.", ["K.G.A.2"]),
	math(
		"14",
		G,
		"NY-PK.G.3",
		"Explores flat and solid shapes and describes in everyday words how they are alike and different.",
		["K.G.A.3", "K.G.B.4"],
	),
	math("15", G, "NY-PK.G.4", "Builds shapes from parts such as sticks, blocks or clay.", [
		"K.G.B.5",
		"K.G.B.6",
	]),
]

/**
 * Skill ids (docs/research/standards-map.md) that point to a pre-K standard with no Common Core K partner,
 * or that the K codes on a lesson would miss.
 */
const BY_SKILL: Array<[RegExp, string]> = [
	[/^pat-/, "PK.MATH.9"],
	[/^cc-ordinal|first-last/, "PK.MATH.7"],
	[/^cc-subitize$/, "PK.MATH.4a"],
	[/^md-order-objects$/, "PK.MATH.10"],
	[/^print-own-name$|^wr-own-name$/, "PK.ELAL.3"],
	[/^ph-emergent-reading$/, "PK.ELAL.4"],
	[/^lv-vocabulary-growth$/, "PK.ELAL.27"],
	[/^lv-vocabulary-growth$/, "PK.ELAL.29"],
	[/^sl-storytelling$|^atl-imaginative-play$/, "PK.ELAL.24"],
]

const PREK_BY_CODE = new Map(PREK_STANDARDS.map((s) => [s.code, s]))
const PREK_BY_K = new Map<StandardCode, string[]>()
for (const s of PREK_STANDARDS)
	for (const k of s.leadsTo) PREK_BY_K.set(k, [...(PREK_BY_K.get(k) ?? []), s.code])

const ORDER = new Map(PREK_STANDARDS.map((s, i) => [s.code, i]))

/** The pre-K standards a lesson works on, from its Common Core K codes and skill ids, in document order. */
export function prekFor(
	standards: readonly StandardCode[],
	skills: readonly string[] = [],
): string[] {
	const out = new Set<string>()
	for (const k of standards) for (const p of PREK_BY_K.get(k) ?? []) out.add(p)
	for (const s of skills) for (const [re, code] of BY_SKILL) if (re.test(s)) out.add(code)
	return [...out].sort((a, b) => ORDER.get(a)! - ORDER.get(b)!)
}

export function prekStandard(code: string): PrekStandard {
	const s = PREK_BY_CODE.get(code)
	if (!s) throw new Error(`Unknown pre-K standard ${code}`)
	return s
}

export const isPrekStandard = (code: string): boolean => PREK_BY_CODE.has(code)

/** A daily routine from the level guides that practises pre-K standards every day, outside the lessons. */
export interface PrekRoutine {
	name: string
	levels: Array<"k1" | "k2">
	/** Where the routine is written up. */
	source: string
	prek: string[]
}

export const PREK_ROUTINES: PrekRoutine[] = [
	{
		name: "Book of the week, read three times, with dialogic reading (PEER and CROWD prompts)",
		levels: ["k1", "k2"],
		source: "content/k1/activities/daily-routines.md; content/k2/scope-and-sequence.md",
		prek: [
			"PK.ELAL.5",
			"PK.ELAL.7",
			"PK.ELAL.8",
			"PK.ELAL.11",
			"PK.ELAL.19",
			"PK.ELAL.20",
			"PK.ELAL.27",
			"PK.ELAL.29",
		],
	},
	{
		name: 'Recall and distancing prompts ("What happened?", "Remember when we...?")',
		levels: ["k2"],
		source: "content/k2/scope-and-sequence.md and each unit overview",
		prek: ["PK.ELAL.6", "PK.ELAL.12"],
	},
	{
		name: "Song and rhyme time",
		levels: ["k1", "k2"],
		source: "content/k1/activities/daily-routines.md",
		prek: ["PK.ELAL.2", "PK.ELAL.24"],
	},
	{
		name: 'Daily mark-making ("Tell me about your picture", with their words written underneath)',
		levels: ["k1"],
		source: "content/k1/activities/daily-routines.md",
		prek: ["PK.ELAL.14", "PK.ELAL.15", "PK.ELAL.22"],
	},
	{
		name: "Counting in routines (stairs, snacks, calendar count)",
		levels: ["k1", "k2"],
		source: "content/k1/activities/daily-routines.md; content/k2 unit overviews",
		prek: ["PK.MATH.1", "PK.MATH.3"],
	},
	{
		name: "Shape and position talk during play",
		levels: ["k1"],
		source: "content/k1/activities/daily-routines.md",
		prek: ["PK.MATH.12", "PK.MATH.13"],
	},
]

/**
 * Short everyday activities for the pre-K standards that no K1 or K2 lesson or routine targets yet.
 * Each takes a few minutes and needs nothing special. They appear in docs/prek-standards-map.md.
 */
export const PREK_GAP_ACTIVITIES: Record<string, string> = {
	"PK.ELAL.13":
		'After the book of the week, ask "Which page did you like best? Why?" Have your child draw it, and write their words underneath: "I like ___ because ___."',
	"PK.ELAL.16":
		"After the book of the week, invite a response your child chooses: act out a favourite part together, paint or build something from the story, or make up a two-line rhyme about it. Write down what they say about it.",
	"PK.ELAL.17":
		'Once a unit, pick a question together ("What do birds eat?"). Look in a fact book and outside, then make one page together with drawings and the words your child dictates.',
	"PK.ELAL.18":
		'After an outing, ask "What did we see at the park?" Write the list as your child tells it, then read it back together.',
	"PK.ELAL.21":
		'Play "Who said that?": during a read-aloud, a phone call on speaker or a family meal, pause and ask "Who is talking now?" Use voices for different characters and let your child point to or name the speaker.',
	"PK.MATH.7":
		'Line toys up for a parade or people for the bath: "Who is first? Who is last?" Then swap them and ask again.',
}

/** Every pre-K code a daily routine practises. */
export const routinePrek = (code: string): PrekRoutine[] =>
	PREK_ROUTINES.filter((r) => r.prek.includes(code))
