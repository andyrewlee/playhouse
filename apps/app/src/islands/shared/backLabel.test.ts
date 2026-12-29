import { expect, test } from "bun:test"
import { backLabel } from "./backLabel"

test("players name the destination even when returning to a particular lesson or week", () => {
	for (const [path, label] of [
		["child", "Back to my activities"],
		["child/k2/1/1", "Back to my activities"],
		["child-games/k2-u01-l01", "Back to my games"],
		["games/k2-u01-l01", "Back to games"],
		["practice/level/k2/unit/1/week/1", "Back to practice games"],
		["free", "Back to free play"],
		["lesson/k2-u01-l01", "Back to the lesson page"],
		["unit/k2-u01", "Back to the unit"],
		["", "Back to Today"],
		["child-play/k2/1/1/0", "Back"],
	] as const) {
		expect(backLabel(path)).toBe(label)
	}
})
