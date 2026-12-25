/**
 * A practice game's pictures (engine/types.ts `Visual`) as Effect UI view functions: what a round
 * shows above its choices, and in each choice. The same pictures, words and accessible names as
 * the earlier React player had.
 *
 *   Art(h, round.stimulus, { place: "stimulus", count })   the picture a question is about
 *   Art(h, choice.visual, { place: "choice" })              a choice's picture
 *
 * A picture is sized by where it sits, so `place` says where: big above the question, smaller in a
 * choice button, smaller again in a row or a group. A countable group (count the cats) draws each
 * picture as a button; the caller keeps which were tapped (`count.counted`, items named by
 * `groupItem`) and hears each tap through `count.onCount`.
 *
 * Styled with StyleX. The marker classes (`art`, `group-item`, `countable`, `counted`,
 * `count-badge`) have no CSS of their own: they are names tests find elements by.
 */
import { faceArt, picture, shapeArt } from "@playhouse/art"
import * as stylex from "@stylexjs/stylex"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { wordFor } from "../../course/emoji"
import { plural } from "../../course/plural"
import type { Visual } from "../../engine/types"
import { sx } from "../sx"
import { ArtSvg, DICE, Pic } from "./Pic"

/** Where a picture sits: above the question, or in a choice. */
export type ArtPlace = "stimulus" | "choice"

/** A countable group's taps: which pictures were counted, in order, and what a new tap sends. */
export interface ArtCount<M> {
	/** The items tapped so far, in the order they were tapped (see `groupItem`). */
	readonly counted: ReadonlyArray<string>
	/** A tap on a picture not yet counted. */
	readonly onCount: (item: string) => M
}

export interface ArtOptions<M> {
	readonly place: ArtPlace
	/** Each picture of a group is a button that counts it aloud. */
	readonly count?: ArtCount<M> | undefined
}

/** The name of picture `index` in the group at `path` (a row's groups have their own paths). */
export const groupItem = (path: string, index: number) => `${path}#${index}`

/** How many pictures of `item`'s group are counted, once `item` is: what to say aloud. */
export function countInGroup(counted: ReadonlyArray<string>, item: string): number {
	const group = item.slice(0, item.lastIndexOf("#") + 1)
	const mine = counted.filter((c) => c.startsWith(group))
	return mine.includes(item) ? mine.length : mine.length + 1
}

const SHORT_LANDSCAPE = "@media (orientation: landscape) and (max-height: 560px)"

const s = stylex.create({
	stimulus: {
		width: { default: "clamp(130px, 26vw, 220px)", [SHORT_LANDSCAPE]: 120 },
		height: "auto",
	},
	choice: { width: "100%", maxWidth: 170, height: "auto" },
	inRow: { width: "clamp(64px, 12vw, 110px)" },
	md: { width: "clamp(64px, 12vw, 100px)" },
	sm: { width: "clamp(48px, 9vw, 72px)" },
	xs: { width: "clamp(36px, 7vw, 54px)" },
	groupInChoice: { width: 44 },
	frame: { width: "clamp(150px, 30vw, 260px)" },
	frameInChoice: { width: 150 },
	txt: { fontWeight: 800, lineHeight: 1 },
	txtInChoice: { color: "var(--kid-purple)" },
	huge: { fontSize: "clamp(4.5rem, 14vw, 8rem)" },
	big: { fontSize: "clamp(3rem, 9vw, 5rem)" },
	word: { fontSize: "clamp(2.2rem, 7vw, 3.6rem)", letterSpacing: "0.04em" },
	row: {
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
		flexWrap: "wrap",
		gap: 10,
	},
	rowCell: { display: "flex", alignItems: "center" },
	blank: {
		display: "inline-grid",
		placeItems: "center",
		width: "clamp(70px, 12vw, 110px)",
		height: "clamp(70px, 12vw, 110px)",
		borderWidth: 4,
		borderStyle: "dashed",
		borderColor: "#c9b99f",
		borderRadius: 20,
		fontSize: "3rem",
		fontWeight: 800,
		color: "#857560",
	},
	group: {
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "center",
		gap: 6,
		maxWidth: 640,
	},
	item: {
		position: "relative",
		display: "inline-grid",
		placeItems: "center",
		borderWidth: 0,
		backgroundColor: "transparent",
		padding: 0,
		transitionProperty: "opacity, transform",
		transitionDuration: "0.4s",
	},
	countable: {
		cursor: "pointer",
		borderRadius: 16,
		outline: { default: "3px dashed transparent", ":focus-visible": "5px solid var(--ring)" },
		outlineOffset: { default: null, ":focus-visible": 4 },
	},
	counted: { backgroundColor: "#fff3c4" },
	gone: { opacity: 0.22, transform: "translateY(-10px)" },
	badge: {
		position: "absolute",
		top: -6,
		right: -6,
		backgroundColor: "var(--kid-purple)",
		color: "#fff",
		borderRadius: "50%",
		width: 30,
		height: 30,
		display: "grid",
		placeItems: "center",
		fontWeight: 800,
	},
	empty: { fontSize: "1.4rem", color: "var(--muted-foreground)" },
	frames: { display: "flex", flexDirection: "column", gap: 6, alignItems: "center" },
	claps: {
		fontSize: "clamp(1.8rem, 5vw, 2.6rem)",
		display: "flex",
		flexWrap: "wrap",
		justifyContent: "center",
		gap: 4,
	},
})

