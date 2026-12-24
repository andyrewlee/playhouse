import type { Standard, StandardCode } from "./types"
import { GRADE_1_STANDARDS } from "./standards-g1"
import { GRADE_2_STANDARDS } from "./standards-g2"
import { GRADE_3_STANDARDS } from "./standards-g3"
import { GRADE_4_STANDARDS } from "./standards-g4"
import { GRADE_5_STANDARDS } from "./standards-g5"
import { GRADE_6_STANDARDS } from "./standards-g6"
import { GRADE_7_STANDARDS } from "./standards-g7"
import { GRADE_8_STANDARDS } from "./standards-g8"
import {
	DISCIPLINE_WRITING_6_8,
	HISTORY_READING_6_8,
	LITERACY_GRADE,
	SCIENCE_READING_6_8,
} from "./standards-literacy"
import { SCIENCE_STANDARDS } from "./standards-science"
import { SOCIAL_STANDARDS } from "./standards-social"

/**
 * Common Core State Standards for Kindergarten (English Language Arts and Mathematics).
 * `text` is a plain wording for parents that keeps every requirement. The exact Common Core wording is in
 * official.ts (imported as "@playhouse/curriculum/official", so the lessons app loads it only with a level's part).
 * K1 and K2 work builds toward these; K3 finishes them, so a child who completes K3 is ready for 1st grade.
 */
