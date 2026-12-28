import type { CourseLesson, Screen } from "@playhouse/curriculum"
import { personalize } from "./personalize"

/** Without a saved name, keep the child's real card in the game. Never grade a made-up initial. */
function paperCard(screen: Screen): Screen {
	const ask = (say: string, parentCard: string): Screen => ({
		type: "say-aloud",
		allowPointing: true,
		say,
		parentCard,
		hints: [
			"Look at your card together.",
			"Ask your grown-up to show you.",
			"Let’s point together.",
		],
	})
	switch (screen.type) {
		case "choose":
			if (screen.options.some((o) => o.picture?.startsWith("letter-first")))
				return ask(
					"Which letter starts your name? Point to it or say it.",
					"Write the name on paper. Offer its first letter and a different letter on two cards. Swap their places each round.",
				)
			if (screen.options.some((o) => o.text === "{{child_name}}"))
				return ask(
					"Which card says your name? Show your grown-up.",
					"Write your child’s name and a different name on two cards. Mix them up before each turn.",
				)
			break
		case "place":
			if (screen.items.some((o) => o.picture === "letter-first-initial"))
				return ask(
					"Put your first letter under your name.",
					"Give your child the name card and a separate card with the first letter. Let them line up the two letters.",
				)
			break
		case "say-aloud":
			if (screen.look?.text === "{{child_name}}")
				return ask(
					screen.say,
					"Point to the first letter on your child’s name card and say it together.",
				)
			break
		case "show": {
			const cards = Array.isArray(screen.show) ? screen.show : [screen.show]
			if (cards.some((c) => c.picture?.startsWith("letter-first")))
				return {
					type: "show",
					show: { picture: "pencil" },
					say: screen.say.includes("?")
						? "What is the first letter on your name card? Tell your grown-up."
						: "Find the first letter on your name card. Trace it with your finger.",
					parentCard:
						"Write your child’s name on paper. Say the first letter together as you trace it.",
				}
			if (cards.some((c) => c.text === "{{child_name}}"))
				return {
					type: "show",
					show: { picture: "pencil" },
					say: screen.say.includes("{{child_name}}")
						? "Look at your card. These letters say your name!"
						: screen.say,
					parentCard: "Write your child’s name on paper and point to it as you say it together.",
				}
		}
	}
	return screen
}

export function lessonForPlayer(raw: CourseLesson, name: string): CourseLesson {
	if (raw.level === "k1" && raw.interactive && !/\p{L}/u.test(name)) {
		const interactive = { ...raw.interactive, screens: raw.interactive.screens.map(paperCard) }
		return personalize({ ...raw, interactive }, "", "child")
	}
	return personalize(raw, name, "child")
}
