/**
 * The grown-up pages style themselves with StyleX. A page on this
 * list takes no Tailwind utilities and no named CSS classes: every element gets its styles from
 * `sx(marker, ...styles)`, where the marker is a plain class name tests find it by and no CSS rule
 * targets. These checks keep it that way.
 */
import { describe, expect, test } from "bun:test"

/**
 * The grown-up parts of the app shell (shell/), relative to src/: Effect UI components that were the
 * first parts moved to StyleX (the course and check pages have since moved on to Effect UI in islands/).
 */
const MOVED = ["shell/Sidebar.ts", "shell/ParentGate.ts", "shell/LevelGate.ts"]

/** Grown-up pages moved on to Effect UI (islands/), which style themselves with StyleX too. */
const ISLANDS = [
	"islands/help/HelpPage.ts",
	"islands/standards/StandardsPage.ts",
	"islands/skill-map/SkillMapPage.ts",
	"islands/shared/Records.ts",
	"islands/progress/ProgressPage.ts",
	"islands/shared/StepBack.ts",
	"islands/shared/Markdown.ts",
	"islands/shared/TeachersEdition.ts",
	"islands/shared/Questions.ts",
	"islands/shared/FamilyNote.ts",
	"islands/course/LevelPage.ts",
	"islands/course/UnitPage.ts",
	"islands/course/LessonPage.ts",
	"islands/course/NotFoundPage.ts",
	"islands/course/PracticeHome.ts",
	"islands/course/PracticeLevel.ts",
	"islands/course/PracticeUnit.ts",
	"islands/course/parts.ts",
	"islands/course/practiceParts.ts",
	"islands/check/CheckPage.ts",
	"islands/check/CheckNotesPage.ts",
	"islands/settings/SettingsPage.ts",
	"islands/sounds/SoundsPage.ts",
	"islands/one-minute-read/OneMinuteReadPage.ts",
	"islands/shared/GrownUpWeek.ts",
	// The child's pages (islands/child) and the picture views they share.
	"islands/child/Kid.ts",
	"islands/child/KidHomePage.ts",
	"islands/child/ChildModePage.ts",
	"islands/child/FreePlayPage.ts",
	"islands/child/LessonPlayerPage.ts",
	"islands/shared/Art.ts",
	"islands/shared/Pic.ts",
	"islands/shared/Cued.ts",
	"islands/shared/HoldButton.ts",
]

const read = (path: string) => Bun.file(new URL(`./${path}`, import.meta.url)).text()

/** Every class selector in a stylesheet, without the dot. */
const selectors = (css: string) => new Set([...css.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!))

describe("grown-up pages in StyleX", () => {
	for (const path of MOVED)
		test(`${path} uses sx() and no class name strings`, async () => {
			const src = await read(path)
			expect(src).toContain("../islands/sx")
			// An element gets StyleX classes (the theme's included), never a named class.
			expect(src).not.toMatch(/\.class\(\s*["'`]/)
		})

	test("no stylesheet still styles a marker class the moved pages use", async () => {
		const css = [await read("styles.css"), await read("parent/parent.css")].join("\n")
		const styled = selectors(css)
		const found: string[] = []
		for (const path of MOVED) {
			const src = await read(path)
			for (const m of src.matchAll(/sx\(\s*h\.\w+,\s*"([\w-]+)"/g))
				if (styled.has(m[1]!)) found.push(`${path}: .${m[1]}`)
		}
		expect(found).toEqual([])
	})

	test("no stylesheet styles a marker class the Effect UI pages use", async () => {
		const css = [await read("styles.css"), await read("parent/parent.css")].join("\n")
		const styled = selectors(css)
		const found: string[] = []
		for (const path of ISLANDS) {
			const src = await read(path)
			for (const m of src.matchAll(/sx\(\s*h\.\w+,\s*"([\w-]+)"/g))
				if (styled.has(m[1]!)) found.push(`${path}: .${m[1]}`)
		}
		expect(found).toEqual([])
	})
})