/** Where one picture is drawn: its place, and whether it is in a row's cell. */
interface Spot {
	readonly place: ArtPlace
	readonly inRow: boolean
}

const svgSize = (spot: Spot) => [s[spot.place], spot.inRow && s.inRow] as const

/** The dots of a number: dice dots up to 6, two rows of five past that. */
const Dots = <M>(h: Html.H<M>, n: number, spot: Spot) => {
	const pts: ReadonlyArray<readonly [number, number]> =
		DICE[n] ?? Array.from({ length: n }, (_, i) => [12 + (i % 5) * 19, i < 5 ? 34 : 66] as const)
	return sx(h.svg, "art", ...svgSize(spot))
		.attrs({ viewBox: "0 0 100 100", role: "img", "aria-label": `${n} dots` })
		.children(
			h.rect.attrs({
				x: "2",
				y: "2",
				width: "96",
				height: "96",
				rx: "16",
				fill: "#fff",
				stroke: "#222",
				"stroke-width": "3",
			}),
			pts.map(([x, y], i) =>
				h.circle
					.key(String(i))
					.attrs({ cx: String(x), cy: String(y), r: n > 6 ? "7.5" : "9", fill: "#E63946" }),
			),
		)
}

const TenFrame = <M>(h: Html.H<M>, filled: number, spot: Spot, key: string) =>
	sx(h.svg, "art", ...svgSize(spot), spot.place === "choice" ? s.frameInChoice : s.frame)
		.key(key)
		.attrs({ viewBox: "0 0 104 44", role: "img", "aria-label": `ten frame with ${filled}` })
		.children(
			Array.from({ length: 10 }, (_, i) => {
				const x = 2 + (i % 5) * 20
				const y = 2 + Math.floor(i / 5) * 20
				return h.g.key(String(i)).children(
					h.rect.attrs({
						x: String(x),
						y: String(y),
						width: "20",
						height: "20",
						fill: "#fff",
						stroke: "#222",
						"stroke-width": "2",
					}),
					i < filled &&
						h.circle.attrs({ cx: String(x + 10), cy: String(y + 10), r: "7", fill: "#2E86DE" }),
				)
			}),
		)

/** A number as ten frames, filled in order. */
const Frames = <M>(h: Html.H<M>, n: number, spot: Spot) => {
	const frames: number[] = []
	let left = n
	while (left > 0 || frames.length === 0) {
		frames.push(Math.min(10, left))
		left -= 10
	}
	return sx(h.div, undefined, s.frames)
		.attrs({ role: "img", "aria-label": `${n}` })
		.children(frames.map((f, i) => TenFrame(h, f, spot, String(i))))
}

