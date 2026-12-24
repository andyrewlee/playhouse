import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const script = join(root, "tools", "quality", "check.py")
const python = spawnSync("python3", ["-I", "-c", "import re"], { encoding: "utf8" })

describe("lesson quality (docs/lesson-quality.md)", () => {
	test.skipIf(python.status !== 0)(
		"rewritten units read like real lessons, not a template",
		() => {
			const r = spawnSync("python3", ["-I", script, "--strict"], { encoding: "utf8", cwd: root })
			expect(`${r.stdout}${r.stderr}`).toContain("are clean")
			expect(r.status, r.stdout).toBe(0)
		},
		60_000,
	)
})