export const STANDARDS: Standard[] = [
	// ---------------- Reading: Literature
	{
		code: "RL.K.1",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, ask and answer questions about key details in a text.",
	},
	{
		code: "RL.K.2",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, retell familiar stories, including key details.",
	},
	{
		code: "RL.K.3",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, identify characters, settings, and major events in a story.",
	},
	{
		code: "RL.K.4",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "Ask and answer questions about unknown words in a text.",
	},
	{
		code: "RL.K.5",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "Recognize common types of texts (for example storybooks and poems).",
	},
	{
		code: "RL.K.6",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, name the author and illustrator of a story and say what each does.",
	},
	{
		code: "RL.K.7",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, describe how the illustrations relate to the story.",
	},
	{
		code: "RL.K.9",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "With prompting and support, compare and contrast the adventures and experiences of characters in familiar stories.",
	},
	{
		code: "RL.K.10",
		subject: "ELA",
		domain: "Reading: Literature",
		text: "Actively engage in group reading activities with purpose and understanding.",
	},
	// ---------------- Reading: Informational Text
	{
		code: "RI.K.1",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, ask and answer questions about key details in a text.",
	},
	{
		code: "RI.K.2",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, identify the main topic and retell key details of a text.",
	},
	{
		code: "RI.K.3",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, describe the connection between two people, events, ideas, or pieces of information in a text.",
	},
	{
		code: "RI.K.4",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, ask and answer questions about unknown words in a text.",
	},
	{
		code: "RI.K.5",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "Identify the front cover, back cover, and title page of a book.",
	},
	{
		code: "RI.K.6",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "Name the author and illustrator of a text and define the role of each.",
	},
	{
		code: "RI.K.7",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, describe how illustrations relate to the text.",
	},
	{
		code: "RI.K.8",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, identify the reasons an author gives to support points in a text.",
	},
	{
		code: "RI.K.9",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "With prompting and support, identify basic similarities and differences between two texts on the same topic.",
	},
	{
		code: "RI.K.10",
		subject: "ELA",
		domain: "Reading: Informational Text",
		text: "Actively engage in group reading activities with purpose and understanding.",
	},
	// ---------------- Reading: Foundational Skills
	{
		code: "RF.K.1.a",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Follow words from left to right, top to bottom, and page by page.",
	},
	{
		code: "RF.K.1.b",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Recognize that spoken words are represented in written language by specific sequences of letters.",
	},
	{
		code: "RF.K.1.c",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Understand that words are separated by spaces in print.",
	},
	{
		code: "RF.K.1.d",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Recognize and name all upper- and lowercase letters of the alphabet.",
	},
	{
		code: "RF.K.2.a",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Recognize and produce rhyming words.",
	},
	{
		code: "RF.K.2.b",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Count, pronounce, blend, and segment syllables in spoken words.",
	},
	{
		code: "RF.K.2.c",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Blend and segment onsets and rimes of single-syllable spoken words.",
	},
	{
		code: "RF.K.2.d",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Isolate and pronounce the initial, medial vowel, and final sounds in three-phoneme (CVC) words.",
	},
	{
		code: "RF.K.2.e",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Add or substitute individual sounds in simple one-syllable words to make new words.",
	},
	{
		code: "RF.K.3.a",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Know the one-to-one letter-sound correspondences, producing the primary sound for each consonant.",
	},
	{
		code: "RF.K.3.b",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Associate the long and short sounds with the common spellings for the five major vowels.",
	},
	{
		code: "RF.K.3.c",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Read common high-frequency words by sight (for example the, of, to, you, she, my, is, are, do, does).",
	},
	{
		code: "RF.K.3.d",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Distinguish between similarly spelled words by identifying the sounds of the letters that differ.",
	},
	{
		code: "RF.K.4",
		subject: "ELA",
		domain: "Reading: Foundational Skills",
		text: "Read emergent-reader texts with purpose and understanding.",
	},
	// ---------------- Writing
	{
		code: "W.K.1",
		subject: "ELA",
		domain: "Writing",
		text: "Use a combination of drawing, dictating, and writing to tell a reader the topic or the name of the book and state an opinion about it (for example, My favorite book is...).",
	},
	{
		code: "W.K.2",
		subject: "ELA",
		domain: "Writing",
		text: "Use drawing, dictating, and writing to name a topic and tell some information about it.",
	},
	{
		code: "W.K.3",
		subject: "ELA",
		domain: "Writing",
		text: "Use drawing, dictating, and writing to narrate events in order and react to what happened.",
	},
	{
		code: "W.K.5",
		subject: "ELA",
		domain: "Writing",
		text: "With guidance and support, respond to questions and suggestions and add details to strengthen writing.",
	},
	{
		code: "W.K.6",
		subject: "ELA",
		domain: "Writing",
		text: "With guidance and support, use digital tools to produce and publish writing.",
	},
	{
		code: "W.K.7",
		subject: "ELA",
		domain: "Writing",
		text: "Participate in shared research and writing projects.",
	},
	{
		code: "W.K.8",
		subject: "ELA",
		domain: "Writing",
		text: "With guidance and support, recall information from experiences or gather information to answer a question.",
	},
	// ---------------- Speaking and Listening
	{
		code: "SL.K.1.a",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Follow agreed-upon rules for discussions (listening to others, taking turns).",
	},
	{
		code: "SL.K.1.b",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Continue a conversation through multiple exchanges.",
	},
	{
		code: "SL.K.2",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Show understanding of a text read aloud, or of information shared out loud or through other media, by asking and answering questions about key details and asking for help when something is not understood.",
	},
	{
		code: "SL.K.3",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Ask and answer questions to seek help, get information, or clarify something not understood.",
	},
	{
		code: "SL.K.4",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Describe familiar people, places, things, and events and, with prompting, provide additional detail.",
	},
	{
		code: "SL.K.5",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Add drawings or other visual displays to descriptions to provide additional detail.",
	},
	{
		code: "SL.K.6",
		subject: "ELA",
		domain: "Speaking and Listening",
		text: "Speak audibly and express thoughts, feelings, and ideas clearly.",
	},
	// ---------------- Language
	{
		code: "L.K.1.a",
		subject: "ELA",
		domain: "Language",
		text: "Print many upper- and lowercase letters.",
	},
	{
		code: "L.K.1.b",
		subject: "ELA",
		domain: "Language",
		text: "Use frequently occurring nouns and verbs.",
	},
	{
		code: "L.K.1.c",
		subject: "ELA",
		domain: "Language",
		text: "Form regular plural nouns orally by adding /s/ or /es/.",
	},
	{
		code: "L.K.1.d",
		subject: "ELA",
		domain: "Language",
		text: "Understand and use question words (who, what, where, when, why, how).",
	},
	{
		code: "L.K.1.e",
		subject: "ELA",
		domain: "Language",
		text: "Use the most frequently occurring prepositions (to, from, in, out, on, off, for, of, by, with).",
	},
	{
		code: "L.K.1.f",
		subject: "ELA",
		domain: "Language",
		text: "Produce and expand complete sentences in shared language activities.",
	},
	{
		code: "L.K.2.a",
		subject: "ELA",
		domain: "Language",
		text: "Capitalize the first word in a sentence and the pronoun I.",
	},
	{
		code: "L.K.2.b",
		subject: "ELA",
		domain: "Language",
		text: "Recognize and name end punctuation.",
	},
	{
		code: "L.K.2.c",
		subject: "ELA",
		domain: "Language",
		text: "Write a letter or letters for most consonant and short-vowel sounds.",
	},
	{
		code: "L.K.2.d",
		subject: "ELA",
		domain: "Language",
		text: "Spell simple words phonetically, drawing on knowledge of sound-letter relationships.",
	},
	{
		code: "L.K.4.a",
		subject: "ELA",
		domain: "Language",
		text: "Identify new meanings for familiar words and apply them accurately (knowing duck is a bird and learning the verb to duck).",
	},
	{
		code: "L.K.4.b",
		subject: "ELA",
		domain: "Language",
		text: "Use the most frequently occurring inflections and affixes (-ed, -s, re-, un-, pre-, -ful, -less) as a clue to meaning.",
	},
	{
		code: "L.K.5.a",
		subject: "ELA",
		domain: "Language",
		text: "Sort common objects into categories (shapes, foods) to gain a sense of the concepts the categories represent.",
	},
	{
		code: "L.K.5.b",
		subject: "ELA",
		domain: "Language",
		text: "Demonstrate understanding of frequently occurring verbs and adjectives by relating them to their opposites.",
	},
	{
		code: "L.K.5.c",
		subject: "ELA",
		domain: "Language",
		text: "Identify real-life connections between words and their use (places at school that are colorful).",
	},
	{
		code: "L.K.5.d",
		subject: "ELA",
		domain: "Language",
		text: "Distinguish shades of meaning among verbs describing the same general action (walk, march, strut, prance) by acting them out.",
	},
	{
		code: "L.K.6",
		subject: "ELA",
		domain: "Language",
		text: "Use words and phrases acquired through conversations, reading and being read to, and responding to texts.",
	},
	// ---------------- Math: Counting and Cardinality
	{
		code: "K.CC.A.1",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Count to 100 by ones and by tens.",
	},
	{
		code: "K.CC.A.2",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Count forward beginning from a given number within the known sequence (instead of having to begin at 1).",
	},
	{
		code: "K.CC.A.3",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Write numbers from 0 to 20. Represent a number of objects with a written numeral 0-20.",
	},
	{
		code: "K.CC.B.4.a",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "When counting objects, say the number names in order, pairing each object with one and only one number name.",
	},
	{
		code: "K.CC.B.4.b",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Understand that the last number name said tells the number of objects counted, whatever their arrangement or order.",
	},
	{
		code: "K.CC.B.4.c",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Understand that each successive number name refers to a quantity that is one larger.",
	},
	{
		code: "K.CC.B.5",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: 'Count to answer "how many?" questions about as many as 20 things in a line, array or circle, or 10 scattered; count out that many objects.',
	},
	{
		code: "K.CC.C.6",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Identify whether the number of objects in one group is greater than, less than, or equal to the number in another group.",
	},
	{
		code: "K.CC.C.7",
		subject: "Math",
		domain: "Counting and Cardinality",
		text: "Compare two numbers between 1 and 10 presented as written numerals.",
	},
	// ---------------- Math: Operations and Algebraic Thinking
	{
		code: "K.OA.A.1",
		subject: "Math",
		domain: "Operations and Algebraic Thinking",
		text: "Represent addition and subtraction with objects, fingers, drawings, sounds, acting out, verbal explanations, expressions, or equations.",
	},
	{
		code: "K.OA.A.2",
		subject: "Math",
		domain: "Operations and Algebraic Thinking",
		text: "Solve addition and subtraction word problems, and add and subtract within 10, using objects or drawings.",
	},
	{
		code: "K.OA.A.3",
		subject: "Math",
		domain: "Operations and Algebraic Thinking",
		text: "Break numbers up to 10 into pairs in more than one way, for example with objects or drawings, and record each one with a drawing or an equation (for example, 5 = 2 + 3 and 5 = 4 + 1).",
	},
	{
		code: "K.OA.A.4",
		subject: "Math",
		domain: "Operations and Algebraic Thinking",
		text: "For any number from 1 to 9, find the number that makes 10 when added to it, for example by using objects or drawings, and record the answer with a drawing or equation.",
	},
	{
		code: "K.OA.A.5",
		subject: "Math",
		domain: "Operations and Algebraic Thinking",
		text: "Fluently add and subtract within 5.",
	},
	// ---------------- Math: Number and Operations in Base Ten
	{
		code: "K.NBT.A.1",
		subject: "Math",
		domain: "Number and Operations in Base Ten",
		text: "Put together and take apart numbers from 11 to 19 as ten ones and some more ones, for example with objects or drawings, and record each one with a drawing or equation (such as 18 = 10 + 8). Understand that these numbers are made of ten ones and one to nine more ones.",
	},
	// ---------------- Math: Measurement and Data
	{
		code: "K.MD.A.1",
		subject: "Math",
		domain: "Measurement and Data",
		text: "Describe measurable attributes of objects, such as length or weight, and describe several measurable attributes of a single object.",
	},
	{
		code: "K.MD.A.2",
		subject: "Math",
		domain: "Measurement and Data",
		text: "Directly compare two objects that share a measurable attribute to see which has more or less of it, and describe the difference. For example, compare the heights of two children and say which one is taller or shorter.",
	},
	{
		code: "K.MD.B.3",
		subject: "Math",
		domain: "Measurement and Data",
		text: "Classify objects into given categories; count the numbers of objects in each category and sort the categories by count.",
	},
	// ---------------- Math: Geometry
	{
		code: "K.G.A.1",
		subject: "Math",
		domain: "Geometry",
		text: "Describe objects in the environment using names of shapes, and describe their relative positions (above, below, beside, in front of, behind, next to).",
	},
	{
		code: "K.G.A.2",
		subject: "Math",
		domain: "Geometry",
		text: "Correctly name shapes regardless of their orientations or overall size.",
	},
	{
		code: "K.G.A.3",
		subject: "Math",
		domain: "Geometry",
		text: "Identify shapes as two-dimensional (flat) or three-dimensional (solid).",
	},
	{
		code: "K.G.B.4",
		subject: "Math",
		domain: "Geometry",
		text: "Analyze and compare flat and solid shapes of different sizes and turned different ways, using everyday words to describe how they are alike and different, their parts (for example, number of sides and corners), and other features (for example, sides of equal length).",
	},
	{
		code: "K.G.B.5",
		subject: "Math",
		domain: "Geometry",
		text: "Model shapes in the world by building shapes from components (sticks, clay balls) and drawing shapes.",
	},
	{
		code: "K.G.B.6",
		subject: "Math",
		domain: "Geometry",
		text: 'Compose simple shapes to form larger shapes ("Can you join these two triangles to make a rectangle?").',
	},
]

