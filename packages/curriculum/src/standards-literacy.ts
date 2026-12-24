import type { Standard } from "./types"

/**
 * Common Core State Standards for Literacy in History/Social Studies, Science and Technical Subjects,
 * Grades 6 to 8. They are written for the grades 6 to 8 band as a whole, not for one grade. The program
 * teaches each strand in one grade, in its own unit, and the later grades use it in their reading and
 * writing units: history reading (RH) in Grade 6, science and technical reading (RST) in Grade 7, and
 * writing in history, science and technical subjects (WHST) in Grade 8. `text` is a plain wording for
 * parents; the exact wording is in official.ts. (WHST.6-8.3 does not exist: narrative writing is not
 * required in these subjects.)
 */
export const HISTORY_READING_6_8: Standard[] = [
	{
		code: "RH.6-8.1",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Cite specific evidence from the text to support an analysis of primary sources (made at the time) and secondary sources (written later).",
	},
	{
		code: "RH.6-8.2",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Find the central ideas or information of a primary or secondary source, and summarize it accurately, kept apart from what the reader already knew or thinks.",
	},
	{
		code: "RH.6-8.3",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Identify the key steps in a text's description of a history or civics process, such as how a bill becomes a law.",
	},
	{
		code: "RH.6-8.4",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Work out what words and phrases mean as they are used in a text, including history and social studies vocabulary.",
	},
	{
		code: "RH.6-8.5",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Describe how a text presents information: in time order, by comparing, or by cause and effect.",
	},
	{
		code: "RH.6-8.6",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Identify the parts of a text that show the author's point of view or purpose, such as loaded words or facts put in or left out.",
	},
	{
		code: "RH.6-8.7",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Combine information from charts, graphs, photographs, videos or maps with the other information in print and digital texts.",
	},
	{
		code: "RH.6-8.8",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Tell apart fact, opinion and reasoned judgment in a text.",
	},
	{
		code: "RH.6-8.9",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "Analyze how a primary source and a secondary source on the same topic relate to each other.",
	},
	{
		code: "RH.6-8.10",
		subject: "ELA",
		domain: "Reading: Literacy in History/Social Studies",
		text: "By the end of grade 8, read and understand history and social studies texts of grades 6 to 8 difficulty on their own, with skill.",
	},
]

export const SCIENCE_READING_6_8: Standard[] = [
	{
		code: "RST.6-8.1",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Cite specific evidence from the text to support an analysis of science and technical texts.",
	},
	{
		code: "RST.6-8.2",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Find the central ideas or conclusions of a text, and summarize it accurately, kept apart from what the reader already knew or thinks.",
	},
	{
		code: "RST.6-8.3",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Follow a multistep procedure exactly when doing an experiment, taking measurements or doing a technical task.",
	},
	{
		code: "RST.6-8.4",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Work out what symbols, key terms and other science or technical words and phrases mean as they are used in a specific grades 6 to 8 science or technical context.",
	},
	{
		code: "RST.6-8.5",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Analyze how an author organizes a science or technical text, including how the major sections add to the whole and to understanding the topic.",
	},
	{
		code: "RST.6-8.6",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Analyze why the author explains something, describes a procedure or discusses an experiment in a text.",
	},
	{
		code: "RST.6-8.7",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Combine number or technical information given in words with the same information shown visually, such as in a flowchart, diagram, model, graph or table.",
	},
	{
		code: "RST.6-8.8",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Tell apart facts, reasoned judgment based on research findings, and speculation in a text.",
	},
	{
		code: "RST.6-8.9",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "Compare and contrast what is learned from experiments, simulations, video or multimedia with what is learned from reading a text on the same topic.",
	},
	{
		code: "RST.6-8.10",
		subject: "ELA",
		domain: "Reading: Literacy in Science and Technical Subjects",
		text: "By the end of grade 8, read and understand science and technical texts of grades 6 to 8 difficulty on their own, with skill.",
	},
]

export const DISCIPLINE_WRITING_6_8: Standard[] = [
	{
		code: "WHST.6-8.1.a",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "In an argument about a history, science or technical topic, introduce the claim, acknowledge and set it apart from other or opposing claims, and organize the reasons and evidence logically.",
	},
	{
		code: "WHST.6-8.1.b",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Support the claim with logical reasoning and relevant, accurate data and evidence from credible sources that show understanding of the topic or text.",
	},
	{
		code: "WHST.6-8.1.c",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Use words, phrases and clauses that tie the argument together and make clear how the claim, counterclaims, reasons and evidence relate.",
	},
	{
		code: "WHST.6-8.1.d",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Set up and keep a formal style in the argument.",
	},
	{
		code: "WHST.6-8.1.e",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "End the argument with a concluding statement or section that follows from and supports it.",
	},
	{
		code: "WHST.6-8.2.a",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "In an informative piece about a history, science or technical topic (including an event, an experiment or a process), introduce the topic and preview what follows; group ideas into broader categories; and use headings, charts, tables or media where they help the reader.",
	},
	{
		code: "WHST.6-8.2.b",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Develop the topic with relevant, well-chosen facts, definitions, concrete details, quotations or other information and examples.",
	},
	{
		code: "WHST.6-8.2.c",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Use fitting, varied transitions that tie the piece together and make clear how the ideas relate.",
	},
	{
		code: "WHST.6-8.2.d",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Use precise language and the subject's own vocabulary to inform about or explain the topic.",
	},
	{
		code: "WHST.6-8.2.e",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Set up and keep a formal style and an objective tone.",
	},
	{
		code: "WHST.6-8.2.f",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "End with a concluding statement or section that follows from and supports the information or explanation.",
	},
	{
		code: "WHST.6-8.4",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Write clearly and coherently, with development, organization and style that fit the task, purpose and audience.",
	},
	{
		code: "WHST.6-8.5",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "With some guidance and support from adults and peers, strengthen writing by planning, revising, editing, rewriting or trying a new approach, focusing on how well the purpose and audience are served.",
	},
	{
		code: "WHST.6-8.6",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Use technology, including the internet, to produce and publish writing and to show clearly how information and ideas relate.",
	},
	{
		code: "WHST.6-8.7",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Do short research projects to answer a question (including one the writer asks), drawing on several sources and coming up with further focused questions to explore.",
	},
	{
		code: "WHST.6-8.8",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Gather relevant information from several print and digital sources, searching well; judge how credible and accurate each source is; and quote or paraphrase others' data and conclusions without plagiarizing, citing them in a standard format.",
	},
	{
		code: "WHST.6-8.9",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Draw evidence from informational texts to support analysis, reflection and research.",
	},
	{
		code: "WHST.6-8.10",
		subject: "ELA",
		domain: "Writing: Literacy in History/Social Studies, Science and Technical Subjects",
		text: "Write routinely, over long stretches (with time to reflect and revise) and short ones (one sitting or a day or two), for a range of history, science and technical tasks, purposes and audiences.",
	},
]

/** The grade that teaches each strand of the band. */
export const LITERACY_GRADE: Record<"RH" | "RST" | "WHST", 6 | 7 | 8> = { RH: 6, RST: 7, WHST: 8 }
