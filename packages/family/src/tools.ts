/**
 * The MCP tools a parent's agent sees, built with Effect's McpServer. Each is a thin wrapper over
 * FamilySession (session.ts) for one kid, or over the family itself (kids, pictures, progress).
 * Reading tools are marked read-only, so an agent can let them run without asking; every change is
 * saved for that kid alone, never in the shared course, and can be undone.
 */
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { McpServer, Tool, Toolkit } from "effect/ai"
import {
	SUBJECT_IDS,
	TEACHING,
	WeekEditSchema,
	type SubjectApart,
	type Together,
} from "@playhouse/curriculum"
import { KEEP_OUT } from "./api"
import type { DaysAsked, Marked } from "./school"
import { MATERIAL_PARTS, materialKinds, NotSaved, type FamilySession } from "./session"

export const SERVER_NAME = "playhouse"
export const SERVER_VERSION = "0.1.0"

export const INSTRUCTIONS = `Playhouse is a whole homeschool from pre-K to Grade 8: math and English on the Common Core standards, science, history, games, worksheets and checks, planned day by day. These tools run it with a parent and personalize it for their kids.
The parent teaches, usually with no training and maybe without knowing what Common Core is. Use plain words and explain any school word you need.
Lessons belong to units, and units to levels: k1 (pre-K, age 3 to 4), k2 (pre-K, age 4 to 5), k3 (Kindergarten), g1 to g8 (Grades 1 to 8).
Each kid has their own version. Your changes go only into that kid's version, never into the shared library, and each one can be undone.

Start with list_kids: it says who the kids are, their level and what they like. With more than one kid, pass kid on every call that takes it.
get_progress says what a kid has tried and found hard, with the questions they missed and what they chose. Use it before making something easier or harder.

get_plan is the day's list, the week and the year; mark_done ticks things off; do_again puts a lesson back; get_records is the school record. For "what do we do today", "are we on track" or "what do I need for my state", start there.
"This week's math" is what get_plan's week says is planned for math: change each of those lessons, for each has its own id. The weekly math mix is mixed review beside them: leave it unless the parent means it too (set_week changes it). When none is left this week, say so and look at next week: get_plan with its Monday.
For a trip, visitors or a rest, set_days_off, then read get_plan with the Monday of that week: the lessons move to the days that are left. Offer to theme those lessons around where they go. When they are back, mark_done can keep what they saw and learned.
When a parent asks how to teach something, read the lesson (its grown-up's guide), the unit's "Learn it yourself first" guide and get_teaching_guide, and answer from them.
When someone else teaches for a day, or reads another language, there is no page of their own: add a section for them to each lesson of that day (set_lesson_section), in their language. It is on the lesson's page, below its own sections, for the parent to open for them or copy into a message. The app itself is in English.

What can change for a kid:
- A lesson: title, goal, "I can" line, minutes, materials, words, the on-screen screens, the grown-up's guide, the wording of its checks, its worksheets and its games.
- A unit: title, theme, guide, hands-on activities, checks and manipulatives.
- A level: its guide and the wording of its readiness checks.
- Pictures: add_picture keeps the family's own (a drawing of their dog, a favorite dinosaur). Use one as "my:<name>" in screens, moving games and "questions" worksheets.
- Games: every lesson already plays as ten moving games (by touch, keys or camera). set_games adds the family's own, put together from blocks: how the child moves, what the things do, what is asked, and who and what it looks like.

Never keep a child's last name, birthdate or photo anywhere: not in notes, a lesson, a worksheet or a picture. A first name or nickname and a level are enough. If the parent gives you one, leave it out and say so.

How to work:
- Find things with list_lessons (words, or a code such as K.CC.4 or 3.OA.A.1), then read one with get_lesson, get_unit or get_level first.
- Change the wrapping, not the skill: ids and standards stay. Re-theme around what the kid likes, change words, materials, screens, worksheets, games and guides.
- To make something easier or harder, move one step: smaller or larger numbers, fewer or more choices, more or fewer hints. Say what you changed.
- Keep it playful and short, with an easier and a harder way.
- Picture words for a letter must start with that letter's sound. Write "your child" for the parent.
- Before replacing screens, read get_screen_types; copy the lesson's own screens and change them. When a question is about a graph, coins or a shape, draw it in the screen's "look" and don't say in words what it shows.
- Before adding worksheets, manipulatives or games, read get_material_kinds: each kind has an example to copy.
- For more math practice, easier or harder, first look for freshSkill in get_lesson: a "fresh" worksheet of that skill has problems and answers the app has already worked out. The parent can also open "More problems like these" on the lesson's page themselves.
- To name the parts of something in science or geography, kind "label" has ready diagrams and maps (a plant, a cell, the water cycle, the continents and more) with their answers.
- To practice words, kind "crossword" lays out a puzzle from words and clues; get_unit gives the unit's words with their meanings. The unit's page also has a ready one (Grade 2 and up).
- For other practice, give a lesson two or three worksheets that ask the same skill in different ways, not one long one. Use kind "questions" for your own questions and give each its answer: its answers print on a page at the end, apart from the child's pages. Ask for a story or a sentence with a "write" item, and never send the child to the back of the page. Work every answer out again before you save.
- If the parent gives you a text or notes to work from, ask only what that text says.
- Give each change a note that says why: the parent reads it in their list of changes.
- After a change, tell the parent what changed and give them the link. If they don't like it: undo takes back the latest saved change, one at a time, so one request may need several, and its answer says what came before. When other changes were made since, use revert on that lesson instead: it, or one part of it, goes back to the course's own. To keep some of what you did, write it again without the rest.`

