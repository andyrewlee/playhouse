/**
 * The worksheet scripts in Python draw every page as committed. They run side by side, each in a
 * process of its own, and CI runs this file in its own job (`worksheets`) beside the other tests.
 */
import { beforeAll, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { REPO_ROOT } from "../src/course"

// `bun run test:quick` sets QUICK=1 to skip the slowest whole-course tests; `bun run test` runs everything.
const QUICK = process.env.QUICK === "1"

/**
 * A Python that has reportlab: this computer's, or one uv puts together. Without either the tests
 * are skipped on your computer, and fail in CI, where a skipped check would pass without running.
 */
const PYTHON = QUICK
	? undefined
	: [["python3"], ["uv", "run", "-q", "--no-project", "--with", "reportlab==5.0.0", "python"]].find(
			([cmd, ...args]) =>
				spawnSync(cmd!, [...args, "-I", "-c", "import reportlab"], { encoding: "utf8" }).status ===
				0,
		)
const skip = QUICK || (!PYTHON && !process.env.CI)

const SCRIPTS = [
	{
		name: "K3 render.py draws every worksheet as committed",
		dir: "content/k3",
		script: "tools/test_render.py",
	},
	{
		name: "Grade 1 to 8 render.py draws every worksheet as committed",
		dir: "",
		script: "tools/worksheets/test_render.py",
	},
	{
		name: "checks.py draws every page a child works on alone in a check as committed",
		dir: "",
		script: "tools/worksheets/test_checks.py",
	},
	{
		name: "cards.py draws every lesson's cards to cut as committed, with the lesson's own words",
		dir: "",
		script: "tools/worksheets/test_cards.py",
	},
	{
		name: "K2 render.py draws every worksheet as committed",
		dir: "",
		script: "content/k2/tools/test_render.py",
	},
	{ name: "K2 lesson files are valid", dir: "", script: "content/k2/tools/validate_lessons.py" },
	{
		name: "K1 printables draw every page as committed",
		dir: "",
		script: "content/k1/printables/src/test_pages.py",
	},
] as const

const runs = new Map<string, Promise<{ said: string; code: number }>>()
beforeAll(() => {
	if (skip || !PYTHON) return
	for (const { dir, script } of SCRIPTS) {
		const cwd = join(REPO_ROOT, dir)
		const run = Bun.spawn([...PYTHON, "-I", join(REPO_ROOT, dir, script)], {
			cwd,
			stdout: "pipe",
			stderr: "pipe",
		})
		runs.set(
			script,
			Promise.all([
				new Response(run.stdout).text(),
				new Response(run.stderr).text(),
				run.exited,
			]).then(([out, err, code]) => ({ said: `${out}${err}`, code })),
		)
	}
})

for (const { name, script } of SCRIPTS) {
	test.skipIf(skip)(
		`${name} (${script})`,
		async () => {
			expect(PYTHON, "no Python with reportlab: install uv").toBeDefined()
			const { said, code } = await runs.get(script)!
			expect(said).toContain("OK")
			expect(code).toBe(0)
		},
		600_000,
	)
}
