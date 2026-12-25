/**
 * Reads the deployment's settings before `bun run deploy` builds or sends anything, and stops with
 * what to put right. It asks nobody: whether a domain is ready to send email is only known to
 * Cloudflare. Bun has read .env by the time this runs.
 */
import { problemsWithSettings } from "@playhouse/infra/Settings"

const problems = problemsWithSettings(process.env)
if (problems.length > 0) {
	console.error("Nothing was deployed. Put this right in .env first:\n")
	for (const problem of problems) console.error(`- ${problem}`)
	console.error('\nThe steps are in README.md under "Put it online".')
	process.exit(1)
}
