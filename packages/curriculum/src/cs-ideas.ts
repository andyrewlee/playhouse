/**
 * Reference lists for the "Computer science twist" section a lesson's teacher's edition may carry:
 * the CSTA K-12 Computer Science Standards (2017), Levels 1A (ages 5 to 7), 1B (ages 8 to 11) and 2 (ages 11 to
 * 14, grades 6 to 8), and the AI4K12 Five Big
 * Ideas in AI. They are not course standards: a twist names them in prose, and lessons stay tagged
 * with their Common Core and program codes. Texts are shortened from the CSTA progression chart
 * (csteachers.org) and AI4K12.org.
 */

export interface CsIdea {
	code: string
	area: string
	text: string
}

export const CSTA_1A: readonly CsIdea[] = [
	[
		"1A-CS-01",
		"Computing Systems",
		"Select and operate software to do a task, knowing people use technology differently.",
	],
	[
		"1A-CS-02",
		"Computing Systems",
		"Name the common physical parts of a computer and what they do.",
	],
	[
		"1A-CS-03",
		"Computing Systems",
		"Describe basic hardware and software problems using accurate terminology.",
	],
	[
		"1A-NI-04",
		"Networks and the Internet",
		"Explain what passwords are and why we use them, and use strong ones.",
	],
	[
		"1A-DA-05",
		"Data and Analysis",
		"Store, copy, search, retrieve, modify and delete information, and call it data.",
	],
	["1A-DA-06", "Data and Analysis", "Collect and present the same data in various visual formats."],
	[
		"1A-DA-07",
		"Data and Analysis",
		"Identify and describe patterns in data visualizations, such as charts or graphs, to make predictions.",
	],
	[
		"1A-AP-08",
		"Algorithms and Programming",
		"Model daily processes by creating and following algorithms (sets of step-by-step instructions) to complete tasks.",
	],
	[
		"1A-AP-09",
		"Algorithms and Programming",
		"Model the way programs store and manipulate data by using numbers or other symbols to represent information.",
	],
	[
		"1A-AP-10",
		"Algorithms and Programming",
		"Develop programs with sequences and simple loops, to express ideas or address a problem.",
	],
	[
		"1A-AP-11",
		"Algorithms and Programming",
		"Decompose (break down) the steps needed to solve a problem into a precise sequence of instructions.",
	],
	[
		"1A-AP-12",
		"Algorithms and Programming",
		"Develop plans that describe a program's sequence of events, goals, and expected outcomes.",
	],
	[
		"1A-AP-13",
		"Algorithms and Programming",
		"Give attribution when using the ideas and creations of others while developing programs.",
	],
	[
		"1A-AP-14",
		"Algorithms and Programming",
		"Debug (identify and fix) errors in an algorithm or program that includes sequences and simple loops.",
	],
	[
		"1A-AP-15",
		"Algorithms and Programming",
		"Using correct terminology, describe steps taken and choices made during the iterative process of program development.",
	],
	[
		"1A-IC-16",
		"Impacts of Computing",
		"Compare how people live and work before and after the adoption of new computing technology.",
	],
	["1A-IC-17", "Impacts of Computing", "Work respectfully and responsibly with others online."],
	[
		"1A-IC-18",
		"Impacts of Computing",
		"Keep login information private, and log off of devices appropriately.",
	],
].map(([code, area, text]) => ({ code: code!, area: area!, text: text! }))

/**
 * CSTA Level 1B (ages 8 to 11, grades 3 to 5), for the grade 3 to 5 twists. Checked against the CSTA progression
 * chart (csteachers.org, 2017 standards), shortened for parents.
 */
