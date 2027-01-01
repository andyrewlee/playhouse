/**
 * Runs each test file of the current package in a process of its own, a few at a time.
 *
 * The app's tests set up a browser's globals, which leak from file to file when they share a
 * process, and `bun test --isolate` spends several times longer on them than separate processes do.
 *
 *   bun ../../tools/test-files.ts [--jobs 3] [--shard 1/4] [--timings t.json] [--write-timings]
 *     [words in the file's path...]
 *
 * With --timings, the shards get about the same total time from each file's last measured time (a
 * new file counts as a middling one), and each runs its slowest files first. --write-timings
 * writes this run's times into that file; `bun run test:timings` in apps/app redoes them all.
 */
import { availableParallelism } from "node:os"

const args = Bun.argv.slice(2)
const at = args.indexOf("--jobs")
const jobs =
	at >= 0 ? Number(args.splice(at, 2)[1]) : Math.max(2, Math.floor(availableParallelism() * 0.4))
const cut = args.indexOf("--shard")
/** Which part of how many, for several computers sharing the files between them. */
const [part, parts] = cut >= 0 ? args.splice(cut, 2)[1]!.split("/").map(Number) : [1, 1]
const at2 = args.indexOf("--timings")
const timingsFile = at2 >= 0 ? args.splice(at2, 2)[1] : undefined
const at3 = args.indexOf("--write-timings")
const writeTimings = at3 >= 0 && args.splice(at3, 1).length === 1
if (writeTimings && !timingsFile) {
	console.error("--write-timings needs --timings <file>")
	process.exit(1)
}
const timings: Record<string, number> =
	timingsFile && (await Bun.file(timingsFile).exists()) ? await Bun.file(timingsFile).json() : {}
const known = Object.values(timings).sort((a, b) => a - b)
const middling = known[Math.floor(known.length / 2)] ?? 1
const cost = (file: string) => timings[file] ?? middling
const all = [...new Bun.Glob("**/*.test.ts").scanSync(".")]
	.filter((file) => !/(?:^|\/)(?:node_modules|dist)\//u.test(file))
	.filter((file) => args.length === 0 || args.some((word) => file.includes(word)))
	.sort((a, b) => a.localeCompare(b))
/** Each file goes to the shard with the least time so far, slowest files first. */
const shardOf = new Map<string, number>()
const totals = Array.from({ length: parts! }, () => 0)
for (const file of [...all].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
	const least = totals.indexOf(Math.min(...totals))
	shardOf.set(file, least)
	totals[least]! += cost(file)
}
const files = all
	.filter((file) => shardOf.get(file) === part! - 1)
	.sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))
if (files.length === 0) {
	console.error("No test files match.")
	process.exit(1)
}

const failed: Array<string> = []
const slow: Array<readonly [number, string]> = []
let passes = 0
const queue = [...files]
const work = async () => {
	for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
		const start = performance.now()
		// Starting the app in a simulated browser can pass Bun's 5 seconds when the computer is busy.
		const run = Bun.spawn([process.execPath, "test", "--timeout", "30000", `./${file}`], {
			stdout: "pipe",
			stderr: "pipe",
		})
		const [out, err, code] = await Promise.all([
			new Response(run.stdout).text(),
			new Response(run.stderr).text(),
			run.exited,
		])
		const said = `${out}${err}`
		const passed = Number(/^\s*(\d+) pass$/mu.exec(said)?.[1] ?? 0)
		passes += passed
		const ms = performance.now() - start
		slow.push([ms, file])
		if (writeTimings) timings[file] = Math.round(ms)
		// a file whose tests never ran is a failure too
		if (code !== 0 || passed === 0) {
			failed.push(file)
			console.log(`\n--- ${file}\n${said}`)
		}
	}
}
const start = performance.now()
await Promise.all(Array.from({ length: jobs }, work))
slow.sort(([a], [b]) => b - a)
console.log(
	`slowest: ${slow
		.slice(0, 3)
		.map(([ms, file]) => `${file} ${(ms / 1000).toFixed(1)}s`)
		.join(", ")}`,
)
console.log(
	`${files.length} files, ${passes} pass, ${failed.length} files failed, ${((performance.now() - start) / 1000).toFixed(0)}s`,
)
if (writeTimings) {
	const sorted = Object.fromEntries(
		Object.entries(timings)
			.filter(([file]) => all.includes(file) || args.length > 0)
			.sort(([a], [b]) => a.localeCompare(b)),
	)
	await Bun.write(timingsFile!, `${JSON.stringify(sorted, null, "\t")}\n`)
}
if (failed.length > 0) {
	console.log(failed.map((file) => `failed: ${file}`).join("\n"))
	process.exit(1)
}
