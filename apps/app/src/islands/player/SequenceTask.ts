/**
 * Order and build-word screens: tap tiles in order. Order: small to big, first to last. Build a
 * word: tap the letters of a word she hears; with the grown-up's recordings each letter plays its
 * sound as it lands, and each place in the word can play its sound too. A wrong tile is dimmed and
 * climbs the hint ladder; at step 2 only the tiles still needed are left, at step 3 the next one
 * has a finger on it.
 */
import type { Visual } from "@playhouse/curriculum"
import { Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { spellWithTiles } from "../../engine/phonics"
import { makeRng, shuffle } from "../../engine/rng"
import { CuedTile } from "../shared/Cued"
import { Pic, visualLabel } from "../shared/Pic"
import type { Of } from "./rules"
import { clipFor, PlayClip } from "./Sounds"
import {
	cuesOf,
	Mark,
	missed,
	pop,
	PromptTypeSchema,
	solved,
	TaskEvents,
	TaskProps,
	unlock,
} from "./Task"

const SequenceMessage = UiSchema.TaggedEnum({
	ClickedTile: { i: Schema.Finite },
	ClickedPlay: { id: Schema.String },
})
type SequenceMessage = typeof SequenceMessage.Type
type H = Html.H<SequenceMessage>

const SequenceModel = Schema.Struct({
	step: Schema.Finite,
	wrong: Schema.Array(Schema.Finite),
	/** The tiles placed so far, in order. Two equal tiles (the same letter twice) are interchangeable. */
	used: Schema.Array(Schema.Finite),
})
type SequenceModel = typeof SequenceModel.Type

interface Tile {
	readonly label: string
	readonly art: (h: H) => View.Content<SequenceMessage, never> | string
}

/** What a sequence task shows and expects. */
interface Sequence {
	readonly tiles: (props: TaskProps) => ReadonlyArray<Tile>
	/** The tiles in the right order. */
	readonly answer: (props: TaskProps) => ReadonlyArray<number>
	readonly promptType: typeof PromptTypeSchema.Type
	/** Say each tile's label as it's placed. Off for letter tiles, which speech would name, not sound. */
	readonly voiceTiles: boolean
	/** The row the tiles go into, as they are placed. */
	readonly slots: (
		h: H,
		props: TaskProps,
		used: ReadonlyArray<number>,
		tiles: ReadonlyArray<Tile>,
	) => View.Content<SequenceMessage, never>
}

const sequenceTask = <const Name extends string>(name: Name, seq: Sequence) =>
	Html.component({
		name,
		props: TaskProps,
		model: SequenceModel,
		message: SequenceMessage,
		events: TaskEvents,
	}).make({
		init: (): SequenceModel => ({ step: 0, wrong: [], used: [] }),
		update: {
			ClickedTile: ($, { i }) => {
				const { props, model } = $
				const tiles = seq.tiles(props)
				const answer = seq.answer(props)
				if (props.solved || model.used.includes(i) || !tiles[i]) return $.run(unlock())
				const nextLabel = tiles[answer[model.step] ?? -1]?.label
				if (nextLabel !== undefined && tiles[i]!.label === nextLabel) {
					const step = model.step + 1
					const placed = $.evolve({ used: [...model.used, i], step, wrong: [] }).run(
						unlock(),
						...pop(props, step),
					)
					if (step >= answer.length) return placed.emit(solved(tiles.length, seq.promptType))
					// Letter tiles play the grown-up's recording as they land.
					const clip = seq.voiceTiles ? undefined : clipFor(props.recorded, tiles[i]!.label)
					return (clip ? placed.run(PlayClip.make({ id: clip })) : placed).emit(
						...(seq.voiceTiles ? [TaskEvents.Said({ text: tiles[i]!.label })] : []),
						TaskEvents.Stepped(),
					)
				}
				if (model.wrong.includes(i)) return $.run(unlock())
				return $.evolve({ wrong: [...model.wrong, i] })
					.run(unlock())
					.emit(missed(seq.voiceTiles ? tiles[i]!.label : undefined))
			},
			ClickedPlay: ($, { id }) => $.run(PlayClip.make({ id })),
		},
		view: (h, model) => {
			const props = h.props
			const tiles = seq.tiles(props)
			const answer = seq.answer(props)
			const remaining = tiles.map((_, i) => i).filter((i) => !model.used.includes(i))
			const nextLabel = tiles[answer[model.step] ?? -1]?.label
			const needed = answer.slice(model.step).map((a) => tiles[a]?.label)
			const visible =
				props.hint >= 2 && !props.solved
					? remaining.filter((i) => needed.includes(tiles[i]!.label))
					: remaining
			const showIdx = remaining.find(
				(i) => nextLabel !== undefined && tiles[i]!.label === nextLabel,
			)
			// A tile was just taken and the rest slid over: a short pause (styles.css) keeps the second of two quick taps
			// from pressing its neighbour. Two names in turn, so that it starts again with each tile.
			const taps = model.used.length + model.wrong.length
			const slid = taps > 0 && !props.solved && `sp-slid-${taps % 2}`
			return h.div.children(
				seq.slots(h, props, model.used, tiles),
				h.div.class("sp-choices", `sp-n${visible.length}`, slid).children(
					visible.map((i) => {
						const show = props.hint >= 3 && i === showIdx
						return h.button
							.key(String(i))
							.class("sp-choice", model.wrong.includes(i) && "dim", show && "show-answer")
							.attrs({ type: "button", "aria-label": tiles[i]!.label })
							.on("click", SequenceMessage.ClickedTile({ i }))
							.children(tiles[i]!.art(h), Mark(h, { hint: show }))
					}),
				),
			)
		},
	})

// ---------------------------------------------------------------- order

/** The order the tiles are shown in: shuffled by the screen's seed, never already in order. */
export const orderOf = (props: Pick<TaskProps, "screen" | "seed">) => {
	const screen = props.screen as Of<"order">
	const idx = screen.items.map((_, i) => i)
	const s = shuffle(makeRng(props.seed), idx)
	return s.every((v, i) => v === i) && s.length > 1 ? [...s.slice(1), s[0]!] : s
}

const sizeWord = (v: Visual) =>
	v.size === undefined ? "" : v.size < 0.55 ? "small " : v.size < 0.85 ? "middle " : "big "

const orderTiles = (props: TaskProps): Tile[] => {
	const screen = props.screen as Of<"order">
	return orderOf(props).map((i) => {
		const v = screen.items[i]!
		return { label: `${sizeWord(v)}${visualLabel(v)}`.trim(), art: (h: H) => Pic(h, v) }
	})
}

export const OrderTask = sequenceTask("OrderTask", {
	tiles: orderTiles,
	answer: (props) => {
		const order = orderOf(props)
		return (props.screen as Of<"order">).items.map((_, i) => order.indexOf(i))
	},
	promptType: "recognize_choice",
	voiceTiles: true,
	slots: (h, props, used, tiles) =>
		h.div
			.class("sp-row sp-slots")
			.attrs({ role: "group", "aria-label": "Your order" })
			.children(
				(props.screen as Of<"order">).items.map((_, k) =>
					h.span
						.key(String(k))
						.class("sp-cell", used[k] === undefined && "sp-blank")
						.children(used[k] !== undefined ? tiles[used[k]!]!.art(h) : String(k + 1)),
				),
			),
})

// ---------------------------------------------------------------- build a word

const lettersOf = (screen: Of<"build-word">) =>
	screen.letters.length ? screen.letters : screen.word.split("")

const letterOrder = (props: TaskProps) =>
	shuffle(
		makeRng(props.seed),
		lettersOf(props.screen as Of<"build-word">).map((_, i) => i),
	)

const letterTiles = (props: TaskProps): Tile[] => {
	const letters = lettersOf(props.screen as Of<"build-word">)
	const cues = cuesOf(props)
	return letterOrder(props).map((i) => ({
		label: letters[i]!,
		art: (h: H) => h.span.class("pic-glyph").children(CuedTile(h, letters[i]!, cues)),
	}))
}

/** The tiles that spell the word, in order. Tiles may be digraphs: "fish" from f, i, sh, s is f-i-sh. */
const spelling = (props: TaskProps) =>
	spellWithTiles(
		(props.screen as Of<"build-word">).word,
		letterTiles(props).map((t) => t.label),
	) ?? []

export const BuildWordTask = sequenceTask("BuildWordTask", {
	tiles: letterTiles,
	answer: spelling,
	promptType: "produce_write",
	voiceTiles: false,
	slots: (h, props, used, tiles) => {
		const cues = cuesOf(props)
		return h.div
			.class("sp-row sp-slots")
			.attrs({ role: "group", "aria-label": `Spell ${(props.screen as Of<"build-word">).word}` })
			.children(
				spelling(props).map((a, k) => {
					const blank = used[k] === undefined
					const shown = blank ? "" : CuedTile(h, tiles[used[k]!]!.label, cues)
					// With the grown-up's recording, each place plays its sound, so she can listen for the letter.
					const clip = clipFor(props.recorded, tiles[a]?.label ?? "")
					return clip
						? h.button
								.key(String(k))
								.class("sp-cell sp-letter", blank && "sp-blank", "sp-sound-play")
								.attrs({ type: "button", "aria-label": `Play sound ${k + 1}` })
								.on("click", SequenceMessage.ClickedPlay({ id: clip }))
								.children(
									shown || h.span.class("sp-speaker").attr("aria-hidden", "true").children("🔊"),
								)
						: h.span
								.key(String(k))
								.class("sp-cell sp-letter", blank && "sp-blank")
								.children(shown)
				}),
			)
	},
})
