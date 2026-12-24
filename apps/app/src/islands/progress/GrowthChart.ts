/**
 * A simple growth chart for the weekly one-minute read: one point a week, words read right in one
 * minute, joined by a line. Drawn in the page's text colour so it keeps its contrast in light and
 * dark pages; screen readers get the same numbers as a list. A view function: no state of its own.
 */
import * as stylex from "@stylexjs/stylex"
import type { Html } from "effect/ui/html"
import { colors } from "@playhouse/ui/tokens.stylex"
import type { GrowthPoint } from "../../engine/fluency"
import { sx } from "../sx"

const W = 320
const H = 160
const PAD = { left: 34, right: 12, top: 12, bottom: 28 }

/** "Dec 7" for a week's Monday. */
export function weekLabel(week: string): string {
	return new Date(`${week}T12:00:00`).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
	})
}

/** A round top for the y axis: at least 10, then the next multiple of 10 above the highest score. */
export function chartTop(points: readonly GrowthPoint[]): number {
	const max = Math.max(0, ...points.map((p) => p.wcpm))
	return Math.max(10, Math.ceil((max + 1) / 10) * 10)
}

/** What the chart says in words: its accessible name and its caption. */
export function growthSummary(points: readonly GrowthPoint[]): string {
	const first = points[0]
	const last = points.at(-1)
	if (!first || !last) return ""
	return points.length === 1
		? `One week so far: ${first.wcpm} words read right in one minute.`
		: `From ${first.wcpm} to ${last.wcpm} words read right in one minute, over ${points.length} weeks.`
}

const styles = stylex.create({
	chart: { margin: "6px 0 0", width: "100%", maxWidth: 480, color: colors["--foreground"] },
	svg: { width: "100%", height: "auto", display: "block" },
	caption: { fontSize: "0.875rem", color: colors["--muted-foreground"] },
	list: { margin: "6px 0 0", paddingLeft: "1.2em" },
	summary: { cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" },
})

const label = (x: number, y: number, anchor: "start" | "end", text: string) => ({
	attrs: {
		x: String(x),
		y: String(y),
		"text-anchor": anchor,
		"font-size": "11",
		fill: "currentColor",
	},
	text,
})

export function GrowthChart<M>(h: Html.H<M>, points: readonly GrowthPoint[]) {
	if (points.length === 0) return null
	const top = chartTop(points)
	const innerW = W - PAD.left - PAD.right
	const innerH = H - PAD.top - PAD.bottom
	const x = (i: number) =>
		PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW)
	const y = (v: number) => PAD.top + innerH - (v / top) * innerH
	const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.wcpm)}`).join(" ")
	const first = points[0]!
	const last = points.at(-1)!
	const summary = growthSummary(points)
	const labels = [
		...[0, top / 2, top].map((v) => label(PAD.left - 6, y(v) + 4, "end", String(v))),
		label(x(0), H - 8, "start", weekLabel(first.week)),
		...(points.length > 1 ? [label(x(points.length - 1), H - 8, "end", weekLabel(last.week))] : []),
	]
	return sx(h.figure, "progress-growth", styles.chart).children(
		sx(h.svg, undefined, styles.svg)
			.attrs({ viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": summary })
			.children(
				h.line.attrs({
					x1: String(PAD.left),
					y1: String(PAD.top + innerH),
					x2: String(W - PAD.right),
					y2: String(PAD.top + innerH),
					stroke: "currentColor",
					"stroke-opacity": "0.5",
				}),
				labels.map((l) => h.svgText.attrs(l.attrs).children(l.text)),
				h.path.attrs({
					d: line,
					fill: "none",
					stroke: "currentColor",
					"stroke-width": "3",
					"stroke-linejoin": "round",
				}),
				points.map((p, i) =>
					h.circle.key(p.week).attrs({
						cx: String(x(i)),
						cy: String(y(p.wcpm)),
						r: "4.5",
						fill: "currentColor",
					}),
				),
			),
		sx(h.figcaption, undefined, styles.caption).children(summary),
		h.details.children(
			sx(h.summary, undefined, styles.summary).children("Week by week"),
			sx(h.ul, "progress-growth-list", styles.list).children(
				points.map((p) => h.li.key(p.week).children(`Week of ${weekLabel(p.week)}: ${p.wcpm}`)),
			),
		),
	)
}
