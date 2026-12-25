/** A page left open overnight, and work done in another tab: what is on the page is still true. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeEach, expect, setSystemTime, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { act, mountApp } = await import("./testing")
const { saveSettings, loadSettings } = await import("../engine/settings")
const { skipSetup } = await import("../state/setup")

let host: HTMLElement
let app: Awaited<ReturnType<typeof mountApp>>
const seen = () => act(() => document.dispatchEvent(new Event("visibilitychange")))
const open = async (hash: string) => {
	location.hash = hash
	app = await mountApp(host)
	for (let i = 0; i < 200 && !host.querySelector("h1"); i++)
		await new Promise((done) => setTimeout(done, 10))
}

beforeEach(() => {
	localStorage.clear()
	document.body.innerHTML = '<div id="root"></div>'
	host = document.getElementById("root")!
	const settings = skipSetup(loadSettings())
	saveSettings({ ...settings, name: "Wren", current: { level: "g1", unit: 1, week: 1 } })
	setSystemTime(new Date(2026, 11, 28, 21, 0))
})
afterEach(async () => {
	await app.unmount()
	setSystemTime()
})

test("Today left open overnight is the new day's when it is looked at again", async () => {
	await open("#/today")
	expect(host.textContent).toContain("December 28")
	setSystemTime(new Date(2026, 11, 29, 8, 0))
	await seen()
	expect(host.textContent).toContain("December 29")
	expect(host.textContent).not.toContain("December 28")
})

test("words being typed over midnight are kept until they are done", async () => {
	await open("#/today")
	const box = host.querySelector<HTMLInputElement>("#library-search")!
	box.focus()
	setSystemTime(new Date(2026, 11, 29, 0, 1))
	await seen()
	expect(host.textContent).toContain("December 28")
	box.blur()
	await seen()
	expect(host.textContent).toContain("December 29")
})

test("a page with no day on it stays as it was", async () => {
	await open("#/help")
	const h1 = host.querySelector("h1")
	setSystemTime(new Date(2026, 11, 29, 8, 0))
	await seen()
	expect(host.querySelector("h1")).toBe(h1)
})
