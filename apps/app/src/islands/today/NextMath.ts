/**
 * For a child before Kindergarten who knows all of this year's math: one line on Today to go on with the next
 * grade's, beside the letters they are still learning. Nothing for anybody else, and nothing until the parent
 * says yes. Settings takes it back.
 */
import { LEVEL_IDS, LEVEL_NAMES } from "@playhouse/curriculum"
import * as stylex from "@stylexjs/stylex"
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { mathToGoOn } from "../../parent/year"
import { withSubject } from "../../state/setup"
import { Attempts, Log, Played, Settings } from "../atoms"
import { sx } from "../sx"

const Message = UiSchema.TaggedEnum({ ClickedGoOn: { level: Schema.String } })

const styles = stylex.create({ line: { marginBottom: 16 }, press: { minHeight: 44, marginTop: 8 } })

export const NextMath = Html.component({
	name: "NextMath",
	props: Schema.Struct({ today: Schema.String }),
	model: Schema.Struct({ added: Schema.NullOr(Schema.String) }),
	message: Message,
	reads: { settings: Settings, attempts: Attempts, played: Played, log: Log },
}).make({
	init: () => ({ added: null }),
	update: {
		ClickedGoOn: ($, { level }) => {
			const next = mathToGoOn($.reads, $.props.today)
			if (!next || next !== level) return $.model
			return $.evolve({ added: LEVEL_NAMES[next] }).run(
				Settings.set(withSubject($.reads.settings, "math", next)),
			)
		},
	},
	view: (h, { added }) => {
		const next = mathToGoOn(h.reads, h.props.today)
		if (added && !next)
			return sx(h.p, undefined, ps.small, styles.line)
				.attr("role", "status")
				.children(
					`${added} math is on Today now. To take it off again, go to `,
					h.a.attr("href", "#/settings").children("Settings"),
					".",
				)
		if (!next) return h.div.children()
		// the starting check may have found more than this year known, so the grade just before is named
		const known = LEVEL_NAMES[LEVEL_IDS[LEVEL_IDS.indexOf(next) - 1]!]
		return sx(h.div, undefined, ps.small, styles.line).children(
			h.p.children(
				`Your child knows ${known}'s math. Go on with ${LEVEL_NAMES[next]} math? A short lesson most days, beside the letters.`,
			),
			Button(h, { size: "sm", style: styles.press })
				.on("click", Message.ClickedGoOn({ level: next }))
				.children(`Add ${LEVEL_NAMES[next]} math`),
		)
	},
})