/** A Common Core grade after Kindergarten: 1 to 5 elementary, 6 to 8 middle school. */
export type GradeNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

/**
 * Grade 1 to 8 Common Core math and ELA standards, by grade. STANDARDS above stays Kindergarten only.
 * Grades 6 to 8 also carry one strand each of the literacy standards for history, science and technical
 * subjects (standards-literacy.ts): history reading in Grade 6, science reading in Grade 7, and writing in
 * those subjects in Grade 8.
 */
export const GRADE_STANDARDS: Record<GradeNumber, Standard[]> = {
	1: GRADE_1_STANDARDS,
	2: GRADE_2_STANDARDS,
	3: GRADE_3_STANDARDS,
	4: GRADE_4_STANDARDS,
	5: GRADE_5_STANDARDS,
	6: [...GRADE_6_STANDARDS, ...HISTORY_READING_6_8],
	7: [...GRADE_7_STANDARDS, ...SCIENCE_READING_6_8],
	8: [...GRADE_8_STANDARDS, ...DISCIPLINE_WRITING_6_8],
}

/** Every grade 1 to 8 standard in one list, grade 1 first. */
export const ELEMENTARY_STANDARDS: Standard[] = Object.values(GRADE_STANDARDS).flat()

/**
 * The grade a standard belongs to: 0 for Kindergarten, 1 to 8 for grades 1 to 8, null for practices and
 * program codes. A grades 6 to 8 literacy code (RH, RST, WHST) belongs to the grade that teaches its strand.
 */
