/**
 * A simple grown-up check (a sum a young child can't read) in front of Settings and the sound
 * recorder, in Effect UI. Passing it lasts for this visit: it is kept in sessionStorage, and the app
 * reads it again whenever a page behind the gate opens.
 *
 * The page behind the gate is the `page` slot, placed only once the check is passed. The sum comes
 * in through props (the app picks it when the page opens), so the gate itself is pure.
 */
import { Button } from "@playhouse/uicontext/Button"
import * as stylex from "@stylexjs/stylex"
import { Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../components/parentStyles"
import { sx } from "../islands/sx"

const styles = stylex.create({
	/** The grown-up check before Settings (was .page.gate). */
	gate: { maxWidth: 460, marginBlock: 40, textAlign: "center" },
	gateOptions: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginTop: 14 },
})

export const GATE_KEY = "playhouse-parent-gate"

/** Whether the check was passed earlier in this visit. */
export function passedGate(): boolean {
	try {
		return sessionStorage.getItem(GATE_KEY) === "1"
	} catch {
		return false
	}
}

/** A new sum: one factor 3 to 8, the other 4 to 8. */
export function gateSum(random: () => number = Math.random): { a: number; b: number } {
	return { a: 3 + Math.floor(random() * 6), b: 4 + Math.floor(random() * 5) }
}

/** The four answers offered, in order: the right one and three near misses. */
export function gateOptions(a: number, b: number): number[] {
	const ans = a * b
	return [...new Set([ans, ans + a, ans - b, ans + 1])].sort((x, y) => x - y)
}

/** Remembers the pass for this visit. */
const RememberPass = Command.make("RememberPass", {}, () =>
	Effect.sync(() => {
		try {
			sessionStorage.setItem(GATE_KEY, "1")
		} catch {
			// private mode: the pass still holds while this page stays open
		}
		return Component.noop
	}),
)

export const ParentGateMessage = UiSchema.TaggedEnum({
	ClickedAnswer: { n: Schema.Finite },
})

export const ParentGate = Html.component({
	name: "ParentGate",
	props: Schema.Struct({
		a: Schema.Finite,
		b: Schema.Finite,
		/** Passed earlier in this visit: the page shows at once. */
		passed: Schema.Boolean,
	}),
	model: Schema.Struct({ ok: Schema.Boolean, wrong: Schema.Boolean }),
	message: ParentGateMessage,
	slots: ["page"],
}).make({
	init: ($) => ({ ok: $.props.passed, wrong: false }),
	update: {
		ClickedAnswer: ($, { n }) =>
			n === $.props.a * $.props.b
				? $.set({ ok: true, wrong: false }).run(RememberPass.make({}))
				: $.set({ ok: false, wrong: true }),
	},
	view: (h, model) => {
		if (model.ok) return h.slots.page
		const { a, b } = h.props
		return sx(h.div, undefined, ps.page, styles.gate)
			.attr("data-adult", "")
			.children(
				h.h1("For grown-ups"),
				h.p(`What is ${a} × ${b}?`),
				sx(h.div, undefined, styles.gateOptions).children(
					gateOptions(a, b).map((n) =>
						Button(h, { tone: "primary", emphasis: "soft" })
							.key(String(n))
							.on("click", ParentGateMessage.ClickedAnswer({ n }))
							.children(String(n)),
					),
				),
				sx(h.p, undefined, ps.muted)
					.attr("role", "status")
					.children(model.wrong ? "Not quite. Try again." : ""),
				h.p(h.a.attr("href", "#/").children("Back to Today")),
			)
	},
})
