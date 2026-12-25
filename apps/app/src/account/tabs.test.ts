/** Two tabs of one browser on the same kid: neither writes over what the other did. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { AtomRegistry } = await import("effect/reactivity")
const atoms = await import("../state/atoms")
const { followTabs } = await import("./tabs")

/** Another tab writes: this one's storage has it already, and the browser says which key. */
const elsewhere = (key: string, value: unknown) => {
	localStorage.setItem(key, JSON.stringify(value))
	window.dispatchEvent(new StorageEvent("storage", { key }))
}
const check = (lesson: string) => ({ day: "2026-12-28", lesson, answers: {} }) as never

let registry: ReturnType<typeof AtomRegistry.make>
let stop: () => void
beforeEach(() => {
	localStorage.clear()
	document.body.innerHTML = ""
	registry = AtomRegistry.make()
	stop = followTabs(registry)
})
afterEach(() => stop())

test("what another tab saved shows here, and the next save here keeps it", () => {
	expect(registry.get(atoms.attemptsAtom)).toEqual([])
	const row = { attempt_id: "a", timestamp: "2026-12-28T15:00:00.000Z", skill_id: "g1-m01-l01" }
	elsewhere("playhouse-attempts-v1", [row])
	expect(registry.get(atoms.attemptsAtom)).toHaveLength(1)
	registry.set(atoms.attemptsAtom, [
		...registry.get(atoms.attemptsAtom),
		{ ...row, attempt_id: "b" } as never,
	])
	expect(JSON.parse(localStorage.getItem("playhouse-attempts-v1")!)).toHaveLength(2)
	registry.get(atoms.selfChecksAtom)
	elsewhere("playhouse-selfcheck-v1", [check("one")])
	registry.set(atoms.addSelfCheckAtom, check("two"))
	expect(JSON.parse(localStorage.getItem("playhouse-selfcheck-v1")!)).toHaveLength(2)
})

test("settings changed in another tab wait until the child is out of a game", async () => {
	document.body.innerHTML = '<main class="app-child"></main>'
	const before = registry.get(atoms.settingsAtom)
	elsewhere("playhouse-settings-v1", { ...before, name: "Wren" })
	expect(registry.get(atoms.settingsAtom).name).toBe("")
	document.body.innerHTML = ""
	window.dispatchEvent(new Event("hashchange"))
	await new Promise((done) => setTimeout(done, 5))
	expect(registry.get(atoms.settingsAtom).name).toBe("Wren")
})
