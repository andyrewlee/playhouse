/**
 * The player's work on the page itself, as mounts: things a view can't say as plain data because
 * they need the element's place on the screen or the browser's focus.
 *
 * - DragItem: drag a thing with a finger or the mouse and drop it on a bin or a spot (sort, place).
 * - DrawPoints: the points of a finger or mouse line in a drawing pad's own units (trace, draw).
 * - KeepFocus: keyboard and switch users never lose focus when the control they were on goes away.
 *
 * Each runs only in the browser, in the element's own scope, so its listeners go with the element.
 */
import { Effect, Queue, Schema, Stream } from "effect"
import { Mount } from "effect/ui"

/** What a drag tells its task. */
export type DragReport =
	| { readonly _tag: "Pressed" }
	| { readonly _tag: "Moved"; readonly dx: number; readonly dy: number }
	| { readonly _tag: "Dropped"; readonly target: number | null; readonly moved: boolean }
	| { readonly _tag: "Cancelled" }

/** Pointer moves under this many pixels are a tap, not a drag. */
export const DRAG_SLOP = 8

/** The number in `attr` of the first element under the point that has it (`data-spot`, `data-bin`). */
function targetAt(x: number, y: number, attr: string): number | null {
	const els =
		typeof document.elementsFromPoint === "function"
			? document.elementsFromPoint(x, y)
			: typeof document.elementFromPoint === "function"
				? [document.elementFromPoint(x, y)]
				: []
	for (const el of els) {
		const v = el?.closest?.(`[${attr}]`)?.getAttribute(attr)
		if (v != null) return Number(v)
	}
	return null
}

/**
 * A thing in the tray that can be dragged. While it moves, it follows the pointer (the element
 * gets `dragging` and a translate at once, and the task's Model says the same on its next render);
 * when it is let go, the bin or spot under the pointer is reported. With `follow` off it doesn't
 * move, and with `slop` 0 every release is reported as a drop (sort's bins).
 */
export const DragItem = Mount.makeStream(
	"player/DragItem",
	{ args: { attr: Schema.String, slop: Schema.Finite, follow: Schema.Boolean } },
	(node: HTMLElement, { attr, slop, follow }) =>
		Stream.callback<DragReport>(
			Effect.fnUntraced(function* (queue) {
				let press: { x: number; y: number; id: number; moved: boolean } | null = null
				const send = (r: DragReport) => Queue.offerUnsafe(queue, r)
				const settle = () => {
					node.classList.remove("dragging")
					node.style.transform = ""
				}
				const down = (e: PointerEvent) => {
					press = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
					try {
						node.setPointerCapture?.(e.pointerId)
					} catch {
						// A synthetic pointer can't be captured; the drag still works.
					}
					send({ _tag: "Pressed" })
				}
				const move = (e: PointerEvent) => {
					const p = press
					if (!p) return
					const dx = e.clientX - p.x
					const dy = e.clientY - p.y
					if (!p.moved && Math.hypot(dx, dy) < Math.max(1, slop)) return
					p.moved = true
					if (!follow) return
					node.classList.add("dragging")
					node.style.transform = `translate(${dx}px, ${dy}px)`
					send({ _tag: "Moved", dx, dy })
				}
				const up = (e: PointerEvent) => {
					const p = press
					press = null
					if (!p) return
					settle()
					if (!p.moved && slop > 0) return send({ _tag: "Cancelled" })
					send({ _tag: "Dropped", target: targetAt(e.clientX, e.clientY, attr), moved: p.moved })
				}
				const cancel = () => {
					if (!press) return
					press = null
					settle()
					send({ _tag: "Cancelled" })
				}
				yield* Effect.acquireRelease(
					Effect.sync(() => {
						node.addEventListener("pointerdown", down)
						node.addEventListener("pointermove", move)
						node.addEventListener("pointerup", up)
						node.addEventListener("pointercancel", cancel)
					}),
					() =>
						Effect.sync(() => {
							node.removeEventListener("pointerdown", down)
							node.removeEventListener("pointermove", move)
							node.removeEventListener("pointerup", up)
							node.removeEventListener("pointercancel", cancel)
						}),
				)
			}),
		),
)

/** What a drawing pad reports: a line starts, or goes on, at a point in its 200 x 200 units. */
export type DrawReport =
	| { readonly _tag: "Started"; readonly at: string }
	| { readonly _tag: "Drew"; readonly at: string }

/** The points of a line drawn on an `<svg viewBox="0 0 200 200">`, in its own units. */
export const DrawPoints = Mount.makeStream("player/DrawPoints", {}, (node: SVGSVGElement) =>
	Stream.callback<DrawReport>(
		Effect.fnUntraced(function* (queue) {
			let drawing = false
			const pt = (e: PointerEvent) => {
				const r = node.getBoundingClientRect()
				if (!r || !r.width) return "0 0"
				return `${(((e.clientX - r.left) / r.width) * 200).toFixed(1)} ${(((e.clientY - r.top) / r.height) * 200).toFixed(1)}`
			}
			const down = (e: PointerEvent) => {
				drawing = true
				try {
					;(e.target as Element).setPointerCapture?.(e.pointerId)
				} catch {
					// A synthetic pointer can't be captured.
				}
				Queue.offerUnsafe(queue, { _tag: "Started", at: pt(e) })
			}
			const move = (e: PointerEvent) => {
				if (drawing) Queue.offerUnsafe(queue, { _tag: "Drew", at: pt(e) })
			}
			const stop = () => {
				drawing = false
			}
			yield* Effect.acquireRelease(
				Effect.sync(() => {
					node.addEventListener("pointerdown", down)
					node.addEventListener("pointermove", move)
					node.addEventListener("pointerup", stop)
					node.addEventListener("pointercancel", stop)
				}),
				() =>
					Effect.sync(() => {
						node.removeEventListener("pointerdown", down)
						node.removeEventListener("pointermove", move)
						node.removeEventListener("pointerup", stop)
						node.removeEventListener("pointercancel", stop)
					}),
			)
		}),
	),
)

/**
 * Keyboard and switch users: focus is never dropped when the button it was on goes away (a used
 * tile, a narrowed choice, Help once solved). After a key (Tab, Enter, Space) and until the next
 * pointer press, whenever the page changes and focus has fallen off it, focus goes to Next, else
 * the first button of the screen, else the prompt. It reports nothing.
 */
export const KeepFocus = Mount.makeStream("player/KeepFocus", {}, (node: HTMLElement) =>
	Stream.callback<never>(() =>
		Effect.acquireRelease(
			Effect.sync(() => {
				let keyboard = false
				const keydown = (e: KeyboardEvent) => {
					if (e.key === "Tab" || e.key === "Enter" || e.key === " ") keyboard = true
				}
				const pointerdown = () => {
					keyboard = false
				}
				const check = () => {
					if (!keyboard) return
					const active = document.activeElement
					if (active && active !== document.body && active.isConnected) return
					const target =
						node.querySelector<HTMLElement>(".sp-next") ??
						node.querySelector<HTMLElement>(".sp-body button:not([disabled])") ??
						node.querySelector<HTMLElement>(".sp-say")
					target?.focus()
				}
				node.addEventListener("keydown", keydown)
				node.addEventListener("pointerdown", pointerdown)
				const observer =
					typeof MutationObserver === "function" ? new MutationObserver(check) : undefined
				observer?.observe(node, { childList: true, subtree: true, attributes: true })
				return () => {
					observer?.disconnect()
					node.removeEventListener("keydown", keydown)
					node.removeEventListener("pointerdown", pointerdown)
				}
			}),
			(off) => Effect.sync(off),
		),
	),
)
