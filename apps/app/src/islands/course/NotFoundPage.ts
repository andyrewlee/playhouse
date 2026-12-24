/**
 * "Page not found" in Effect UI: the router's not-found page, and what a page shows for a level,
 * unit or week that isn't there. Its one button goes back to Today.
 */
import { Button } from "@playhouse/uicontext/Button"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { ps } from "../../components/parentStyles"
import { sx } from "../sx"

/** The page body, for any page whose own message `back` opens Today. */
export const NotFoundView = <M>(h: Html.H<M>, back: M) =>
	sx(h.div, undefined, ps.page).children(
		h.h1.children("Page not found"),
		h.p.children("That page isn't here."),
		Button(h, { tone: "primary" }).on("click", back).children("Go to Today"),
	)

export const NotFoundMessage = UiSchema.TaggedEnum({
	ClickedToday: {},
})

/** Events for the host: open another page of the app (Today is ""). */
export const NotFoundEvents = UiSchema.TaggedEnum({
	RequestedPage: { path: Schema.String },
})

export const NotFoundPage = Html.component({
	name: "NotFoundPage",
	props: Schema.Struct({}),
	model: Schema.Null,
	message: NotFoundMessage,
	events: NotFoundEvents,
}).make({
	init: () => null,
	update: {
		ClickedToday: ($) => $.emit(NotFoundEvents.RequestedPage({ path: "" })),
	},
	view: (h) => NotFoundView(h, NotFoundMessage.ClickedToday()),
})
