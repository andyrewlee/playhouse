/**
 * The breadcrumb line at the top of a grown-up page, for Effect UI pages: links back up, then where
 * you are. The last item is the current page; give it a link to keep it one (the course pages do).
 *
 *   Crumbs(h, [["All lessons", "#/library"], ["Unit 3"]])
 */
import type { Html } from "effect/ui/html"
import { crumbs } from "../../components/parentStyles"
import { sx } from "../sx"

/** Top first: the label and its hash link, the last one optionally without a link. */
export type Crumb = readonly [label: string, href?: string]

export const Crumbs = <M>(h: Html.H<M>, items: ReadonlyArray<Crumb>) =>
	sx(h.nav, undefined, crumbs.nav)
		.attr("aria-label", "Breadcrumb")
		.children(
			items.map(([label, href], i) => {
				const last = i === items.length - 1
				return h.span.key(`${href ?? ""}-${i}`).children(
					i > 0 ? h.span.attr("aria-hidden", "true").children(" › ") : null,
					last && href === undefined
						? sx(h.span, undefined, crumbs.current).attr("aria-current", "page").children(label)
						: sx(h.a, undefined, crumbs.link, last && crumbs.current)
								.attrs({ href, "aria-current": last ? "page" : undefined })
								.children(label),
				)
			}),
		)
