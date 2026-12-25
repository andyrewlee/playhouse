/** While another kid's day is on its way, no page of the last kid's can be used, the child's own included. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, expect, test } from "bun:test"
import { Effect, Fiber } from "effect"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { act, mountApp, sleep } = await import("./testing")
const { accountLayer, pretendAccount, switchKid } = await import("../account/Account")
const { newDevice } = await import("../account/Device")
const { saveSettings, loadSettings } = await import("../engine/settings")
const { skipSetup } = await import("../state/setup")

const kid = (id: string, name: string) => ({
	id,
	name,
	level: "g1" as const,
	interests: [],
	notes: "",
	changes: 0,
})

test("Hand to child waits under the cover", async () => {
	// a server that never answers
	globalThis.fetch = (() => new Promise(() => {})) as unknown as typeof fetch
	saveSettings({ ...skipSetup(loadSettings()), name: "Wren" })
	const family = {
		person: "ada@example.com",
		kids: [kid("wren", "Wren"), kid("ivy", "Ivy")],
		agents: [],
		pictures: [],
	}
	const device = { ...newDevice(family.person, "/mcp", family), kid: "wren" }
	pretendAccount({ _tag: "SignedIn", device })
	document.body.innerHTML = '<div id="root"></div>'
	const host = document.getElementById("root")!
	location.hash = "#/help"
	const app = await mountApp(host)
	const switching = Effect.runFork(switchKid("ivy").pipe(Effect.provide(accountLayer)))
	await act(() => sleep(20))
	expect(host.textContent).toContain("Getting Ivy's day ready")
	await act(() => host.querySelector<HTMLButtonElement>('[data-place="child"]')!.click())
	await act(() => sleep(20))
	expect(location.hash).toBe("#/child")
	expect(host.querySelector(".app-child")).toBeNull()
	expect(host.textContent).toContain("Getting Ivy's day ready")
	await Effect.runPromise(Fiber.interrupt(switching))
	await app.unmount()
})
