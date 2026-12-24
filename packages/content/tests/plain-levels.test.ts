import { expect, test } from "bun:test"
import { plainLevels } from "../src/plain-levels"

test("the authors' level codes are written out, except in files and standards", () => {
	expect(plainLevels("That list goes to K2. Not in K1's scope; an end-of-K3 goal.")).toBe(
		"That list goes to Pre-K 4. Not in Pre-K 3's scope; an end-of-Kindergarten goal.",
	)
	for (const same of [
		"teachers-edition/K2-Unit-01.pdf",
		"K.CC.B.5",
		"RF.K.2.a",
		"grades K-2",
		"RK3",
	])
		expect(plainLevels(same)).toBe(same)
})
