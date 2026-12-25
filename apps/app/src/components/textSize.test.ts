import { expect, test } from "bun:test"

const read = (path: string) => Bun.file(new URL(path, import.meta.url)).text()

/** `name: value` lines of one group in a file. */
const group = (code: string, start: string) => {
	const from = code.indexOf(start)
	const body = code.slice(from, code.indexOf("\n})", from))
	return new Map([...body.matchAll(/^\t(\w+): (.+),$/gm)].map((m) => [m[1]!, m[2]!]))
}
/** Every length in a value in px, at a browser's usual text. */
const px = (value: string) =>
	value
		.replaceAll(/([\d.]+)rem/g, (_, n) => `${Number(n) * 16}px`)
		.replaceAll("[COARSE]", '"@media (pointer: coarse)"')

test("grown-up text grows with the browser's, and is the kit's own size at the usual 16px", async () => {
	const kit = await read("../../../../packages/uicontext/src/tokens.stylex.ts")
	const ours = await read("./textSize.ts")
	const sizes = group(ours, "createTheme(font,")
	for (const [name, value] of group(kit, "export const font =")) {
		if (!value.includes("px")) continue
		expect([name, sizes.get(name)]).toEqual([name, expect.stringContaining("rem")])
		expect([name, px(sizes.get(name)!)]).toEqual([name, value])
	}
	const rows = group(kit, "export const density =")
	for (const [name, value] of group(ours, "createTheme(density,"))
		if (name !== "sidebar") expect([name, px(value)]).toEqual([name, rows.get(name)!])
})

test("the app's own grown-up sizes are not in px", async () => {
	const app = new URL("..", import.meta.url).pathname
	// drawn letters, and screens a child looks at, which are sized by age
	const child = /islands\/(crossword|facts|fresh|player|child)\//
	const found: string[] = []
	for (const file of new Bun.Glob("{components,islands,shell,parent}/**/*.ts").scanSync(app)) {
		if (child.test(file) || file.includes(".test.")) continue
		for (const line of (await read(`../${file}`)).split("\n"))
			if (/fontSize: *(\d|"\d+px)/.test(line)) found.push(`${file}: ${line.trim()}`)
	}
	expect(found).toEqual([])
	expect(await read("../../../../packages/ui/src/styles.css")).toMatch(
		/body \{[^}]*font-size: 0\.875rem/,
	)
})