/** A group of pictures. When countable, each picture is a button and a tap counts it. */
const Group = <M>(
	h: Html.H<M>,
	v: Extract<Visual, { t: "group" }>,
	spot: Spot,
	path: string,
	count: ArtCount<M> | undefined,
) => {
	const prims = picture(v.pic)
	const gone = v.gone ?? 0
	const size = v.n > 12 ? s.xs : v.n > 6 ? s.sm : s.md
	const counted = count?.counted.filter((c) => c.startsWith(`${path}#`)) ?? []
	return sx(h.div, undefined, s.group)
		.attrs({ role: "group", "aria-label": `${v.n} ${plural(wordFor(v.pic), v.n)}` })
		.children(
			Array.from({ length: v.n }, (_, i) => {
				const isGone = i >= v.n - gone
				const item = groupItem(path, i)
				const order = counted.indexOf(item)
				const inner = [
					sx(
						ArtSvg(h, prims),
						"art",
						...svgSize(spot),
						spot.place === "choice" ? s.groupInChoice : size,
					),
					order >= 0 && sx(h.span, "count-badge", s.badge).children(String(order + 1)),
				]
				if (count && !isGone)
					return sx(h.button, "group-item", s.item, s.countable, order >= 0 && s.counted)
						.class("countable", order >= 0 && "counted")
						.key(String(i))
						.attrs({ type: "button", "aria-label": `${wordFor(v.pic)} ${i + 1}` })
						.on("click", () => (order >= 0 ? undefined : count.onCount(item)))
						.children(inner)
				return sx(h.span, "group-item", s.item, isGone && s.gone)
					.key(String(i))
					.children(inner)
			}),
			v.n === 0 && sx(h.span, undefined, s.empty).children("none"),
		)
}

const Visual = <M>(
	h: Html.H<M>,
	v: Visual,
	spot: Spot,
	path: string,
	count: ArtCount<M> | undefined,
): View.Content<M> => {
	switch (v.t) {
		case "pic":
			return sx(
				ArtSvg(h, picture(v.name), { label: v.name, scale: v.scale ?? 1 }),
				"art",
				...svgSize(spot),
			)
		case "shape":
			return sx(
				ArtSvg(h, shapeArt(v.shape, v.fill), {
					label: `${v.fill} ${v.shape}`,
					scale: v.scale ?? 1,
				}),
				"art",
				...svgSize(spot),
			)
		case "face":
			return sx(ArtSvg(h, faceArt(v.mood), { label: `${v.mood} face` }), "art", ...svgSize(spot))
		case "text":
			return sx(
				h.span,
				undefined,
				s.txt,
				s[v.size ?? "big"],
				spot.place === "choice" && s.txtInChoice,
			).children(v.text)
		case "dots":
			return Dots(h, v.n, spot)
		case "group":
			return Group(h, v, spot, path, count)
		case "frames":
			return Frames(h, v.n, spot)
		case "claps":
			return sx(h.span, undefined, s.claps)
				.attrs({ role: "img", "aria-label": `${v.n} claps` })
				.children(
					Array.from({ length: v.n }, (_, i) =>
						h.span.key(String(i)).attr("aria-hidden", "true").children("👏"),
					),
				)
		case "blank":
			return sx(h.span, undefined, s.blank)
				.attrs({ role: "img", "aria-label": "missing" })
				.children("?")
		case "course":
			return Pic(h, v.v)
		case "row":
			return sx(h.div, undefined, s.row).children(
				v.items.map((item, i) =>
					sx(h.div, undefined, s.rowCell)
						.key(String(i))
						.children(Visual(h, item, { ...spot, inRow: true }, `${path}${i}/`, count)),
				),
			)
	}
}

/** A game's picture, sized for where it sits. */
export const Art = <M>(h: Html.H<M>, v: Visual, options: ArtOptions<M>) =>
	Visual(h, v, { place: options.place, inRow: false }, "", options.count)
