/** Where a new page starts: the first at its top with the focus left alone, unless its address names a part. */
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeEach, expect, test } from "bun:test"

GlobalRegistrator.register({ url: "http://localhost/" })
afterAll(() => GlobalRegistrator.unregister())

const { onPageShown } = await import("./host")

const PART = '<details id="activities"><summary>Activities</summary></details>'
const show = (part = PART) => {
	document.body.innerHTML = `<div id="main" tabindex="-1"><h1>Unit 1</h1>${part}</div>`
}
const focused = () => document.activeElement?.id || document.activeElement?.tagName
const wait = () => new Promise((done) => setTimeout(done, 60))

beforeEach(() => {
	location.hash = ""
	show()
})

test("a first page without a part leaves the focus alone", async () => {
	location.hash = "#/unit/g3-m01"
	onPageShown(false, 0, true)
	await wait()
	expect(focused()).toBe("BODY")
	expect(document.title).toBe("Unit 1 · Playhouse")
})

test("a first page goes to the part its address names, and opens it", () => {
	location.hash = "#/unit/g3-m01?at=activities"
	onPageShown(false, 0, true)
	expect(focused()).toBe("activities")
	expect((document.getElementById("activities") as HTMLDetailsElement).open).toBe(true)
})

test("it waits for a part that is still loading", async () => {
	location.hash = "#/unit/g3-m01?at=activities"
	show("")
	onPageShown(false, 0, true)
	expect(focused()).toBe("BODY")
	show()
	await wait()
	expect(focused()).toBe("activities")
})

test("a later page moves the focus to its heading", () => {
	location.hash = "#/unit/g3-m01"
	onPageShown(true)
	expect(focused()).toBe("H1")
})

test("a later page goes on to its part once that is there", async () => {
	location.hash = "#/unit/g3-m01?at=checks"
	show("")
	onPageShown(true)
	expect(focused()).toBe("H1")
	document
		.getElementById("main")!
		.insertAdjacentHTML("beforeend", '<h2 id="checks-title">Unit check</h2>')
	await wait()
	expect(focused()).toBe("checks-title")
})

test("a part that comes late leaves a reader who has moved on where they are", async () => {
	location.hash = "#/unit/g3-m01?at=activities"
	show('<button id="other">Other</button>')
	onPageShown(true)
	document.getElementById("other")!.focus()
	document.getElementById("main")!.insertAdjacentHTML("beforeend", PART)
	await wait()
	expect(focused()).toBe("other")
})

test("changing only the named activity opens the next section on a quiet route", () => {
	show(
		'<details id="activity-1"><summary>One</summary></details><details id="activity-2"><summary>Two</summary></details>',
	)
	location.hash = "#/unit/g7-m01?at=activity-1"
	onPageShown(false, 0, true)
	expect(focused()).toBe("activity-1")
	location.hash = "#/unit/g7-m01?at=activity-2"
	onPageShown(false)
	expect(focused()).toBe("activity-2")
	expect(document.querySelector("#activity-2[open]")).not.toBeNull()
})
