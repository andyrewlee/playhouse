/** The school record in the whole app: what is taken off can be put back, and a thing that can't be added says why. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { act, mountApp, sleep } = await import("../../shell/testing")
const { loadLog } = await import("../../engine/log")
const { audit } = await import("../../a11y-audit")

test("a thing taken off the record can be put back, and one that can't be added says why", async () => {
	const zoo = {
		day: "2026-12-01",
		key: "other:zoo",
		minutes: 90,
		title: "Zoo",
		subject: "science" as const,
	}
	localStorage.setItem("playhouse-log-v1", JSON.stringify([zoo]))
	const el = document.createElement("div")
	document.body.replaceChildren(el)
	window.location.hash = "#/records"
	const app = await mountApp(el)
	await act(() => sleep(60))
	const main = () => document.querySelector("#main")!
	const press = (name: RegExp) =>
		act(async () => {
			const found = [...main().querySelectorAll<HTMLButtonElement>("button")].find((b) =>
				name.test(b.getAttribute("aria-label") ?? b.textContent ?? ""),
			)
			if (!found) throw new Error(`No ${name} in ${main().textContent}`)
			found.click()
			await sleep(30)
		})
	// whatever year the test runs in, the record of 2026 is one of the choices
	const year = document.querySelector<HTMLSelectElement>("#record-year")
	if (year)
		await act(async () => {
			year.value = "2026-07-01"
			year.dispatchEvent(new Event("change", { bubbles: true }))
			await sleep(30)
		})
	await press(/^Remove Zoo/)
	expect(loadLog()).toEqual([])
	expect(main().textContent).toContain("Took Zoo off")
	expect(audit(document.body)).toEqual([])
	await press(/^Put it back$/)
	expect(loadLog()).toMatchObject([zoo])
	expect(main().textContent).not.toContain("Took Zoo off")

	await press(/^Add$/)
	expect(main().textContent).toContain("Say what you did first.")
	const fill = (id: string, value: string) =>
		act(async () => {
			const field = main().querySelector<HTMLInputElement>(`#record-${id}`)!
			field.value = value
			field.dispatchEvent(new Event("input", { bubbles: true }))
			await sleep(20)
		})
	await press(/^Remove Zoo/)
	await fill("title", "Zoo")
	await fill("day", zoo.day)
	await fill("minutes", "60")
	await press(/^Add$/)
	expect(main().textContent).not.toContain("Put it back")
	expect(loadLog()).toMatchObject([{ key: zoo.key, minutes: 60 }])
	await press(/^Remove Zoo/)
	await fill("title", "Museum")
	await fill("day", "2024-02-29")
	await press(/^Add$/)
	expect(main().textContent).toContain("Museum")
	await press(/^Put it back$/)
	expect(main().textContent).not.toContain("Museum")
	expect(main().textContent).toContain("Zoo")
	expect(loadLog()).toMatchObject([{ title: "Museum" }, { title: "Zoo", minutes: 60 }])
	await app.unmount()
})
