/**
 * The StyleX toolchain in tests: test/stylex-preload.ts compiles stylex.create as bun loads a file,
 * so styles made with StyleX come back here as atomic classes beside their marker classes.
 */
import * as stylex from "@stylexjs/stylex"
import { describe, expect, test } from "bun:test"
import { sx } from "../src/sx"

const styles = stylex.create({
	box: { padding: 8, borderRadius: 4 },
	on: { color: "red" },
	wide: (width: number) => ({ width }),
})

describe("StyleX in bun test", () => {
	test("stylex.create is compiled, not thrown at runtime", () => {
		const { className } = stylex.props(styles.box)
		expect(className).toBeString()
		expect(className!.split(" ").length).toBe(2)
	})

	test("sx keeps the marker class beside StyleX's classes", () => {
		const off = sx("sp-choice", styles.box, false)
		const on = sx("sp-choice", styles.box, styles.on)
		expect(off.className.split(" ")[0]).toBe("sp-choice")
		expect(on.className.split(" ").length).toBe(off.className.split(" ").length + 1)
		expect(sx(undefined, styles.box).className).toBe(stylex.props(styles.box).className!)
		expect(off.style).toBeUndefined()
	})

	test("dynamic styles come back as inline variables", () => {
		const { className, style } = sx("bar", styles.wide(120))
		expect(className.startsWith("bar ")).toBe(true)
		const vars = Object.entries(style ?? {})
		expect(
			vars.some(([name, value]) => name.startsWith("--") && String(value).includes("120px")),
		).toBe(true)
	})
})
