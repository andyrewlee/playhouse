/** A tab left open while a new version went out starts again when a part of it is gone. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { startAgainWhenStale } = await import("./stale")

let restarts = 0
let stop = () => {}
const fail = () => window.dispatchEvent(new Event("vite:preloadError"))
beforeEach(() => {
	stop()
	sessionStorage.clear()
	document.body.innerHTML = ""
	restarts = 0
	stop = startAgainWhenStale(() => restarts++)
})

test("it starts again once, and not over and over", () => {
	fail()
	fail()
	expect(restarts).toBe(1)
})

test("never while a child is playing", () => {
	document.body.innerHTML = '<main class="app-child"></main>'
	fail()
	expect(restarts).toBe(0)
})