export const CSTA_1B: readonly CsIdea[] = [
	[
		"1B-CS-01",
		"Computing Systems",
		"Describe how internal and external parts of computing devices work together as a system.",
	],
	[
		"1B-CS-02",
		"Computing Systems",
		"Model how computer hardware and software work together as a system to do tasks.",
	],
	[
		"1B-CS-03",
		"Computing Systems",
		"Find possible fixes for simple hardware and software problems using common troubleshooting steps.",
	],
	[
		"1B-NI-04",
		"Networks and the Internet",
		"Model how information is broken into packets, sent across networks and put back together at the other end.",
	],
	[
		"1B-NI-05",
		"Networks and the Internet",
		"Discuss real-world cybersecurity problems and how personal information can be protected.",
	],
	[
		"1B-DA-06",
		"Data and Analysis",
		"Organize and present collected data visually to show relationships and support a claim.",
	],
	[
		"1B-DA-07",
		"Data and Analysis",
		"Use data to show cause and effect, predict outcomes or share an idea.",
	],
	[
		"1B-AP-08",
		"Algorithms and Programming",
		"Compare and refine several algorithms for the same task and decide which is best.",
	],
	[
		"1B-AP-09",
		"Algorithms and Programming",
		"Create programs that use variables to store and change data.",
	],
	[
		"1B-AP-10",
		"Algorithms and Programming",
		"Create programs that use sequences, events, loops and conditionals.",
	],
	[
		"1B-AP-11",
		"Algorithms and Programming",
		"Break problems into smaller, manageable parts to make a solution easier to build.",
	],
	[
		"1B-AP-12",
		"Algorithms and Programming",
		"Change, remix or build on parts of an existing program to add features or make it your own.",
	],
	[
		"1B-AP-13",
		"Algorithms and Programming",
		"Plan a program step by step, taking in other people's views and what users want.",
	],
	[
		"1B-AP-14",
		"Algorithms and Programming",
		"Observe intellectual property rights and give credit when creating or remixing programs.",
	],
	[
		"1B-AP-15",
		"Algorithms and Programming",
		"Test and debug a program or algorithm to make sure it runs as intended.",
	],
	[
		"1B-AP-16",
		"Algorithms and Programming",
		"Take on different roles, such as driver and navigator, when working on a program together.",
	],
	[
		"1B-AP-17",
		"Algorithms and Programming",
		"Describe the choices made while making a program, using comments, presentations and demonstrations.",
	],
	[
		"1B-IC-18",
		"Impacts of Computing",
		"Discuss computing technologies that have changed the world, and how culture shapes them and they shape culture.",
	],
	[
		"1B-IC-19",
		"Impacts of Computing",
		"Brainstorm ways to make computing technology easier for many different people to use.",
	],
	[
		"1B-IC-20",
		"Impacts of Computing",
		"Seek out different points of view to make computational work better.",
	],
	[
		"1B-IC-21",
		"Impacts of Computing",
		"Use public domain or Creative Commons media, and don't copy others' work without permission.",
	],
].map(([code, area, text]) => ({ code: code!, area: area!, text: text! }))

/**
 * CSTA Level 2 (ages 11 to 14, grades 6 to 8), for the grade 6 to 8 twists. Checked against the CSTA progression
 * chart (csteachers.org, 2017 standards), shortened for parents.
 */