export function gradeOf(code: StandardCode): number | null {
	const band = /^(RH|RST|WHST)\.6-8\./.exec(code)
	if (band) return LITERACY_GRADE[band[1] as keyof typeof LITERACY_GRADE]
	const m =
		/^(?:(?:RL|RI|RF|W|SL|L)\.([K1-8])\.|([K1-8])\.(?:CC|OA|NBT|NF|MD|G|RP|NS|EE|F|SP)\.)/.exec(
			code,
		)
	const g = m?.[1] ?? m?.[2]
	return g === undefined ? null : g === "K" ? 0 : Number(g)
}

const BY_CODE = new Map([...STANDARDS, ...ELEMENTARY_STANDARDS].map((s) => [s.code, s]))

/**
 * Turn any common spelling of a Common Core K code into the canonical long form used here:
 * "RF.K.2a", "RF.K.2.a", "CCSS.ELA-LITERACY.RF.K.2.A" -> "RF.K.2.a";
 * "K.CC.4b", "K.CC.B.4.b", "CCSS.MATH.CONTENT.K.CC.B.4.B" -> "K.CC.B.4.b".
 * Program codes (PK.*) and Mathematical Practices (MP1 to MP8) pass through. Unknown codes return null.
 */
export function normalizeStandard(raw: string): StandardCode | null {
	const known = raw.trim()
	if (KNOWLEDGE_CODES.has(known)) return known
	let c = raw.trim().replace(/^CCSS\.(ELA-LITERACY|MATH\.CONTENT|MATH\.PRACTICE)\./i, "")
	if (c.startsWith("PK.")) return BY_CODE.has(c) ? c : null
	const mp = /^(?:[K1-8]\.)?MP\.?([1-8])$/i.exec(c)
	if (mp) return `MP${mp[1]}`
	const band = /^(RH|RST|WHST)\.6-8\.(\d+)\.?([a-fA-F])?$/i.exec(c)
	if (band) {
		const code = `${band[1]!.toUpperCase()}.6-8.${band[2]}${band[3] ? "." + band[3].toLowerCase() : ""}`
		return BY_CODE.has(code) ? code : null
	}
	const ela = /^(RL|RI|RF|W|SL|L)\.([K1-8])\.(\d+)\.?([a-jA-J])?$/i.exec(c)
	if (ela) {
		const code = `${ela[1]!.toUpperCase()}.${ela[2]!.toUpperCase()}.${ela[3]}${ela[4] ? "." + ela[4].toLowerCase() : ""}`
		return BY_CODE.has(code) ? code : null
	}
	const m =
		/^([K1-8])\.(CC|OA|NBT|NF|MD|G|RP|NS|EE|F|SP)\.(?:([A-D])\.)?(\d+)\.?([a-dA-D])?$/i.exec(c)
	if (m) {
		const grade = m[1]!.toUpperCase()
		const dom = m[2]!.toUpperCase()
		const pool = grade === "K" ? STANDARDS : GRADE_STANDARDS[Number(grade) as GradeNumber]
		const hit = pool.find((s) => {
			const p = /^[K1-8]\.(\w+)\.([A-D])\.(\d+)(?:\.([a-d]))?$/.exec(s.code)
			return (
				p &&
				p[1] === dom &&
				p[3] === m[4] &&
				(!m[3] || p[2] === m[3].toUpperCase()) &&
				(p[4] ?? "") === (m[5]?.toLowerCase() ?? "")
			)
		})
		return hit ? hit.code : null
	}
	return null
}

