/**
 * The Review game's calm end when nothing is due today: the same celebrate styles (styles.css) as
 * the players' end screens, and one way back.
 */
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const NothingToReviewMessage = UiSchema.TaggedEnum({ ClickedAllDone: {} })

export const NothingToReviewPage = Html.component({
	name: "NothingToReview",
	props: Schema.Struct({ back: Schema.String }),
	model: Schema.Null,
	message: NothingToReviewMessage,
	events: UiSchema.TaggedEnum({ RequestedPage: { path: Schema.String } }),
}).make({
	init: () => null,
	update: {
		ClickedAllDone: ($) => $.emit({ _tag: "RequestedPage", path: $.props.back }),
	},
	view: (h) =>
		h.div
			.class("child")
			.children(
				h.div
					.class("celebrate")
					.children(
						h.div.class("calm-mark").attr("aria-hidden", "true").children("🌿"),
						h.h1.children("Nothing to review today"),
						h.button
							.class("btn btn-big")
							.attr("type", "button")
							.on("click", NothingToReviewMessage.ClickedAllDone())
							.children("All done"),
					),
			),
})