export const CSTA_2: readonly CsIdea[] = [
	[
		"2-CS-01",
		"Computing Systems",
		"Recommend improvements to the design of computing devices, based on how people use them.",
	],
	[
		"2-CS-02",
		"Computing Systems",
		"Design projects that combine hardware and software parts to collect and exchange data.",
	],
	[
		"2-CS-03",
		"Computing Systems",
		"Systematically find and fix problems with computing devices and their parts.",
	],
	[
		"2-NI-04",
		"Networks and the Internet",
		"Model the role of protocols (agreed rules) in sending data across networks and the Internet.",
	],
	[
		"2-NI-05",
		"Networks and the Internet",
		"Explain how physical and digital security measures protect electronic information.",
	],
	[
		"2-NI-06",
		"Networks and the Internet",
		"Apply several methods of encryption to model sending information securely.",
	],
	["2-DA-07", "Data and Analysis", "Represent data using several encoding schemes."],
	[
		"2-DA-08",
		"Data and Analysis",
		"Collect data with computational tools and transform it to make it more useful and reliable.",
	],
	["2-DA-09", "Data and Analysis", "Refine computational models based on the data they generate."],
	[
		"2-AP-10",
		"Algorithms and Programming",
		"Use flowcharts or pseudocode to address complex problems as algorithms.",
	],
	[
		"2-AP-11",
		"Algorithms and Programming",
		"Create clearly named variables that stand for different types of data and perform operations on their values.",
	],
	[
		"2-AP-12",
		"Algorithms and Programming",
		"Design and develop programs step by step that combine control structures, including nested loops and compound conditionals.",
	],
	[
		"2-AP-13",
		"Algorithms and Programming",
		"Break problems and subproblems into parts to make programs easier to design, build and review.",
	],
	[
		"2-AP-14",
		"Algorithms and Programming",
		"Create procedures with parameters to organize code and make it easier to reuse.",
	],
	[
		"2-AP-15",
		"Algorithms and Programming",
		"Seek and use feedback from teammates and users to refine a solution that meets users' needs.",
	],
	[
		"2-AP-16",
		"Algorithms and Programming",
		"Use existing code, media and libraries in original programs, and give credit.",
	],
	[
		"2-AP-17",
		"Algorithms and Programming",
		"Systematically test and refine programs using a range of test cases.",
	],
	[
		"2-AP-18",
		"Algorithms and Programming",
		"Share out tasks and keep a project timeline when building something together.",
	],
	[
		"2-AP-19",
		"Algorithms and Programming",
		"Document programs so they are easier to follow, test and debug.",
	],
	[
		"2-IC-20",
		"Impacts of Computing",
		"Compare the tradeoffs of computing technologies that affect people's everyday lives and career options.",
	],
	[
		"2-IC-21",
		"Impacts of Computing",
		"Discuss bias and accessibility in the design of existing technologies.",
	],
	[
		"2-IC-22",
		"Impacts of Computing",
		"Work with many contributors, for example through crowdsourcing or surveys, when creating something computational.",
	],
	[
		"2-IC-23",
		"Impacts of Computing",
		"Describe the tradeoffs between making information public and keeping it private and secure.",
	],
].map(([code, area, text]) => ({ code: code!, area: area!, text: text! }))

/** The AI4K12 Five Big Ideas, each with the plain phrase a twist uses to name it. */
export const AI4K12_BIG_IDEAS: readonly CsIdea[] = [
	["AI4K12-1", "Perception", "computers perceive the world using sensors"],
	[
		"AI4K12-2",
		"Representation and reasoning",
		"computers keep a picture of the world and use it to reason",
	],
	["AI4K12-3", "Learning", "computers can learn from data"],
	["AI4K12-4", "Natural interaction", "computers need many kinds of knowledge to talk with people"],
	["AI4K12-5", "Societal impact", "AI can help or harm people"],
].map(([code, area, text]) => ({ code: code!, area: area!, text: text! }))

const CSTA_CODES = new Set([...CSTA_1A, ...CSTA_1B, ...CSTA_2].map((i) => i.code))

/** The CSTA Level 1A, 1B and 2 codes named in a piece of text, and any such-looking codes that don't exist. */
export function cstaCodesIn(text: string): { known: string[]; unknown: string[] } {
	const found = [...new Set(text.match(/\b(?:1[AB]|2)-[A-Z]{2}-\d{2}\b/g) ?? [])]
	return {
		known: found.filter((c) => CSTA_CODES.has(c)),
		unknown: found.filter((c) => !CSTA_CODES.has(c)),
	}
}

/** The AI4K12 big ideas a piece of text names by their plain phrase (case ignored). */
export function bigIdeasIn(text: string): CsIdea[] {
	const lower = text.toLowerCase()
	return AI4K12_BIG_IDEAS.filter((i) => lower.includes(i.text.toLowerCase()))
}
