/**
 * The grown-up pages' line icons: 24 by 24, round caps, drawn in the current text colour. They take
 * the place of emoji in the app's chrome (the bar, buttons, page headings), so the parent side reads
 * calm and the same on every device. Emoji stay where they are pictures for the
 * child.
 *
 *   Icon(h, "search")            // decorative: hidden from screen readers
 *   Icon(h, "print", { size: 18 })
 */
import type { Html } from "effect/ui/html"

export const ICONS = {
	search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-4.35-4.35",
	/** A child with arms up: Hand to child. */
	child: "M12 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-6 3 6 1 6-1M12 11v4m0 0-3 6m3-6 3 6",
	today:
		"M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9 2 2 4-4",
	book: "M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-14c-4 0-6.5.5-8 2Zm0 0v14",
	chart: "M4 20h16M7 16v-4m5 4V8m5 8v-6",
	help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6m0 3h.01",
	settings:
		"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
	print:
		"M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v7H7v-7Z",
	clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2",
	play: "M8 5.5v13a.5.5 0 0 0 .77.42l10-6.5a.5.5 0 0 0 0-.84l-10-6.5A.5.5 0 0 0 8 5.5Z",
	arrowRight: "M5 12h14m-6-6 6 6-6 6",
	check: "m5 12.5 4.5 4.5L19 7.5",
	hands:
		"M7 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7s-5-1.5-7-5l-1.5-2.7a1.5 1.5 0 0 1 2.6-1.5L7 14",
	sparkle: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M18 6l-2.5 2.5m-7 7L6 18",
} as const

export type IconName = keyof typeof ICONS

export const Icon = <M>(
	h: Html.H<M>,
	name: IconName,
	options: { readonly size?: number; readonly label?: string } = {},
) => {
	const size = String(options.size ?? 20)
	return (
		h.svg
			.attrs({
				viewBox: "0 0 24 24",
				width: size,
				height: size,
				fill: name === "play" ? "currentColor" : "none",
				stroke: "currentColor",
				"stroke-width": "1.8",
				"stroke-linecap": "round",
				"stroke-linejoin": "round",
				...(options.label
					? { role: "img", "aria-label": options.label }
					: { "aria-hidden": "true" }),
			})
			// beside a long line it keeps its size
			.style({ flex: "none" })
			.children(h.path.attrs({ d: ICONS[name] }))
	)
}

/** The app's mark: a playhouse in a rounded square. Drawn, so it is the same on every device. */
export const BrandMark = <M>(h: Html.H<M>, size = 32) =>
	h.svg
		.attrs({
			viewBox: "0 0 32 32",
			width: String(size),
			height: String(size),
			"aria-hidden": "true",
		})
		.children(
			h.rect.attrs({ x: "0", y: "0", width: "32", height: "32", rx: "8", fill: "var(--primary)" }),
			h.path.attrs({
				d: "M16 7 6.5 15H9v9.5h4.5V20a2.5 2.5 0 0 1 5 0v4.5H23V15h2.5L16 7Z",
				fill: "var(--primary-foreground)",
			}),
		)