export function standard(code: StandardCode): Standard {
	const s = BY_CODE.get(normalizeStandard(code) ?? code)
	if (!s) throw new Error(`Unknown Common Core standard ${code}`)
	return s
}

/** Common Core Standards for Mathematical Practice, used across all grades. */
export const MATH_PRACTICES: Standard[] = [
	["MP1", "Make sense of problems and persevere in solving them."],
	["MP2", "Reason abstractly and quantitatively."],
	["MP3", "Construct viable arguments and critique the reasoning of others."],
	["MP4", "Model with mathematics."],
	["MP5", "Use appropriate tools strategically."],
	["MP6", "Attend to precision."],
	["MP7", "Look for and make use of structure."],
	["MP8", "Look for and express regularity in repeated reasoning."],
].map(([code, text]) => ({
	code: code!,
	subject: "Math" as const,
	domain: "Mathematical Practice",
	text: text!,
}))
for (const p of MATH_PRACTICES) BY_CODE.set(p.code, p)

/** Practices with no Common Core code (motor, social-emotional, science) are tagged with these program codes. */
export const PROGRAM_CODES: Standard[] = [
	{
		code: "PK.MOTOR",
		subject: "Program",
		domain: "Physical development (Head Start ELOF)",
		text: "Fine and gross motor skills: grip, tracing, cutting, balance, catching.",
	},
	{
		code: "PK.SEL",
		subject: "Program",
		domain: "Social and emotional development (Head Start ELOF)",
		text: "Naming feelings, calming down, taking turns, friendship and empathy.",
	},
	{
		code: "PK.EF",
		subject: "Program",
		domain: "Executive function (Harvard Center on the Developing Child)",
		text: "Working memory, self-control and flexible thinking through games.",
	},
	{
		code: "PK.SCI",
		subject: "Program",
		domain: "Science and world (NGSS Kindergarten)",
		text: "Observing, asking questions and predicting about plants, animals, weather, forces and materials.",
	},
	{
		code: "PK.CS",
		subject: "Program",
		domain: "Computational thinking and AI literacy (CSTA K-2, AI4K12)",
		text: "Step-by-step instructions, finding and fixing mistakes, repeats, and how computers learn from examples and guess the next word.",
	},
]
for (const p of PROGRAM_CODES) BY_CODE.set(p.code, p)

/** Science and social studies standards, Kindergarten to Grade 8 (S and H units). */
export const KNOWLEDGE_STANDARDS: readonly Standard[] = [...SCIENCE_STANDARDS, ...SOCIAL_STANDARDS]
for (const s of KNOWLEDGE_STANDARDS) BY_CODE.set(s.code, s)
const KNOWLEDGE_CODES = new Set(KNOWLEDGE_STANDARDS.map((s) => s.code))

/** The grades (0 for Kindergarten) a science or social studies code belongs to; empty for any other code. */
export function knowledgeGrades(code: StandardCode): readonly number[] {
	if (!KNOWLEDGE_CODES.has(code)) return []
	const at = code.startsWith("D2.")
		? code.slice(code.lastIndexOf(".") + 1)
		: code.split(/-(?=[A-Z]{2})/)[0]!
	if (at === "K") return [0]
	if (at === "K-2") return [0, 1, 2]
	if (at === "3-5") return [3, 4, 5]
	if (at === "MS" || at === "6-8") return [6, 7, 8]
	return [Number(at)]
}
