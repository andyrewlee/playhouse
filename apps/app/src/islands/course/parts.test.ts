import { expect, test } from "bun:test"
import { fileLabel } from "./parts"

test("a lesson's files are named in plain words", () => {
	expect(fileLabel("content/g4/printables/lessons/g4-s03-l01.pdf")).toBe("Practice page")
	expect(fileLabel("printables/k3-m01-l01.pdf", 1, 2)).toBe("Practice page 2")
	expect(fileLabel("printables/lessons/g4-s03-l01-picture-to-label.pdf")).toBe("Picture to label")
	expect(fileLabel("printables/lessons/g3-h01-l01-map-to-label.pdf")).toBe("Map to label")
	expect(fileLabel("k3-pr-number-line-0-20.pdf")).toBe("Number line 0 to 20")
})
