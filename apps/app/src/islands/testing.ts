/**
 * For tests: an Effect UI page rendered to an HTML string, as the server renderer writes it, with
 * its shared atoms read from an AtomRegistry (a fresh one over the app's atoms unless one is given).
 * No DOM and no browser: for checks on what a page shows, as a server would send it. The
 * renderer's comment markers are left out, so text reads as it shows.
 *
 *   const html = await renderPage(LevelPage, { id: "k1" })
 *   const seeded = AtomRegistry.make({ initialValues: [[settingsAtom, settings]] })
 */
import { Effect, Schema } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { UiSchema, type View } from "effect/ui"
import { Html, HtmlServer } from "effect/ui/html"

export async function renderPage(
	component: object,
	props: object,
	registry: AtomRegistry.AtomRegistry = AtomRegistry.make(),
): Promise<string> {
	const rendered = await Effect.runPromise(
		(
			HtmlServer.renderToHtml(component as never, props as never) as Effect.Effect<
				HtmlServer.Rendered<unknown>,
				never,
				AtomRegistry.AtomRegistry
			>
		).pipe(Effect.provideService(AtomRegistry.AtomRegistry, registry)),
	)
	if (rendered.failures.length > 0)
		throw new Error(`The page failed to render: ${JSON.stringify(rendered.failures)}`)
	return rendered.html.replace(/<!--[\s\S]*?-->/g, "")
}

/** Text as the renderer writes it into HTML (it escapes &, < and >), to look for it in a page. */
export const escapeText = (text: string) =>
	text.replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"))

/** The probe's one message, for a view that needs a message to send (a button's). */
export const ProbeMessage = UiSchema.TaggedEnum({ Noop: {} })
export type ProbeMessage = typeof ProbeMessage.Type

/** A view function's HTML, drawn inside a bare `<div>`: `await renderView((h) => Markdown(h, "# Hi"))`. */
export const renderView = (
	view: (h: Html.H<ProbeMessage>) => View.Input<ProbeMessage>,
): Promise<string> =>
	renderPage(
		Html.component({
			name: "ViewProbe",
			props: Schema.Struct({}),
			model: Schema.Null,
			message: ProbeMessage,
		}).make({
			init: () => null,
			update: { Noop: ($) => $ },
			view: (h) => h.div.children(view(h)),
		}),
		{},
	)
