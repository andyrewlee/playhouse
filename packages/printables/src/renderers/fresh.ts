import {
	FRESH_COUNT,
	freshSet,
	freshSkill,
	type FreshProblem,
	type PageItem,
} from "@playhouse/curriculum"
import type { Renderer } from "./common"
import { questions } from "./questions"

const TIP = {
	1: "These are a little easier than the lesson. Stop while it still feels good.",
	2: "Do the first one together, then let your child try.",
	3: "These are harder than the lesson. Two or three may be enough for one day.",
} as const

/** The page's font has no cube root sign. A blank inside a line is long enough to write on. */
const onPaper = (text: string): string =>
	text
		.replace(/^∛/, "The cube root of ")
		.replace(/∛/g, "the cube root of ")
		.replace(/(?<!\/)___(?!\/)/g, "_______")

/** Signs are written on the line, not picked by letter. */
const signs = (p: FreshProblem): boolean => p.choices?.includes("<") === true

function itemOf(p: FreshProblem): PageItem {
	const text = onPaper(p.ask)
	const show = p.show ? { show: { model: p.show } } : {}
	if (p.choices && !signs(p))
		return {
			type: "choice",
			text,
			...show,
			choices: p.choices.map((c) => ({ text: onPaper(c) })),
			answer: p.choices.indexOf(p.answer),
		}
	return {
		type: "problem",
		text,
		...show,
		space: p.ask.includes("___") ? "none" : "line",
		answer: onPaper(p.answer),
	}
}

/** More problems for a skill, drawn as a page of questions with its answer page. */
export const fresh: Renderer<"fresh"> = (ctx, spec) => {
	const skill = freshSkill(spec.skill)
	if (!skill) throw new Error(`there is no skill "${spec.skill}"`)
	const set = freshSet(skill, spec.step, spec.seed, spec.count ?? FRESH_COUNT)
	const how: PageItem[] = set.some(signs)
		? [{ type: "text", text: "Write <, = or > on the line." }]
		: []
	questions(ctx, {
		kind: "questions",
		title: skill.name,
		tip: TIP[spec.step],
		items: [...how, ...set.map(itemOf)],
	})
}
