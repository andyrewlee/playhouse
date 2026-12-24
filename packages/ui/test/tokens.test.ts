/**
 * The design tokens in tokens.stylex.ts, compiled by StyleX: every custom property the app's CSS
 * uses is defined once; the child sizes match the
 * research numbers in sizes.ts; and the text colour pairs keep WCAG AA contrast in both themes.
 */
import { describe, expect, test } from "bun:test"
import { unpluginFactory } from "@stylexjs/unplugin"
import { stylexOptions } from "../src/stylex-options"
import { CHILD_FONT_PX, CHILD_GAP_PX, TAP_PX } from "../src/sizes"
import { TOKEN_NAMES, rootVars } from "./token-names"

const compiledCss = async (): Promise<string> => {
	const sx = unpluginFactory(stylexOptions({ dev: false }), {
		framework: "bun",
	} as never) as unknown as {
		transform: (code: string, id: string) => Promise<unknown>
		__stylexCollectCss: () => string
	}
	const file = new URL("../src/tokens.stylex.ts", import.meta.url).pathname
	await sx.transform(await Bun.file(file).text(), file)
	return sx.__stylexCollectCss()
}

/** One theme's value of each token: `light-dark(a, b)` split, any other value the same in both. */
const themeVars = async (theme: "light" | "dark"): Promise<Map<string, string>> =>
	new Map(
		[...rootVars(await compiledCss())].map(([name, [value]]) => {
			const pair = /^light-dark\(\s*([^,()]+),\s*([^,()]+)\)$/.exec(value!)
			return [name, pair ? pair[theme === "light" ? 1 : 2]!.trim() : value!]
		}),
	)

const lum = (hex: string): number => {
	const h = hex.length === 4 ? `#${Array.from(hex.slice(1), (c) => c + c).join("")}` : hex
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = Number.parseInt(h.slice(i, i + 2), 16) / 255
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
	})
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const ratio = (a: string, b: string): number => {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
	return (x! + 0.05) / (y! + 0.05)
}

describe("tokens.stylex.ts", () => {
	test("defines every token once, under its old name", async () => {
		const vars = rootVars(await compiledCss())
		for (const name of TOKEN_NAMES) expect([name, vars.get(name)?.length]).toEqual([name, 1])
	})

	test("the child sizes are the research numbers for age 3 to 4", async () => {
		const vars = rootVars(await compiledCss())
		expect(vars.get("--tap")).toEqual([`${TAP_PX.k1}px`])
		expect(vars.get("--child-font")).toEqual([`${CHILD_FONT_PX.k1}px`])
		expect(vars.get("--child-gap")).toEqual([`${CHILD_GAP_PX}px`])
	})

	test("the colours are uicontext's own, so its parts and ours sit together", async () => {
		const kit = await Bun.file(
			new URL("../../uicontext/src/tokens.stylex.ts", import.meta.url),
		).text()
		const vars = rootVars(await compiledCss())
		// #ffffff is written #fff once it is compiled
		const short = (value: string | undefined) =>
			value?.replaceAll(/\s/g, "").replaceAll(/#(.)\1(.)\2(.)\3(?![0-9a-f])/g, "#$1$2$3")
		const kitValue = (key: string) =>
			new RegExp(`^\\t${key}: "([^"]+)"`, "m").exec(kit)?.[1]?.replaceAll(/\s/g, "")
		for (const [ours, theirs] of [
			["--background", "app"],
			["--card", "panel"],
			["--foreground", "fg"],
			["--muted-foreground", "muted"],
			["--primary", "accent"],
		] as const)
			expect([ours, short(vars.get(ours)?.[0])]).toEqual([ours, short(kitValue(theirs))])
	})

	test("text on its background passes WCAG AA (4.5:1), light and dark", async () => {
		const light = await themeVars("light")
		const dark = await themeVars("dark")
		const pairs = [
			["--primary-foreground", "--primary"],
			["--foreground", "--background"],
			["--foreground", "--card"],
			["--secondary-foreground", "--secondary"],
			["--muted-foreground", "--background"],
			["--primary", "--background"],
		] as const
		for (const [fg, bg] of pairs) {
			expect([fg, bg, ratio(light.get(fg)!, light.get(bg)!) >= 4.5]).toEqual([fg, bg, true])
			expect([fg, bg, "dark", ratio(dark.get(fg)!, dark.get(bg)!) >= 4.5]).toEqual([
				fg,
				bg,
				"dark",
				true,
			])
		}
		for (const t of ["green", "yellow", "blue", "red", "gray"]) {
			for (const vars of [light, dark]) {
				const [ink, bg] = [vars.get(`--tone-${t}-ink`)!, vars.get(`--tone-${t}-bg`)!]
				expect([t, ink, bg, ratio(ink, bg) >= 4.5]).toEqual([t, ink, bg, true])
			}
		}
	})
})