const text = Schema.String
/** A refused or failed call: the tool result is marked as an error, and nothing was saved. */
const Problem = Schema.Struct({ problem: Schema.String })
const opt = Schema.optionalKey
/** A tool that refuses a parameter it doesn't know: passed over in silence, a slip looks like an answer. */
const tool = ((name: string, options: object) =>
	Tool.make(name, options).annotate(Tool.Strict, true)) as unknown as typeof Tool.make
const note = opt(
	Schema.String.annotate({
		description: `Why the family changed it, in a few words (shown to the parent). ${KEEP_OUT}`,
	}),
)
const kid = opt(
	Schema.String.annotate({
		description: "The kid's name or id, from list_kids. May be left out when there is only one.",
	}),
)
const lessonId = Schema.String.annotate({
	description: 'A lesson id from list_lessons, such as "k2-u01-l01".',
})
const unitId = Schema.String.annotate({
	description: 'A unit id from list_units, such as "k2-u01" or "g1-m01".',
})
const levelId = Schema.String.annotate({
	description: 'A level id: "k1", "k2", "k3", "g1" to "g8".',
})
const coursePages = opt(
	Schema.Literals(["keep", "replace"]).annotate({
		description:
			'"keep" (the default) prints the course\'s own pages too; "replace" prints only these.',
	}),
)

