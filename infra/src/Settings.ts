import * as Schema from "effect/Schema"
import { DETACH_ALL, DOMAIN_ENV, Hostname } from "./CustomDomain.ts"
import { MAIL_ENV, MailAddress, NO_MAIL } from "./Mail.ts"

const isHostname: (value: string) => boolean = Schema.is(Hostname)
const isMailAddress: (value: string) => boolean = Schema.is(MailAddress)

/**
 * What is wrong with a deployment's settings, each in a sentence that says what to write instead.
 * Asked before anything is built, because the deploy tool would answer some of these with a pattern
 * and the others not at all.
 */
export const problemsWithSettings = (
	env: Readonly<Record<string, string | undefined>>,
): ReadonlyArray<string> => {
	const problems: string[] = []
	const domain = env[DOMAIN_ENV] ?? ""
	if (domain !== "" && domain !== DETACH_ALL && !isHostname(domain))
		problems.push(
			`${DOMAIN_ENV} is "${domain}". Write only the name, such as playhouse.example.com, with no https:// and no slash.`,
		)
	const from = env[MAIL_ENV] ?? ""
	if (from === "")
		problems.push(
			`${MAIL_ENV} is empty, so nobody could sign in: sign-in codes are sent from it. Write an address on a domain you have added to Cloudflare Email Sending, such as hello@example.com, or write ${NO_MAIL} for a site without accounts.`,
		)
	else if (from !== NO_MAIL && !isMailAddress(from))
		problems.push(
			`${MAIL_ENV} is "${from}". Write only the address, such as hello@example.com, with no name around it.`,
		)
	const token = (env.CLOUDFLARE_API_TOKEN ?? "") !== ""
	const account = (env.CLOUDFLARE_ACCOUNT_ID ?? "") !== ""
	if (token !== account)
		problems.push(
			token
				? "CLOUDFLARE_API_TOKEN is set and CLOUDFLARE_ACCOUNT_ID is empty, so the token would not be used. Fill in both, or leave both empty to sign in with the browser."
				: "CLOUDFLARE_ACCOUNT_ID is set and CLOUDFLARE_API_TOKEN is empty, so neither would be used. Fill in both, or leave both empty to sign in with the browser.",
		)
	return problems
}