const ListLevels = tool("list_levels", {
	description:
		"List the program's levels, with their unit and lesson counts and how many lessons this family changed.",
	parameters: Schema.Struct({ kid }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const ListUnits = tool("list_units", {
	description: "List a level's units in order.",
	parameters: Schema.Struct({ kid, level: levelId }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const ListLessons = tool("list_lessons", {
	description:
		"List lessons in teaching order: by level, by unit, by search (words in the title, goal or standards), or by anywhere (a word or phrase in any part of the lesson, its guide, activities, screens and materials too, such as \"timer\"; it needs a level or a unit, and doesn't read the unit's own guide and activities: get_unit does). All optional, and combined. At most 200.",
	parameters: Schema.Struct({
		kid,
		level: opt(Schema.String),
		unit: opt(Schema.String),
		search: opt(Schema.String),
		anywhere: opt(Schema.String),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetLesson = tool("get_lesson", {
	description:
		"Read one lesson as this family sees it: goal, materials, words, the on-screen screens, the course's worksheet pages as written (coursePages), the teacher's edition and checks, what the family changed and the course's own values for those.",
	parameters: Schema.Struct({ kid, id: lessonId }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetUnit = tool("get_unit", {
	description:
		"Read a unit as this family sees it: its lessons, guide, hands-on activities, checks and manipulatives (the course's and the family's own).",
	parameters: Schema.Struct({ kid, id: unitId }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetLevel = tool("get_level", {
	description:
		"Read a level as this family sees it: its guide for the grown-up and its readiness checks.",
	parameters: Schema.Struct({ kid, level: levelId }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetMaterialKinds = tool("get_material_kinds", {
	description:
		"The worksheet kinds (for set_worksheets and set_unit_pages), the building blocks of moving games and the practice game kinds (for set_games), and the math tools (fraction bars, number lines, arrays, clocks...), each with an example to copy, and the pictures, colors, shapes and other words their fields take.",
	parameters: Schema.Struct({
		kid,
		part: opt(
			Schema.Literals(MATERIAL_PARTS).annotate({
				description: "Only this part, which is much shorter. All of them when left out.",
			}),
		),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetScreenTypes = tool("get_screen_types", {
	description:
		"The on-screen screen types (choose, count, trace, story...) with their fields and rules. Read before set_lesson_screens.",
	parameters: Schema.Struct({ kid }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const PreviewLesson = tool("preview_lesson", {
	description:
		"Show a lesson the way the grown-up and the child will meet it, screen by screen, with anything that breaks the program's rules.",
	parameters: Schema.Struct({ kid, id: lessonId }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const ListChanges = tool("list_changes", {
	description:
		"List everything this family changed, and the last 30 saved changes, newest first, with who made each and why.",
	parameters: Schema.Struct({ kid }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const EditLesson = tool("edit_lesson", {
	description:
		"Change a lesson's title, goal, the child's \"I can\" line, minutes, sessions, materials, manipulatives, vocabulary or the note the grown-up reads before the screens. Give only the fields to change.",
	parameters: Schema.Struct({
		kid,
		id: lessonId,
		title: opt(Schema.String),
		objective: opt(Schema.String.annotate({ description: "The goal, for the grown-up." })),
		objectiveChild: opt(Schema.String.annotate({ description: 'The "I can" line for the child.' })),
		durationMin: opt(Schema.Finite.annotate({ description: "Minutes, a whole number." })),
		sessions: opt(
			Schema.Finite.annotate({ description: "How many sittings the lesson takes, 1 to 10." }),
		),
		materials: opt(
			Schema.Array(Schema.String).annotate({
				description: "What to gather, one item each (replaces the list).",
			}),
		),
		manipulatives: opt(
			Schema.Array(Schema.String).annotate({
				description: "The hands-on things the lesson uses, one each (replaces the list).",
			}),
		),
		vocabulary: opt(
			Schema.Array(Schema.String).annotate({ description: "Words to use (replaces the list)." }),
		),
		parentIntro: opt(
			Schema.String.annotate({ description: "What the grown-up reads before the on-screen part." }),
		),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetLessonScreens = tool("set_lesson_screens", {
	description:
		"Replace a lesson's on-screen part with these screens, in order, written exactly as get_lesson shows them (see get_screen_types). Checked with the course's own rules before saving.",
	parameters: Schema.Struct({
		kid,
		id: lessonId,
		screens: Schema.Array(Schema.Unknown).annotate({
			description: 'Screen objects, each with a "type" and that type\'s fields.',
		}),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetLessonSection = tool("set_lesson_section", {
	description:
		'Rewrite, add or leave out a section of a lesson\'s teacher\'s edition (Markdown), by its heading, such as "Hands-on" or "Questions to ask". A new heading is added after the lesson\'s own sections.',
	parameters: Schema.Struct({
		kid,
		id: lessonId,
		heading: Schema.String,
		markdown: opt(
			Schema.String.annotate({
				description: "The section's new text. Leave out with remove: true.",
			}),
		),
		remove: opt(
			Schema.Boolean.annotate({ description: "True to leave the section out for this family." }),
		),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetActivity = tool("set_activity", {
	description:
		"Rewrite, add or leave out one of a unit's hands-on activities, by its heading (its name). Write it like the unit's own: Skill, Time, You need, How to play, Make it easier, Make it harder.",
	parameters: Schema.Struct({
		kid,
		unit: Schema.String.annotate({ description: 'A unit id, such as "k2-u01".' }),
		heading: Schema.String,
		markdown: opt(Schema.String),
		remove: opt(Schema.Boolean),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetCheck = tool("set_check", {
	description:
		"Reword one check for understanding: a lesson's, a unit's, or a level's readiness check. The check keeps its id and standards; give only the parts to change.",
	parameters: Schema.Struct({
		kid,
		id: Schema.String.annotate({ description: "The lesson, unit or level the check belongs to." }),
		check: Schema.String.annotate({
			description: "The check's id, as get_lesson, get_unit or get_level shows it.",
		}),
		prompt: opt(Schema.String.annotate({ description: "What the grown-up asks or shows." })),
		lookFor: opt(Schema.String.annotate({ description: "What a yes looks like." })),
		ifNotYet: opt(
			Schema.String.annotate({ description: "What to do if the child isn't there yet." }),
		),
		ifEasy: opt(
			Schema.String.annotate({
				description: "What to do if it's easy. Empty to leave this line out.",
			}),
		),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetWorksheets = tool("set_worksheets", {
	description:
		"Give a lesson the family's own worksheet pages (see get_material_kinds), printed from the lesson's page, after or instead of the course's printables. Each page is checked and drawn before it is saved. Replaces the family's earlier worksheets for that lesson.",
	parameters: Schema.Struct({
		kid,
		id: lessonId,
		pages: Schema.Array(Schema.Unknown).annotate({
			description: 'Worksheet objects, each with a "kind" and that kind\'s fields.',
		}),
		coursePages,
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetUnitPages = tool("set_unit_pages", {
	description:
		"Give a unit the family's own manipulatives and cut-outs (worksheet kinds such as manipulative and flashcards, see get_material_kinds), printed after or instead of the course's manipulatives.",
	parameters: Schema.Struct({
		kid,
		unit: unitId,
		pages: Schema.Array(Schema.Unknown),
		coursePages,
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetGames = tool("set_games", {
	description:
		'Give a lesson the family\'s own games (see get_material_kinds): moving games put together from blocks (kind "play"), or practice games, in place of the practice games the app makes from the lesson. revert with "games" goes back.',
	parameters: Schema.Struct({
		kid,
		id: lessonId,
		games: Schema.Array(Schema.Unknown).annotate({
			description: 'Game objects, each with a "kind" and that kind\'s fields, 1 to 8.',
		}),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const EditUnit = tool("edit_unit", {
	description: "Change a unit's title or theme. Give only the fields to change.",
	parameters: Schema.Struct({
		kid,
		unit: unitId,
		title: opt(Schema.String),
		theme: opt(Schema.String),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetUnitGuideSection = tool("set_unit_guide_section", {
	description:
		"Rewrite, add or leave out a section of a unit's guide for the grown-up (Markdown), by its heading. A new heading is added after the guide's own sections.",
	parameters: Schema.Struct({
		kid,
		unit: unitId,
		heading: Schema.String,
		markdown: opt(Schema.String),
		remove: opt(Schema.Boolean),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const week = Schema.Finite.annotate({ description: "The week of the year, 1 to 36" })

const GetWeek = tool("get_week", {
	description:
		"One week beside the lessons, as this kid has it: the art, music and moving ideas, from Grade 1 the week's word work (words to read and spell, tricky words, sentences, a story or meanings), and from Grade 2 the weekly math mix and the week's part of a whole book (what to read, questions with what to listen for, words, and a step of a long piece of writing). Read it before set_week.",
	parameters: Schema.Struct({ kid, level: levelId, week }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const SetWeek = tool("set_week", {
	description:
		"Change a week's art, music or moving idea (body), its word work (a story about what the kid loves, easier words, another spelling), its math mix, or its book talk. An idea is given whole, and so is a mix: work every answer out twice. For another book, give instead with its title and author, and new read, talk and words for each of its weeks. In words and book, give only the fields to change. A word to read or spell must really have the week's spelling; one that breaks the pattern goes in tricky, and a Grade 1 story should use only spellings taught by that week. revert with the level's id and \"week 12\" goes back.",
	parameters: Schema.Struct({ kid, level: levelId, week, ...WeekEditSchema.fields, note }),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const SetLevelGuideSection = tool("set_level_guide_section", {
	description:
		'Rewrite, add or leave out a section of a level\'s guide for the grown-up (Markdown), such as "A typical day", by its heading.',
	parameters: Schema.Struct({
		kid,
		level: levelId,
		heading: Schema.String,
		markdown: opt(Schema.String),
		remove: opt(Schema.Boolean),
		note,
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const Revert = tool("revert", {
	description:
		'Put back the course\'s own version of a lesson, unit or level, whatever else was changed since: all of the family\'s changes to it, or just one field ("screens", "title", "worksheets", "games", "pages"...), a section or activity heading, or a check id.',
	parameters: Schema.Struct({
		kid,
		id: Schema.String.annotate({ description: "A lesson, unit or level id." }),
		what: opt(Schema.String),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Destructive, false)

const Undo = tool("undo", {
	description:
		"Undo the kid's last saved change, whoever made it. It takes back one change at a time: when one request was saved as several, call it once for each. The answer says which change came before. It reaches lessons, units, levels, update_kid and the family's pictures (a picture comes back, or goes, for every kid; what update_kid or a picture replaced can be put back for 30 days). It doesn't reach set_days_off, mark_done or do_again: take those back with their own remove: true.",
	parameters: Schema.Struct({ kid }),
	success: text,
	failure: Problem,
}).annotate(Tool.Destructive, false)

const ListKids = tool("list_kids", {
	description:
		"The family's kids: each one's name, level, any subject taken from another grade, how they are catching up, whether timers are off, what they like and the parent's notes, and the family's own pictures. Call this first.",
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const UpdateKid = tool("update_kid", {
	description: `Keep what the parent tells you about a kid, so every later session knows it: what they like, notes on how they learn, the level they are on, or a grade for one subject when they are ahead or behind in it, from Kindergarten up (before Kindergarten, only a later grade's math). The subjects are math; english, which is reading, writing, grammar, spelling and the whole books together (for reading words alone, use catchUp); and world, science and history. A subject given the kid's own level goes back to it. timers: false keeps clocks off their work. Give only what changed. Interests and notes replace what is there (an empty list or text clears them), so read them in list_kids first and keep the parent's own words. Notes tell you and other agents how to work: they change no lesson by themselves. undo puts back what was there, and the answer says what that was. ${KEEP_OUT}`,
	parameters: Schema.Struct({
		kid,
		level: opt(levelId),
		interests: opt(Schema.Array(Schema.String)),
		notes: opt(Schema.String.annotate({ description: KEEP_OUT })),
		subjects: opt(
			Schema.Struct({ math: opt(levelId), english: opt(levelId), world: opt(levelId) }),
		),
		catchUp: opt(
			Schema.Struct({
				math: opt(Schema.Union([Schema.Boolean, Schema.Literal("every")])),
				extraMath: opt(Schema.Boolean),
				reading: opt(Schema.String),
			}).annotate({
				description:
					'For a kid behind their own level, when the parent wants to catch up; keep level at the grade they are catching up to. math: true, with subjects.math at the grade math starts from, takes only the units later math is built on, then all of their own level\'s; it leaves out most shapes, measuring and charts. math: "every" takes every unit of the grades between, which is slower and leaves nothing out. Ask the parent which, and never choose for them. extraMath: true adds a second math lesson on four days a week. reading: a level (or "none" to stop) gives one word lesson a day (15 to 30 minutes) from there, for a kid who can\'t read words smoothly, while the rest of their English stays and its texts are read aloud to them. get_plan says how many weeks are left to their own level: pass it on as the pace if every lesson is done, never as a promise, and say that it can take more than a year and is no shame. A unit the kid already knows: give its check first (get_unit) and, if they pass, mark_done with its check keys from get_plan (passOver); its lessons are then passed over.',
			}),
		),
		timers: opt(
			Schema.Boolean.annotate({
				description:
					"false for a child who is upset by being timed, true to allow timers again. Off, no week of the math mix is timed, and pages whose games use a timer tell the parent to play without it. It rewrites no lesson, so leave clocks out of what you make for this kid too. The one-minute read still measures a minute, which the child never sees.",
			}),
		),
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const GetProgress = tool("get_progress", {
	description:
		"What a kid has tried lately and struggled with, lesson by lesson: how many answers were right on the first try, when, and the latest questions they missed with what they chose first (gotThere says whether they had it right in the end). Read it before making something easier or harder. When most of a lesson needed help, offer the parent do_again.",
	parameters: Schema.Struct({ kid }),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const dayParam = (what: string) =>
	opt(Schema.String.annotate({ description: `${what}, as YYYY-MM-DD, where the family is.` }))

const GetPlan = tool("get_plan", {
	description:
		"What a kid does today, in order, with what is done; the week, day by day, with the lessons planned and the days off; how far each subject's year has got; what the parent should read tonight; the lessons due for review today, as the app's Today shows them (reviewsDue: a lesson only marked done is asked about soon after too, which is a first look and not a sign it went badly); and this week's art, music and moving ideas. Books to read come only when no day is given. The plan works itself out from what was marked done, so nothing is ever late: after days missed it goes on from there. A lesson tried on screen on an earlier day counts as done too, even if it went badly (get_progress says how it went); do_again puts it back on the list. The year is 36 school weeks for each subject, so a subject in week 2 has about 34 to go.",
	parameters: Schema.Struct({
		kid,
		day: dayParam("The day to plan, today unless given. For next week, give its Monday"),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const SetDaysOff = tool("set_days_off", {
	description:
		"Take days off school in the plan, for a trip, visitors, a holiday or a rest: nothing is planned on them, and the lessons wait for the next school day. The parent sees them on Today. Give every day, with what they are for in a few words. remove: true makes them school days again. To plan a week around a trip, use this first, then get_plan for that Monday.",
	parameters: Schema.Struct({
		kid,
		days: Schema.Array(Schema.String).annotate({
			description: "The days, each as YYYY-MM-DD. Weekends need none.",
		}),
		why: opt(
			Schema.String.annotate({
				description: `What they are for, such as "Trip to the lake". ${KEEP_OUT}`,
			}),
		),
		remove: opt(Schema.Boolean),
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const MarkDone = tool("mark_done", {
	description:
		"Mark something done in the school log, when the parent says it was. Give a key from get_plan, or a title, subject and minutes for something of the family's own (a museum trip, a swimming lesson). remove: true takes a mark off, by its key from get_records. Only mark what the parent says happened: this is a school record.",
	parameters: Schema.Struct({
		kid,
		day: dayParam("The day it was done, today unless given"),
		key: opt(Schema.String),
		title: opt(Schema.String.annotate({ description: KEEP_OUT })),
		subject: opt(Schema.Literals(SUBJECT_IDS)),
		minutes: opt(Schema.Finite),
		remove: opt(Schema.Boolean),
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, false)

const DoAgain = tool("do_again", {
	description:
		"Put a lesson the kid has done back on the list, to do once more: one that went badly, or one the parent wants to repeat. It comes before the subject's next lesson, for all of its days, and what it was done before stays in the school record. remove: true takes it off again. Ask the parent first unless they said so. If it was too hard, also make it one step easier.",
	parameters: Schema.Struct({ kid, lesson: lessonId, remove: opt(Schema.Boolean) }),
	success: text,
	failure: Problem,
}).annotate(Tool.Destructive, false)

const GetRecords = tool("get_records", {
	description:
		"The school record: days taught, hours by subject and what was done, for this school year (July to June) or between two dates. Use it to help a parent with what their state asks for. Send them to their state's own education site for the rules.",
	parameters: Schema.Struct({
		kid,
		from: dayParam("The first day"),
		to: dayParam("The last day"),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const GetTeachingGuide = tool("get_teaching_guide", {
	description:
		"How to teach, for a parent who has never done it: what Common Core is, how a day runs, asking instead of telling, what to do when a child is stuck or upset, whether a child is behind or ahead, the law and records. Read the chapter that fits before you give teaching advice.",
	parameters: Schema.Struct({
		chapter: opt(Schema.Literals(TEACHING.map((c) => c.id))),
	}),
	success: text,
	failure: Problem,
}).annotate(Tool.Readonly, true)

const AddPicture = tool("add_picture", {
	description:
		'Keep one of the family\'s own pictures, to use as "my:<name>" wherever a picture key goes in screens, moving games and "questions" worksheets (which print SVG, PNG and JPEG, not WebP). Give an SVG as text, or a PNG, JPEG or WebP as base64. At most 256 KB, and 2048 dots each way. A drawing, a pet or a thing, never a photo of a child; no last name or birthdate in it either. A name already used is refused, unless replace is true: then the new picture shows in the lessons of every kid, and undo brings the old one back.',
	parameters: Schema.Struct({
		name: Schema.String.annotate({
			description: 'Lowercase letters, numbers and dashes, such as "rex" or "our-cat".',
		}),
		label: Schema.String.annotate({
			description: "What the picture shows, in a word or two. It is spoken to the child.",
		}),
		svg: opt(Schema.String.annotate({ description: "The whole <svg> element, with a viewBox." })),
		base64: opt(Schema.String),
		type: opt(Schema.Literals(["image/png", "image/jpeg", "image/webp"])),
		replace: opt(
			Schema.Boolean.annotate({
				description: "True only when the parent wants the picture of that name replaced.",
			}),
		),
	}),
	success: text,
	failure: Problem,
})
	.annotate(Tool.Destructive, false)
	.annotate(Tool.Idempotent, true)

const RemovePicture = tool("remove_picture", {
	description:
		"Take away one of the family's own pictures. undo brings it back, for 30 days. Refused while a lesson still shows it.",
	parameters: Schema.Struct({ name: Schema.String }),
	success: text,
	failure: Problem,
}).annotate(Tool.Destructive, true)

export const FamilyToolkit = Toolkit.make(
	ListKids,
	UpdateKid,
	GetPlan,
	SetDaysOff,
	MarkDone,
	DoAgain,
	GetRecords,
	GetTeachingGuide,
	GetProgress,
	AddPicture,
	RemovePicture,
	ListLevels,
	ListUnits,
	ListLessons,
	GetLesson,
	GetUnit,
	GetLevel,
	GetMaterialKinds,
	GetScreenTypes,
	PreviewLesson,
	ListChanges,
	EditLesson,
	SetLessonScreens,
	SetLessonSection,
	SetActivity,
	SetCheck,
	SetWorksheets,
	SetUnitPages,
	SetGames,
	EditUnit,
	SetUnitGuideSection,
	SetLevelGuideSection,
	GetWeek,
	SetWeek,
	Revert,
	Undo,
)

const problem = (e: unknown) => ({
	problem:
		e instanceof NotSaved
			? e.message
			: `Something went wrong: ${e instanceof Error ? e.message : String(e)}`,
})
const show = (out: string | object) =>
	typeof out === "string" ? out : JSON.stringify(out, null, 1)

const runAsync = (
	f: () => Promise<string | object>,
): Effect.Effect<string, { readonly problem: string }> =>
	Effect.tryPromise({ try: async () => show(await f()), catch: problem })

const removeOr = (p: {
	markdown?: string | undefined
	remove?: boolean | undefined
}): string | null => {
	if (p.remove) return null
	if (p.markdown === undefined) throw new NotSaved("Give markdown, or remove: true.")
	return p.markdown
}

/** What the tools need of the family: its kids and pictures, and a session on one kid's version. */
export interface FamilyDesk {
	readonly kids: () => object
	/** The screen types and their fields (docs/screen-types.md). */
	readonly screenTypes: () => Promise<string>
	readonly updateKid: (
		kid: string | undefined,
		change: {
			readonly level?: string | undefined
			readonly interests?: ReadonlyArray<string> | undefined
			readonly notes?: string | undefined
			readonly subjects?: Readonly<Partial<Record<SubjectApart, string | undefined>>> | undefined
			readonly timers?: boolean | undefined
			readonly catchUp?:
				| {
						readonly math?: boolean | "every" | undefined
						readonly extraMath?: boolean | undefined
						readonly reading?: string | undefined
				  }
				| undefined
		},
	) => string
	/** The course's own worksheet pages for a lesson, as its makers wrote them. */
	readonly coursePages: (lesson: string) => Promise<unknown>
	/** A level's own books, ideas and word work, before the family's changes. */
	readonly together: (level: string) => Promise<Together | undefined>
	readonly progress: (kid: string | undefined) => Promise<object>
	readonly plan: (kid: string | undefined, day: string | undefined) => Promise<object>
	readonly records: (
		kid: string | undefined,
		range: { readonly from?: string | undefined; readonly to?: string | undefined },
	) => Promise<object>
	readonly setDaysOff: (kid: string | undefined, asked: DaysAsked) => string
	readonly markDone: (kid: string | undefined, given: Marked) => Promise<string>
	readonly doAgain: (
		kid: string | undefined,
		asked: { readonly lesson: string; readonly remove?: boolean | undefined },
	) => Promise<string>
	readonly addPicture: (picture: {
		readonly name: string
		readonly label: string
		readonly svg?: string | undefined
		readonly base64?: string | undefined
		readonly type?: string | undefined
		readonly replace?: boolean | undefined
	}) => string
	readonly removePicture: (name: string) => string
	/** A session on a kid's version, with the levels these ids are in loaded in full. */
	readonly session: (
		kid: string | undefined,
		ids: ReadonlyArray<string>,
		access: "read" | "write",
	) => Promise<FamilySession>
}

/** Who is calling, worked out on each call: the family's desk as that agent may use it. */
export type OpenDesk = Effect.Effect<FamilyDesk, { readonly problem: string }>

/** The tools' handlers over one family. */
export function familyHandlers(open: OpenDesk) {
	const at = (f: (desk: FamilyDesk) => string | object | Promise<string | object>) =>
		Effect.flatMap(open, (desk) => runAsync(async () => f(desk)))
	type ForKid = { readonly kid?: string | undefined }
	const reading =
		<P extends ForKid>(
			ids: (p: P) => ReadonlyArray<string>,
			f: (s: FamilySession, p: P) => string | object,
		) =>
		(p: P) =>
			at(async (desk) => f(await desk.session(p.kid, ids(p), "read"), p))
	const writing =
		<P extends ForKid>(
			ids: (p: P) => ReadonlyArray<string>,
			f: (s: FamilySession, p: P) => string | Promise<string>,
		) =>
		(p: P) =>
			at(async (desk) => f(await desk.session(p.kid, ids(p), "write"), p))
	const none = () => []
	const byId = (p: { readonly id: string }) => [p.id]
	const byUnit = (p: { readonly unit: string }) => [p.unit]
	const byLevel = (p: { readonly level: string }) => [p.level]
	type Tools = typeof FamilyToolkit.tools
	type Given<Name extends keyof Tools> = Tool.Parameters<Tools[Name]>
	return FamilyToolkit.toLayer({
		list_kids: () => at((desk) => desk.kids()),
		update_kid: ({ kid, ...change }) => at((desk) => desk.updateKid(kid, change)),
		get_plan: ({ kid, day }) => at((desk) => desk.plan(kid, day)),
		set_days_off: ({ kid, ...asked }) => at((desk) => desk.setDaysOff(kid, asked)),
		mark_done: ({ kid, ...given }) => at((desk) => desk.markDone(kid, given)),
		do_again: ({ kid, ...asked }) => at((desk) => desk.doAgain(kid, asked)),
		get_records: ({ kid, ...range }) => at((desk) => desk.records(kid, range)),
		get_teaching_guide: ({ chapter }) =>
			runAsync(async () =>
				chapter === undefined
					? { chapters: TEACHING.map(({ id, title }) => ({ id, title })) }
					: (TEACHING.find((c) => c.id === chapter)?.markdown ?? ""),
			),
		get_progress: ({ kid }) => at((desk) => desk.progress(kid)),
		add_picture: (p) => at((desk) => desk.addPicture(p)),
		remove_picture: ({ name }) => at((desk) => desk.removePicture(name)),
		list_levels: reading<Given<"list_levels">>(none, (s) => s.levels()),
		list_units: reading<Given<"list_units">>(byLevel, (s, p) => s.listUnits(p.level)),
		list_lessons: reading<Given<"list_lessons">>(
			// all of a lesson's words are only in its whole level
			(p) => (p.anywhere === undefined ? [] : [p.unit ?? p.level ?? ""]),
			(s, p) => s.listLessons(p),
		),
		get_lesson: ({ kid, id }) =>
			at(async (desk) => {
				const [session, pages] = await Promise.all([
					desk.session(kid, [id], "read"),
					desk.coursePages(id),
				])
				return session.getLesson(id, pages)
			}),
		get_unit: reading<Given<"get_unit">>(byId, (s, p) => s.getUnit(p.id)),
		get_level: reading<Given<"get_level">>(byLevel, (s, p) => s.getLevel(p.level)),
		get_material_kinds: ({ part }) => runAsync(async () => materialKinds(part)),
		get_screen_types: () => at((desk) => desk.screenTypes()),
		preview_lesson: reading<Given<"preview_lesson">>(byId, (s, p) => s.preview(p.id)),
		list_changes: reading<Given<"list_changes">>(none, (s) => s.changes()),
		edit_lesson: writing<Given<"edit_lesson">>(byId, (s, { id, note: n, kid: _kid, ...fields }) =>
			s.editLesson(id, fields, n),
		),
		set_lesson_screens: writing<Given<"set_lesson_screens">>(byId, (s, p) =>
			s.setScreens(p.id, p.screens, p.note),
		),
		set_lesson_section: writing<Given<"set_lesson_section">>(byId, (s, p) =>
			s.setSection(p.id, p.heading, removeOr(p), p.note),
		),
		set_activity: writing<Given<"set_activity">>(byUnit, (s, p) =>
			s.setActivity(p.unit, p.heading, removeOr(p), p.note),
		),
		set_check: writing<Given<"set_check">>(
			byId,
			(s, { id, check, note: n, kid: _kid, ...fields }) => s.setCheck(id, check, fields, n),
		),
		set_worksheets: writing<Given<"set_worksheets">>(byId, (s, p) =>
			s.setWorksheets(p.id, p.pages, p.coursePages, p.note),
		),
		set_unit_pages: writing<Given<"set_unit_pages">>(byUnit, (s, p) =>
			s.setUnitPages(p.unit, p.pages, p.coursePages, p.note),
		),
		set_games: writing<Given<"set_games">>(byId, (s, p) => s.setGames(p.id, p.games, p.note)),
		edit_unit: writing<Given<"edit_unit">>(byUnit, (s, { unit, note: n, kid: _kid, ...fields }) =>
			s.editUnit(unit, fields, n),
		),
		set_unit_guide_section: writing<Given<"set_unit_guide_section">>(byUnit, (s, p) =>
			s.setUnitGuideSection(p.unit, p.heading, removeOr(p), p.note),
		),
		set_level_guide_section: writing<Given<"set_level_guide_section">>(byLevel, (s, p) =>
			s.setLevelGuideSection(p.level, p.heading, removeOr(p), p.note),
		),
		get_week: (p: Given<"get_week">) =>
			at(async (desk) =>
				(await desk.session(p.kid, [p.level], "read")).getWeek(
					p.level,
					p.week,
					await desk.together(p.level),
				),
			),
		set_week: ({ kid, level, week: n, note: why, ...given }: Given<"set_week">) =>
			at(async (desk) =>
				(await desk.session(kid, [level], "write")).setWeek(
					level,
					n,
					given,
					await desk.together(level),
					why,
				),
			),
		revert: writing<Given<"revert">>(byId, (s, p) => s.revert(p.id, p.what)),
		undo: writing<Given<"undo">>(none, (s) => s.undo()),
	})
}

/** Every registration of the server, for one family. */
export function familyRegistrations(open: OpenDesk) {
	return McpServer.toolkit(FamilyToolkit).pipe(Layer.provide(familyHandlers(open)))
}
